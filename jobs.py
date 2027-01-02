"""Persistent central job queue: survives page changes and restarts.
Jobs carry a project_id; workers activate that project's data directory."""
import ctypes, gc, json, sys, threading, time, zipfile
from contextlib import nullcontext
import asr, audio, export, youtube
from store import ROOT, q, app_q, log, use_project, APP_ROOT

paused = threading.Event()
model = {}
model_lock = threading.Lock()


class Paused(BaseException):
    pass


class Stopped(BaseException):
    pass


cancelled = set()


def _project_dir(pid):
    rows = app_q("SELECT dir FROM projects WHERE id=?", pid)
    return rows[0]["dir"] if rows else None


def stop(*ids):
    """Cancel jobs for good; a job of the same kind still queued is cancelled too."""
    for i in ids:
        for j in app_q("SELECT id FROM jobs WHERE kind=(SELECT kind FROM jobs WHERE id=?) AND status IN ('queued','running')", i):
            cancelled.add(j["id"])
            app_q("UPDATE jobs SET status='stopped' WHERE id=?", j["id"])


def stop_file(vid, project):
    """Cancel only this file's processing tasks within a project, so it can be deleted."""
    for j in app_q("""SELECT id FROM jobs WHERE project_id=? AND status IN ('queued','running')
                      AND kind IN ('extract','segment','transcribe')
                      AND (target=? OR substr(target,1,?)=?)""", project, vid, len(vid) + 1, vid + "_"):
        cancelled.add(j["id"])
        app_q("UPDATE jobs SET status='stopped' WHERE id=?", j["id"])


def stop_project(project):
    for j in app_q("SELECT id FROM jobs WHERE project_id=? AND status IN ('queued','running')", project):
        cancelled.add(j["id"])
        app_q("UPDATE jobs SET status='stopped' WHERE id=?", j["id"])


def release():
    with model_lock:  # waits for the worker to let go of the model
        model.clear()
        gc.collect()
        torch = sys.modules.get("torch")
        if torch and torch.cuda.is_available():
            torch.cuda.empty_cache()
        try:
            ctypes.CDLL("libc.so.6").malloc_trim(0)  # Linux: hand RAM back to the system
        except (OSError, AttributeError):
            pass


def free_memory():
    for j in app_q("SELECT id FROM jobs WHERE kind IN ('load','transcribe') AND status IN ('queued','running')"):
        stop(j["id"])
    threading.Thread(target=release, daemon=True).start()


def add(kind, target, label, project=None, **args):
    if app_q("SELECT 1 FROM jobs WHERE kind=? AND target=? AND project_id IS ? AND status IN ('queued','running')", kind, target, project):
        return
    app_q("INSERT INTO jobs(project_id,kind,target,label,args) VALUES(?,?,?,?,?)", project, kind, target, label, json.dumps(args))


def update(ids, **kv):
    for i in ids:
        app_q(f"UPDATE jobs SET {','.join(k + '=?' for k in kv)} WHERE id=?", *kv.values(), i)


def ensure_model(model_id, progress):
    with model_lock:
        if model.get("id") != model_id:
            model.clear()
            model.update(bundle=asr.load(model_id, progress), id=model_id)


def execute(job):
    args, ids = json.loads(job["args"]), [job["id"]]
    pid = job["project_id"]

    def progress(f, note=""):
        if cancelled.intersection(ids):
            raise Stopped
        if paused.is_set() and job["kind"] != "load":
            raise Paused
        update(ids, pct=f, note=note)

    k, t = job["kind"], job["target"]
    update(ids, status="running", started=time.time())
    directory = _project_dir(pid) if pid else None
    ctx = use_project(directory) if directory else nullcontext()
    try:
        with ctx:
            video = (q("SELECT * FROM videos WHERE id=?", t) or [None])[0] if pid else None
            if k == "fetch": note = youtube.fetch_channel(t, progress)
            elif k == "download": note = youtube.download(video, progress)
            elif k == "extract": note = audio.extract(video, progress)
            elif k == "segment": note = audio.segment(video, progress=progress, **args)
            elif k == "export":
                note = export.export(export.validate()[0], args["formats"], progress)
            elif k == "zip":
                with zipfile.ZipFile(ROOT / "exports" / "selected_audio.zip", "w") as z:
                    for n, v in enumerate(args["ids"]):
                        z.write(ROOT / "audio" / f"{v}.wav", f"{v}.wav"); progress((n + 1) / len(args["ids"]))
                note = "ZIP ready"
            elif k == "load":
                ensure_model(t, progress)
                note = "model ready"
            elif k == "transcribe":
                batch = app_q("SELECT * FROM jobs WHERE project_id=? AND kind='transcribe' AND status IN ('queued','running') AND args=? ORDER BY id LIMIT ?", pid, job["args"], args["batch"])
                ids[:] = [b["id"] for b in batch]
                update(ids, status="running", started=time.time())
                ensure_model(args["model"], progress)
                rows = [r for b in batch for r in q("SELECT * FROM segments WHERE id=? AND deleted=0", b["target"])
                        if args["over"] or not r["text"]]
                progress(0, f"Transcribing {len(rows)} clips on {model['bundle'][2].upper()}")
                failed = asr.transcribe(model["bundle"], rows, args["batch"], progress,
                                        language=args.get("language"), task=args.get("task", "transcribe")) if rows else 0
                if failed: raise RuntimeError(f"{failed} clips failed; see the Transcribe page")
                note = "transcribed"
        update(ids, status="done", pct=1, note=str(note), finished=time.time())
    except Stopped:
        update(ids, status="stopped", note="Stopped")
    except Paused:
        update(ids, status="queued", note="Paused")
    except Exception as ex:
        log.exception("job %s %s", k, t)
        update(ids, status="failed", note=str(ex)[:500], finished=time.time())


def step(kinds):
    marks = ",".join("?" * len(kinds))
    job = app_q(f"SELECT * FROM jobs WHERE status='queued' AND kind IN ({marks}) ORDER BY id LIMIT 1", *kinds)
    if job: execute(job[0])
    return bool(job)


def recover():
    app_q("UPDATE jobs SET status='queued',note='Resuming' WHERE status='running'")


def start(preload=False):
    recover()
    if preload:
        add("load", asr.MODEL, "speech model")
    def loop(kinds):
        while True:
            try:
                if paused.is_set() or not step(kinds): time.sleep(1)
            except Exception:
                log.exception("worker"); time.sleep(5)
    for kinds in (("load",), ("fetch",), ("download",), ("extract",), ("segment",), ("transcribe",), ("export", "zip")):
        threading.Thread(target=loop, args=(kinds,), daemon=True).start()
    return True