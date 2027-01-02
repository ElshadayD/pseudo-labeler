import { useEffect, useMemo, useState } from "react";
import { DownloadSimple, Link, MagnifyingGlass, Tray } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useApp } from "../lib/store";
import { useSelection } from "../lib/useSelection";
import type { Video } from "../lib/types";
import { PageHeader } from "../components/PageHeader";
import { SelectableList } from "../components/SelectableList";
import { VideoCard } from "../components/VideoCard";
import { EmptyState, Spinner } from "../components/ui";

export function CollectPage() {
  const { dataVersion, toast, snap, setActivityOpen } = useApp();
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [url, setUrl] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    api.get<Video[]>("/api/videos").then(setVideos).catch(e => toast(e.message, "err"));
  }, [dataVersion]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (videos ?? []).filter(v => !q || v.title.toLowerCase().includes(q) || v.id.toLowerCase().includes(q));
  }, [videos, search]);

  const selection = useSelection(filtered.map(v => v.id));
  const fetchJob = snap?.jobs.active.find(j => j.kind === "fetch");
  const notDownloaded = (videos ?? []).filter(v => !v.has_video);

  const fetchChannel = async () => {
    if (!url.trim()) return;
    try {
      await api.post("/api/fetch", { url: url.trim() });
      toast("Reading the channel. Progress is in Activity.", "info");
      setUrl("");
    } catch (e: any) { toast(e.message, "err"); }
  };

  const download = async (ids: string[]) => {
    if (!ids.length) return;
    try {
      const r = await api.post<{ queued: number; skipped: number }>("/api/download", { ids });
      toast(r.queued
        ? `${r.queued} download${r.queued > 1 ? "s" : ""} queued${r.skipped ? `, ${r.skipped} already downloaded` : ""}.`
        : "All of those are already downloaded.", r.queued ? "ok" : "info");
      selection.clear();
    } catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <div>
      <PageHeader icon={Tray} title="Collect videos"
        blurb="Start with a YouTube channel (or a single video). The app lists what it finds, and you choose what to download."
        points={[
          { icon: Link, text: <>Paste a channel link like <span className="mono">youtube.com/@channel</span> and press Fetch. Playlists and single video links work too.</> },
          { icon: MagnifyingGlass, text: "The channel is read in the background; videos appear below as they are found. Watch progress in Activity." },
          { icon: DownloadSimple, text: "Select the videos you want and download them. Already-downloaded videos are skipped automatically." },
        ]} />

      <section className="card p-4 mb-5">
        <label className="label" htmlFor="channel-url">YouTube channel, playlist or video link</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input id="channel-url" className="input flex-1" placeholder="https://www.youtube.com/@channel"
            value={url} onChange={e => setUrl(e.target.value)}
            onKeyDown={e => e.key === "Enter" && fetchChannel()} spellCheck={false} />
          <button className="btn-primary" onClick={fetchChannel} disabled={!url.trim()}>
            <MagnifyingGlass size={16} weight="bold" /> Fetch videos
          </button>
        </div>
        <p className="help mt-2">The app reads the channel's videos, shorts and live streams. Nothing is downloaded until you choose.</p>
        {fetchJob && (
          <button onClick={() => setActivityOpen(true)} className="mt-3 flex items-center gap-2 text-[13px] text-accent font-semibold">
            <Spinner className="w-4 h-4" /> {fetchJob.note || "Reading channel…"}
          </button>
        )}
      </section>

      {videos === null ? (
        <div className="grid md:grid-cols-2 gap-3">
          {[0, 1, 2, 3].map(i => <div key={i} className="h-28 rounded-2xl bg-line/40 animate-pulse" />)}
        </div>
      ) : (
        <SelectableList
          items={filtered}
          getId={v => v.id}
          pageSize={12}
          selection={selection}
          toolbar={
            <>
              <div className="relative">
                <MagnifyingGlass size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
                <input className="input py-1.5! pl-8! w-44! text-[13px]" placeholder="Search titles…"
                  value={search} onChange={e => setSearch(e.target.value)} aria-label="Search videos" />
              </div>
              <button className="btn-ghost btn-sm" disabled={!notDownloaded.length}
                onClick={() => download(notDownloaded.map(v => v.id))}>
                Download all ({notDownloaded.length})
              </button>
              <button className="btn-primary btn-sm" disabled={!selection.count}
                onClick={() => download(selection.selected)}>
                <DownloadSimple size={14} weight="bold" /> Download selected ({selection.count})
              </button>
            </>
          }
          empty={
            search ? (
              <EmptyState icon={MagnifyingGlass} title="No matches">
                No video titles match "{search}". Try a different word.
              </EmptyState>
            ) : (
              <EmptyState icon={Tray} title="No videos yet"
                action={<button className="btn-primary btn-sm" onClick={() => document.getElementById("channel-url")?.focus()}>Paste a channel link above</button>}>
                Paste a YouTube channel link at the top and press <strong>Fetch videos</strong>.
                Every video on the channel will appear here, ready to pick and download.
              </EmptyState>
            )
          }
          render={pageItems => (
            <div className="grid md:grid-cols-2 gap-3">
              {pageItems.map(v => (
                <VideoCard key={v.id} video={v} selected={selection.sel.has(v.id)} onToggle={() => selection.toggle(v.id)} />
              ))}
            </div>
          )}
        />
      )}
    </div>
  );
}