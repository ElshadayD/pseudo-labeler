import { ArrowClockwise, Trash } from "@phosphor-icons/react";
import { fmtDuration } from "../lib/format";
import type { Segment } from "../lib/types";
import { AudioPlayer } from "./AudioPlayer";
import { SelectBox } from "./SelectableList";
import { TranscriptEditor } from "./TranscriptEditor";
import { Chip, ErrorNote } from "./ui";

export function SegmentCard({ segment, selected, onToggle, onDelete, onRetranscribe, editor = false }: {
  segment: Segment;
  selected?: boolean;
  onToggle?: () => void;
  onDelete?: () => void;
  onRetranscribe?: () => void;
  editor?: boolean;
}) {
  return (
    <div className={`card card-hover p-4 ${selected ? "border-accent" : ""}`}>
      <div className="flex items-start gap-3">
        {onToggle && <div className="pt-0.5"><SelectBox checked={!!selected} onChange={onToggle} label={`Select clip ${segment.id}`} /></div>}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="mono text-faint">{segment.id}.wav</span>
            <Chip>{segment.dur.toFixed(1)}s</Chip>
            {segment.text?.trim() ? <Chip tone="ok">Has text</Chip> : <Chip tone="warn">No text yet</Chip>}
            {segment.error && <Chip tone="err">Failed</Chip>}
            <span className="text-[11px] text-faint truncate max-w-56" title={segment.vtitle}>
              from {segment.vtitle} at {fmtDuration(segment.start)}
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              {onRetranscribe && (
                <button className="btn-ghost btn-sm" onClick={onRetranscribe} title="Let the model write this transcript again">
                  <ArrowClockwise size={13} weight="bold" /> Retranscribe
                </button>
              )}
              {onDelete && (
                <button className="btn-danger-ghost btn-sm px-2!" onClick={onDelete} aria-label={`Delete clip ${segment.id}`}
                  title="Delete this clip (can be restored)">
                  <Trash size={13} />
                </button>
              )}
            </span>
          </div>
          <div className="mt-2.5"><AudioPlayer path={segment.path} compact /></div>
          {segment.error && <div className="mt-2"><ErrorNote>{segment.error}</ErrorNote></div>}
          {editor && <div className="mt-2.5"><TranscriptEditor segment={segment} /></div>}
        </div>
      </div>
    </div>
  );
}