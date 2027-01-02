import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Warning } from "@phosphor-icons/react";
import { api, mediaUrl } from "../lib/api";
import { fmtDuration } from "../lib/format";
import { claimAudio, useApp } from "../lib/store";
import { Spinner } from "./ui";

const RATES = [1, 1.25, 1.5, 0.75];

export function AudioPlayer({ path, compact = false }: { path: string; compact?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [rate, setRate] = useState(1);
  const [missing, setMissing] = useState(false);
  const { theme } = useApp();

  useEffect(() => {
    let live = true;
    setPeaks(null); setMissing(false); setT(0); setPlaying(false);
    api.get<{ peaks: number[]; duration: number }>(`/api/peaks?path=${encodeURIComponent(path)}&buckets=200`)
      .then(r => { if (live) { setPeaks(r.peaks); setDuration(r.duration); } })
      .catch(() => live && setMissing(true));
    return () => { live = false; };
  }, [path]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w) return;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue("--accent").trim();
    const line = css.getPropertyValue("--line").trim();
    const frac = duration ? t / duration : 0;
    const n = peaks.length;
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const bh = Math.max(2, peaks[i] * (h - 2));
      ctx.fillStyle = i / n <= frac ? accent : line;
      ctx.fillRect(i * bw + 0.5, (h - bh) / 2, Math.max(1, bw - 1.2), bh);
    }
    if (frac > 0 && frac < 1) {
      ctx.fillStyle = accent;
      ctx.fillRect(frac * w - 0.75, 0, 1.5, h);
    }
  }, [peaks, t, duration]);

  useEffect(() => { draw(); }, [draw, theme]);
  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [draw]);

  const seek = useCallback((clientX: number) => {
    const canvas = canvasRef.current, el = audioRef.current;
    if (!canvas || !el || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    el.currentTime = frac * duration;
    setT(el.currentTime);
  }, [duration]);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) { claimAudio(el); el.play().catch(() => setMissing(true)); }
    else el.pause();
  };

  const cycleRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  if (missing) {
    return (
      <div className="flex items-center gap-2 text-[12px] text-warn bg-warn-soft rounded-[10px] px-3 py-2">
        <Warning size={15} weight="fill" /> The audio file is missing on disk. It may have been deleted.
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <audio ref={audioRef} src={mediaUrl(path)} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setT(0); }}
        onTimeUpdate={e => setT(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration || duration)} />
      <button onClick={toggle} aria-label={playing ? "Pause" : "Play"}
        className={`shrink-0 rounded-full bg-accent text-accent-ink flex items-center justify-center transition-transform active:scale-95 hover:brightness-110 ${compact ? "w-8 h-8" : "w-10 h-10"}`}>
        {playing ? <Pause size={compact ? 14 : 17} weight="fill" /> : <Play size={compact ? 14 : 17} weight="fill" className="ml-0.5" />}
      </button>
      {peaks ? (
        <canvas ref={canvasRef} className={`flex-1 min-w-0 cursor-pointer ${compact ? "h-8" : "h-12"}`}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX); }}
          onPointerMove={e => e.buttons === 1 && seek(e.clientX)}
          aria-label="Seek through audio" role="slider" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(t)} />
      ) : (
        <div className={`flex-1 rounded bg-line/60 animate-pulse ${compact ? "h-8" : "h-12"}`} />
      )}
      <span className="mono text-soft shrink-0 tabular-nums">{fmtDuration(t)} / {fmtDuration(duration)}</span>
      {!compact && (
        <button onClick={cycleRate} className="btn-ghost btn-sm mono shrink-0" title="Playback speed">
          {rate}×
        </button>
      )}
    </div>
  );
}

export function AudioLoading() {
  return <div className="flex items-center gap-2 text-soft text-sm"><Spinner /> Loading audio…</div>;
}