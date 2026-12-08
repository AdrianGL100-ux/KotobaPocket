import type { Curriculum, Grammar, Kana, Kanji, Phrase, Story, Vocab } from "./types";

const base = import.meta.env.BASE_URL;

let curP: Promise<Curriculum> | null = null;
let storiesP: Promise<Story[]> | null = null;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (await res.json()) as T;
}

export function loadCurriculum(): Promise<Curriculum> {
  if (!curP) curP = getJson<Curriculum>("data/curriculum.json").catch((e) => ((curP = null), Promise.reject(e)));
  return curP;
}

export function loadStories(): Promise<Story[]> {
  if (!storiesP) storiesP = getJson<{ stories: Story[] }>("data/stories.json").then((d) => d.stories).catch((e) => ((storiesP = null), Promise.reject(e)));
  return storiesP;
}

/** Opus's stories for you (newest first), then the built-in ones. */
export async function loadAllStories(): Promise<Story[]> {
  const { db } = await import("./db");
  const mine = Object.values(((await db.kv.get("opusStories"))?.value as Record<string, Story>) ?? {}).sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
  );
  const builtin = await loadStories().catch(() => [] as Story[]);
  return [...mine, ...builtin];
}

export type ContentItem =
  | { type: "kana"; item: Kana }
  | { type: "vocab"; item: Vocab }
  | { type: "kanji"; item: Kanji }
  | { type: "grammar"; item: Grammar }
  | { type: "phrase"; item: Phrase };

export function contentIndex(cur: Curriculum): Map<string, ContentItem> {
  const m = new Map<string, ContentItem>();
  for (const item of cur.kana) m.set(item.id, { type: "kana", item });
  for (const item of cur.vocab) m.set(item.id, { type: "vocab", item });
  for (const item of cur.kanji) m.set(item.id, { type: "kanji", item });
  for (const item of cur.grammar) m.set(item.id, { type: "grammar", item });
  for (const item of cur.phrases) m.set(item.id, { type: "phrase", item });
  return m;
}

/**
 * Downloads every file the app needs offline (dictionaries, syllabus, stories,
 * phrase audio) so the service worker caches them. Called once after install.
 */
export async function prefetchOffline(onProgress?: (done: number, total: number) => void): Promise<void> {
  const cur = await loadCurriculum();
  const kuromoji = [
    "base", "cc", "check", "tid", "tid_map", "tid_pos", "unk", "unk_char", "unk_compat", "unk_invoke", "unk_map", "unk_pos",
  ].map((f) => `kuromoji/dict/${f}.dat.gzbin`);
  const files = [
    "data/dict.json",
    "data/stories.json",
    "data/strokes.json",
    ...kuromoji,
    ...cur.phrases.filter((p) => p.audio).map((p) => p.audio as string),
  ];
  let done = 0;
  const queue = [...files];
  const workers = Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const f = queue.shift()!;
      try {
        const r = await fetch(`${base}${f}`);
        await r.arrayBuffer();
      } catch {
        /* retried next launch */
      }
      onProgress?.(++done, files.length);
    }
  });
  await Promise.all(workers);
}
