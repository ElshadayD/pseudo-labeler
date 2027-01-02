import { DownloadSimple, Microphone, Package, Scissors, Tray, Waveform } from "@phosphor-icons/react";
import { GLOSSARY } from "../lib/glossary";
import { useApp } from "../lib/store";
import { Modal } from "./ui";

const STEPS = [
  { icon: Tray, name: "Collect", text: "Paste a YouTube channel link. The app lists its videos and downloads the ones you pick." },
  { icon: Waveform, name: "Extract audio", text: "Each video is converted to a clean sound file (16 kHz mono WAV), the format speech models expect." },
  { icon: Scissors, name: "Cut clips", text: "Long recordings are split into short clips of 2 to 30 seconds, preferably at natural pauses." },
  { icon: Microphone, name: "Transcribe", text: "The Whisper model listens to every clip and writes down what it hears. You correct any mistakes." },
  { icon: Package, name: "Export", text: "Valid clips are packaged with their transcripts into files ready for training or sharing." },
];

const FAQ = [
  {
    q: "Can I use it for languages other than Afar?",
    a: "Yes. In Transcribe (or Settings), pick any Whisper model: add one from Hugging Face by name or link, or upload a model folder from your computer. Then set the spoken language, or leave it on auto-detect. The built-in model is simply an Afar fine-tune.",
  },
  {
    q: "Where are my files?",
    a: "In the workspace folder next to the app: videos, audio, segments (clips) and exports, plus a small database that remembers everything. Keep this folder when you update the app.",
  },
  {
    q: "Can I close the browser or the app?",
    a: "Yes. Tasks run in the background on your computer, not in the browser. If the app itself is restarted, unfinished tasks resume automatically and finished work is skipped.",
  },
  {
    q: "A task failed. What now?",
    a: "Open Activity (top right) to see the reason in plain language and press Try again. Downloads usually fail because of network issues or an unavailable video; transcription failures are often memory related, so try batch size 1.",
  },
  {
    q: "Transcription is slow. How do I speed it up?",
    a: "A graphics card (GPU) makes it many times faster; the app uses one automatically if present. On CPU, keep batch size at 1 and expect roughly real-time or slower with the large model.",
  },
  {
    q: "How do I share the dataset on Hugging Face?",
    a: "Choose the Hugging Face export format, download the ZIP, unpack it, then run: hf upload YOUR-NAME/YOUR-DATASET ./folder . --repo-type dataset",
  },
  {
    q: "Is my data sent anywhere?",
    a: "No. This is a single-user app running on your own computer. The only network traffic is downloading videos from YouTube and the speech model from Hugging Face.",
  },
];

export function HelpModal() {
  const { helpOpen, setHelpOpen } = useApp();
  return (
    <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="How ASR Dataset Studio works" wide>
      <div className="space-y-7">
        <section>
          <p className="text-[14px] text-soft leading-relaxed mb-4">
            This app turns YouTube videos into a <strong className="text-ink">speech dataset</strong>: many short
            audio clips, each paired with the text of what is said. Such datasets are used to train and test
            speech recognition (voice-to-text) software. Five steps take you from a channel link to a finished dataset:
          </p>
          <ol className="space-y-3">
            {STEPS.map((s, i) => (
              <li key={s.name} className="flex items-start gap-3">
                <span className="shrink-0 w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
                  <s.icon size={17} weight="duotone" />
                </span>
                <span className="text-[13px] leading-relaxed">
                  <strong className="text-ink">{i + 1}. {s.name}.</strong>{" "}
                  <span className="text-soft">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h3 className="font-semibold text-[15px] mb-3">Common questions</h3>
          <div className="space-y-2">
            {FAQ.map(f => (
              <details key={f.q} className="card rounded-xl! px-4 py-3 group">
                <summary className="text-[13px] font-semibold cursor-pointer list-none flex items-center justify-between gap-2">
                  {f.q}
                  <span className="text-faint group-open:rotate-45 transition-transform text-lg leading-none">+</span>
                </summary>
                <p className="help mt-2">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h3 className="font-semibold text-[15px] mb-3">Plain-language glossary</h3>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
            {Object.entries(GLOSSARY).map(([term, def]) => (
              <div key={term}>
                <dt className="text-[13px] font-semibold text-accent">{term}</dt>
                <dd className="text-[12px] text-soft leading-relaxed">{def}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Modal>
  );
}