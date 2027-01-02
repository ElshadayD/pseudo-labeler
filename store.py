"""Storage layer: a central app database (users, sessions, projects, jobs) plus
isolated per-project data directories. The active project is held in a context
variable so the pipeline modules keep using `ROOT` and `q()` unchanged.
"""
import contextvars, logging, os, sqlite3
from pathlib import Path

APP_ROOT = Path(os.getenv("ASR_WORKSPACE", Path(__file__).parent / "workspace")).resolve()
(APP_ROOT / "data").mkdir(parents=True, exist_ok=True)
(APP_ROOT / "models").mkdir(parents=True, exist_ok=True)
APP_DB = APP_ROOT / "app.db"

logging.basicConfig(filename=APP_ROOT / "app.log", level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("asr")

_ctx: contextvars.ContextVar = contextvars.ContextVar("project_dir", default=None)


def _connect(path):
    con = sqlite3.connect(path, timeout=30)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    return con


def app_q(sql, *args):
    con = _connect(APP_DB)
    try:
        with con:
            return [dict(r) for r in con.execute(sql, args).fetchall()]
    finally:
        con.close()


def project_dir():
    d = _ctx.get()
    if d is None:
        raise RuntimeError("No project in context")
    return d


def q(sql, *args):
    con = _connect(project_dir() / "project.db")
    try:
        with con:
            return [dict(r) for r in con.execute(sql, args).fetchall()]
    finally:
        con.close()


class _Root:
    """Path-like proxy that resolves to the active project's directory."""
    def __truediv__(self, other): return project_dir() / other
    def __fspath__(self): return str(project_dir())
    def __str__(self): return str(project_dir())
    def __repr__(self): return f"Root({project_dir()})"
    def glob(self, pattern): return project_dir().glob(pattern)
    def resolve(self): return project_dir()


ROOT = _Root()


class use_project:
    """Context manager / decorator that activates a project directory."""
    def __init__(self, directory):
        self.directory = Path(directory)

    def __enter__(self):
        self.token = _ctx.set(self.directory)
        return self.directory

    def __exit__(self, *exc):
        _ctx.reset(self.token)
        return False


def exists(rel):
    return bool(rel) and (project_dir() / rel).is_file()


PROJECT_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS videos(id TEXT PRIMARY KEY,title,url,duration,thumb,path,audio,error)",
    "CREATE TABLE IF NOT EXISTS segments(id TEXT PRIMARY KEY,vid,path,start REAL,dur REAL,text TEXT DEFAULT '',deleted INT DEFAULT 0,error)",
]


def ensure_project_dir(directory):
    directory = Path(directory)
    for sub in ("videos", "audio", "segments", "exports"):
        (directory / sub).mkdir(parents=True, exist_ok=True)
    con = _connect(directory / "project.db")
    try:
        with con:
            for stmt in PROJECT_SCHEMA:
                con.execute(stmt)
    finally:
        con.close()
    return directory


def replace_segments(vid, rows):
    con = _connect(project_dir() / "project.db")
    try:
        with con:
            con.execute("DELETE FROM segments WHERE vid=?", (vid,))
            con.executemany("INSERT INTO segments(id,vid,path,start,dur) VALUES(?,?,?,?,?)", rows)
    finally:
        con.close()


APP_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE,pass_hash TEXT,salt TEXT,created REAL)",
    "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER,created REAL,expires REAL)",
    "CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,user_id INTEGER,name TEXT,dir TEXT,created REAL,updated REAL)",
    "CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY,project_id TEXT,kind,target,label,args,status DEFAULT 'queued',pct REAL DEFAULT 0,note DEFAULT '',started REAL,finished REAL)",
]
con = _connect(APP_DB)
try:
    with con:
        for stmt in APP_SCHEMA:
            con.execute(stmt)
finally:
    con.close()