import { useEffect, useRef, useState } from "react";
import { Check, Warning } from "@phosphor-icons/react";
import { api } from "../lib/api";
import type { Segment } from "../lib/types";
import { Spinner } from "./ui";

export function TranscriptEditor({ segment, onSaved, placeholder }: {
  segment: Segment; onSaved?: (text: string) => void; placeholder?: string;
}) {
  const [text, setText] = useState(segment.text ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errMsg, setErrMsg] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const savedRef = useRef(segment.text ?? "");
  const textRef = useRef(text);
  textRef.current = text;

  useEffect(() => {
    const external = segment.text ?? "";
    if (external !== savedRef.current) {
      savedRef.current = external;
      setText(external);
      setStatus("idle");
    }
  }, [segment.text]);

  const save = async (value: string) => {
    if (value === savedRef.current) return;
    setStatus("saving");
    try {
      await api.patch(`/api/segments/${encodeURIComponent(segment.id)}`, { text: value });
      savedRef.current = value;
      setStatus("saved");
      onSaved?.(value);
      window.setTimeout(() => setStatus(s => (s === "saved" ? "idle" : s)), 2500);
    } catch (e: any) {
      setStatus("error");
      setErrMsg(e.message ?? "Could not save");
    }
  };

  const onChange = (value: string) => {
    setText(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(value), 900);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const rows = Math.min(6, Math.max(2, Math.ceil(text.length / 80) + text.split("\n").length - 1));

  return (
    <div>
      <textarea
        className="input resize-y leading-relaxed"
        rows={rows}
        value={text}
        placeholder={placeholder ?? "Type what is said in this clip…"}
        onChange={e => onChange(e.target.value)}
        onBlur={() => { window.clearTimeout(timer.current); save(textRef.current); }}
        onKeyDown={e => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            window.clearTimeout(timer.current);
            save(textRef.current);
          }
        }}
        aria-label={`Transcript for clip ${segment.id}`}
      />
      <div className="flex items-center justify-between mt-1 text-[11px]">
        <span className="text-faint">{words} words · edits save automatically (Ctrl+Enter saves now)</span>
        <span aria-live="polite">
          {status === "saving" && <span className="flex items-center gap-1 text-soft"><Spinner className="w-3 h-3" /> Saving…</span>}
          {status === "saved" && <span className="flex items-center gap-1 text-accent font-semibold"><Check size={12} weight="bold" /> Saved</span>}
          {status === "error" && <span className="flex items-center gap-1 text-danger"><Warning size={12} weight="fill" /> {errMsg}</span>}
        </span>
      </div>
    </div>
  );
}