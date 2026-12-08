// Pronunciation check with the browser's speech recognition (Chrome on Android
// uses Google's service, so it needs a connection).
import { toHiragana } from "wanakana";
import { levenshtein } from "./answer";
import { tokenize } from "./tokenizer";

interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function canRecognize(): boolean {
  return ctor() !== null;
}

/** Listens once in Japanese and returns up to 3 alternatives. */
export function listenJapanese(timeoutMs = 9000): Promise<string[]> {
  const C = ctor();
  if (!C) return Promise.reject(new Error("Este navegador no reconoce voz."));
  if (!navigator.onLine) return Promise.reject(new Error("Hace falta conexión para comprobar la pronunciación."));
  return new Promise((resolve, reject) => {
    const r = new C();
    r.lang = "ja-JP";
    r.interimResults = false;
    r.maxAlternatives = 3;
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      fn();
    };
    const t = setTimeout(() => {
      r.stop();
      finish(() => resolve([]));
    }, timeoutMs);
    r.onresult = (e) => {
      const alts = Array.from(e.results[0] ?? []).map((a) => a.transcript);
      finish(() => resolve(alts));
    };
    r.onerror = (e) =>
      finish(() =>
        e.error === "no-speech" ? resolve([]) : reject(new Error(e.error === "not-allowed" ? "Permiso de micrófono denegado." : e.error)),
      );
    r.onend = () => finish(() => resolve([]));
    r.start();
  });
}

/** Text -> plain hiragana reading (kanji resolved with the tokenizer), no punctuation. */
export async function readingOf(text: string): Promise<string> {
  const toks = await tokenize(text);
  const kana = toks.map((t) => (t.reading && t.reading !== "*" ? t.reading : t.surface)).join("");
  return normalizeKana(kana);
}

export function normalizeKana(s: string): string {
  return toHiragana(s, { passRomaji: true })
    .replace(/[^ぁ-ゖー]/g, "")
    .replace(/ー/g, "");
}

/** 0-1 similarity between two kana strings. */
export function kanaSimilarity(a: string, b: string): number {
  const x = normalizeKana(a);
  const y = normalizeKana(b);
  if (!x.length && !y.length) return 1;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

export interface PronunciationResult {
  heard: string;
  score: number; // 0-1
}

/** Best match among the recognizer's alternatives. */
export async function scorePronunciation(target: string, alternatives: string[]): Promise<PronunciationResult> {
  const goal = await readingOf(target);
  let best: PronunciationResult = { heard: alternatives[0] ?? "", score: 0 };
  for (const alt of alternatives) {
    const score = kanaSimilarity(goal, await readingOf(alt));
    if (score > best.score) best = { heard: alt, score };
  }
  return best;
}

export function pronunciationLabel(score: number): { text: string; tone: "good" | "ok" | "bad" } {
  if (score >= 0.85) return { text: "¡Muy bien! Se te entiende perfectamente.", tone: "good" };
  if (score >= 0.6) return { text: "Casi. Escucha otra vez y repite.", tone: "ok" };
  return { text: "No se entendió. Prueba más despacio.", tone: "bad" };
}
