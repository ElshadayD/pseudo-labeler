import {
  ArrowRight, CheckCircle, Cpu, Brain, FolderSimple, Microphone, Package, Scissors, Tray, Waveform, WarningCircle, type Icon,
} from "@phosphor-icons/react";
import { useApp } from "../lib/store";
import type { Route } from "../lib/types";
import { fmtAgo } from "../lib/format";
import { Chip, ProgressBar, Spinner } from "../components/ui";

const JOURNEY: { route: Route; name: string; desc: string; icon: Icon }[] = [
  { route: "collect", name: "Collect videos", desc: "Paste a YouTube channel link, pick videos, download them.", icon: Tray },
  { route: "audio", name: "Extract audio", desc: "Convert each video into a clean sound file.", icon: Waveform },
  { route: "clips", name: "Cut into clips", desc: "Split long recordings into short pieces at natural pauses.", icon: Scissors },
  { route: "transcribe", name: "Transcribe", desc: "Whisper writes the text; you correct any mistakes.", icon: Microphone },
  { route: "export", name: "Export dataset", desc: "Package clips and transcripts, ready for training.", icon: Package },
];

export function HomePage() {
  const { snap, navigate, setActivityOpen, currentProject, setProjectsOpen } = useApp();
  if (!snap) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-2/3 rounded-lg bg-line/60 animate-pulse" />
        <div className="h-64 rounded-2xl bg-line/40 animate-pulse" />
      </div>
    );
  }
  const s = snap.stats;
  const done = [s.videos > 0, s.audio > 0, s.segments > 0, s.transcribed > 0, s.exports > 0];
  const counts = [`${s.videos} videos`, `${s.audio} sound files`, `${s.segments} clips`, `${s.transcribed} with text`, `${s.exports} exports`];

  const next =
    s.videos === 0 ? { route: "collect" as Route, title: "Add your first videos", text: "Paste a YouTube channel link and the app lists every video on it." }
    : s.downloaded < s.videos ? { route: "collect" as Route, title: "Download your videos", text: `${s.videos - s.downloaded} of ${s.videos} videos are not downloaded yet.` }
    : s.audio === 0 ? { route: "audio" as Route, title: "Extract the audio", text: "Speech models only need the sound, not the picture." }
    : s.segments === 0 ? { route: "clips" as Route, title: "Cut the audio into clips", text: "Training works best with short clips of 2 to 30 seconds." }
    : s.transcribed < s.segments ? { route: "transcribe" as Route, title: "Transcribe your clips", text: `${s.segments - s.transcribed} clips still need their text.` }
    : { route: "export" as Route, title: "Export your dataset", text: "Everything is transcribed. Package it and download." };

  const running = snap.jobs.active.filter(j => j.status === "running");
  const overall = running.length ? running.reduce((a, j) => a + j.pct, 0) / running.length : 0;

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden">
        <Waveform size={180} weight="duotone" aria-hidden
          className="absolute -right-6 -top-8 text-accent opacity-[0.07] pointer-events-none hidden md:block" />
        <button onClick={() => setProjectsOpen(true)}
          className="chip bg-accent-soft text-accent mb-3 hover:brightness-105 transition-all">
          <FolderSimple size={13} weight="fill" /> {currentProject?.name ?? "Project"}
        </button>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight leading-[1.1]">
          Turn YouTube videos into a<br className="hidden md:block" /> speech dataset
        </h1>
        <p className="text-soft text-[15px] leading-relaxed mt-3 max-w-xl">
          A speech dataset is a collection of short audio clips, each paired with its text.
          It is what you need to train or test speech recognition, in any language. Five steps
          get you there, and the app does the heavy lifting in the background.
        </p>
      </header>

      <div className="grid lg:grid-cols-[1fr_330px] gap-6 items-start">
        <section className="card p-5">
          <h2 className="font-semibold text-[15px] mb-4">Your workflow</h2>
          <ol className="space-y-1">
            {JOURNEY.map((step, i) => (
              <li key={step.route}>
                <button onClick={() => navigate(step.route)}
                  className="w-full flex items-center gap-4 rounded-xl px-3 py-3 text-left hover:bg-paper transition-colors group">
                  <span className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${done[i] ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent"}`}>
                    {done[i] ? <CheckCircle size={20} weight="fill" /> : <step.icon size={20} weight="duotone" />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold">{step.name}</span>
                    <span className="block text-[12.5px] text-soft leading-snug mt-0.5">{step.desc}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block mono text-[12px] text-faint">{counts[i]}</span>
                  </span>
                  <ArrowRight size={16} weight="bold" className="text-faint group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
                {i < JOURNEY.length - 1 && <div className="ml-8 h-2 w-px bg-line" aria-hidden />}
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-4">
          <section className="card bg-accent-soft! border-accent/20! p-5">
            <h2 className="font-semibold text-[15px] text-accent">Suggested next step</h2>
            <p className="text-[14px] font-semibold mt-2">{next.title}</p>
            <p className="text-[12.5px] text-soft leading-relaxed mt-1">{next.text}</p>
            <button className="btn-primary btn-sm mt-3" onClick={() => navigate(next.route)}>
              Go there <ArrowRight size={14} weight="bold" />
            </button>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold text-[15px] mb-3">Your project so far</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              {[
                ["Videos listed", s.videos],
                ["Downloaded", `${s.downloaded} (${s.hours} h)`],
                ["Sound files", s.audio],
                ["Clips cut", s.segments],
                ["Transcribed", s.transcribed],
                ["Exports built", s.exports],
              ].map(([label, value]) => (
                <div key={label as string}>
                  <dt className="text-[11.5px] text-faint">{label}</dt>
                  <dd className="font-display text-xl font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold text-[15px] mb-3">Right now</h2>
            {running.length ? (
              <button className="w-full text-left" onClick={() => setActivityOpen(true)}>
                <div className="flex items-center gap-2 text-[13px] font-semibold text-accent">
                  <Spinner className="w-4 h-4" /> {running.length} task{running.length > 1 ? "s" : ""} running
                </div>
                <ProgressBar value={overall} className="mt-2" />
                <p className="text-[12px] text-soft mt-1.5 truncate">{running[0].note || running[0].label}</p>
              </button>
            ) : (
              <p className="text-[12.5px] text-soft">No tasks running. Start something from the workflow, or open Activity to see recent results.</p>
            )}
            {snap.jobs.recent.filter(j => j.status === "failed").slice(0, 1).map(j => (
              <button key={j.id} onClick={() => setActivityOpen(true)}
                className="mt-3 w-full text-left rounded-[10px] bg-danger-soft text-danger text-[12px] px-3 py-2 leading-snug">
                <WarningCircle size={13} weight="fill" className="inline mr-1 -mt-0.5" />
                A {j.kind} task failed {j.finished ? fmtAgo(j.finished, snap.time) : ""}. Open Activity to see why and retry.
              </button>
            ))}
            <div className="flex items-center gap-2 mt-4 pt-3 border-t border-line text-[12px] text-soft">
              {snap.health.device === "cuda" ? <Brain size={15} weight="duotone" className="text-accent" /> : <Cpu size={15} weight="duotone" />}
              {snap.health.device === "cuda" ? "GPU detected: fast transcription" : "CPU mode: transcription is slower"}
              {snap.model.loaded ? <Chip tone="ok">Model ready</Chip> : <Chip>Model loads on first use</Chip>}
            </div>
            {!snap.health.ffmpeg && (
              <p className="mt-2 text-[12px] text-danger leading-snug">
                <WarningCircle size={13} weight="fill" className="inline mr-1 -mt-0.5" />
                FFmpeg is missing, so audio steps will fail. Install FFmpeg and restart the app.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}