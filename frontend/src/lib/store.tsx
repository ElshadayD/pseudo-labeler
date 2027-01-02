import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, setApiProject } from "./api";
import type { Project, Route, Snapshot } from "./types";

export interface Toast { id: number; kind: "ok" | "err" | "info"; msg: string }
export interface Settings { model: string; batch: number; language: string; task: "transcribe" | "translate" }
export interface User { id: number; username: string }

interface Store {
  snap: Snapshot | null;
  connected: boolean;
  dataVersion: number;
  route: Route;
  navigate: (r: Route) => void;
  toasts: Toast[];
  toast: (msg: string, kind?: Toast["kind"]) => void;
  dismiss: (id: number) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  settings: Settings;
  setSettings: (s: Partial<Settings>) => void;
  activityOpen: boolean;
  setActivityOpen: (v: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;
  projectsOpen: boolean;
  setProjectsOpen: (v: boolean) => void;
  refresh: () => void;
  user: User | null;
  authReady: boolean;
  projects: Project[];
  projectId: string;
  currentProject: Project | undefined;
  login: (u: string, p: string) => Promise<void>;
  signup: (u: string, p: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProjects: () => Promise<Project[]>;
  selectProject: (id: string) => void;
  createProject: (name: string) => Promise<Project>;
  renameProject: (id: string, name: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<void>;
  resetProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
}

const Ctx = createContext<Store>(null as any);
export const useApp = () => useContext(Ctx);

const ROUTES: Route[] = ["home", "collect", "audio", "clips", "transcribe", "export"];
function routeFromHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, "") as Route;
  return ROUTES.includes(h) ? h : "home";
}
let toastId = 0;

export function AppProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [activityOpen, setActivityOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [settings, setSettingsState] = useState<Settings>(() => {
    try { return { model: "", batch: 1, language: "", task: "transcribe", ...JSON.parse(localStorage.getItem("settings") ?? "{}") }; }
    catch { return { model: "", batch: 1, language: "", task: "transcribe" }; }
  });
  const lastStats = useRef("");
  const lastRecent = useRef("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    setApiProject(projectId);
    if (projectId) localStorage.setItem("project", projectId);
  }, [projectId]);

  const applySnap = useCallback((s: Snapshot) => {
    setSnap(s);
    const statsKey = JSON.stringify(s.stats);
    const recentKey = s.jobs.recent.map(j => `${j.id}:${j.status}`).join(",");
    if (statsKey !== lastStats.current || recentKey !== lastRecent.current) {
      lastStats.current = statsKey;
      lastRecent.current = recentKey;
      setDataVersion(v => v + 1);
    }
  }, []);

  const refresh = useCallback(() => {
    if (!projectId) return;
    api.get<Snapshot>("/api/state").then(applySnap).catch(() => {});
  }, [applySnap, projectId]);

  const refreshProjects = useCallback(async () => {
    const list = await api.get<Project[]>("/api/projects");
    setProjects(list);
    const stored = localStorage.getItem("project") || "";
    setProjectId(prev =>
      list.some(p => p.id === prev) ? prev
      : list.some(p => p.id === stored) ? stored
      : list[0]?.id ?? "");
    return list;
  }, []);

  useEffect(() => {
    api.get<User>("/api/auth/me")
      .then(u => { setUser(u); return refreshProjects(); })
      .catch(() => {})
      .finally(() => setAuthReady(true));
    const onExpired = () => { setUser(null); setProjects([]); setProjectId(""); setSnap(null); };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [refreshProjects]);

  useEffect(() => {
    if (!user || !projectId) { setSnap(null); return; }
    refresh();
    const es = new EventSource(`/api/events?project=${projectId}`);
    es.onopen = () => setConnected(true);
    es.onmessage = e => { setConnected(true); try { applySnap(JSON.parse(e.data)); } catch { /* ignore */ } };
    es.onerror = () => setConnected(false);
    return () => es.close();
  }, [user, projectId, applySnap, refresh]);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((r: Route) => {
    window.location.hash = `/${r}`;
    setRoute(r);
    window.scrollTo({ top: 0 });
  }, []);

  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), []);
  const toast = useCallback((msg: string, kind: Toast["kind"] = "ok") => {
    const id = ++toastId;
    setToasts(t => [...t.slice(-3), { id, kind, msg }]);
    window.setTimeout(() => dismiss(id), 5000);
  }, [dismiss]);

  const setSettings = useCallback((s: Partial<Settings>) => {
    setSettingsState(prev => {
      const next = { ...prev, ...s };
      localStorage.setItem("settings", JSON.stringify(next));
      return next;
    });
  }, []);

  const selectProject = useCallback((id: string) => {
    setApiProject(id);
    setProjectId(id);
    localStorage.setItem("project", id);
    lastStats.current = ""; lastRecent.current = "";
    setDataVersion(v => v + 1);
    navigate("home");
  }, [navigate]);

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.post<User>("/api/auth/login", { username, password });
    setUser(u);
    await refreshProjects();
  }, [refreshProjects]);

  const signup = useCallback(async (username: string, password: string) => {
    const u = await api.post<User>("/api/auth/signup", { username, password });
    setUser(u);
    await refreshProjects();
  }, [refreshProjects]);

  const logout = useCallback(async () => {
    await api.post("/api/auth/logout");
    setUser(null); setProjects([]); setProjectId(""); setSnap(null);
    localStorage.removeItem("project");
  }, []);

  const createProject = useCallback(async (name: string) => {
    const p = await api.post<Project>("/api/projects", { name });
    await refreshProjects();
    selectProject(p.id);
    return p;
  }, [refreshProjects, selectProject]);

  const renameProject = useCallback(async (id: string, name: string) => {
    await api.patch(`/api/projects/${id}`, { name });
    await refreshProjects();
  }, [refreshProjects]);

  const duplicateProject = useCallback(async (id: string) => {
    const p = await api.post<Project>(`/api/projects/${id}/duplicate`);
    await refreshProjects();
    selectProject(p.id);
  }, [refreshProjects, selectProject]);

  const resetProject = useCallback(async (id: string) => {
    await api.post(`/api/projects/${id}/reset`);
    await refreshProjects();
    if (id === projectId) { lastStats.current = ""; setDataVersion(v => v + 1); }
  }, [refreshProjects, projectId]);

  const deleteProject = useCallback(async (id: string) => {
    await api.del(`/api/projects/${id}`);
    const list = await refreshProjects();
    if (id === projectId && list.length) selectProject(list[0].id);
    if (!list.length) { setProjectId(""); setSnap(null); }
  }, [refreshProjects, projectId, selectProject]);

  const value: Store = {
    snap, connected, dataVersion, route, navigate, toasts, toast, dismiss,
    theme, toggleTheme: () => setTheme(t => (t === "light" ? "dark" : "light")),
    settings, setSettings, activityOpen, setActivityOpen, helpOpen, setHelpOpen,
    settingsOpen, setSettingsOpen, projectsOpen, setProjectsOpen, refresh,
    user, authReady, projects, projectId, currentProject: projects.find(p => p.id === projectId),
    login, signup, logout, refreshProjects, selectProject,
    createProject, renameProject, duplicateProject, resetProject, deleteProject,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

let currentAudio: HTMLAudioElement | null = null;
export function claimAudio(el: HTMLAudioElement) {
  if (currentAudio && currentAudio !== el) currentAudio.pause();
  currentAudio = el;
}