#  Pseudo Labeler

Turn YouTube videos into a speech-recognition dataset:
YouTube → 16 kHz WAV → short clips → Whisper transcripts → export.

A full-stack local app: a FastAPI backend runs the pipeline in background workers,
and a React web interface guides you through five steps with live progress,
waveform players, editable transcripts and plain-language help throughout.
## Demo

<p align="center">
  <img src="image1.png" alt="ASR Dataset Studio dashboard" width="100%">
</p>

<p align="center">
  <img src="images.png" alt="ASR Dataset Studio transcription interface" width="100%">
</p>

## Accounts and projects

- **Sign up / sign in**: each person gets a private account (username + password).
  Sessions use a secure cookie; passwords are stored as salted PBKDF2 hashes.
- **Projects**: every dataset is its own project with isolated videos, clips,
  transcripts and exports. Switch between projects from the top bar.
- **Manage**: create, rename, **duplicate**, **start over** (reset) or **delete**
  projects from the project manager (top bar switcher → "New project / manage").
- Models are shared across projects, so a model you add or upload is reused everywhere.

## Install

Needs Python 3.10+, FFmpeg (`apt install ffmpeg`, `brew install ffmpeg` or `winget install ffmpeg`)
and Node.js 18+ (only to build the web interface, once).

    python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    python run.py

Then open http://localhost:8000 in your browser. The first run builds the web
interface automatically (about a minute).

For GPU use, install the CUDA build of torch from pytorch.org. Large-v3 is slow on CPU.

## The five steps

1. **Collect** - paste a YouTube channel link, pick videos, download them.
2. **Extract audio** - convert each video to a clean 16 kHz mono WAV.
3. **Cut clips** - split recordings into 2-30 s clips, preferably at pauses.
4. **Transcribe** - a Whisper model writes the text in any language; you correct it (edits save automatically).
5. **Export** - validated clips are packaged as CSV, JSON, JSONL, TXT, WAV + manifest or Hugging Face.

## Models and languages

The app works for any language, not just Afar. In **Transcribe** (or **Settings**) you can:

- **Choose a model** from the picker: the built-in Afar fine-tune, any model added from Hugging Face, or one uploaded from your computer.
- **Add from Hugging Face**: paste a model name (`openai/whisper-large-v3`) or a full `huggingface.co` link. It downloads once on first use.
- **Upload from computer**: pick a local model folder (the one with `config.json` / `adapter_config.json` plus weights). It is copied into `workspace/models` and used offline.
- **Set the spoken language** (or leave auto-detect) and choose **transcribe** (same language) or **translate** (into English).

## Notes

- State lives in `workspace/`: `app.db` (accounts, projects, job queue), `data/<project>/` (each project's database, media and exports), shared `models/`, and `app.log`. Rerun to resume; finished items are skipped.
- Jobs run in the background and are saved. Watch them in the Activity panel (top right); pause, stop or retry there. After a restart, unfinished jobs resume.
- The speech model (~3 GB) downloads on first transcription, or ahead of time via Settings → Prepare model now. It loads lazily so the app starts instantly.
- When updating, keep your `workspace/` folder.
- Keep yt-dlp current (`pip install -U yt-dlp`); recent versions may also need a JavaScript runtime such as Deno.
- Single-user, local app. Nothing is uploaded anywhere.

