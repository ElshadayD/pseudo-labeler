import { useEffect, useMemo, useState } from "react";
import {
  BracketsCurly, CheckCircle, CloudArrowUp, DownloadSimple, FileAudio, ListBullets,
  Package, Table, TextT, Trash, WarningCircle, type Icon,
} from "@phosphor-icons/react";
import { api, exportUrl } from "../lib/api";
import { fmtBytes, fmtDateTime } from "../lib/format";
import { useApp } from "../lib/store";
import { useSelection } from "../lib/useSelection";
import type { ExportsInfo, ValidatedSegment } from "../lib/types";
import { AudioPlayer } from "../components/AudioPlayer";
import { PageHeader } from "../components/PageHeader";
import { SelectableList, SelectBox } from "../components/SelectableList";
import { TranscriptEditor } from "../components/TranscriptEditor";
import { Chip, EmptyState, ErrorNote, Stat } from "../components/ui";

const FORMAT_META: Record<string, { icon: Icon; desc: string; file: string }> = {
  "CSV": { icon: Table, desc: "Spreadsheet rows: file name, transcript, length and source. Opens in Excel.", file: "dataset.csv" },
  "JSON": { icon: BracketsCurly, desc: "One structured record per clip. Easy to read from any programming language.", file: "dataset.json" },
  "JSONL": { icon: ListBullets, desc: "One JSON record per line. The most common format for machine-learning pipelines.", file: "dataset.jsonl" },
  "TXT": { icon: TextT, desc: "Plain lines of file name plus transcript. For Kaldi-style speech tools.", file: "dataset.txt" },
  "WAV + manifest": { icon: FileAudio, desc: "ZIP with every audio clip plus a manifest listing them. The complete, self-contained package.", file: "wav_manifest.zip" },
  "Hugging Face": { icon: CloudArrowUp, desc: "Ready to upload to huggingface.co and share. Audio is embedded in parquet files.", file: "huggingface.zip" },
};

const FIX_HINTS: [RegExp, string][] = [
  [/empty transcript/, "Write the text in the box below, or transcribe this clip in the Transcribe step."],
  [/audio file missing/, "The clip file is gone. Re-cut the source video in the Cut clips step."],
  [/not 16 kHz mono|bad duration|corrupted/, "Something is wrong with the audio. Re-cut the source video in the Cut clips step."],
];

function fixHint(problem: string): string {
  return FIX_HINTS.find(([re]) => re.test(problem))?.[1] ?? "Check this clip in the Transcribe step.";
}

export function ExportPage() {
  const { dataVersion, toast, navigate } = useApp();
  const [good, setGood] = useState<ValidatedSegment[] | null>(null);
  const [bad, setBad] = useState<ValidatedSegment[]>([]);
  const [exports, setExports] = useState<ExportsInfo | null>(null);
  const [formats, setFormats] = useState<Set<string>>(new Set(Object.keys(FORMAT_META)));
  const [showBad, setShowBad] = useState(true);

  useEffect(() => {
    api.get<{ good: ValidatedSegment[]; bad: ValidatedSegment[] }>("/api/validate")
      .then(r => { setGood(r.good); setBad(r.bad); })
      .catch(e => toast(e.message, "err"));
    api.get<ExportsInfo>("/api/exports").then(setExports).catch(() => {});
  }, [dataVersion]);

  const badSel = useSelection(bad.map(b => b.id));
  const minutes = useMemo(() => (good ?? []).reduce((s, r) => s + r.dur, 0) / 60, [good]);

  const build = async () => {
    try {
      await api.post("/api/export", { formats: [...formats] });
      toast("Building your export. Watch Activity; downloads appear below when ready.", "info");
    } catch (e: any) { toast(e.message, "err"); }
  };

  const deleteSegs = async (ids: string[]) => {
    try { await api.post("/api/segments/delete", { ids }); toast(`${ids.length} clip${ids.length > 1 ? "s" : ""} removed from the dataset.`, "info"); badSel.clear(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const restore = async () => {
    try { const r = await api.post<{ restored: number }>("/api/segments/restore"); toast(`${r.restored} clips restored.`); }
    catch (e: any) { toast(e.message, "err"); }
  };

  const toggleFormat = (f: string) => setFormats(prev => {
    const n = new Set(prev);
    n.has(f) ? n.delete(f) : n.add(f);
    return n;
  });

  return (
    <div>
      <PageHeader icon={Package} title="Export your dataset"
        blurb="The final step. Every clip is checked, then the good ones are packaged with their transcripts into files you can train with or share."
        points={[
          { icon: CheckCircle, text: "A clip is ready when its audio exists, is 16 kHz mono, lasts 0.1 to 30 seconds, and has a non-empty transcript." },
          { icon: WarningCircle, text: "Clips with problems are listed with a plain-language reason and a fix. They are simply left out until fixed." },
          { icon: DownloadSimple, text: "Pick the formats you need, build the export, and download the files. Each export is kept, so you can build several versions." },
        ]} />

      {good === null ? (
        <div className="h-24 rounded-2xl bg-line/40 animate-pulse mb-6" />
      ) : (
        <section className="card p-5 mb-6">
          <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
            <Stat label="Ready to export" value={<span className="text-accent">{good.length}</span>} />
            <Stat label="Need attention" value={bad.length ? <span className="text-warn">{bad.length}</span> : "0"} />
            <Stat label="Audio minutes" value={minutes.toFixed(1)} />
            <div className="ml-auto">
              <button className="btn-primary" disabled={!good.length || !formats.size} onClick={build}>
                <Package size={16} weight="bold" /> Build export
              </button>
            </div>
          </div>
          {!good.length && (
            <p className="help mt-4">
              No ready clips yet. Collect videos, extract audio, cut clips and transcribe them first.
              <button className="text-accent font-semibold ml-1" onClick={() => navigate("home")}>See the workflow</button>
            </p>
          )}
        </section>
      )}

      {bad.length > 0 && (
        <section className="mb-6">
          <button className="flex items-center gap-2 mb-3 font-semibold text-[15px]" onClick={() => setShowBad(v => !v)} aria-expanded={showBad}>
            <WarningCircle size={18} weight="fill" className="text-warn" />
            {bad.length} clip{bad.length > 1 ? "s" : ""} need attention
            <span className="text-[12px] text-faint font-normal">{showBad ? "(hide)" : "(show)"}</span>
          </button>
          {showBad && (
            <SelectableList
              items={bad}
              getId={b => b.id}
              pageSize={6}
              selection={badSel}
              toolbar={
                <>
                  <button className="btn-danger-ghost btn-sm" disabled={!badSel.count} onClick={() => deleteSegs(badSel.selected)}>
                    <Trash size={14} /> Remove selected from dataset
                  </button>
                  <button className="btn-ghost btn-sm" onClick={() => navigate("transcribe")}>Open Transcribe</button>
                </>
              }
              render={pageItems => (
                <div className="space-y-3">
                  {pageItems.map(b => (
                    <div key={b.id} className={`card p-4 ${badSel.sel.has(b.id) ? "border-accent" : ""}`}>
                      <div className="flex items-start gap-3">
                        <div className="pt-0.5"><SelectBox checked={badSel.sel.has(b.id)} onChange={() => badSel.toggle(b.id)} label={`Select ${b.id}`} /></div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="mono text-faint">{b.id}.wav</span>
                            <Chip tone="warn">{b.problem}</Chip>
                            <span className="text-[11px] text-faint truncate max-w-52" title={b.title}>{b.title}</span>
                            <button className="btn-danger-ghost btn-sm px-2! ml-auto" onClick={() => deleteSegs([b.id])} aria-label={`Remove ${b.id}`}>
                              <Trash size={13} />
                            </button>
                          </div>
                          <p className="help mb-2">{fixHint(b.problem)}</p>
                          <AudioPlayer path={b.path} compact />
                          {/empty transcript/.test(b.problem) && (
                            <div className="mt-2.5"><TranscriptEditor segment={b} /></div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            />
          )}
        </section>
      )}

      <section className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-[15px]">Export formats</h2>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm" onClick={() => setFormats(new Set(Object.keys(FORMAT_META)))}>Select all</button>
            <button className="btn-ghost btn-sm" onClick={() => setFormats(new Set())}>Clear</button>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {Object.entries(FORMAT_META).map(([name, meta]) => {
            const on = formats.has(name);
            return (
              <button key={name} onClick={() => toggleFormat(name)} aria-pressed={on}
                className={`card card-hover p-4 text-left ${on ? "border-accent bg-accent-soft/40" : "hover:border-faint"}`}>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <SelectBox checked={on} onChange={() => toggleFormat(name)} label={`Include ${name}`} />
                  <meta.icon size={19} weight="duotone" className={on ? "text-accent" : "text-faint"} />
                  <span className="font-semibold text-[14px]">{name}</span>
                </div>
                <p className="help">{meta.desc}</p>
                <p className="mono text-faint mt-1.5">{meta.file}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="font-semibold text-[15px] mb-3">Finished exports</h2>
        {exports?.runs.length ? (
          <div className="space-y-3">
            {exports.runs.map(run => (
              <div key={run.run} className="card p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <Package size={17} weight="duotone" className="text-accent" />
                  <span className="text-[13.5px] font-semibold">Export from {fmtDateTime(run.created)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {run.files.map(f => (
                    <a key={f.name} className="btn-ghost btn-sm" href={exportUrl(run.run, f.name)} download>
                      <DownloadSimple size={13} weight="bold" /> {f.name}
                      <span className="text-faint font-normal">{fmtBytes(f.size)}</span>
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={Package} title="No exports yet">
            Choose formats above and press <strong>Build export</strong>. Finished files appear here, ready to download.
          </EmptyState>
        )}
        {(exports?.runs.length ?? 0) > 0 && (
          <p className="help mt-3">Exports are also kept on disk in <span className="mono">workspace/exports</span>.</p>
        )}
      </section>
    </div>
  );
}