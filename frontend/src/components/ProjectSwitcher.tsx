import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretDown, Check, FolderSimple, Plus } from "@phosphor-icons/react";
import { useApp } from "../lib/store";

export function ProjectSwitcher() {
  const { projects, currentProject, selectProject, setProjectsOpen } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} className="btn-ghost btn-sm max-w-[220px]" aria-haspopup="menu" aria-expanded={open}>
        <FolderSimple size={15} weight="duotone" className="text-accent shrink-0" />
        <span className="truncate">{currentProject?.name ?? "Select project"}</span>
        <CaretDown size={13} weight="bold" className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 top-full mt-2 w-72 card shadow-lg p-2 z-50">
            <div className="px-2.5 py-1.5 text-[11px] uppercase tracking-wide text-faint font-semibold">Your projects</div>
            <div className="max-h-64 overflow-y-auto">
              {projects.map(p => (
                <button key={p.id} role="menuitem" onClick={() => { selectProject(p.id); setOpen(false); }}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${p.id === currentProject?.id ? "bg-accent-soft text-accent" : "hover:bg-paper text-ink"}`}>
                  <FolderSimple size={16} weight="duotone" className="shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold truncate">{p.name}</span>
                    <span className="block text-[11px] text-faint">{p.stats.segments} clips · {p.stats.transcribed} transcribed</span>
                  </span>
                  {p.active > 0 && <span className="mono text-[10px] font-bold bg-accent text-accent-ink rounded-full px-1.5 py-0.5">{p.active}</span>}
                  {p.id === currentProject?.id && <Check size={15} weight="bold" className="shrink-0" />}
                </button>
              ))}
            </div>
            <div className="border-t border-line mt-1.5 pt-1.5">
              <button role="menuitem" onClick={() => { setProjectsOpen(true); setOpen(false); }}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-soft hover:bg-paper hover:text-ink">
                <Plus size={16} weight="bold" /> New project / manage
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}