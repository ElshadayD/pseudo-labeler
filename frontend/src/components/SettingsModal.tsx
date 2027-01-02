import { Brain, CheckCircle, Cpu, HardDrives, WarningCircle } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useApp } from "../lib/store";
import { ModelPicker } from "./ModelPicker";
import { Chip, Modal, Slider, Term } from "./ui";

export function SettingsModal() {
  const { snap, settingsOpen, setSettingsOpen, settings, setSettings, toast } = useApp();
  const loaded = snap?.model.loaded;
  const device = snap?.model.device ?? snap?.health.device ?? "cpu";

  const prepare = async () => {
    try {
      await api.post("/api/model/load", { model: settings.model || undefined });
      toast("Preparing the speech model. Watch progress in Activity.", "info");
    } catch (e: any) { toast(e.message, "err"); }
  };
  const free = async () => {
    try { await api.post("/api/jobs/free-memory", {}); toast("Model memory released", "info"); }
    catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Settings and system check" wide>
      <div className="space-y-6">
        <section>
          <h3 className="font-semibold text-[15px] mb-1 flex items-center gap-2"><Brain size={18} weight="duotone" className="text-accent" /> Speech model</h3>
          <p className="help mb-3">
            Choose the <Term>Whisper</Term> model that writes transcripts. Use the built-in Afar fine-tune,
            add any model from Hugging Face for another language, or upload a model folder from your computer.
          </p>
          <ModelPicker value={settings.model} onChange={id => setSettings({ model: id === snap?.model.default ? "" : id })} />
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            {loaded ? (
              <Chip tone="ok"><CheckCircle size={12} weight="fill" /> Ready on {device.toUpperCase()}</Chip>
            ) : (
              <Chip tone="neutral">Not loaded yet</Chip>
            )}
            <span className="help">It also loads automatically when you transcribe.</span>
          </div>
          <div className="flex gap-2 mt-3">
            <button className="btn-primary btn-sm" onClick={prepare}>Prepare model now</button>
            <button className="btn-ghost btn-sm" onClick={free} disabled={!loaded}>Free model memory</button>
          </div>
        </section>

        <section>
          <h3 className="font-semibold text-[15px] mb-3">Transcription speed</h3>
          <Slider label={<Term>Batch size</Term>} value={settings.batch} min={1} max={16}
            onChange={v => setSettings({ batch: v })}
            help={device === "cuda"
              ? "You have a GPU: larger batches transcribe several clips at once and are much faster. Try 4 to 8."
              : "On a normal processor (CPU), keep this at 1. Larger batches mostly just use more memory."} />
        </section>

        <section>
          <h3 className="font-semibold text-[15px] mb-3 flex items-center gap-2"><Cpu size={18} weight="duotone" className="text-accent" /> System check</h3>
          <ul className="space-y-2 text-[13px]">
            <li className="flex items-center gap-2">
              {snap?.health.ffmpeg
                ? <><CheckCircle size={16} weight="fill" className="text-accent" /> FFmpeg is installed (needed to read video and audio).</>
                : <><WarningCircle size={16} weight="fill" className="text-danger" /> FFmpeg is missing. Install it, then restart the app.</>}
            </li>
            <li className="flex items-center gap-2">
              {device === "cuda"
                ? <><CheckCircle size={16} weight="fill" className="text-accent" /> Graphics card (GPU) detected: transcription will be fast.</>
                : <><Cpu size={16} weight="duotone" className="text-soft" /> No GPU found: transcription runs on the CPU, which is slower but works.</>}
            </li>
            <li className="flex items-center gap-2">
              <HardDrives size={16} weight="duotone" className="text-soft" />
              Everything is saved in the <span className="mono">workspace</span> folder next to the app.
            </li>
          </ul>
          <p className="help mt-3">
            You can close the browser anytime: tasks keep running in the background, and unfinished work
            resumes automatically when the app restarts.
          </p>
        </section>
      </div>
    </Modal>
  );
}