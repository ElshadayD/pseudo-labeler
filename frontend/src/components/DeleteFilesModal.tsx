import { useEffect, useState } from "react";
import { Trash } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useApp } from "../lib/store";
import { Modal, Toggle } from "./ui";

export interface DeleteChoice { key: "video" | "audio" | "segments"; label: string; help: string }

export const DELETE_CHOICES: DeleteChoice[] = [
  { key: "video", label: "Video file", help: "Removes the downloaded video to free space. It can be downloaded again later." },
  { key: "audio", label: "Extracted audio (and its video)", help: "Removes the WAV sound file and the video it came from." },
  { key: "segments", label: "Clips and transcripts", help: "Removes every clip cut from these videos, including written text. Cannot be undone." },
];

export function DeleteFilesModal({ ids, onClose, choices = DELETE_CHOICES, onDone }: {
  ids: string[] | null;
  onClose: () => void;
  choices?: DeleteChoice[];
  onDone?: () => void;
}) {
  const { toast } = useApp();
  const [what, setWhat] = useState<Set<string>>(new Set());
  const [sure, setSure] = useState(false);
  useEffect(() => { if (ids) { setWhat(new Set()); setSure(false); } }, [ids]);

  const run = async () => {
    if (!ids) return;
    try {
      await api.post("/api/delete-files", { ids, what: [...what] });
      toast(`Deleted from ${ids.length} video${ids.length > 1 ? "s" : ""}.`, "info");
      onDone?.();
      onClose();
    } catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <Modal open={!!ids} onClose={onClose} title={`Delete files for ${ids?.length ?? 0} video${(ids?.length ?? 0) > 1 ? "s" : ""}`}>
      <p className="help mb-4">Choose what to remove. The video entries stay in your list, so nothing is re-fetched by accident.</p>
      <div className="space-y-3 mb-5">
        {choices.map(c => (
          <Toggle key={c.key} checked={what.has(c.key)} label={c.label} help={c.help}
            onChange={v => setWhat(prev => { const n = new Set(prev); v ? n.add(c.key) : n.delete(c.key); return n; })} />
        ))}
      </div>
      <div className="rounded-[10px] bg-danger-soft px-3 py-2.5 mb-5">
        <Toggle checked={sure} onChange={setSure} label="I understand this permanently deletes files" />
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-danger" disabled={!what.size || !sure} onClick={run}>
          <Trash size={15} weight="bold" /> Delete
        </button>
      </div>
    </Modal>
  );
}