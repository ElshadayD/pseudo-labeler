import os, tempfile, time
os.environ["ASR_WORKSPACE"] = tempfile.mkdtemp()
import numpy as np, soundfile as sf
import audio, export
from store import ROOT, q, app_q, use_project, ensure_project_dir, APP_ROOT

pid = "testproj"
directory = ensure_project_dir(APP_ROOT / "data" / pid)
app_q("INSERT INTO projects(id,user_id,name,dir,created,updated) VALUES(?,?,?,?,?,?)",
      pid, 1, "test", str(directory), time.time(), time.time())

with use_project(directory):
    t = np.arange(16000 * 4) / 16000
    x = np.concatenate([np.r_[0.3 * np.sin(2*np.pi*220*t), np.zeros(8000)] for _ in range(6)])
    sf.write(ROOT / "videos/v.wav", x, 16000)
    q("INSERT INTO videos(id,title,url,path) VALUES('v','t','u','videos/v.wav')")
    v = lambda: q("SELECT * FROM videos")[0]
    audio.extract(v())
    audio.segment(v(), max_s=10, min_s=2, use_silence=True, thresh_db=-40, min_sil=0.3)
    s = q("SELECT * FROM segments ORDER BY id")
    assert sum(sf.info(ROOT / r["path"]).frames for r in s) == len(x), "audio lost"
    assert all(2 <= r["dur"] <= 10 for r in s)
    assert audio.segment(v()) == "already segmented"
    q("UPDATE segments SET text='selam'")
    good, bad = export.validate()
    files = export.export(good, ["CSV", "JSON", "JSONL", "TXT", "WAV + manifest", "Hugging Face"])
    assert files.startswith('6') and not bad
    from datasets import load_dataset, Audio
    d = load_dataset("parquet", data_files=str(next(ROOT.glob('exports/*')) / 'huggingface/data/*.parquet'), split="train")
    assert len(d) == len(s) and isinstance(d.features["audio"], Audio)
    print("PASS", len(s), "segments")

import jobs
jobs.add("extract", "v", "t", project=pid); jobs.add("extract", "v", "t", project=pid)
app_q("UPDATE jobs SET status='running'")   # as if the app was killed mid-job
jobs.recover(); assert jobs.step(("extract",))
assert [j["status"] for j in app_q("SELECT * FROM jobs")] == ["done"]
print("PASS resume")