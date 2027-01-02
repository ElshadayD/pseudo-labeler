"""Launch ASR Dataset Studio: builds the web UI on first run, then serves it.

    python run.py

Then open http://localhost:8000 in your browser.
"""
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main():
    if not (HERE / "frontend" / "dist" / "index.html").is_file():
        npm = shutil.which("npm")
        if not npm:
            sys.exit("Node.js is needed to build the web interface once. Install it from https://nodejs.org and rerun.")
        print("Building the web interface (first run only, about a minute)...")
        subprocess.run([npm, "install", "--no-audit", "--no-fund"], cwd=HERE / "frontend", check=True)
        subprocess.run([npm, "run", "build"], cwd=HERE / "frontend", check=True)
    import uvicorn
    print("\n  ASR Dataset Studio is ready. Open http://localhost:8000 in your browser.\n")
    uvicorn.run("server:app", host="127.0.0.1", port=8000)


if __name__ == "__main__":
    main()