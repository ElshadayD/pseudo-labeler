"""Channel listing and downloading with yt-dlp."""
import re
from pathlib import Path
from store import ROOT, q, exists, log

def fetch_channel(url, progress):
    import yt_dlp
    url = url.strip().rstrip("/")
    root = re.fullmatch(r"https?://(www\.|m\.)?youtube\.com/(@[^/?]+|(channel|c|user)/[^/?]+)", url)
    urls = [f"{url}/{t}" for t in ("videos", "shorts", "streams")] if root else [url]
    found, errors = {}, []
    with yt_dlp.YoutubeDL({"extract_flat": "in_playlist", "quiet": True}) as y:
        for n, u in enumerate(urls):
            try:
                info = y.extract_info(u, download=False, process=False)
                while info.get("_type") in ("url", "url_transparent"):
                    info = y.extract_info(info["url"], download=False, process=False)
                for e in info.get("entries") or [info]:
                    if e and len(e.get("id", "")) == 11:
                        found[e["id"]] = e
                        progress(n / len(urls), f"Reading channel: {len(found)} videos found")
            except Exception as ex:  # a channel may lack a shorts or streams tab
                errors.append(str(ex))
            progress((n + 1) / len(urls), f"{len(found)} videos found")
    if not found:
        raise RuntimeError(errors[0] if errors else "No videos found at this URL.")
    for i, e in found.items():
        q("INSERT OR IGNORE INTO videos(id,title,url,duration,thumb) VALUES(?,?,?,?,?)", i, e.get("title") or i,
          f"https://www.youtube.com/watch?v={i}", e.get("duration"), f"https://i.ytimg.com/vi/{i}/mqdefault.jpg")
    return f"{len(found)} videos"

def download(v, progress):
    import yt_dlp
    if v["path"]:  # downloaded once: never fetched again
        return "already downloaded"
    def hook(d):
        total = d.get("total_bytes") or d.get("total_bytes_estimate")
        if total:
            f = min(d.get("downloaded_bytes", 0) / total, 1.0)
            is_audio = d.get("info_dict", {}).get("vcodec") == "none"
            progress(0.9 + 0.09 * f if is_audio else 0.9 * f, "Downloading audio track" if is_audio else "Downloading video")
    opts = {"format": "bv*[height<=480]+ba/b[height<=480]/b", "outtmpl": str(ROOT / "videos" / "%(id)s.%(ext)s"),
            "merge_output_format": "mp4", "progress_hooks": [hook], "retries": 5, "continuedl": True, "quiet": True, "noplaylist": True}
    try:
        with yt_dlp.YoutubeDL(opts) as y:
            info = y.extract_info(v["url"], download=True)
            path = info["requested_downloads"][0]["filepath"]
        q("UPDATE videos SET path=?,error=NULL,duration=COALESCE(?,duration) WHERE id=?", str(Path(path).relative_to(ROOT)), info.get("duration"), v["id"])
        return "downloaded"
    except Exception as ex:
        log.exception("download %s", v["id"])
        q("UPDATE videos SET error=? WHERE id=?", str(ex), v["id"])
        raise
