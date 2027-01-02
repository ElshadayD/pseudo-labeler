export const GLOSSARY: Record<string, string> = {
  "ASR": "Automatic Speech Recognition: software that turns spoken audio into written text, like voice typing or subtitles.",
  "dataset": "A tidy collection of short audio clips, each paired with its correct text. Used to train or test speech recognition software.",
  "segment": "One short clip cut from a longer recording, usually 2 to 30 seconds. Also called a clip in this app.",
  "clip": "One short piece of audio (2 to 30 seconds) cut from a longer recording, paired with its transcript.",
  "16 kHz mono": "The audio format speech models expect: one channel (mono), sampled 16,000 times per second. The app converts everything to this automatically.",
  "WAV": "An uncompressed audio file format. Big files, but perfect quality, which is what training needs.",
  "Whisper": "The speech recognition model that listens to each clip and writes down what it hears. This app uses a version fine-tuned for Afar.",
  "transcript": "The written text of what is said in a clip. You can correct it by hand before exporting.",
  "dBFS": "A volume scale where 0 is the loudest possible and negative numbers are quieter. -40 dBFS is roughly a quiet room; below it usually means silence.",
  "silence threshold": "Clips quieter than this level are treated as silence. Useful for finding and removing empty clips.",
  "batch size": "How many clips the model listens to at once. Bigger is faster on a graphics card (GPU) but needs more memory. Keep it at 1 on a normal processor (CPU).",
  "GPU": "A graphics card. It makes transcription many times faster than a normal processor (CPU). The app uses it automatically when available.",
  "CPU": "Your computer's main processor. Transcription works on it too, just slower.",
  "JSONL": "A text file with one JSON record per line. A common format for machine learning datasets.",
  "manifest": "A list describing every clip: its file name, transcript, length and source. Training code reads it to find the audio.",
  "Hugging Face": "A popular website for sharing machine learning models and datasets. This export format is ready to upload there.",
  "model": "The trained speech recognition program (Whisper) that writes transcripts. It downloads once, about 3 GB, then is reused.",
  "queue": "The waiting list of tasks. Tasks run one after another in the background; you can pause, stop or close the browser and they keep going.",
};

export function glossary(term: string): string | undefined {
  return GLOSSARY[term] ?? GLOSSARY[term.toLowerCase()];
}