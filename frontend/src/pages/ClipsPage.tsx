import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Scissors, Trash, Waveform } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useApp } from "../lib/store";
import { useSelection } from "../lib/useSelection";
import type { Segment, Video } from "../lib/types";
import { AudioPlayer } from "../components/AudioPlayer";
import { PageHeader } from "../components/PageHeader";
import { SegmentCard } from "../components/SegmentCard";
import { SelectableList, SelectBox } from "../components/SelectableList";
import { Chip, EmptyState, Slider, Term, Toggle } from "../components/ui";

export function ClipsPage() {
  const { dataVersion, toast, navigate, snap } = useApp();
  const [videos, setVideos] = useState<Video[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [vidFilter, setVidFilter] = useState("");

  const [maxS, setMaxS] = useState(20);
  const [minS, setMinS] = useState(2);
  const [useSilence, setUseSilence] = useState(true);
  const [threshDb, setThreshDb] = useState(-40);
  const [minSil, setMinSil] = useState(0.3);
  const [replace, setReplace] = useState(false);

  useEffect(() => {
    api.get<Video[]>("/api/videos").then(setVideos).catch(() => {});
    api.get<Segment[]>("/api/segments").then(setSegments).catch(() => {});
  }, [dataVersion]);

  const withAudio = useMemo(() => videos.filter(v => v.has_audio), [videos]);
  const audioSel = useSelection(withAudio.map(v => v.id));
  const filteredSegs = useMemo(() => segments.filter(s => !vidFilter || s.vid === vidFilter), [segments, vidFilter]);
  const segSel = useSelection(filteredSegs.map(s => s.id));
  const segJob = snap?.jobs.active.find(j => j.kind === "segment");

  const cut = async () => {
    try {
      const r = await api.post<{ queued: number }>("/api/segment", {
        ids: audioSel.selected, max_s: maxS, min_s: minS,
        use_silence: useSilence, thresh_db: threshDb, min_sil: minSil, replace,
      });
      toast(r.queued ? `Cutting ${r.queued} file${r.queued > 1 ? "s" : ""} into clips. Watch progress in Activity.` : "Nothing to cut.", r.queued ? "ok" : "info");
      audioSel.clear();
    } catch (e: any) { toast(e.message, "err"); }
  };

  const deleteSegs = async (ids: string[]) => {
    try { await api.post("/api/segments/delete", { ids }); toast(`${ids.length} clip${ids.length > 1 ? "s" : ""} deleted. You can restore below.`, "info"); segSel.clear(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const restore = async () => {
    try { const r = await api.post<{ restored: number }>("/api/segments/restore"); toast(`${r.restored} clips restored.`); }
    catch (e: any) { toast(e.message, "err"); }
  };

  const videoOptions = useMemo(() => {
    const seen = new Map<string, string>();
    segments.forEach(s => seen.set(s.vid, s.vtitle));
    return [...seen.entries()];
  }, [segments]);

  return (
    <div>
      <PageHeader icon={Scissors} title="Cut into clips"
        blurb="Speech models train on short utterances, not hour-long recordings. This step splits each sound file into clips of a few seconds, ideally at natural pauses."
        points={[
          { icon: Scissors, text: "Choose the longest and shortest a clip may be. The cutter never loses audio: every second ends up in exactly one clip." },
          { icon: Waveform, text: <>With <strong>cut at pauses</strong> on, the app looks for quiet moments (<Term>dBFS</Term> below the threshold) and cuts there, so words are not chopped in half.</> },
          { icon: ArrowRight, text: "When cutting finishes, the clips appear below. Listen to them, delete bad ones, then continue to Transcribe." },
        ]} />

      <section className="card p-5 mb-5">
        <h2 className="font-semibold text-[15px] mb-4">Cutting settings</h2>
        <div className="grid md:grid-cols-2 gap-x-8 gap-y-5">
          <Slider label="Longest clip" value={maxS} min={5} max={30} onChange={v => { setMaxS(v); if (minS > v / 2) setMinS(v / 2); }}
            format={v => `${v}s`} help="Most training works best with clips of 5 to 20 seconds." />
          <Slider label="Shortest clip" value={minS} min={0.5} max={maxS / 2} step={0.5} onChange={setMinS}
            format={v => `${v}s`} help="Pieces shorter than this get merged into a neighbor." />
          <div className="space-y-4">
            <Toggle checked={useSilence} onChange={setUseSilence} label="Cut at pauses (recommended)"
              help="Prefer cutting where the speaker briefly stops, instead of mid-word." />
            <Toggle checked={replace} onChange={setReplace} label="Re-cut files that are already done"
              help="Warning: this discards their existing clips and any transcripts you wrote." />
          </div>
          <div className="space-y-5">
            <Slider label={<Term term="silence threshold">Quietness that counts as a pause</Term>} value={threshDb} min={-70} max={-15}
              onChange={setThreshDb} format={v => `${v} dBFS`} disabled={!useSilence}
              help="More negative = only very quiet moments count. -40 suits most recordings." />
            <Slider label="Shortest pause" value={minSil} min={0.1} max={1.5} step={0.1} onChange={setMinSil}
              format={v => `${v.toFixed(1)}s`} disabled={!useSilence}
              help="A pause must last at least this long to be used as a cut point." />
          </div>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="font-semibold text-[15px] mb-3">Sound files ready to cut</h2>
        <SelectableList
          items={withAudio}
          getId={v => v.id}
          pageSize={6}
          selection={audioSel}
          toolbar={
            <button className="btn-primary btn-sm" disabled={!audioSel.count} onClick={cut}>
              <Scissors size={14} weight="bold" /> Cut selected into clips ({audioSel.count})
            </button>
          }
          empty={
            <EmptyState icon={Waveform} title="No sound files yet"
              action={<button className="btn-primary btn-sm" onClick={() => navigate("audio")}>Go to Extract audio</button>}>
              Extract audio from your videos first. The sound files will appear here.
            </EmptyState>
          }
          render={pageItems => (
            <div className="space-y-2.5">
              {pageItems.map(v => (
                <div key={v.id} className={`card p-3.5 ${audioSel.sel.has(v.id) ? "border-accent" : ""}`}>
                  <div className="flex items-center gap-3 mb-2">
                    <SelectBox checked={audioSel.sel.has(v.id)} onChange={() => audioSel.toggle(v.id)} label={`Select ${v.title}`} />
                    <span className="text-[13px] font-semibold truncate flex-1" title={v.title}>{v.title}</span>
                    {v.segments > 0 ? <Chip tone="ok">{v.segments} clips</Chip> : <Chip>Not cut yet</Chip>}
                  </div>
                  <AudioPlayer path={v.audio!} compact />
                </div>
              ))}
            </div>
          )}
        />
        {segJob && <p className="text-[13px] text-accent font-semibold mt-3">Cutting in progress: {segJob.note || "working…"}</p>}
      </section>

      <section>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <h2 className="font-semibold text-[15px]">Your clips <span className="text-faint font-normal">({filteredSegs.length})</span></h2>
          {videoOptions.length > 1 && (
            <select className="input w-auto! py-1.5! text-[13px]" value={vidFilter} onChange={e => setVidFilter(e.target.value)} aria-label="Filter clips by video">
              <option value="">All videos</option>
              {videoOptions.map(([id, title]) => <option key={id} value={id}>{title.slice(0, 60)}</option>)}
            </select>
          )}
          <div className="ml-auto flex gap-2">
            {(snap?.stats.deleted ?? 0) > 0 && (
              <button className="btn-ghost btn-sm" onClick={restore}>Restore {snap!.stats.deleted} deleted</button>
            )}
            <button className="btn-soft btn-sm" onClick={() => navigate("transcribe")} disabled={!segments.length}>
              Continue to Transcribe <ArrowRight size={14} weight="bold" />
            </button>
          </div>
        </div>
        <SelectableList
          items={filteredSegs}
          getId={s => s.id}
          pageSize={10}
          selection={segSel}
          toolbar={
            <button className="btn-danger-ghost btn-sm" disabled={!segSel.count} onClick={() => deleteSegs(segSel.selected)}>
              <Trash size={14} /> Delete selected ({segSel.count})
            </button>
          }
          empty={
            <EmptyState icon={Scissors} title="No clips yet">
              Select sound files above and press <strong>Cut selected into clips</strong>.
              Every clip will appear here with its own player.
            </EmptyState>
          }
          render={pageItems => (
            <div className="space-y-2.5">
              {pageItems.map(s => (
                <SegmentCard key={s.id} segment={s} selected={segSel.sel.has(s.id)}
                  onToggle={() => segSel.toggle(s.id)} onDelete={() => deleteSegs([s.id])} />
              ))}
            </div>
          )}
        />
      </section>
    </div>
  );
}