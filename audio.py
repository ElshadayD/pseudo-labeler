"""Audio extraction (ffmpeg) and lossless, pause-aware segmentation."""
import subprocess
import numpy as np, soundfile as sf
from store import ROOT, q, exists, replace_segments

SR = 16000

def extract(v, progress=lambda *a: None):
    if exists(v["audio"]):
        return "already extracted"
    if not exists(v["path"]):
        raise FileNotFoundError("Video file is missing; download it again.")
    out = ROOT / "audio" / f"{v['id']}.wav"
    tmp = out.with_suffix(".part.wav")
    total = v["duration"]
    if not total:
        total = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                      str(ROOT / v["path"])], capture_output=True, text=True).stdout or 0)
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-progress", "pipe:1", "-i", str(ROOT / v["path"]), "-vn", "-ac", "1",
                          "-ar", str(SR), "-c:a", "pcm_s16le", str(tmp)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    messages = []
    def guarded(*a):
        try:
            progress(*a)
        except BaseException:  # stopped or paused: end ffmpeg too
            p.kill(); p.wait(); tmp.unlink(missing_ok=True)
            raise
    for line in p.stdout:
        key, _, val = line.strip().partition("=")
        if key == "out_time_us" and val.isdigit() and total:
            guarded(min(int(val) / 1e6 / total, 0.99), "Extracting audio")
        elif not val:
            messages.append(line)
    if p.wait():
        tmp.unlink(missing_ok=True)
        raise RuntimeError("".join(messages)[-500:] or "ffmpeg failed")
    tmp.replace(out)
    q("UPDATE videos SET audio=? WHERE id=?", str(out.relative_to(ROOT)), v["id"])
    return "extracted"

def cut_points(x, max_s, min_s, use_silence, thresh_db, min_sil):
    """Contiguous boundaries covering every sample. Requires max_s >= 2*min_s."""
    hop = SR // 50
    frames = x[: len(x) // hop * hop].reshape(-1, hop)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1)) + 1e-10)
    cuts, n = [0], len(x)
    while n - cuts[-1] > max_s * SR:
        lo = int(cuts[-1] + min_s * SR)
        hi = int(min(cuts[-1] + max_s * SR, n - min_s * SR))
        cut = hi
        a, b = -(-lo // hop), hi // hop
        if use_silence and b > a:
            need, run, best = max(1, int(min_sil * 50)), 0, None
            for i in range(a, b):
                run = run + 1 if db[i] < thresh_db else 0
                if run >= need:
                    best = i - run // 2
            cut = (best if best is not None else a + int(np.argmin(db[a:b]))) * hop
        cuts.append(cut)
    return cuts + [n]

def loudness_db(path):
    x, sr = sf.read(path, dtype="float32")
    if x.ndim > 1:
        x = x.mean(axis=1)
    if not len(x):
        return -100.0
    return float(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-10))

def segment(v, replace=False, progress=lambda *a: None, **opts):
    old = q("SELECT path FROM segments WHERE vid=?", v["id"])
    live = [s for s in old if not s.get("deleted") and exists(s["path"])]
    if live and not replace:
        return "already segmented"
    if not exists(v["audio"]):
        raise FileNotFoundError("Extracted audio is missing; extract it again.")
    x, sr = sf.read(ROOT / v["audio"], dtype="float32")
    if sr != SR or x.ndim != 1 or not len(x):
        raise ValueError("Expected non-empty 16 kHz mono audio.")
    progress(0, "Finding pauses")
    c = cut_points(x, **opts)
    rows = []
    for k, (a, b) in enumerate(zip(c, c[1:])):
        sid = f"{v['id']}_{k:05d}"
        rel = f"segments/{sid}.wav"
        sf.write(ROOT / rel, x[a:b], SR, subtype="PCM_16")
        rows.append((sid, v["id"], rel, a / SR, (b - a) / SR))
        progress((k + 1) / (len(c) - 1), f"Writing segment {k + 1} of {len(c) - 1}")
    # one transaction: an interrupted run leaves no half-finished segment list
    replace_segments(v["id"], rows)
    for s in old:
        if s["path"] not in {r[2] for r in rows}:
            (ROOT / s["path"]).unlink(missing_ok=True)
    return f"{len(rows)} segments"
