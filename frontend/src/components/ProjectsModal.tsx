import { useState } from "react";
import { ArrowSquareOut, Copy, FolderSimple, PencilSimple, Plus, Trash, ArrowCounterClockwise, Check, X } from "@phosphor-icons/react";
import { fmtDateTime } from "../lib/format";
import { useApp } from "../lib/store";
import type { Project } from "../lib/types";
import { Confirm, Modal, Spinner } from "./ui";

function ProjectRow({ p }: { p: Project }) {
  const { currentProject, selectProject, setProjectsOpen, renameProject, duplicateProject, resetProject, deleteProject, toast } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState<"reset" | "delete" | null>(null);
  const active = p.id === currentProject?.id;

  const run = async (key: string, fn: () => Promise<void>, msg: string) => {
    setBusy(key);
    try { await fn(); toast(msg); } catch (e: any) { toast(e.message, "err"); }
    setBusy("");
  };

  const saveName = async () => {
    if (!name.trim() || name.trim() === p.name) { setEditing(false); setName(p.name); return; }
    await run("rename", () => renameProject(p.id, name.trim()), "Project renamed.");
    setEditing(false);
  };

  return (
    <div className={`card p-4 ${active ? "border-accent" : ""}`}>
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent"}`}>
          <FolderSimple size={20} weight="duotone" />
        </div>
        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="flex items-center gap-2">
              <input className="input py-1.5!" value={name} onChange={e => setName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") saveName(); if (e.key === "Escape") { setEditing(false); setName(p.name); } }}
                autoFocus aria-label="Project name" />
              <button className="btn-soft btn-sm px-2!" onClick={saveName} aria-label="Save name"><Check size={14} weight="bold" /></button>
              <button className="btn-ghost btn-sm px-2!" onClick={() => { setEditing(false); setName(p.name); }} aria-label="Cancel"><X size={14} weight="bold" /></button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-[15px] truncate">{p.name}</h3>
              {active && <span className="chip bg-accent-soft text-accent">Current</span>}
              <button className="text-faint hover:text-accent" onClick={() => setEditing(true)} aria-label="Rename project"><PencilSimple size={14} /></button>
            </div>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-[12px] text-soft">
            <span>{p.stats.videos} videos</span>
            <span>{p.stats.segments} clips</span>
            <span>{p.stats.transcribed} transcribed</span>
            <span>{p.stats.exports} exports</span>
            <span className="text-faint">created {fmtDateTime(p.created)}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {!active && (
          <button className="btn-soft btn-sm" onClick={() => { selectProject(p.id); setProjectsOpen(false); }}>
            <ArrowSquareOut size={14} weight="bold" /> Open
          </button>
        )}
        <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => run("dup", () => duplicateProject(p.id), "Project duplicated.")}>
          {busy === "dup" ? <Spinner className="w-3.5 h-3.5" /> : <Copy size={14} weight="duotone" />} Duplicate
        </button>
        <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => setConfirm("reset")}>
          <ArrowCounterClockwise size={14} weight="duotone" /> Start over
        </button>
        <button className="btn-danger-ghost btn-sm" disabled={!!busy} onClick={() => setConfirm("delete")}>
          <Trash size={14} /> Delete
        </button>
      </div>

      <Confirm open={confirm === "reset"} onClose={() => setConfirm(null)}
        onConfirm={() => run("reset", () => resetProject(p.id), "Project cleared.")}
        title={`Start over in "${p.name}"?`} confirmLabel="Start over"
        body={<>This permanently deletes all videos, audio, clips and transcripts in this project, giving you a clean slate. The project itself stays. This cannot be undone.</>} />
      <Confirm open={confirm === "delete"} onClose={() => setConfirm(null)}
        onConfirm={() => run("del", () => deleteProject(p.id), "Project deleted.")}
        title={`Delete "${p.name}"?`} confirmLabel="Delete project"
        body={<>This permanently deletes the project and everything in it: videos, audio, clips, transcripts and exports. This cannot be undone.</>} />
    </div>
  );
}

export function ProjectsModal() {
  const { projectsOpen, setProjectsOpen, projects, createProject, toast } = useApp();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try { await createProject(name.trim()); setName(""); toast("Project created."); setProjectsOpen(false); }
    catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  return (
    <Modal open={projectsOpen} onClose={() => setProjectsOpen(false)} title="Your projects" wide>
      <div className="card rounded-xl! p-3.5 mb-5">
        <label className="label" htmlFor="new-project">Start a new project</label>
        <div className="flex gap-2">
          <input id="new-project" className="input flex-1" value={name} onChange={e => setName(e.target.value)}
            placeholder="e.g. Amharic news dataset" onKeyDown={e => e.key === "Enter" && create()} />
          <button className="btn-primary" onClick={create} disabled={busy || !name.trim()}>
            {busy ? <Spinner /> : <><Plus size={16} weight="bold" /> Create</>}
          </button>
        </div>
        <p className="help mt-2">Each project is a separate dataset with its own videos, clips and exports.</p>
      </div>
      <div className="space-y-3">
        {projects.length ? projects.map(p => <ProjectRow key={p.id} p={p} />) : (
          <p className="help text-center py-6">No projects yet. Create your first one above.</p>
        )}
      </div>
    </Modal>
  );
}