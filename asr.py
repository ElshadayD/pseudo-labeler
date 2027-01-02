"""Whisper transcription with GPU/CPU fallback.

Heavy libraries (torch, transformers, huggingface_hub) are imported lazily inside
the functions that need them, so the web server starts instantly and only pays
the import cost when a model is actually loaded or transcription runs.
"""
import os, time
from concurrent.futures import ThreadPoolExecutor
from fnmatch import fnmatch
from pathlib import Path
import soundfile as sf
from store import ROOT, q, log

HUB_MODEL = "Elshaday/whisper-large-v3-afar"
LOCAL = Path(__file__).resolve().parent / "whisper-large-v3-afar-final"
# use the folder next to this file when it holds a model, otherwise Hugging Face
MODEL = str(LOCAL) if any((LOCAL / f).is_file() for f in ("config.json", "adapter_config.json")) else HUB_MODEL


def fetch(model_id, progress):
    """Download model files first, reporting percent from bytes on disk."""
    from huggingface_hub import HfApi, constants, snapshot_download
    files = HfApi().model_info(model_id, files_metadata=True).siblings
    safe = any(f.rfilename.endswith(".safetensors") for f in files)
    skip = ["*.msgpack", "*.h5", "*.onnx", "checkpoint-*", "optimizer*"] + (["*.bin", "*.pt"] if safe else [])
    total = sum(f.size or 0 for f in files if not any(fnmatch(f.rfilename, p) for p in skip)) or 1
    blobs = Path(constants.HF_HUB_CACHE) / ("models--" + model_id.replace("/", "--")) / "blobs"
    with ThreadPoolExecutor(1) as pool:
        task = pool.submit(snapshot_download, model_id, ignore_patterns=skip)
        while not task.done():
            have = sum(f.stat().st_size for f in blobs.glob("*") if f.exists())
            progress(min(have / total, 0.99), f"Downloading model: {have / 1e9:.2f} of {total / 1e9:.2f} GB")
            time.sleep(1)
        task.result()


def load(model_id=MODEL, progress=lambda *a: None):
    import torch
    from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor
    if model_id == HUB_MODEL:
        model_id = MODEL  # also covers jobs queued before the folder was added
    if not Path(model_id).is_dir():
        try:
            fetch(model_id, progress)
        except Exception:  # offline with a cached copy still works
            log.exception("model download")
    torch.set_num_threads(max(1, (os.cpu_count() or 2) - 2))  # leave cores for other tasks and the page
    progress(0.99, "Loading model into memory")

    def build(device):
        dtype = torch.float16 if device == "cuda" else torch.float32
        try:
            m = AutoModelForSpeechSeq2Seq.from_pretrained(model_id, torch_dtype=dtype)
        except (OSError, ValueError) as ex:  # repository may hold only a LoRA adapter
            try:
                from peft import PeftConfig, PeftModel
                base = PeftConfig.from_pretrained(model_id).base_model_name_or_path
            except Exception:
                raise ex
            m = PeftModel.from_pretrained(AutoModelForSpeechSeq2Seq.from_pretrained(base, torch_dtype=dtype), model_id).merge_and_unload()
        return m.to(device).eval()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    try:
        model = build(device)
    except RuntimeError:
        if device == "cpu":
            raise
        log.exception("GPU load failed, using CPU")
        device = "cpu"
        model = build(device)
    try:
        proc = AutoProcessor.from_pretrained(model_id)
    except (OSError, ValueError):
        proc = AutoProcessor.from_pretrained("openai/whisper-large-v3")
    return model, proc, device


def _run(bundle, rows, report, language=None, task="transcribe"):
    import torch
    from transformers import StoppingCriteria, StoppingCriteriaList

    class Watch(StoppingCriteria):
        """Called after every generated token: reports progress, lets Stop interrupt."""
        def __init__(self, report, expected):
            self.report, self.expected, self.n = report, expected, 0
        def __call__(self, input_ids, scores, **kw):
            self.n += 1
            self.report(0.5 + 0.49 * min(self.n / self.expected, 1), f"writing text, {self.n} tokens (estimate)")
            return torch.zeros(input_ids.shape[0], dtype=torch.bool, device=input_ids.device)

    model, proc, device = bundle
    wavs = [sf.read(ROOT / r["path"], dtype="float32")[0] for r in rows]
    feats = proc(wavs, sampling_rate=16000, return_tensors="pt").input_features.to(device, model.dtype)
    layers = model.get_encoder().layers
    hooks = [l.register_forward_hook(lambda *a, k=k: report(0.5 * (k + 1) / len(layers), f"listening, layer {k + 1} of {len(layers)}"))
             for k, l in enumerate(layers)]
    watch = Watch(report, max(20, min(440, max(r["dur"] for r in rows) * 8)))
    gen_kwargs = {}
    if getattr(model.config, "model_type", "") == "whisper":
        if language:
            gen_kwargs["language"] = language
        if task and task != "transcribe":
            gen_kwargs["task"] = task
    try:
        report(0, "preparing audio")
        with torch.inference_mode():
            ids = model.generate(input_features=feats, stopping_criteria=StoppingCriteriaList([watch]), **gen_kwargs)
    finally:
        for h in hooks:
            h.remove()
    for r, t in zip(rows, proc.batch_decode(ids, skip_special_tokens=True)):
        q("UPDATE segments SET text=?,error=NULL WHERE id=?", t.strip(), r["id"])


def transcribe(bundle, rows, batch, progress, language=None, task="transcribe"):
    failed = 0
    for i in range(0, len(rows), batch):
        chunk = rows[i:i + batch]
        def report(f, note, i=i, size=len(chunk)):
            progress((i + size * f) / len(rows), f"Clips {i + 1}-{i + size} of {len(rows)}: {note}")
        try:
            _run(bundle, chunk, report, language, task)
        except Exception:  # retry singly so one bad file or a memory spike does not lose the batch
            log.exception("batch failed")
            for r in chunk:
                try:
                    _run(bundle, [r], report, language, task)
                except Exception as ex:
                    failed += 1
                    q("UPDATE segments SET error=? WHERE id=?", str(ex), r["id"])
        progress(min(i + batch, len(rows)) / len(rows))
    return failed