export interface Video {
  id: string;
  title: string;
  url: string;
  duration: number | null;
  thumb: string;
  path: string | null;
  audio: string | null;
  error: string | null;
  has_video: boolean;
  has_audio: boolean;
  segments: number;
  transcribed: number;
}

export interface Segment {
  id: string;
  vid: string;
  path: string;
  start: number;
  dur: number;
  text: string | null;
  deleted: number;
  error: string | null;
  vtitle: string;
}

export interface ValidatedSegment extends Segment {
  problem: string;
  url: string;
  title: string;
}

export interface Job {
  id: number;
  kind: string;
  target: string;
  label: string;
  args: string;
  status: "queued" | "running" | "done" | "failed" | "stopped";
  pct: number;
  note: string;
  started: number | null;
  finished: number | null;
}

export interface Stats {
  videos: number;
  downloaded: number;
  hours: number;
  audio: number;
  segments: number;
  transcribed: number;
  deleted: number;
  exports: number;
}

export interface Snapshot {
  jobs: { active: Job[]; recent: Job[] };
  paused: boolean;
  stats: Stats;
  model: { loaded: string | null; device: string | null; default: string };
  health: { ffmpeg: boolean; ffprobe: boolean; device: string };
  time: number;
}

export interface ExportRun {
  run: string;
  created: number;
  files: { name: string; size: number }[];
}

export interface ExportsInfo {
  runs: ExportRun[];
  formats: string[];
  audio_zip: { size: number } | null;
}

export type Route = "home" | "collect" | "audio" | "clips" | "transcribe" | "export";

export interface ModelInfo {
  id: string;
  label: string;
  source: "default" | "hub" | "local";
}

export interface ModelsPayload {
  models: ModelInfo[];
  default: string;
  loaded: string | null;
  device: string | null;
  added?: string;
}

export interface Project {
  id: string;
  name: string;
  created: number;
  updated: number;
  stats: Stats;
  active: number;
}