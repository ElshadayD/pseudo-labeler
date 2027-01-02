import { useEffect, useRef, useState } from "react";
import { CloudArrowDown, FolderOpen, Trash, UploadSimple } from "@phosphor-icons/react";
import { api, uploadModel } from "../lib/api";
import { useApp } from "../lib/store";
import type { ModelsPayload } from "../lib/types";
import { Chip, Confirm, ProgressBar, Spinner } from "./ui";

export function ModelPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { toast } = useApp();
  const [data, setData] = useState<ModelsPayload | null>(null);
  const [panel, setPanel] = useState<"none" | "hub" | "upload">("none");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => api.get<ModelsPayload>("/api/models").then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const current = value || data?.default || "";
  const selected = data?.models.find(m => m.id === current);
  const groups = [
    { source: "default", label: "Built-in" },
    { source: "hub", label: "From Hugging Face" },
    { source: "local", label: "Uploaded from this computer" },
  ] as const;

  const addHub = async () => {
    if (!ref.trim()) return;
    setBusy(true);
    try {
      const r = await api.post<ModelsPayload>("/api/models/hub", { ref: ref.trim() });
      setData(r);
      if (r.added) onChange(r.added);
      setRef(""); setPanel("none");
      toast("Model added. It downloads automatically the first time you transcribe with it.");
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = Array.from(list);
    const first = (files[0] as any).webkitRelativePath as string | undefined;
    const name = first?.split("/")[0] || "model";
    setBusy(true); setProgress(0);
    try {
      const r = await uploadModel<ModelsPayload>(name, files, setProgress);
      setData(r);
      if (r.added) onChange(r.added);
      setPanel("none");
      toast(`Model "${name}" uploaded and selected.`);
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const remove = async () => {
    if (!selected) return;
    try {
      const r = await api.post<ModelsPayload>("/api/models/delete", { id: selected.id });
      setData(r);
      onChange("");
      toast("Model removed.", "info");
    } catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="label mb-0!">Speech model</span>
        {data?.loaded === current && current && (
          <Chip tone="ok">Loaded on {(data.device ?? "cpu").toUpperCase()}</Chip>
        )}
      </div>
      <select className="input" value={current} onChange={e => onChange(e.target.value)} aria-label="Speech model">
        {groups.map(g => {
          const items = data?.models.filter(m => m.source === g.source) ?? [];
          if (!items.length) return null;
          return (
            <optgroup key={g.source} label={g.label}>
              {items.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </optgroup>
          );
        })}
        {current && !data?.models.some(m => m.id === current) && <option value={current}>{current}</option>}
      </select>
      <p className="mono text-faint mt-1 truncate" title={current}>{current || "…"}</p>
      <p className="help mt-1">
        Works with any Whisper model, in any language. The model downloads once on first use (often 1 to 3 GB).
      </p>

      <div className="flex flex-wrap gap-2 mt-3">
        <button className={`btn btn-sm ${panel === "hub" ? "bg-accent-soft text-accent" : "btn-ghost"}`}
          onClick={() => setPanel(p => p === "hub" ? "none" : "hub")} disabled={busy}>
          <CloudArrowDown size={15} weight="duotone" /> Add from Hugging Face
        </button>
        <button className={`btn btn-sm ${panel === "upload" ? "bg-accent-soft text-accent" : "btn-ghost"}`}
          onClick={() => setPanel(p => p === "upload" ? "none" : "upload")} disabled={busy}>
          <UploadSimple size={15} weight="duotone" /> Upload from computer
        </button>
        {selected && selected.source !== "default" && (
          <button className="btn-danger-ghost btn-sm" onClick={() => setConfirmRemove(true)} disabled={busy}>
            <Trash size={14} /> Remove
          </button>
        )}
      </div>

      {panel === "hub" && (
        <div className="card rounded-xl! p-3.5 mt-3 space-y-2">
          <label className="label" htmlFor="hub-ref">Hugging Face model name or link</label>
          <div className="flex gap-2">
            <input id="hub-ref" className="input mono flex-1" value={ref} onChange={e => setRef(e.target.value)}
              placeholder="openai/whisper-large-v3" spellCheck={false}
              onKeyDown={e => e.key === "Enter" && addHub()} />
            <button className="btn-primary" onClick={addHub} disabled={busy || !ref.trim()}>
              {busy ? <Spinner /> : "Add"}
            </button>
          </div>
          <p className="help">
            Paste a name like <span className="mono">openai/whisper-large-v3</span> or a full link like{" "}
            <span className="mono">https://huggingface.co/openai/whisper-large-v3</span>.
            Fine-tuned models for your language work great here.
          </p>
        </div>
      )}

      {panel === "upload" && (
        <div className="card rounded-xl! p-3.5 mt-3 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <FolderOpen size={20} weight="duotone" className="text-accent shrink-0 mt-0.5" />
            <p className="help">
              Choose the <strong className="text-ink">model folder</strong> on your computer: the one that contains{" "}
              <span className="mono">config.json</span> (or <span className="mono">adapter_config.json</span>) plus the model weights.
              It is copied into the app and used directly, no internet needed.
            </p>
          </div>
          <input ref={fileRef} type="file" multiple className="hidden"
            {...({ webkitdirectory: "", directory: "" } as any)}
            onChange={e => onFiles(e.target.files)} />
          {busy ? (
            <div>
              <div className="flex justify-between text-[12px] text-soft mb-1">
                <span>Uploading model files…</span><span className="mono">{Math.round(progress * 100)}%</span>
              </div>
              <ProgressBar value={progress} />
            </div>
          ) : (
            <button className="btn-primary btn-sm" onClick={() => fileRef.current?.click()}>
              <FolderOpen size={15} weight="duotone" /> Choose model folder…
            </button>
          )}
        </div>
      )}

      <Confirm open={confirmRemove} onClose={() => setConfirmRemove(false)} onConfirm={remove}
        title="Remove this model?" confirmLabel="Remove"
        body={<>This removes <span className="mono">{selected?.label}</span> from the app{selected?.source === "local" ? " and deletes its uploaded files" : ""}. You can add it again later.</>} />
    </div>
  );
}