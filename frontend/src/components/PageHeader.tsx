import { useState, type ReactNode } from "react";
import { CaretDown, type Icon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";

export interface ExplainPoint { icon: Icon; text: ReactNode }

export function PageHeader({ icon: IconCmp, title, blurb, points }: {
  icon: Icon; title: string; blurb: string; points?: ExplainPoint[];
}) {
  const storageKey = `explainer:${title}`;
  const [open, setOpen] = useState(() => localStorage.getItem(storageKey) !== "closed");
  const toggle = () => setOpen(v => {
    localStorage.setItem(storageKey, v ? "closed" : "open");
    return !v;
  });

  return (
    <header className="mb-6">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
          <IconCmp size={26} weight="duotone" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight leading-tight">{title}</h1>
          <p className="text-soft text-[14px] leading-relaxed mt-1 max-w-2xl">{blurb}</p>
        </div>
      </div>
      {points && points.length > 0 && (
        <div className="card mt-4 overflow-hidden">
          <button className="w-full flex items-center justify-between px-4 py-2.5 text-[13px] font-semibold text-soft hover:text-ink transition-colors"
            onClick={toggle} aria-expanded={open}>
            <span>How this step works</span>
            <CaretDown size={14} weight="bold" className={`transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          <AnimatePresence initial={false}>
            {open && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
                <ol className="px-4 pb-4 space-y-2.5">
                  {points.map((p, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-accent-soft text-accent text-[12px] font-bold flex items-center justify-center mt-0.5">{i + 1}</span>
                      <span className="text-[13px] leading-relaxed text-soft flex items-start gap-2">
                        <p.icon size={16} weight="duotone" className="text-accent shrink-0 mt-0.5" />
                        <span>{p.text}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </header>
  );
}