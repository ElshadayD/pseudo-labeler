import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Brain, DownloadSimple, FileZip, MagnifyingGlass, Microphone, Package, Pause, Play,
  Scissors, Trash, Waveform, X, ArrowClockwise, type Icon,
} from "@phosphor-icons/react";
import { api } from "../lib/api";
import { eta, fmtClock, fmtAgo } from "../lib/format";
import { useApp } from "../lib/store";
import type { Job } from "../lib/types";
import { Chip, Confirm, ProgressBar, Spinner, Term } from "./ui";

const KIND: Record<string, { name: string; icon: Icon }> = {
  fetch: { name: "Reading channel", icon: MagnifyingGlass },
  download: { name: "Downloading video", icon: DownloadSimple },
  extract: { name: "Extracting audio", icon: Waveform },
  segment: { name: "Cutting clips", icon: Scissors },
  transcribe: { name: "Transcribing", icon: Microphone },
  load: { name: "Preparing speech model", icon: Brain },
  export: { name: "Building export", icon: Package },
  zip: { name: "Zipping audio", icon: FileZip },
};

function JobRow({ job, now }: { job: Job; now: number }) {
  const { toast } = useApp();
  const meta = KIND[job.kind] ?? { name: job.kind, icon: Package };
  const running = job.status === "running";
  const took = running && job.started ? now - job.started : 0;
  const left = running ? eta(job.started, job.pct, now) : "";
  const stop = async () => {
    try { await api.post("/api/jobs/stop", { ids: [job.id] }); toast("Task stopped", "info"); }
    catch (e: any) { toast(e.message, "err"); }
  };
  return (
    <div className="card p-3.5 space-y-2">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
          <meta.icon size={16} weight="duotone" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold flex items-center gap-2">
            {meta.name}
            {running && <Spinner className="w-3 h-3 text-accent" />}
          </div>
          <div className="text-[12px] text-soft truncate" title={job.label}>{job.label}</div>
        </div>
        {running && (
          <button className="btn-danger-ghost btn-sm px-2!" onClick={stop} title="Stop this task" aria-label="Stop this task">
            <X size={13} weight="bold" />
          </button>
        )}
      </div>
      {running ? (
        <>
          <ProgressBar value={job.pct} />
          <div className="flex items-center justify-between text-[11px] text-soft">
            <span className="truncate mr-2">{job.note || "Working…"}</span>
            <span className="mono shrink-0">{Math.round(job.pct * 100)}%</span>
          </div>
          <div className="text-[11px] text-faint">{fmtClock(took)} elapsed{left ? `, ${left}` : ""}</div>
        </>
      ) : (
        <div className="text-[11px] text-faint">Waiting in the queue…</div>
      )}
    </div>
  );
}

export function ActivityDrawer() {
  const { snap, activityOpen, setActivityOpen, toast } = useApp();
  const [confirmStop, setConfirmStop] = useState(false);
  useEffect(() => {
    if (!activityOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActivityOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [activityOpen, setActivityOpen]);
  const active = snap?.jobs.active ?? [];
  const recent = snap?.jobs.recent ?? [];
  const running = active.filter(j => j.status === "running");
  const queued = active.filter(j => j.status === "queued");
  const now = snap?.time ?? Date.now() / 1000;
  const overall = running.length ? running.reduce((s, j) => s + j.pct, 0) / running.length : 0;

  const act = async (path: string, body: unknown, msg: string) => {
    try { await api.post(path, body); toast(msg, "info"); }
    catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <>
      <AnimatePresence>
        {activityOpen && (
          <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/35" onClick={() => setActivityOpen(false)} aria-hidden />
            <motion.aside
              className="absolute right-0 top-0 h-full w-[400px] max-w-[94vw] bg-surface border-l border-line flex flex-col"
              initial={{ x: 400 }} animate={{ x: 0 }} exit={{ x: 400 }} transition={{ type: "tween", duration: 0.22 }}
              role="dialog" aria-label="Activity">
              <div className="flex items-center justify-between px-5 h-14 border-b border-line shrink-0">
                <h2 className="font-display text-lg font-semibold">Activity</h2>
                <button className="btn-ghost btn-sm px-2!" onClick={() => setActivityOpen(false)} aria-label="Close activity">
                  <X size={15} weight="bold" />
                </button>
              </div>

              <div className="px-5 py-3 border-b border-line space-y-3 shrink-0">
                <div className="flex flex-wrap gap-2">
                  {snap?.paused ? (
                    <button className="btn-soft btn-sm" onClick={() => act("/api/pause", { paused: false }, "Tasks resumed")}>
                      <Play size={14} weight="fill" /> Resume tasks
                    </button>
                  ) : (
                    <button className="btn-ghost btn-sm" onClick={() => act("/api/pause", { paused: true }, "Tasks paused")}>
                      <Pause size={14} weight="fill" /> Pause tasks
                    </button>
                  )}
                  <button className="btn-danger-ghost btn-sm" disabled={!active.length} onClick={() => setConfirmStop(true)}>
                    <X size={14} weight="bold" /> Stop all
                  </button>
                  <button className="btn-ghost btn-sm" onClick={() => act("/api/jobs/free-memory", {}, "Freeing model memory")}
                    title="Unload the speech model from memory. It reloads on the next transcription.">
                    <Trash size={14} /> Free memory
                  </button>
                </div>
                {active.length > 0 ? (
                  <div>
                    <div className="flex justify-between text-[12px] text-soft mb-1">
                      <span>{running.length} running, {queued.length} waiting{snap?.paused ? " (paused)" : ""}</span>
                      <span className="mono">{Math.round(overall * 100)}%</span>
                    </div>
                    <ProgressBar value={overall} />
                  </div>
                ) : (
                  <p className="text-[12px] text-faint">Nothing running. Start a task from any step and watch it here.</p>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
                {active.length > 0 && (
                  <section className="space-y-2.5">
                    {active.map(j => <JobRow key={j.id} job={j} now={now} />)}
                  </section>
                )}
                {recent.length > 0 && (
                  <section>
                    <h3 className="text-[12px] font-semibold text-soft uppercase tracking-wide mb-2">Recently finished</h3>
                    <div className="space-y-2">
                      {recent.map(j => {
                        const meta = KIND[j.kind] ?? { name: j.kind, icon: Package };
                        return (
                          <div key={j.id} className="flex items-start gap-2.5 text-[12px]">
                            <meta.icon size={15} weight="duotone" className="text-faint shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold">{meta.name}</span>
                                <Chip tone={j.status === "done" ? "ok" : j.status === "failed" ? "err" : "neutral"}>
                                  {j.status === "done" ? "Done" : j.status === "failed" ? "Failed" : "Stopped"}
                                </Chip>
                                <span className="text-faint">{j.finished ? fmtAgo(j.finished, now) : ""}</span>
                              </div>
                              <div className="text-soft truncate" title={j.label}>{j.label}</div>
                              {j.status === "failed" && (
                                <div className="mt-1 space-y-1">
                                  <p className="text-danger leading-snug break-words">{j.note}</p>
                                  <button className="btn-ghost btn-sm" onClick={() => act(`/api/jobs/retry/${j.id}`, {}, "Task queued again")}>
                                    <ArrowClockwise size={13} weight="bold" /> Try again
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
                {!active.length && !recent.length && (
                  <p className="help">Tasks you start (downloading, cutting clips, transcribing…) appear here with live progress. They keep running even if you close this panel or the browser.</p>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <Confirm open={confirmStop} onClose={() => setConfirmStop(false)}
        onConfirm={() => act("/api/jobs/stop-all", {}, "All tasks stopped")}
        title="Stop all tasks?" confirmLabel="Stop all"
        body={<>This cancels every running and waiting task. Finished work is kept, and you can start tasks again from any step. Transcripts already written are safe.</>} />
    </>
  );
}