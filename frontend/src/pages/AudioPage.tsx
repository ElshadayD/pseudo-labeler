import { useEffect, useMemo, useState } from "react";
import { DownloadSimple, FileZip, Trash, Waveform } from "@phosphor-icons/react";
import { api, audioZipUrl, mediaUrl } from "../lib/api";
import { fmtBytes } from "../lib/format";
import { useApp } from "../lib/store";
import { useSelection } from "../lib/useSelection";
import type { ExportsInfo, Video } from "../lib/types";
import { AudioPlayer } from "../components/AudioPlayer";
import { DeleteFilesModal } from "../components/DeleteFilesModal";
import { PageHeader } from "../components/PageHeader";
import { SelectableList } from "../components/SelectableList";
import { VideoCard } from "../components/VideoCard";
import { EmptyState } from "../components/ui";

export function AudioPage() {
  const { dataVersion, toast, navigate } = useApp();
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [exports, setExports] = useState<ExportsInfo | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);

  const load = () => {
    api.get<Video[]>("/api/videos").then(setVideos).catch(e => toast(e.message, "err"));
    api.get<ExportsInfo>("/api/exports").then(setExports).catch(() => {});
  };
  useEffect(load, [dataVersion]);

  const have = useMemo(() => (videos ?? []).filter(v => v.has_video || v.has_audio), [videos]);
  const selection = useSelection(have.map(v => v.id));

  const extract = async (ids: string[]) => {
    try {
      const r = await api.post<{ queued: number; skipped: number }>("/api/extract", { ids });
      toast(r.queued
        ? `Extracting audio for ${r.queued} video${r.queued > 1 ? "s" : ""}. Watch progress in Activity.`
        : "Nothing to extract: selected videos either have audio already or are not downloaded.", r.queued ? "ok" : "info");
      selection.clear();
    } catch (e: any) { toast(e.message, "err"); }
  };

  const zip = async () => {
    const ready = selection.selected.filter(id => have.find(v => v.id === id)?.has_audio);
    if (!ready.length) { toast("None of the selected videos have extracted audio yet.", "info"); return; }
    try { await api.post("/api/zip", { ids: ready }); toast("Preparing the ZIP. It appears below when ready.", "info"); }
    catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <div>
      <PageHeader icon={Waveform} title="Extract audio"
        blurb="Speech models only need the sound, not the picture. This step converts each downloaded video into a clean WAV sound file."
        points={[
          { icon: Waveform, text: <>Select videos below and press <strong>Extract audio</strong>. Each becomes a 16 kHz mono WAV, the exact format speech models expect.</> },
          { icon: DownloadSimple, text: "Play any extracted audio right here to check it, or download the WAV file to your computer." },
          { icon: Trash, text: "Short on disk space? Delete the video files after extraction. The audio stays, and videos can be re-downloaded anytime." },
        ]} />

      <SelectableList
        items={have}
        getId={v => v.id}
        pageSize={8}
        selection={selection}
        toolbar={
          <>
            <button className="btn-ghost btn-sm" onClick={zip} disabled={!selection.count}>
              <FileZip size={14} weight="duotone" /> ZIP selected audio
            </button>
            <button className="btn-danger-ghost btn-sm" disabled={!selection.count} onClick={() => setDeleteIds(selection.selected)}>
              <Trash size={14} /> Delete files…
            </button>
            <button className="btn-primary btn-sm" disabled={!selection.count} onClick={() => extract(selection.selected)}>
              <Waveform size={14} weight="bold" /> Extract audio ({selection.count})
            </button>
          </>
        }
        empty={
          <EmptyState icon={Waveform} title="No downloaded videos yet"
            action={<button className="btn-primary btn-sm" onClick={() => navigate("collect")}>Go to Collect</button>}>
            First collect and download some videos. They will appear here, ready for audio extraction.
          </EmptyState>
        }
        render={pageItems => (
          <div className="space-y-3">
            {pageItems.map(v => (
              <VideoCard key={v.id} video={v} selected={selection.sel.has(v.id)} onToggle={() => selection.toggle(v.id)}>
                {v.has_audio ? (
                  <div className="space-y-2">
                    <AudioPlayer path={v.audio!} />
                    <div className="flex flex-wrap gap-2">
                      <a className="btn-ghost btn-sm" href={mediaUrl(v.audio!)} download={`${v.id}.wav`}>
                        <DownloadSimple size={13} weight="bold" /> Download WAV
                      </a>
                      <button className="btn-danger-ghost btn-sm" onClick={() => setDeleteIds([v.id])}>
                        <Trash size={13} /> Delete files…
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="text-[12px] text-faint">No audio yet.</span>
                    <button className="btn-soft btn-sm" onClick={() => extract([v.id])}>
                      <Waveform size={13} weight="bold" /> Extract this video
                    </button>
                  </div>
                )}
              </VideoCard>
            ))}
          </div>
        )}
      />

      {exports?.audio_zip && (
        <section className="card p-4 mt-5 flex flex-wrap items-center gap-3">
          <FileZip size={22} weight="duotone" className="text-accent" />
          <div className="flex-1 min-w-40">
            <div className="text-[13.5px] font-semibold">Your audio ZIP is ready</div>
            <div className="text-[12px] text-soft">{fmtBytes(exports.audio_zip.size)} of WAV files</div>
          </div>
          <a className="btn-primary btn-sm" href={audioZipUrl()} download>
            <DownloadSimple size={14} weight="bold" /> Download ZIP
          </a>
        </section>
      )}

      <DeleteFilesModal ids={deleteIds} onClose={() => setDeleteIds(null)} onDone={load} />
    </div>
  );
}