import { useState, type ReactNode } from "react";
import { ArrowSquareOut, FilmSlate } from "@phosphor-icons/react";
import { fmtDuration } from "../lib/format";
import type { Video } from "../lib/types";
import { SelectBox } from "./SelectableList";
import { Chip, ErrorNote } from "./ui";

export function VideoCard({ video, selected, onToggle, children }: {
  video: Video; selected?: boolean; onToggle?: () => void; children?: ReactNode;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div className={`card card-hover p-3.5 ${selected ? "border-accent" : ""}`}>
      <div className="flex gap-3">
        {onToggle && <div className="pt-1"><SelectBox checked={!!selected} onChange={onToggle} label={`Select ${video.title}`} /></div>}
        <div className="w-28 shrink-0">
          {video.thumb && !imgFailed ? (
            <img src={video.thumb} alt="" loading="lazy" onError={() => setImgFailed(true)}
              className="w-28 aspect-video object-cover rounded-lg border border-line" />
          ) : (
            <div className="w-28 aspect-video rounded-lg bg-paper border border-line flex items-center justify-center text-faint">
              <FilmSlate size={22} weight="duotone" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h3 className="text-[13.5px] font-semibold leading-snug line-clamp-2 flex-1" title={video.title}>{video.title}</h3>
            <a href={video.url} target="_blank" rel="noreferrer" className="text-faint hover:text-accent shrink-0"
              aria-label="Open on YouTube" title="Open on YouTube">
              <ArrowSquareOut size={15} weight="bold" />
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span className="mono text-faint">{fmtDuration(video.duration)}</span>
            {video.has_video ? <Chip tone="ok">Downloaded</Chip> : <Chip>Not downloaded</Chip>}
            {video.has_audio && <Chip tone="ok">Audio ready</Chip>}
            {video.segments > 0 && <Chip>{video.segments} clips</Chip>}
            {video.transcribed > 0 && <Chip tone="accent">{video.transcribed} transcribed</Chip>}
          </div>
          {video.error && <div className="mt-2"><ErrorNote>{video.error}</ErrorNote></div>}
          {children && <div className="mt-2.5">{children}</div>}
        </div>
      </div>
    </div>
  );
}