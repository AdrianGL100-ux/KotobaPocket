import type { DayStat, MinedCard, SrsCard, WordMark } from "./types";

/** What goes to the cloud: text only, no images/audio/videos. */
export interface SyncPayload {
  v: 1;
  cards: Record<string, SrsCard>;
  mined: Record<string, MinedCard>;
  words: Record<string, WordMark>;
  days: Record<string, DayStat>;
}

export function emptyPayload(): SyncPayload {
  return { v: 1, cards: {}, mined: {}, words: {}, days: {} };
}

function mergeMap<T extends { updatedAt: number }>(a: Record<string, T>, b: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const cur = out[k];
    if (!cur || v.updatedAt > cur.updatedAt) out[k] = v;
  }
  return out;
}

/**
 * Last-writer-wins per record. Every record carries its own updatedAt, so two
 * devices studying different cards offline never overwrite each other; day
 * stats are per device (`date|deviceId`), so minutes add up instead of clashing.
 */
export function mergePayloads(a: SyncPayload, b: SyncPayload): SyncPayload {
  return {
    v: 1,
    cards: mergeMap(a.cards ?? {}, b.cards ?? {}),
    mined: mergeMap(a.mined ?? {}, b.mined ?? {}),
    words: mergeMap(a.words ?? {}, b.words ?? {}),
    days: mergeMap(a.days ?? {}, b.days ?? {}),
  };
}

/** Records in `next` that are new or newer than in `base` (what to write locally). */
export function changedSince<T extends { updatedAt: number }>(base: Record<string, T>, next: Record<string, T>): T[] {
  return Object.entries(next)
    .filter(([k, v]) => !base[k] || base[k].updatedAt < v.updatedAt)
    .map(([, v]) => v);
}

/** Minutes per date summed over every device (what Opus OS reads). */
export function minutesByDate(days: Record<string, DayStat>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of Object.values(days)) out[d.date] = (out[d.date] ?? 0) + d.seconds / 60;
  return out;
}
