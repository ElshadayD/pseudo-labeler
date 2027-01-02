"""FastAPI backend: multi-user auth, isolated projects, REST API + live progress.

Wraps the existing pipeline (youtube, audio, asr, export) and the central job
queue (jobs). Each project has its own data directory; the active project is
selected per request via the X-Project-Id header (fetch) or a query/path param
(browser-native resources like audio and downloads). Auth uses a session cookie.
"""
import asyncio, json, re, shutil, threading, time, uuid
from collections import OrderedDict
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

import asr, audio, auth, export, jobs
from store import APP_ROOT, ROOT, q, app_q, exists, log, use_project, ensure_project_dir, _ctx

DIST = Path(__file__).resolve().parent / "frontend" / "dist"
FORMATS = ["CSV", "JSON", "JSONL", "TXT", "WAV + manifest", "Hugging Face"]
MODELS_DIR = APP_ROOT / "models"
REGISTRY = APP_ROOT / "models.json"
HEALTH = {
    "ffmpeg": bool(shutil.which("ffmpeg")),
    "ffprobe": bool(shutil.which("ffprobe")),
}
_device_cache = "cpu"


def _detect_device():
    global _device_cache
    try:
        import torch
        _device_cache = "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        _device_cache = "cpu"


@asynccontextmanager
async def lifespan(app):
    jobs.start()
    threading.Thread(target=_detect_device, daemon=True).start()
    yield


app = FastAPI(title="ASR Dataset Studio", lifespan=lifespan)


@app.middleware("http")
async def context_middleware(request: Request, call_next):
    user = auth.user_for_token(request.cookies.get("session"))
    request.state.user = user
    pid = request.headers.get("x-project-id")
    if user and pid:
        rows = app_q("SELECT dir FROM projects WHERE id=? AND user_id=?", pid, user["id"])
        if rows:
            token = _ctx.set(Path(rows[0]["dir"]))
            try:
                return await call_next(request)
            finally:
                _ctx.reset(token)
    return await call_next(request)


def require_user(request: Request):
    if not request.state.user:
        raise HTTPException(401, "Please sign in.")
    return request.state.user


def require_project(request: Request):
    user = require_user(request)
    pid = request.headers.get("x-project-id")
    rows = app_q("SELECT * FROM projects WHERE id=? AND user_id=?", pid, user["id"])
    if not rows:
        raise HTTPException(400, "Select a project first.")
    return rows[0]


def _project_for_browser(request: Request, pid: str):
    """Validate a project referenced by query/path (audio, downloads, SSE)."""
    user = auth.user_for_token(request.cookies.get("session"))
    if not user:
        raise HTTPException(401, "Please sign in.")
    rows = app_q("SELECT * FROM projects WHERE id=? AND user_id=?", pid, user["id"])
    if not rows:
        raise HTTPException(404, "Project not found.")
    return rows[0]


# ---------- request bodies ----------
class AuthBody(BaseModel):
    username: str
    password: str

class NameBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)

class UrlBody(BaseModel):
    url: str = Field(min_length=1, max_length=2000)

class IdsBody(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=100000)

class SegmentBody(IdsBody):
    max_s: float = Field(20, ge=5, le=30)
    min_s: float = Field(2, ge=0.5, le=15)
    use_silence: bool = True
    thresh_db: float = Field(-40, ge=-70, le=-15)
    min_sil: float = Field(0.3, ge=0.1, le=1.5)
    replace: bool = False

class TranscribeBody(IdsBody):
    model: str | None = None
    batch: int = Field(1, ge=1, le=16)
    overwrite: bool = False
    language: str | None = Field(None, max_length=12)
    task: str = Field("transcribe", pattern="^(transcribe|translate)$")

class RetranscribeBody(BaseModel):
    id: str
    model: str | None = None
    language: str | None = Field(None, max_length=12)
    task: str = Field("transcribe", pattern="^(transcribe|translate)$")

class TextBody(BaseModel):
    text: str = Field(max_length=100000)

class DeleteFilesBody(IdsBody):
    what: list[str] = Field(min_length=1)

class SilenceBody(IdsBody):
    thresh_db: float = Field(-40, ge=-80, le=-20)

class ExportBody(BaseModel):
    formats: list[str] = Field(min_length=1)

class PauseBody(BaseModel):
    paused: bool

class StopBody(BaseModel):
    ids: list[int] = Field(min_length=1)

class LoadBody(BaseModel):
    model: str | None = None

class HubBody(BaseModel):
    ref: str = Field(min_length=3, max_length=500)
    label: str | None = Field(None, max_length=120)

class DeleteModelBody(BaseModel):
    id: str


# ---------- auth ----------
def _validate_auth(body: AuthBody) -> str:
    username = body.username.strip()
    if len(username) < 3:
        raise HTTPException(422, "Please pick a username with at least 3 characters.")
    if len(username) > 32:
        raise HTTPException(422, "Please keep the username under 32 characters.")
    if any(ord(c) < 32 or ord(c) == 127 for c in username):
        raise HTTPException(422, "Please remove any line breaks from the username.")
    if len(body.password) < 8:
        raise HTTPException(422, "Please choose a password with at least 8 characters.")
    if len(body.password) > 128:
        raise HTTPException(422, "Please keep the password under 128 characters.")
    return username


def _set_session(response: Response, user):
    token = auth.new_session(user["id"])
    response.set_cookie("session", token, httponly=True, samesite="lax",
                        max_age=auth.SESSION_DAYS * 86400, path="/")
    return {"id": user["id"], "username": user["username"]}


@app.post("/api/auth/signup")
def signup(body: AuthBody, response: Response):
    username = _validate_auth(body)
    if auth.get_user_by_name(username):
        raise HTTPException(409, "That username is already taken. Please try a different one.")
    user = auth.create_user(username, body.password)
    return _set_session(response, user)


@app.post("/api/auth/login")
def login(body: AuthBody, response: Response):
    username = _validate_auth(body)
    user = auth.verify_user(username, body.password)
    if not user:
        raise HTTPException(401, "That username and password don't match. Please try again.")
    return _set_session(response, user)


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    auth.delete_session(request.cookies.get("session"))
    response.delete_cookie("session", path="/")
    return {"ok": True}


@app.get("/api/auth/me")
def me(request: Request):
    u = require_user(request)
    return {"id": u["id"], "username": u["username"]}


# ---------- projects ----------
def _project_stats(directory):
    with use_project(directory):
        videos = q("SELECT id, duration, path, audio FROM videos")
        downloaded = [v for v in videos if exists(v["path"])]
        seg = q("""SELECT COUNT(*) n,
                   SUM(CASE WHEN deleted=0 THEN 1 ELSE 0 END) live,
                   SUM(CASE WHEN deleted=0 AND TRIM(COALESCE(text,''))<>'' THEN 1 ELSE 0 END) transcribed,
                   SUM(deleted) deleted FROM segments""")[0]
        return {
            "videos": len(videos), "downloaded": len(downloaded),
            "hours": round(sum(v["duration"] or 0 for v in downloaded) / 3600, 2),
            "audio": sum(exists(v["audio"]) for v in videos),
            "segments": seg["live"] or 0, "transcribed": seg["transcribed"] or 0,
            "deleted": seg["deleted"] or 0,
            "exports": len(list(Path(directory).glob("exports/*/DONE"))),
        }


def _project_row(row):
    return {"id": row["id"], "name": row["name"], "created": row["created"], "updated": row["updated"],
            "stats": _project_stats(row["dir"]),
            "active": app_q("SELECT COUNT(*) n FROM jobs WHERE project_id=? AND status IN ('queued','running')", row["id"])[0]["n"]}


@app.get("/api/projects")
def list_projects(request: Request):
    u = require_user(request)
    rows = app_q("SELECT * FROM projects WHERE user_id=? ORDER BY created", u["id"])
    return [_project_row(r) for r in rows]


@app.post("/api/projects")
def create_project(body: NameBody, request: Request):
    u = require_user(request)
    pid = uuid.uuid4().hex[:12]
    directory = ensure_project_dir(APP_ROOT / "data" / pid)
    now = time.time()
    app_q("INSERT INTO projects(id,user_id,name,dir,created,updated) VALUES(?,?,?,?,?,?)",
          pid, u["id"], body.name.strip(), str(directory), now, now)
    return _project_row(app_q("SELECT * FROM projects WHERE id=?", pid)[0])


@app.patch("/api/projects/{pid}")
def rename_project(pid: str, body: NameBody, request: Request):
    u = require_user(request)
    if not app_q("SELECT 1 FROM projects WHERE id=? AND user_id=?", pid, u["id"]):
        raise HTTPException(404, "Project not found.")
    app_q("UPDATE projects SET name=?, updated=? WHERE id=?", body.name.strip(), time.time(), pid)
    return _project_row(app_q("SELECT * FROM projects WHERE id=?", pid)[0])


@app.post("/api/projects/{pid}/duplicate")
def duplicate_project(pid: str, request: Request):
    u = require_user(request)
    rows = app_q("SELECT * FROM projects WHERE id=? AND user_id=?", pid, u["id"])
    if not rows:
        raise HTTPException(404, "Project not found.")
    src = rows[0]
    new_id = uuid.uuid4().hex[:12]
    new_dir = APP_ROOT / "data" / new_id
    shutil.copytree(src["dir"], new_dir)
    ensure_project_dir(new_dir)
    now = time.time()
    app_q("INSERT INTO projects(id,user_id,name,dir,created,updated) VALUES(?,?,?,?,?,?)",
          new_id, u["id"], f"{src['name']} (copy)", str(new_dir), now, now)
    return _project_row(app_q("SELECT * FROM projects WHERE id=?", new_id)[0])


@app.post("/api/projects/{pid}/reset")
def reset_project(pid: str, request: Request):
    u = require_user(request)
    rows = app_q("SELECT * FROM projects WHERE id=? AND user_id=?", pid, u["id"])
    if not rows:
        raise HTTPException(404, "Project not found.")
    jobs.stop_project(pid)
    app_q("DELETE FROM jobs WHERE project_id=?", pid)
    directory = Path(rows[0]["dir"])
    with use_project(directory):
        q("DELETE FROM segments")
        q("DELETE FROM videos")
    for sub in ("videos", "audio", "segments", "exports"):
        for p in (directory / sub).iterdir():
            if p.is_file(): p.unlink()
            elif p.is_dir(): shutil.rmtree(p, ignore_errors=True)
    app_q("UPDATE projects SET updated=? WHERE id=?", time.time(), pid)
    return _project_row(app_q("SELECT * FROM projects WHERE id=?", pid)[0])


@app.delete("/api/projects/{pid}")
def delete_project(pid: str, request: Request):
    u = require_user(request)
    rows = app_q("SELECT * FROM projects WHERE id=? AND user_id=?", pid, u["id"])
    if not rows:
        raise HTTPException(404, "Project not found.")
    jobs.stop_project(pid)
    app_q("DELETE FROM jobs WHERE project_id=?", pid)
    shutil.rmtree(rows[0]["dir"], ignore_errors=True)
    app_q("DELETE FROM projects WHERE id=?", pid)
    return {"ok": True}


# ---------- state / live stream ----------
def _stats():
    videos = q("SELECT id, duration, path, audio FROM videos")
    downloaded = [v for v in videos if exists(v["path"])]
    seg = q("""SELECT COUNT(*) n,
               SUM(CASE WHEN deleted=0 THEN 1 ELSE 0 END) live,
               SUM(CASE WHEN deleted=0 AND TRIM(COALESCE(text,''))<>'' THEN 1 ELSE 0 END) transcribed,
               SUM(deleted) deleted FROM segments""")[0]
    return {
        "videos": len(videos), "downloaded": len(downloaded),
        "hours": round(sum(v["duration"] or 0 for v in downloaded) / 3600, 2),
        "audio": sum(exists(v["audio"]) for v in videos),
        "segments": seg["live"] or 0, "transcribed": seg["transcribed"] or 0,
        "deleted": seg["deleted"] or 0, "exports": len(list(ROOT.glob("exports/*/DONE"))),
    }


def _snapshot(pid):
    rows = app_q("SELECT dir FROM projects WHERE id=?", pid)
    if not rows:
        return None
    with use_project(rows[0]["dir"]):
        stats = _stats()
    bundle = jobs.model.get("bundle")
    return {
        "jobs": {
            "active": app_q("SELECT * FROM jobs WHERE (project_id=? OR (project_id IS NULL AND kind='load')) AND status IN ('queued','running') ORDER BY status='queued', id", pid),
            "recent": app_q("SELECT * FROM jobs WHERE (project_id=? OR (project_id IS NULL AND kind='load')) AND status IN ('done','failed','stopped') ORDER BY finished DESC LIMIT 8", pid),
        },
        "paused": jobs.paused.is_set(),
        "stats": stats,
        "model": {"loaded": jobs.model.get("id"), "device": bundle[2] if bundle else None, "default": asr.MODEL},
        "health": {**HEALTH, "device": _device_cache},
        "time": time.time(),
    }


@app.get("/api/state")
def state(request: Request):
    proj = require_project(request)
    return _snapshot(proj["id"])


@app.get("/api/events")
async def events(request: Request, project: str):
    _project_for_browser(request, project)
    async def gen():
        last, beat = None, time.time()
        while True:
            snap = await run_in_threadpool(_snapshot, project)
            if snap is None:
                break
            payload = json.dumps(snap, default=str)
            if payload != last:
                last, beat = payload, time.time()
                yield f"data: {payload}\n\n"
            elif time.time() - beat > 15:
                beat = time.time()
                yield ": keep-alive\n\n"
            await asyncio.sleep(1)
    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ---------- pipeline (project-scoped) ----------
@app.get("/api/videos")
def list_videos(request: Request):
    require_project(request)
    rows = q("SELECT * FROM videos ORDER BY rowid")
    counts = {r["vid"]: r for r in q("""SELECT vid, COUNT(*) n,
              SUM(CASE WHEN TRIM(COALESCE(text,''))<>'' THEN 1 ELSE 0 END) t
              FROM segments WHERE deleted=0 GROUP BY vid""")}
    for v in rows:
        v["has_video"] = exists(v["path"]); v["has_audio"] = exists(v["audio"])
        c = counts.get(v["id"]); v["segments"] = c["n"] if c else 0; v["transcribed"] = c["t"] if c else 0
    return rows


@app.post("/api/fetch")
def fetch(body: UrlBody, request: Request):
    proj = require_project(request)
    url = body.url.strip()
    jobs.add("fetch", url, url, project=proj["id"])
    return {"queued": 1}


@app.post("/api/download")
def download(body: IdsBody, request: Request):
    proj = require_project(request)
    rows = {v["id"]: v for v in q("SELECT * FROM videos")}
    queued = skipped = 0
    for i in body.ids:
        v = rows.get(i)
        if not v: continue
        if exists(v["path"]): skipped += 1; continue
        jobs.add("download", v["id"], v["title"] or v["id"], project=proj["id"])
        queued += 1
    return {"queued": queued, "skipped": skipped}


@app.post("/api/extract")
def extract(body: IdsBody, request: Request):
    proj = require_project(request)
    rows = {v["id"]: v for v in q("SELECT * FROM videos")}
    queued = skipped = 0
    for i in body.ids:
        v = rows.get(i)
        if not v: continue
        if exists(v["audio"]) or not exists(v["path"]): skipped += 1; continue
        jobs.add("extract", v["id"], v["title"] or v["id"], project=proj["id"])
        queued += 1
    return {"queued": queued, "skipped": skipped}


@app.post("/api/segment")
def segment(body: SegmentBody, request: Request):
    proj = require_project(request)
    if body.min_s * 2 > body.max_s:
        raise HTTPException(422, "Minimum clip length must be at most half the maximum.")
    rows = {v["id"]: v for v in q("SELECT * FROM videos")}
    queued = 0
    for i in body.ids:
        v = rows.get(i)
        if not v or not exists(v["audio"]): continue
        jobs.add("segment", v["id"], v["title"] or v["id"], project=proj["id"], replace=body.replace,
                 max_s=body.max_s, min_s=body.min_s, use_silence=body.use_silence,
                 thresh_db=body.thresh_db, min_sil=body.min_sil)
        queued += 1
    return {"queued": queued}


@app.post("/api/transcribe")
def transcribe(body: TranscribeBody, request: Request):
    proj = require_project(request)
    model = (body.model or asr.MODEL).strip()
    rows = {r["id"]: r for r in q("SELECT * FROM segments WHERE deleted=0")}
    queued = skipped = 0
    for i in body.ids:
        r = rows.get(i)
        if not r: continue
        if r["text"] and not body.overwrite: skipped += 1; continue
        jobs.add("transcribe", r["id"], r["id"], project=proj["id"], model=model, batch=body.batch,
                 over=body.overwrite, language=body.language or None, task=body.task)
        queued += 1
    return {"queued": queued, "skipped": skipped}


@app.post("/api/retranscribe")
def retranscribe(body: RetranscribeBody, request: Request):
    proj = require_project(request)
    if not q("SELECT * FROM segments WHERE id=? AND deleted=0", body.id):
        raise HTTPException(404, "Segment not found.")
    jobs.add("transcribe", body.id, body.id, project=proj["id"], model=(body.model or asr.MODEL).strip(),
             batch=1, over=True, language=body.language or None, task=body.task)
    return {"queued": 1}


@app.get("/api/segments")
def list_segments(request: Request, vid: str | None = None, deleted: int = 0):
    require_project(request)
    sql = "SELECT s.*, v.title vtitle FROM segments s JOIN videos v ON v.id=s.vid WHERE s.deleted=?"
    args = [deleted]
    if vid: sql += " AND s.vid=?"; args.append(vid)
    return q(sql + " ORDER BY s.id", *args)


@app.patch("/api/segments/{sid}")
def save_text(sid: str, body: TextBody, request: Request):
    require_project(request)
    if not q("SELECT 1 FROM segments WHERE id=?", sid):
        raise HTTPException(404, "Segment not found.")
    q("UPDATE segments SET text=?, error=NULL WHERE id=?", body.text, sid)
    return {"saved": True}


@app.post("/api/segments/delete")
def delete_segments(body: IdsBody, request: Request):
    require_project(request)
    for i in body.ids:
        q("UPDATE segments SET deleted=1 WHERE id=?", i)
    return {"deleted": len(body.ids)}


@app.post("/api/segments/restore")
def restore_segments(request: Request):
    require_project(request)
    n = q("SELECT COUNT(*) n FROM segments WHERE deleted=1")[0]["n"]
    q("UPDATE segments SET deleted=0")
    return {"restored": n}


@app.post("/api/segments/scan-silence")
def scan_silence(body: SilenceBody, request: Request):
    require_project(request)
    rows = {r["id"]: r for r in q("SELECT * FROM segments WHERE deleted=0")}
    silent, missing = [], 0
    for i in body.ids:
        r = rows.get(i)
        if not r: continue
        p = ROOT / r["path"]
        if not p.is_file(): missing += 1; continue
        if audio.loudness_db(p) <= body.thresh_db: silent.append(i)
    return {"silent": silent, "missing": missing, "scanned": len(body.ids) - missing}


@app.post("/api/delete-files")
def delete_files(body: DeleteFilesBody, request: Request):
    proj = require_project(request)
    what = set(body.what)
    if not what <= {"video", "audio", "segments"}:
        raise HTTPException(422, "Unknown delete target.")
    if "audio" in what: what.add("video")
    rows = {v["id"]: v for v in q("SELECT * FROM videos")}
    for i in body.ids:
        v = rows.get(i)
        if not v: continue
        jobs.stop_file(v["id"], proj["id"])
        if "video" in what and v["path"]:
            (ROOT / v["path"]).unlink(missing_ok=True)
            q("UPDATE videos SET path=NULL WHERE id=?", v["id"])
        if "audio" in what and v["audio"]:
            (ROOT / v["audio"]).unlink(missing_ok=True)
            q("UPDATE videos SET audio=NULL WHERE id=?", v["id"])
        if "segments" in what:
            for g in q("SELECT path FROM segments WHERE vid=?", v["id"]):
                (ROOT / g["path"]).unlink(missing_ok=True)
            q("DELETE FROM segments WHERE vid=?", v["id"])
    return {"ok": True}


@app.post("/api/zip")
def zip_audio(body: IdsBody, request: Request):
    proj = require_project(request)
    ready = [i for i in body.ids if exists(f"audio/{i}.wav")]
    if not ready:
        raise HTTPException(422, "None of the selected videos have extracted audio.")
    jobs.add("zip", "audio", "selected audio", project=proj["id"], ids=ready)
    return {"queued": 1}


@app.get("/api/validate")
def validate(request: Request):
    require_project(request)
    good, bad = export.validate()
    return {"good": good, "bad": bad}


@app.post("/api/export")
def build_export(body: ExportBody, request: Request):
    proj = require_project(request)
    if not set(body.formats) <= set(FORMATS):
        raise HTTPException(422, "Unknown export format.")
    jobs.add("export", "dataset", "dataset export", project=proj["id"], formats=body.formats)
    return {"queued": 1}


@app.get("/api/exports")
def list_exports(request: Request):
    require_project(request)
    runs = []
    for done in sorted(ROOT.glob("exports/*/DONE"), reverse=True):
        folder = done.parent
        files = [{"name": p.name, "size": p.stat().st_size} for p in sorted(folder.iterdir())
                 if p.suffix in (".csv", ".json", ".jsonl", ".txt", ".zip") and p.name != "manifest.csv"]
        runs.append({"run": folder.name, "created": done.stat().st_mtime, "files": files})
    zip_p = ROOT / "exports" / "selected_audio.zip"
    zip_busy = bool(app_q("SELECT 1 FROM jobs WHERE project_id=? AND kind='zip' AND status IN ('queued','running')",
                          request.headers.get("x-project-id")))
    return {"runs": runs, "formats": FORMATS,
            "audio_zip": {"size": zip_p.stat().st_size} if zip_p.exists() and not zip_busy else None}


@app.get("/api/exports/{run}/{name}")
def download_export(run: str, name: str, request: Request, project: str):
    proj = _project_for_browser(request, project)
    folder = (Path(proj["dir"]) / "exports" / run).resolve()
    p = (folder / name).resolve()
    if not str(p).startswith(str(folder)) or not p.is_file():
        raise HTTPException(404, "File not found.")
    return FileResponse(p, filename=name)


@app.get("/api/audio-zip")
def download_audio_zip(request: Request, project: str):
    proj = _project_for_browser(request, project)
    p = Path(proj["dir"]) / "exports" / "selected_audio.zip"
    if not p.is_file():
        raise HTTPException(404, "No audio ZIP prepared yet.")
    return FileResponse(p, filename="selected_audio.zip")


@app.get("/media/{pid}/{path:path}")
def media(pid: str, path: str, request: Request):
    proj = _project_for_browser(request, pid)
    base = Path(proj["dir"]).resolve()
    p = (base / path).resolve()
    if not str(p).startswith(str(base)) or not p.is_file():
        raise HTTPException(404, "File not found.")
    return FileResponse(p)


# ---------- machine-level controls ----------
@app.post("/api/pause")
def pause(body: PauseBody, request: Request):
    require_user(request)
    jobs.paused.set() if body.paused else jobs.paused.clear()
    return {"paused": body.paused}


def _owned_job_ids(request: Request, ids):
    u = require_user(request)
    owned = {r["id"] for r in app_q("SELECT id FROM projects WHERE user_id=?", u["id"])}
    out = []
    for j in app_q("SELECT id, project_id FROM jobs WHERE id IN (%s)" % ",".join("?" * len(ids)), *ids):
        if j["project_id"] is None or j["project_id"] in owned:
            out.append(j["id"])
    return out


@app.post("/api/jobs/stop")
def stop_jobs(body: StopBody, request: Request):
    ids = _owned_job_ids(request, body.ids)
    jobs.stop(*ids)
    return {"ok": True}


@app.post("/api/jobs/stop-all")
def stop_all(request: Request):
    proj = require_project(request)
    active = app_q("SELECT id FROM jobs WHERE project_id=? AND status IN ('queued','running')", proj["id"])
    jobs.stop(*[j["id"] for j in active])
    return {"stopped": len(active)}


@app.post("/api/jobs/retry/{job_id}")
def retry_job(job_id: int, request: Request):
    u = require_user(request)
    j = app_q("SELECT * FROM jobs WHERE id=?", job_id)
    if not j:
        raise HTTPException(404, "Job not found.")
    j = j[0]
    if j["project_id"] and not app_q("SELECT 1 FROM projects WHERE id=? AND user_id=?", j["project_id"], u["id"]):
        raise HTTPException(403, "Not your job.")
    jobs.add(j["kind"], j["target"], j["label"], project=j["project_id"], **json.loads(j["args"]))
    return {"queued": 1}


@app.post("/api/jobs/free-memory")
def free_memory(request: Request):
    require_user(request)
    jobs.free_memory()
    return {"ok": True}


@app.post("/api/model/load")
def load_model(body: LoadBody, request: Request):
    require_user(request)
    jobs.add("load", (body.model or asr.MODEL).strip(), "speech model")
    return {"queued": 1}


# ---------- models (global, shared across projects) ----------
def _hub_refs():
    try: return json.loads(REGISTRY.read_text(encoding="utf-8"))
    except Exception: return []


def _save_hub_refs(refs):
    REGISTRY.write_text(json.dumps(refs, ensure_ascii=False, indent=2), encoding="utf-8")


def _normalize_hub(ref: str) -> str:
    ref = ref.strip()
    m = re.match(r"https?://huggingface\.co/([^/?#]+/[^/?#]+)", ref)
    if m: ref = m.group(1)
    ref = ref.rstrip("/")
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", ref):
        raise HTTPException(422, "Enter a model name like openai/whisper-large-v3, or a huggingface.co model link.")
    return ref


def _models_payload():
    seen, models = set(), []
    def add(entry):
        if entry["id"] not in seen:
            seen.add(entry["id"]); models.append(entry)
    add({"id": asr.MODEL, "label": "Default model (Afar fine-tune)", "source": "default"})
    if MODELS_DIR.is_dir():
        for d in sorted(MODELS_DIR.iterdir()):
            if d.is_dir() and any((d / f).is_file() for f in ("config.json", "adapter_config.json")):
                add({"id": str(d), "label": d.name, "source": "local"})
    for ref in _hub_refs():
        add({"id": ref["id"], "label": ref.get("label") or ref["id"], "source": "hub"})
    bundle = jobs.model.get("bundle")
    return {"models": models, "default": asr.MODEL, "loaded": jobs.model.get("id"), "device": bundle[2] if bundle else None}


@app.get("/api/models")
def list_models(request: Request):
    require_user(request)
    return _models_payload()


@app.post("/api/models/hub")
def add_hub_model(body: HubBody, request: Request):
    require_user(request)
    from huggingface_hub import HfApi
    from huggingface_hub.utils import RepositoryNotFoundError
    ref = _normalize_hub(body.ref)
    try:
        HfApi().model_info(ref)
    except RepositoryNotFoundError:
        raise HTTPException(422, f"'{ref}' was not found on Hugging Face. Check the name or link.")
    except Exception:
        pass
    refs = _hub_refs()
    if not any(r["id"] == ref for r in refs):
        refs.append({"id": ref, "label": (body.label or "").strip() or ref})
        _save_hub_refs(refs)
    return {**_models_payload(), "added": ref}


@app.post("/api/models/upload")
def upload_model(request: Request, name: str = Form(...), files: list[UploadFile] = File(...), paths: list[str] = Form(...)):
    require_user(request)
    if len(files) != len(paths):
        raise HTTPException(422, "Mismatched file list.")
    safe = re.sub(r"[^\w.-]+", "-", name).strip("-.") or "model"
    dest = MODELS_DIR / safe
    n = 2
    while dest.exists():
        dest = MODELS_DIR / f"{safe}-{n}"; n += 1
    dest.mkdir(parents=True)
    try:
        for up, rel in zip(files, paths):
            rel = rel.replace("\\", "/").lstrip("/")
            target = (dest / rel).resolve()
            if not str(target).startswith(str(dest.resolve())):
                raise HTTPException(422, "Unsafe file path in upload.")
            target.parent.mkdir(parents=True, exist_ok=True)
            with open(target, "wb") as out:
                shutil.copyfileobj(up.file, out)
        if not any((dest / f).is_file() for f in ("config.json", "adapter_config.json")):
            raise HTTPException(422, "That folder does not look like a model: it needs a config.json or adapter_config.json file.")
    except Exception:
        shutil.rmtree(dest, ignore_errors=True)
        raise
    return {**_models_payload(), "added": str(dest)}


@app.post("/api/models/delete")
def delete_model(body: DeleteModelBody, request: Request):
    require_user(request)
    if body.id == asr.MODEL:
        raise HTTPException(422, "The default model cannot be removed.")
    p = Path(body.id)
    if str(p).startswith(str(MODELS_DIR)) and p.is_dir():
        if jobs.model.get("id") == body.id:
            jobs.free_memory()
        shutil.rmtree(p, ignore_errors=True)
    else:
        _save_hub_refs([r for r in _hub_refs() if r["id"] != body.id])
    return _models_payload()


# ---------- waveform peaks ----------
_peaks_cache: OrderedDict = OrderedDict()

@app.get("/api/peaks")
def peaks(request: Request, path: str, buckets: int = 240):
    require_project(request)
    p = (ROOT / path).resolve()
    if not str(p).startswith(str(ROOT.resolve())) or not p.is_file() or p.suffix != ".wav":
        raise HTTPException(404, "Audio not found.")
    buckets = max(40, min(buckets, 600))
    key = (str(p), p.stat().st_mtime_ns, buckets)
    if key in _peaks_cache:
        _peaks_cache.move_to_end(key)
        return _peaks_cache[key]
    info = sf.info(p)
    block = max(1, info.frames // buckets)
    out = np.zeros(buckets, dtype=np.float32)
    with sf.SoundFile(p) as f:
        for i in range(buckets):
            x = f.read(block, dtype="float32")
            if not len(x): break
            if x.ndim > 1: x = x.mean(axis=1)
            out[i] = float(np.abs(x).max())
    top = float(out.max()) or 1.0
    result = {"peaks": [round(float(v) / top, 4) for v in out], "duration": info.frames / info.samplerate}
    _peaks_cache[key] = result
    while len(_peaks_cache) > 64:
        _peaks_cache.popitem(last=False)
    return result


if DIST.is_dir():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="ui")