import { useEffect, useMemo, useState } from "react";
import { Brain, Globe, Microphone, SpeakerX, Trash } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { LANGUAGES } from "../lib/languages";
import { useApp } from "../lib/store";
import { useSelection } from "../lib/useSelection";
import type { Segment } from "../lib/types";
import { ModelPicker } from "../components/ModelPicker";
import { PageHeader } from "../components/PageHeader";
import { SegmentCard } from "../components/SegmentCard";
import { SelectableList } from "../components/SelectableList";
import { Chip, EmptyState, Slider, Term, Toggle } from "../components/ui";

type Filter = "all" | "missing" | "done" | "failed";

export function TranscribePage() {
  const { dataVersion, toast, snap, settings, setSettings, navigate } = useApp();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [vidFilter, setVidFilter] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [silDb, setSilDb] = useState(-40);
  const [scan, setScan] = useState<{ silent: string[]; missing: number; scanned: number } | null>(null);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    api.get<Segment[]>("/api/segments").then(setSegments).catch(() => {});
  }, [dataVersion]);

  const filtered = useMemo(() => segments.filter(s => {
    if (vidFilter && s.vid !== vidFilter) return false;
    if (filter === "missing") return !s.text?.trim();
    if (filter === "done") return !!s.text?.trim();
    if (filter === "failed") return !!s.error;
    return true;
  }), [segments, filter, vidFilter]);
  const selection = useSelection(filtered.map(s => s.id));

  const videoOptions = useMemo(() => {
    const seen = new Map<string, string>();
    segments.forEach(s => seen.set(s.vid, s.vtitle));
    return [...seen.entries()];
  }, [segments]);

  const missingCount = segments.filter(s => !s.text?.trim()).length;
  const loaded = snap?.model.loaded;
  const device = snap?.model.device ?? snap?.health.device ?? "cpu";
  const knownLanguage = LANGUAGES.some(l => l.code === settings.language);

  const transcribe = async () => {
    try {
      const r = await api.post<{ queued: number; skipped: number }>("/api/transcribe", {
        ids: selection.selected, model: settings.model || undefined, batch: settings.batch, overwrite,
        language: settings.language || undefined, task: settings.task,
      });
      toast(r.queued
        ? `${r.queued} clip${r.queued > 1 ? "s" : ""} queued for transcription${r.skipped ? `, ${r.skipped} already have text` : ""}. Watch Activity.`
        : "All selected clips already have text. Turn on overwrite to redo them.", r.queued ? "ok" : "info");
      selection.clear();
    } catch (e: any) { toast(e.message, "err"); }
  };

  const retranscribe = async (id: string) => {
    try {
      await api.post("/api/retranscribe", { id, model: settings.model || undefined, language: settings.language || undefined, task: settings.task });
      toast("Clip queued for a fresh transcript.", "info");
    } catch (e: any) { toast(e.message, "err"); }
  };

  const deleteSegs = async (ids: string[]) => {
    try { await api.post("/api/segments/delete", { ids }); toast(`${ids.length} clip${ids.length > 1 ? "s" : ""} deleted. Restore below if needed.`, "info"); selection.clear(); setScan(null); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const restore = async () => {
    try { const r = await api.post<{ restored: number }>("/api/segments/restore"); toast(`${r.restored} clips restored.`); }
    catch (e: any) { toast(e.message, "err"); }
  };

  const scanSilence = async () => {
    setScanning(true);
    try {
      const r = await api.post<{ silent: string[]; missing: number; scanned: number }>("/api/segments/scan-silence", {
        ids: selection.selected, thresh_db: silDb,
      });
      setScan(r);
    } catch (e: any) { toast(e.message, "err"); }
    setScanning(false);
  };

  const prepareModel = async () => {
    try { await api.post("/api/model/load", { model: settings.model || undefined }); toast("Preparing the model. Watch Activity.", "info"); }
    catch (e: any) { toast(e.message, "err"); }
  };

  const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: `All (${segments.length})` },
    { key: "missing", label: `Need text (${missingCount})` },
    { key: "done", label: `Have text (${segments.length - missingCount})` },
    { key: "failed", label: `Failed (${segments.filter(s => s.error).length})` },
  ];

  return (
    <div>
      <PageHeader icon={Microphone} title="Transcribe"
        blurb="The speech model listens to each clip and writes down what it hears, in any language. Your job is to check the text and fix mistakes. Every edit saves automatically."
        points={[
          { icon: Brain, text: <>Pick any Whisper model: the built-in one, a <Term>Hugging Face</Term> model for your language, or a folder uploaded from your computer. It downloads once on first use.</> },
          { icon: Globe, text: "Set the spoken language (or leave it on auto-detect). You can also translate speech into English instead of transcribing it." },
          { icon: Microphone, text: "Select clips and press Transcribe. Text appears in each clip's box as it finishes; edit it anytime." },
          { icon: SpeakerX, text: "Silent clips waste training time. Use the silence finder to detect and remove clips with no speech." },
        ]} />

      <section className="card p-5 mb-4">
        <div className="grid lg:grid-cols-2 gap-x-8 gap-y-6">
          <ModelPicker value={settings.model} onChange={id => setSettings({ model: id === snap?.model.default ? "" : id })} />
          <div className="space-y-5">
            <div>
              <label className="label" htmlFor="lang">Spoken language</label>
              <select id="lang" className="input" value={knownLanguage ? settings.language : "__custom"}
                onChange={e => setSettings({ language: e.target.value === "__custom" ? "en" : e.target.value })}>
                {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
                <option value="__custom">Other (type a code)…</option>
              </select>
              {!knownLanguage && (
                <input className="input mono mt-2" value={settings.language} placeholder="language code, e.g. yo"
                  onChange={e => setSettings({ language: e.target.value.trim().toLowerCase() })} aria-label="Custom language code" />
              )}
              <p className="help mt-1.5">Auto-detect works well. Setting the language explicitly improves accuracy for short clips.</p>
            </div>
            <div>
              <label className="label" htmlFor="task">What should the model write?</label>
              <select id="task" className="input" value={settings.task} onChange={e => setSettings({ task: e.target.value as any })}>
                <option value="transcribe">Transcribe: write the speech in its own language</option>
                <option value="translate">Translate: write the speech in English</option>
              </select>
            </div>
            <Slider label={<Term>Batch size</Term>} value={settings.batch} min={1} max={16} onChange={v => setSettings({ batch: v })}
              help={device === "cuda" ? "GPU detected: 4 to 8 is much faster." : "On CPU keep this at 1."} />
            <Toggle checked={overwrite} onChange={setOverwrite} label="Overwrite existing transcripts"
              help="Re-transcribe clips that already have text. Warning: this replaces your manual edits too." />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-6 pt-4 border-t border-line">
          <button className="btn-primary" disabled={!selection.count} onClick={transcribe}>
            <Microphone size={16} weight="bold" /> Transcribe selected ({selection.count})
          </button>
          <button className="btn-ghost btn-sm" disabled={!missingCount}
            onClick={() => { selection.add(segments.filter(s => !s.text?.trim()).map(s => s.id)); toast("All clips without text are now selected.", "info"); }}>
            Select all {missingCount} without text
          </button>
          <div className="ml-auto flex items-center gap-2">
            {loaded ? <Chip tone="ok">Model ready on {device.toUpperCase()}</Chip> : (
              <>
                <Chip>Model not loaded yet</Chip>
                <button className="btn-ghost btn-sm" onClick={prepareModel}><Brain size={14} weight="duotone" /> Prepare now</button>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="card p-5 mb-6">
        <h2 className="font-semibold text-[15px] mb-1 flex items-center gap-2"><SpeakerX size={18} weight="duotone" className="text-accent" /> Find silent clips</h2>
        <p className="help mb-4">Scan the selected clips and mark the ones that are effectively silent, so you can delete them in one click.</p>
        <div className="grid md:grid-cols-[1fr_auto] gap-4 items-end">
          <Slider label={<Term term="silence threshold">Silence cutoff</Term>} value={silDb} min={-80} max={-20} onChange={setSilDb}
            format={v => `${v} dBFS`} help="Clips quieter than this are treated as silent. -40 is a good starting point." />
          <button className="btn-ghost" disabled={!selection.count || scanning} onClick={scanSilence}>
            {scanning ? "Scanning…" : `Scan selected (${selection.count})`}
          </button>
        </div>
        {scan && (
          <div className="mt-4 rounded-[10px] bg-paper border border-line px-4 py-3 flex flex-wrap items-center gap-3">
            <span className="text-[13px]">
              Found <strong>{scan.silent.length}</strong> silent of {scan.scanned} scanned
              {scan.missing > 0 && <span className="text-faint"> ({scan.missing} missing files skipped)</span>}.
            </span>
            <button className="btn-danger btn-sm" disabled={!scan.silent.length} onClick={() => deleteSegs(scan.silent)}>
              <Trash size={13} weight="bold" /> Delete {scan.silent.length} silent clips
            </button>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {FILTERS.map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className={`btn btn-sm ${filter === f.key ? "bg-accent-soft text-accent" : "btn-ghost"}`}>
            {f.label}
          </button>
        ))}
        {videoOptions.length > 1 && (
          <select className="input w-auto! py-1.5! text-[13px]" value={vidFilter} onChange={e => setVidFilter(e.target.value)} aria-label="Filter by video">
            <option value="">All videos</option>
            {videoOptions.map(([id, title]) => <option key={id} value={id}>{title.slice(0, 60)}</option>)}
          </select>
        )}
        <div className="ml-auto flex gap-2">
          {(snap?.stats.deleted ?? 0) > 0 && (
            <button className="btn-ghost btn-sm" onClick={restore}>Restore {snap!.stats.deleted} deleted</button>
          )}
          <button className="btn-danger-ghost btn-sm" disabled={!selection.count} onClick={() => deleteSegs(selection.selected)}>
            <Trash size={14} /> Delete selected
          </button>
        </div>
      </div>

      <SelectableList
        items={filtered}
        getId={s => s.id}
        pageSize={8}
        selection={selection}
        empty={
          segments.length === 0 ? (
            <EmptyState icon={Microphone} title="No clips to transcribe"
              action={<button className="btn-primary btn-sm" onClick={() => navigate("clips")}>Go to Cut clips</button>}>
              Cut your sound files into clips first. They will appear here, each with a player and a text box.
            </EmptyState>
          ) : (
            <EmptyState icon={Microphone} title="No clips match this filter">
              Try a different filter above.
            </EmptyState>
          )
        }
        render={pageItems => (
          <div className="space-y-3">
            {pageItems.map(s => (
              <SegmentCard key={s.id} segment={s} editor selected={selection.sel.has(s.id)}
                onToggle={() => selection.toggle(s.id)} onDelete={() => deleteSegs([s.id])}
                onRetranscribe={() => retranscribe(s.id)} />
            ))}
          </div>
        )}
      />
    </div>
  );
}