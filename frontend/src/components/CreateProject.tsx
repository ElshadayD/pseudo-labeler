import { useState } from "react";
import { ArrowRight, FolderPlus, SignOut, Waveform } from "@phosphor-icons/react";
import { useApp } from "../lib/store";
import { Spinner } from "./ui";

const IDEAS = ["Afar news dataset", "Amharic audiobooks", "English podcasts", "French interviews"];

export function CreateFirstProject() {
  const { createProject, user, logout, toast } = useApp();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try { await createProject(name.trim()); toast("Project created. Let's build your dataset!"); }
    catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <div className="w-16 h-16 rounded-2xl bg-accent text-accent-ink flex items-center justify-center mx-auto shadow-sm">
          <Waveform size={32} weight="bold" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight mt-6">
          Welcome{user ? `, ${user.username}` : ""}
        </h1>
        <p className="text-soft text-[14px] leading-relaxed mt-2">
          A project holds one dataset: its videos, clips, transcripts and exports.
          Create your first project to get started. You can make more anytime.
        </p>
        <div className="card p-5 mt-6 text-left">
          <label className="label" htmlFor="first-name">Project name</label>
          <input id="first-name" className="input" value={name} onChange={e => setName(e.target.value)}
            placeholder="Name your dataset" onKeyDown={e => e.key === "Enter" && create()} autoFocus />
          <div className="flex flex-wrap gap-2 mt-3">
            {IDEAS.map(s => (
              <button key={s} className="chip bg-paper border border-line text-soft hover:border-accent hover:text-accent transition-colors"
                onClick={() => setName(s)}>{s}</button>
            ))}
          </div>
          <button className="btn-primary w-full mt-4 py-2.5" onClick={create} disabled={busy || !name.trim()}>
            {busy ? <Spinner /> : <><FolderPlus size={17} weight="bold" /> Create project <ArrowRight size={15} weight="bold" /></>}
          </button>
        </div>
        <button className="text-[13px] text-faint hover:text-ink mt-6 inline-flex items-center gap-1.5" onClick={logout}>
          <SignOut size={14} /> Sign out
        </button>
      </div>
    </div>
  );
}