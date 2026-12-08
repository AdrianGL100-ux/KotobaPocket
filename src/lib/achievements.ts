// Seals (logros). Most are worked out from your data; a few come from events
// (pronunciation, games, writing) counted on this device.
import { db, emitChange } from "./db";
import { isMature } from "./srs";
import { madridDate, streak } from "./dates";
import type { Curriculum, MinedCard, SrsCard, VideoMeta } from "./types";

/** Per-day totals (all devices). */
export interface AchDay {
  date: string;
  seconds: number;
  reviews: number;
  hours?: number[];
}

export type EventName = "pronounce" | "write" | "game" | "bus";
export type Events = Partial<Record<EventName | `best:${string}`, number>>;

export interface AchContext {
  cur: Curriculum;
  cards: SrsCard[];
  mined: MinedCard[];
  days: AchDay[];
  videos: VideoMeta[];
  storiesRead: number;
  events: Events;
}

export interface Achievement {
  id: string;
  kanji: string;
  title: string;
  desc: string;
  /** [current, goal] */
  progress: (c: AchContext) => [number, number];
}

const learnedRefs = (c: AchContext) => new Set(c.cards.filter((x) => x.fsrs.reps > 0).map((x) => x.ref));
const matureRefs = (c: AchContext) => new Set(c.cards.filter(isMature).map((x) => x.ref));
const kanaSet = (c: AchContext, script: "hiragana" | "katakana", group?: (g: string) => boolean) =>
  c.cur.kana.filter((k) => k.script === script && (!group || group(k.group))).map((k) => k.id);
const count = (ids: string[], set: Set<string>): [number, number] => [ids.filter((i) => set.has(i)).length, ids.length];
const basic = (g: string) => g.startsWith("grupo");
const words = (c: AchContext) => c.cards.filter((x) => (x.kind === "vocab" || x.kind === "mined") && x.fsrs.reps > 0).length;
const minutes = (c: AchContext) => Math.round(c.days.reduce((a, d) => a + d.seconds, 0) / 60);
const bestStreak = (c: AchContext) => {
  const set = new Set(c.days.filter((d) => d.seconds >= 60 || d.reviews > 0).map((d) => d.date));
  return streak(set, madridDate());
};
const bothSlotsDays = (c: AchContext) => {
  const byDate = new Map<string, number[]>();
  for (const d of c.days) {
    const h = byDate.get(d.date) ?? new Array(24).fill(0);
    (d.hours ?? []).forEach((s, i) => (h[i] += s));
    byDate.set(d.date, h);
  }
  let n = 0;
  for (const h of byDate.values()) {
    const morning = h.slice(5, 20).reduce((a, b) => a + b, 0);
    const night = h.slice(20, 24).reduce((a, b) => a + b, 0) + h.slice(0, 5).reduce((a, b) => a + b, 0);
    if (morning >= 1200 && night >= 1200) n++;
  }
  return n;
};

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first", kanji: "初", title: "Primer paso", desc: "Aprende tu primer elemento.", progress: (c) => [Math.min(1, learnedRefs(c).size), 1] },
  { id: "hira-basic", kanji: "平", title: "Hiragana básico", desc: "Aprende los 46 hiragana básicos.", progress: (c) => count(kanaSet(c, "hiragana", basic), learnedRefs(c)) },
  { id: "hira-all", kanji: "濁", title: "Hiragana completo", desc: "Aprende también dakuten y combinados.", progress: (c) => count(kanaSet(c, "hiragana"), learnedRefs(c)) },
  { id: "hira-master", kanji: "極", title: "Maestro del hiragana", desc: "Domina todo el hiragana.", progress: (c) => count(kanaSet(c, "hiragana"), matureRefs(c)) },
  { id: "kata-basic", kanji: "片", title: "Katakana básico", desc: "Aprende los 46 katakana básicos.", progress: (c) => count(kanaSet(c, "katakana", basic), learnedRefs(c)) },
  { id: "kata-all", kanji: "仮", title: "Katakana completo", desc: "Aprende todo el katakana.", progress: (c) => count(kanaSet(c, "katakana"), learnedRefs(c)) },
  { id: "words-50", kanji: "語", title: "50 palabras", desc: "Aprende 50 palabras.", progress: (c) => [Math.min(50, words(c)), 50] },
  { id: "words-200", kanji: "辞", title: "200 palabras", desc: "Aprende 200 palabras.", progress: (c) => [Math.min(200, words(c)), 200] },
  { id: "words-500", kanji: "博", title: "500 palabras", desc: "Aprende 500 palabras.", progress: (c) => [Math.min(500, words(c)), 500] },
  { id: "kanji-20", kanji: "漢", title: "20 kanji", desc: "Aprende 20 kanji.", progress: (c) => [Math.min(20, c.cards.filter((x) => x.kind === "kanji" && x.fsrs.reps > 0).length), 20] },
  { id: "streak-7", kanji: "週", title: "Una semana", desc: "7 días seguidos estudiando.", progress: (c) => [Math.min(7, bestStreak(c)), 7] },
  { id: "streak-30", kanji: "月", title: "Un mes", desc: "30 días seguidos estudiando.", progress: (c) => [Math.min(30, bestStreak(c)), 30] },
  { id: "slots-7", kanji: "朝", title: "Mañana y noche", desc: "Cumple las dos franjas en 7 días distintos.", progress: (c) => [Math.min(7, bothSlotsDays(c)), 7] },
  { id: "hours-10", kanji: "時", title: "10 horas", desc: "Estudia 10 horas en total.", progress: (c) => [Math.min(600, minutes(c)), 600] },
  { id: "mined-10", kanji: "採", title: "Cazapalabras", desc: "Guarda 10 palabras de escenas o lecturas.", progress: (c) => [Math.min(10, c.mined.length), 10] },
  { id: "episode-80", kanji: "映", title: "Lo entiendo", desc: "Llega al 80 % de comprensión en un capítulo.", progress: (c) => [Math.min(80, Math.round(Math.max(0, ...c.videos.map((v) => (v.comprehension ?? 0) * 100)))), 80] },
  { id: "stories-5", kanji: "読", title: "Lector", desc: "Termina 5 historias.", progress: (c) => [Math.min(5, c.storiesRead), 5] },
  { id: "pronounce", kanji: "声", title: "Buena pronunciación", desc: "Saca un 85 % o más pronunciando 20 frases.", progress: (c) => [Math.min(20, c.events.pronounce ?? 0), 20] },
  { id: "write", kanji: "書", title: "Buena letra", desc: "Escribe bien 46 kana con el dedo.", progress: (c) => [Math.min(46, c.events.write ?? 0), 46] },
  { id: "game", kanji: "遊", title: "Jugador", desc: "Consigue 30 puntos en la lluvia de kana.", progress: (c) => [Math.min(30, c.events["best:rain"] ?? 0), 30] },
  { id: "bus", kanji: "乗", title: "Viajero", desc: "Escucha 60 minutos en modo bus.", progress: (c) => [Math.min(60, Math.floor((c.events.bus ?? 0) / 60)), 60] },
];

export async function loadEvents(): Promise<Events> {
  return ((await db.kv.get("ach-events"))?.value as Events) ?? {};
}

/** Counts an event (or keeps the best value for `best:` keys). */
export async function recordAchievement(name: EventName, n = 1): Promise<void> {
  const ev = await loadEvents();
  ev[name] = (ev[name] ?? 0) + n;
  await db.kv.put({ key: "ach-events", value: ev });
  emitChange();
}

export async function recordBest(game: string, score: number): Promise<number> {
  const ev = await loadEvents();
  const key = `best:${game}` as const;
  const prev = ev[key] ?? 0;
  if (score > prev) {
    ev[key] = score;
    await db.kv.put({ key: "ach-events", value: ev });
    emitChange();
  }
  return Math.max(prev, score);
}

export async function loadAchContext(base: Omit<AchContext, "videos" | "storiesRead" | "events">): Promise<AchContext> {
  const [videos, read, events] = await Promise.all([db.videos.toArray(), db.kv.get("storiesRead"), loadEvents()]);
  return { ...base, videos, storiesRead: Object.keys((read?.value as Record<string, number>) ?? {}).length, events };
}

export interface AchState {
  a: Achievement;
  cur: number;
  goal: number;
  done: boolean;
}

export function evaluate(ctx: AchContext): AchState[] {
  return ACHIEVEMENTS.map((a) => {
    const [cur, goal] = a.progress(ctx);
    return { a, cur, goal, done: goal > 0 && cur >= goal };
  });
}

/** Returns achievements unlocked since the last call (and remembers them). */
export async function newlyUnlocked(states: AchState[]): Promise<AchState[]> {
  const seen = ((await db.kv.get("ach-seen"))?.value as Record<string, string>) ?? {};
  const fresh = states.filter((s) => s.done && !seen[s.a.id]);
  if (fresh.length) {
    for (const s of fresh) seen[s.a.id] = madridDate();
    await db.kv.put({ key: "ach-seen", value: seen });
  }
  return fresh;
}
