import { useState } from "react";
import { Eye, EyeSlash, Info, LockKey, Microphone, Package, Scissors, Tray, User, Waveform } from "@phosphor-icons/react";
import { useApp } from "../lib/store";
import { Spinner } from "./ui";

const STEPS = [
  { icon: Tray, text: "Collect videos from YouTube" },
  { icon: Waveform, text: "Extract clean audio" },
  { icon: Scissors, text: "Cut short clips" },
  { icon: Microphone, text: "Transcribe in any language" },
  { icon: Package, text: "Export a training dataset" },
];

export function AuthPage() {
  const { login, signup } = useApp();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const uname = username.trim();
    if (uname.length < 3) { setError("Please pick a username with at least 3 characters."); return; }
    if (uname.length > 32) { setError("Please keep the username under 32 characters."); return; }
    if (/[\x00-\x1f\x7f]/.test(uname)) { setError("Please remove any line breaks from the username."); return; }
    if (password.length < 8) { setError("Please choose a password with at least 8 characters."); return; }
    if (mode === "signup" && password !== confirm) { setError("The two passwords don't match yet. Please re-enter them."); return; }
    setBusy(true);
    try {
      if (mode === "login") await login(uname, password);
      else await signup(uname, password);
    } catch (err: any) {
      setError(err.message ?? "Something went wrong.");
    }
    setBusy(false);
  };

  return (
    <div className="min-h-dvh grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-12 text-white relative overflow-hidden"
        style={{ background: "linear-gradient(150deg, #065f46 0%, #047857 55%, #0f766e 100%)" }}>
        <Waveform size={420} weight="duotone" aria-hidden className="absolute -right-24 -bottom-24 opacity-10 pointer-events-none" />
        <div className="flex items-center gap-3 relative">
          <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center">
            <Waveform size={24} weight="bold" />
          </div>
          <div>
            <div className="font-display font-semibold text-lg leading-tight">ASR Dataset Studio</div>
            <div className="text-[12px] text-white/70">Speech datasets, made simple</div>
          </div>
        </div>
        <div className="relative max-w-md">
          <h1 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight">
            Turn YouTube videos into speech datasets
          </h1>
          <p className="text-white/80 text-[15px] leading-relaxed mt-4">
            Collect, cut, transcribe and export, in any language. Your projects stay private to your account.
          </p>
          <ul className="mt-8 space-y-3">
            {STEPS.map((s, i) => (
              <li key={i} className="flex items-center gap-3 text-[14px] text-white/90">
                <span className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center shrink-0">
                  <s.icon size={17} weight="duotone" />
                </span>
                {s.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-[12px] text-white/60">Runs locally on your machine. Your data never leaves your computer.</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-accent text-accent-ink flex items-center justify-center">
              <Waveform size={22} weight="bold" />
            </div>
            <div className="font-display font-semibold text-lg">ASR Dataset Studio</div>
          </div>

          <h2 className="font-display text-2xl font-semibold tracking-tight">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="text-soft text-[14px] mt-1.5">
            {mode === "login" ? "Sign in to access your projects." : "Start building speech datasets in minutes."}
          </p>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-paper border border-line mt-6 mb-6">
            {(["login", "signup"] as const).map(m => (
              <button key={m} onClick={() => { setMode(m); setError(""); }}
                className={`py-2 rounded-lg text-[13px] font-semibold transition-colors ${mode === m ? "bg-surface shadow-sm text-ink" : "text-soft hover:text-ink"}`}>
                {m === "login" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label" htmlFor="username">Username</label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <input id="username" className="input pl-9!" value={username} autoComplete="username"
                  onChange={e => setUsername(e.target.value)} placeholder="your name" spellCheck={false} />
              </div>
              <p className="help mt-1.5">3–32 characters. Spaces and symbols are okay.</p>
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <LockKey size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <input id="password" className="input pl-9! pr-10!" type={show ? "text" : "password"} value={password}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  onChange={e => setPassword(e.target.value)} placeholder="at least 8 characters" />
                <button type="button" onClick={() => setShow(s => !s)} tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-ink" aria-label="Toggle password visibility">
                  {show ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="help mt-1.5">Use at least 8 characters.</p>
            </div>
            {mode === "signup" && (
              <div>
                <label className="label" htmlFor="confirm">Confirm password</label>
                <div className="relative">
                  <LockKey size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                  <input id="confirm" className="input pl-9!" type={show ? "text" : "password"} value={confirm}
                    autoComplete="new-password" onChange={e => setConfirm(e.target.value)} placeholder="repeat password" />
                </div>
              </div>
            )}
            {error && (
              <div className="rounded-[10px] bg-paper border border-line text-soft text-[13px] px-3 py-2.5 flex items-start gap-2">
                <Info size={16} weight="duotone" className="text-accent shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
              {busy ? <Spinner /> : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="text-center text-[13px] text-soft mt-6">
            {mode === "login" ? "New here? " : "Already have an account? "}
            <button className="text-accent font-semibold" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); }}>
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}