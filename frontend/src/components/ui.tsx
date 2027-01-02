import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SpinnerGap, X, type Icon } from "@phosphor-icons/react";
import { glossary } from "../lib/glossary";

export function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return <SpinnerGap className={`${className} animate-spin`} weight="bold" />;
}

export function Chip({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "err" | "accent"; children: ReactNode }) {
  const tones = {
    neutral: "bg-paper text-soft border border-line",
    ok: "bg-accent-soft text-accent",
    accent: "bg-accent-soft text-accent",
    warn: "bg-warn-soft text-warn",
    err: "bg-danger-soft text-danger",
  };
  return <span className={`chip ${tones[tone]}`}>{children}</span>;
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 rounded-full bg-line overflow-hidden ${className}`} role="progressbar"
      aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  );
}

export function Term({ children, term }: { children: ReactNode; term?: string }) {
  const key = term ?? (typeof children === "string" ? children : "");
  const def = glossary(key);
  if (!def) return <>{children}</>;
  return (
    <span className="relative group/tt inline-block" tabIndex={0}>
      <span className="underline decoration-dotted decoration-accent underline-offset-2 cursor-help">{children}</span>
      <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 card rounded-xl! p-3 text-[12px] leading-relaxed text-soft font-normal normal-case tracking-normal opacity-0 group-hover/tt:opacity-100 group-focus-within/tt:opacity-100 transition-opacity z-50 shadow-lg text-left">
        <span className="block font-semibold text-ink mb-0.5">{key}</span>
        {def}
      </span>
    </span>
  );
}

export function EmptyState({ icon: IconCmp, title, children, action }: {
  icon: Icon; title: string; children?: ReactNode; action?: ReactNode;
}) {
  return (
    <div className="card border-dashed flex flex-col items-center text-center px-8 py-14 gap-3">
      <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent flex items-center justify-center">
        <IconCmp size={28} weight="duotone" />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <div className="help max-w-md">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/45" onClick={onClose} aria-hidden />
          <motion.div role="dialog" aria-modal aria-label={title}
            className={`relative card w-full ${wide ? "max-w-2xl" : "max-w-lg"} max-h-[85vh] overflow-y-auto p-6 shadow-xl`}
            initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }} transition={{ duration: 0.18 }}>
            <div className="flex items-start justify-between gap-4 mb-4">
              <h2 className="text-xl font-semibold">{title}</h2>
              <button className="btn-ghost btn-sm px-2!" onClick={onClose} aria-label="Close">
                <X size={16} weight="bold" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel = "Delete" }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode; confirmLabel?: string;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="help mb-5">{body}</div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-danger" onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function Toggle({ checked, onChange, label, help, disabled = false }: {
  checked: boolean; onChange: (v: boolean) => void; label: ReactNode; help?: ReactNode; disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <button type="button" role="switch" aria-checked={checked} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 shrink-0 w-9 h-5 rounded-full transition-colors relative ${checked ? "bg-accent" : "bg-line"}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-raised shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </button>
      <span>
        <span className="block text-[13px] font-semibold leading-tight">{label}</span>
        {help && <span className="help block mt-0.5">{help}</span>}
      </span>
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format, help, disabled = false }: {
  label: ReactNode; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; format?: (v: number) => string; help?: ReactNode; disabled?: boolean;
}) {
  return (
    <div className={disabled ? "opacity-50" : ""}>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[13px] font-semibold">{label}</span>
        <span className="mono text-accent font-semibold">{format ? format(value) : value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled}
        onChange={e => onChange(Number(e.target.value))} aria-label={typeof label === "string" ? label : undefined} />
      {help && <p className="help mt-1">{help}</p>}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div>
      <div className="font-display text-2xl font-semibold leading-none">{value}</div>
      <div className="text-[12px] text-soft mt-1">{label}</div>
      {sub && <div className="text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div className="rounded-[10px] bg-danger-soft text-danger text-[12px] leading-relaxed px-3 py-2 break-words">{children}</div>;
}