import { useState } from "react";
import { List, Waveform } from "@phosphor-icons/react";
import { MotionConfig, motion } from "motion/react";
import { AppProvider, useApp } from "./lib/store";
import type { Route } from "./lib/types";
import { Sidebar, Topbar } from "./components/Chrome";
import { ActivityDrawer } from "./components/ActivityDrawer";
import { SettingsModal } from "./components/SettingsModal";
import { HelpModal } from "./components/HelpModal";
import { ProjectsModal } from "./components/ProjectsModal";
import { AuthPage } from "./components/AuthPage";
import { CreateFirstProject } from "./components/CreateProject";
import { Toasts } from "./components/Toasts";
import { Spinner } from "./components/ui";
import { HomePage } from "./pages/HomePage";
import { CollectPage } from "./pages/CollectPage";
import { AudioPage } from "./pages/AudioPage";
import { ClipsPage } from "./pages/ClipsPage";
import { TranscribePage } from "./pages/TranscribePage";
import { ExportPage } from "./pages/ExportPage";

const PAGES: Record<Route, { title: string; component: () => JSX.Element }> = {
  home: { title: "Start here", component: HomePage },
  collect: { title: "Collect videos", component: CollectPage },
  audio: { title: "Extract audio", component: AudioPage },
  clips: { title: "Cut into clips", component: ClipsPage },
  transcribe: { title: "Transcribe", component: TranscribePage },
  export: { title: "Export dataset", component: ExportPage },
};

function Splash() {
  return (
    <div className="min-h-dvh flex items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-soft">
        <div className="w-14 h-14 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shadow-sm">
          <Waveform size={28} weight="bold" />
        </div>
        <Spinner className="w-5 h-5" />
      </div>
    </div>
  );
}

function Shell() {
  const { route, user, authReady, projects, projectId } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!authReady) return <Splash />;
  if (!user) return <><AuthPage /><Toasts /></>;
  if (!projects.length || !projectId) return <><CreateFirstProject /><ProjectsModal /><Toasts /></>;

  const page = PAGES[route];
  const Page = page.component;
  return (
    <div className="flex min-h-dvh">
      <Sidebar mobileOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar title={page.title} menuButton={
          <button className="lg:hidden btn-ghost btn-sm px-2!" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <List size={18} weight="bold" />
          </button>
        } />
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 lg:px-8 py-6 lg:py-8">
          <motion.div key={route + projectId} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
            <Page />
          </motion.div>
        </main>
        <footer className="px-4 lg:px-8 py-4 text-[11px] text-faint border-t border-line">
          ASR Dataset Studio runs locally on your computer. Your files stay in the workspace folder next to the app.
        </footer>
      </div>
      <ActivityDrawer />
      <SettingsModal />
      <HelpModal />
      <ProjectsModal />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <Shell />
      </AppProvider>
    </MotionConfig>
  );
}