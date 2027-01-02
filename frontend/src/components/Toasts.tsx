import { AnimatePresence, motion } from "motion/react";
import { CheckCircle, Info, WarningCircle, X } from "@phosphor-icons/react";
import { useApp } from "../lib/store";

export function Toasts() {
  const { toasts, dismiss } = useApp();
  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 w-[min(92vw,380px)]" aria-live="polite">
      <AnimatePresence>
        {toasts.map(t => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.18 }}
            className="card shadow-lg px-4 py-3 flex items-start gap-3">
            {t.kind === "ok" && <CheckCircle size={19} weight="fill" className="text-accent shrink-0 mt-0.5" />}
            {t.kind === "err" && <WarningCircle size={19} weight="fill" className="text-danger shrink-0 mt-0.5" />}
            {t.kind === "info" && <Info size={19} weight="fill" className="text-soft shrink-0 mt-0.5" />}
            <p className="text-[13px] leading-snug flex-1">{t.msg}</p>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-faint hover:text-ink shrink-0">
              <X size={14} weight="bold" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}