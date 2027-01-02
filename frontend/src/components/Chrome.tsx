import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Brain, Cpu, Folders, GearSix, House, Microphone, Moon, Package, Pulse, Question,
  Scissors, SignOut, Sun, Tray, UserCircle, Waveform, X, type Icon,
} from "@phosphor-icons/react";
import { useApp } from "../lib/store";
import type { Route } from "../lib/types";
import { Chip } from "./ui";
import { ProjectSwitcher } from "./ProjectSwitcher";

const NAV: { route: Route; label: string; sub: string; icon: Icon }[] = [
  { route: "home", label: "Start here", sub: "Overview and next step", icon: House },
  { route: "collect", label: "Collect", sub: "Find and download videos", icon: Tray },
  { route: "audio", label: "Extract audio", sub: "Get clean sound files", icon: Waveform },
  { route: "clips", label: "Cut clips", sub: "Split into short pieces", icon: Scissors },
  { route: "transcribe", label: "Transcribe", sub: "Turn speech into text", icon: Microphone },
  { route: "export", label: "Export", sub: "Package your dataset", icon: Package },
];

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 h-16 border-b border-line shrink-0">
      <div className="w-9 h-9 rounded-xl bg-accent text-accent-ink flex items-center justify-center shrink-0">
        <Waveform size={20} weight="bold" />
      </div>
      <div className="leading-tight">
        <div className="font-display font-semibold text-[15px]">ASR Dataset Studio</div>
        <div className="text-[11px] text-faint">YouTube to speech dataset</div>
      </div>
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { snap, route, navigate } = useApp();
  const counts: Partial<Record<Route, number>> = {
    collect: snap?.stats.videos,
    audio: snap?.stats.audio,
    clips: snap?.stats.segments,
    transcribe: snap?.stats.transcribed,
    export: snap?.stats.exports,
  };
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
      {NAV.map(item => {
        const active = route === item.route;
        const count = counts[item.route];
        return (
          <button key={item.route}
            onClick={() => { navigate(item.route); onNavigate?.(); }}
            aria-current={active ? "page" : undefined}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${active ? "bg-accent-soft text-accent shadow-[inset_3px_0_0_0_var(--accent)]" : "text-soft hover:bg-paper hover:text-ink"}`}>
            <item.icon size={20} weight={active ? "fill" : "duotone"} className="shrink-0" />
            <span className="flex-1 min-w-0">
              <span className={`block text-[13.5px] font-semibold leading-tight ${active ? "" : "text-ink"}`}>{item.label}</span>
              <span className="block text-[11px] text-faint leading-tight mt-0.5">{item.sub}</span>
            </span>
            {count ? <span className={`mono text-[11px] font-semibold ${active ? "text-accent" : "text-faint"}`}>{count}</span> : null}
          </button>
        );
      })}
    </nav>
  );
}

function ActivityNavButton() {
  const { snap, setActivityOpen } = useApp();
  const active = snap?.jobs.active ?? [];
  const running = active.filter(j => j.status === "running").length;
  return (
    <div className="px-3 pb-2">
      <button onClick={() => setActivityOpen(true)}
        className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors border ${running ? "border-accent/30 bg-accent-soft text-accent" : "border-line bg-paper text-soft hover:text-ink hover:border-faint"}`}>
        <Pulse size={20} weight={running ? "fill" : "duotone"} className={running ? "animate-pulse" : ""} />
        <span className="flex-1">
          <span className={`block text-[13.5px] font-semibold leading-tight ${running ? "" : "text-ink"}`}>Activity</span>
          <span className="block text-[11px] text-faint leading-tight mt-0.5">
            {snap?.paused ? "Paused" : running ? `${running} task${running > 1 ? "s" : ""} running` : active.length ? `${active.length} waiting` : "Live task progress"}
          </span>
        </span>
        {active.length > 0 && (
          <span className="mono text-[11px] font-bold bg-accent text-accent-ink rounded-full min-w-5 h-5 px-1 flex items-center justify-center">{active.length}</span>
        )}
      </button>
    </div>
  );
}

function SystemFooter() {
  const { snap, setSettingsOpen } = useApp();
  const device = snap?.model.device ?? snap?.health.device ?? "cpu";
  return (
    <div className="px-4 py-4 border-t border-line space-y-2.5 shrink-0">
      <div className="flex items-center gap-2 text-[12px] text-soft">
        {device === "cuda" ? <Brain size={15} weight="duotone" className="text-accent" /> : <Cpu size={15} weight="duotone" />}
        <span>{device === "cuda" ? "GPU accelerated" : "Running on CPU"}</span>
        {snap?.model.loaded && <Chip tone="ok">Model ready</Chip>}
      </div>
      <button className="btn-ghost btn-sm w-full" onClick={() => setSettingsOpen(true)}>
        <GearSix size={15} weight="duotone" /> Settings and system check
      </button>
    </div>
  );
}

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="hidden lg:flex flex-col w-[264px] shrink-0 border-r border-line bg-surface h-dvh sticky top-0">
        <Brand />
        <NavList />
        <ActivityNavButton />
        <SystemFooter />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
            <motion.aside className="absolute left-0 top-0 h-full w-[290px] bg-surface border-r border-line flex flex-col"
              initial={{ x: -290 }} animate={{ x: 0 }} exit={{ x: -290 }} transition={{ type: "tween", duration: 0.2 }}>
              <div className="flex items-center justify-between pr-3">
                <Brand />
                <button className="btn-ghost btn-sm px-2!" onClick={onClose} aria-label="Close menu">
                  <X size={15} weight="bold" />
                </button>
              </div>
              <NavList onNavigate={onClose} />
              <ActivityNavButton />
              <SystemFooter />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function Topbar({ title, menuButton }: { title: string; menuButton?: ReactNode }) {
  const { snap, connected, setActivityOpen, theme, toggleTheme, setHelpOpen, setSettingsOpen, user, logout, setProjectsOpen } = useApp();
  const active = snap?.jobs.active ?? [];
  const runningJobs = active.filter(j => j.status === "running");
  const running = runningJobs.length;
  const overall = running ? runningJobs.reduce((s, j) => s + j.pct, 0) / running : 0;
  const [userMenu, setUserMenu] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!userMenu) return;
    const onClick = (e: MouseEvent) => { if (userRef.current && !userRef.current.contains(e.target as Node)) setUserMenu(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [userMenu]);
  return (
    <div className="sticky top-0 z-30 h-14 bg-paper/85 backdrop-blur border-b border-line flex items-center gap-3 px-4 lg:px-8 relative">
      {menuButton}
      <span className="font-display font-semibold text-[15px] truncate hidden md:inline">{title}</span>
      <ProjectSwitcher />
      <div className="ml-auto flex items-center gap-2">
        {!connected && <Chip tone="warn">Reconnecting…</Chip>}
        <button onClick={() => setActivityOpen(true)}
          className={`btn btn-sm ${running || snap?.paused ? "bg-accent text-accent-ink shadow-sm" : "btn-ghost"}`}
          aria-label="Open activity panel">
          <Pulse size={15} weight="bold" className={running ? "animate-pulse" : ""} />
          <span className="hidden sm:inline">Activity</span>
          {snap?.paused ? (
            <span className="font-bold">Paused</span>
          ) : running ? (
            <span className="font-bold tabular-nums">{running} running</span>
          ) : active.length ? (
            <span className="font-bold tabular-nums">{active.length} waiting</span>
          ) : null}
        </button>
        <button className="btn-ghost btn-sm px-2!" onClick={toggleTheme} aria-label="Toggle light or dark theme">
          {theme === "light" ? <Moon size={16} weight="duotone" /> : <Sun size={16} weight="duotone" />}
        </button>
        <button className="btn-ghost btn-sm px-2!" onClick={() => setHelpOpen(true)} aria-label="Help and glossary">
          <Question size={16} weight="duotone" />
        </button>
        <button className="btn-ghost btn-sm px-2! lg:hidden" onClick={() => setSettingsOpen(true)} aria-label="Settings">
          <GearSix size={16} weight="duotone" />
        </button>
        <div className="relative" ref={userRef}>
          <button className="btn-ghost btn-sm px-2!" onClick={() => setUserMenu(o => !o)} aria-label="Account menu" aria-expanded={userMenu}>
            <UserCircle size={18} weight="duotone" className="text-accent" />
          </button>
          <AnimatePresence>
            {userMenu && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
                className="absolute right-0 top-full mt-2 w-52 card shadow-lg p-2 z-50">
                <div className="px-2.5 py-2 border-b border-line mb-1">
                  <div className="text-[13px] font-semibold truncate">{user?.username}</div>
                  <div className="text-[11px] text-faint">Signed in</div>
                </div>
                <button className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-soft hover:bg-paper hover:text-ink"
                  onClick={() => { setProjectsOpen(true); setUserMenu(false); }}>
                  <Folders size={16} weight="duotone" /> Manage projects
                </button>
                <button className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-danger hover:bg-danger-soft"
                  onClick={() => { setUserMenu(false); logout(); }}>
                  <SignOut size={16} weight="duotone" /> Sign out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      {running > 0 && (
        <div className="absolute bottom-0 left-0 h-[2.5px] bg-accent transition-[width] duration-700 ease-out"
          style={{ width: `${Math.min(100, overall * 100)}%` }} aria-hidden />
      )}
    </div>
  );
}