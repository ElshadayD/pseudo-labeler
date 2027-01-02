"""Validation and dataset export."""
import csv, json, time, zipfile
import soundfile as sf
from store import ROOT, q, exists

def validate(progress=lambda f: None):
    good, bad = [], []
    found = q("SELECT s.*,v.url,v.title FROM segments s JOIN videos v ON v.id=s.vid WHERE deleted=0 ORDER BY s.id")
    for n, r in enumerate(found):
        progress((n + 1) / len(found))
        why = ""
        try:
            if not exists(r["path"]):
                why = "audio file missing"
            else:
                i = sf.info(ROOT / r["path"])
                if i.samplerate != 16000 or i.channels != 1: why = "not 16 kHz mono"
                elif not 0.1 <= i.duration <= 30.01: why = f"bad duration {i.duration:.2f}s"
                elif not (r["text"] or "").strip(): why = "empty transcript"
        except Exception as ex:
            why = f"corrupted audio: {ex}"
        (bad if why else good).append({**r, "problem": why})
    return good, bad

def export(rows, formats, progress=lambda *a: None):
    if not rows:
        raise ValueError("No valid segments to export.")
    out = ROOT / "exports" / time.strftime("%Y%m%d-%H%M%S")
    out.mkdir(parents=True, exist_ok=True)
    meta = [{"file_name": f"audio/{r['id']}.wav", "transcription": r["text"].strip(), "duration": round(r["dur"], 3),
             "sampling_rate": 16000, "video_id": r["vid"], "source_url": r["url"], "start": round(r["start"], 3)} for r in rows]
    jsonl = "".join(json.dumps(m, ensure_ascii=False) + "\n" for m in meta)
    def write_csv(p):
        with open(p, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, meta[0].keys()); w.writeheader(); w.writerows(meta)
    files = []
    for done, fmt in enumerate(formats):
        progress(done / len(formats), f"Building {fmt}")
        p = out / {"CSV": "dataset.csv", "JSON": "dataset.json", "JSONL": "dataset.jsonl", "TXT": "dataset.txt",
                   "WAV + manifest": "wav_manifest.zip", "Hugging Face": "huggingface.zip"}[fmt]
        if fmt == "CSV": write_csv(p)
        elif fmt == "JSON": p.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        elif fmt == "JSONL": p.write_text(jsonl, encoding="utf-8")
        elif fmt == "TXT": p.write_text("".join(f"{m['file_name']}\t{' '.join(m['transcription'].split())}\n" for m in meta), encoding="utf-8")
        else:
            with zipfile.ZipFile(p, "w") as z:
                for n, (r, m) in enumerate(zip(rows, meta)):
                    progress((done + 0.8 * n / len(rows)) / len(formats), f"{fmt}: clip {n + 1} of {len(rows)}")
                    z.write(ROOT / r["path"], m["file_name"])
                if fmt == "WAV + manifest":
                    write_csv(out / "manifest.csv")
                    z.write(out / "manifest.csv", "manifest.csv")
                    z.writestr("manifest.json", json.dumps(meta, ensure_ascii=False, indent=2))
                else:
                    import pyarrow as pa, pyarrow.parquet as pq
                    hf = out / "huggingface"; (hf / "data").mkdir(parents=True, exist_ok=True)
                    features = {"audio": {"_type": "Audio", "sampling_rate": 16000},
                                "transcription": {"_type": "Value", "dtype": "string"}}
                    schema = pa.schema([("audio", pa.struct([("bytes", pa.binary()), ("path", pa.string())])),
                                        ("transcription", pa.string())],
                                       metadata={"huggingface": json.dumps({"info": {"features": features}})})
                    n = (len(rows) + 499) // 500
                    for k in range(n):
                        part = [{"audio": {"bytes": (ROOT / r["path"]).read_bytes(), "path": f"{r['id']}.wav"},
                                 "transcription": m["transcription"]}
                                for r, m in zip(rows[k*500:(k+1)*500], meta[k*500:(k+1)*500])]
                        pq.write_table(pa.Table.from_pylist(part, schema=schema), hf / "data" / f"train-{k:05d}-of-{n:05d}.parquet")
                    (hf / "README.md").write_text("---\nconfigs:\n- config_name: default\n  data_files:\n  - split: train\n    path: data/train-*\n---\n"
                                                  f"# ASR dataset\n\n{len(rows)} clips, 16 kHz mono.\n", encoding="utf-8")
                    for f in hf.rglob("*"):
                        if f.is_file(): z.write(f, f.relative_to(hf))
        files.append(p)
    (out / "DONE").touch()
    return f"{len(files)} files ready"
