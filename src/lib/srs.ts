import { createEmptyCard, fsrs, Rating, type Card, type Grade } from "ts-fsrs";
import type { CardKind, Curriculum, FsrsData, SrsCard } from "./types";

export { Rating };
export type { Grade };

const scheduler = fsrs({ request_retention: 0.9, maximum_interval: 3650, enable_fuzz: true });

export function toData(card: Card): FsrsData {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.getTime() : null,
  };
}

export function fromData(d: FsrsData): Card {
  return {
    due: new Date(d.due),
    stability: d.stability,
    difficulty: d.difficulty,
    elapsed_days: d.elapsed_days,
    scheduled_days: d.scheduled_days,
    learning_steps: d.learning_steps ?? 0,
    reps: d.reps,
    lapses: d.lapses,
    state: d.state,
    last_review: d.last_review == null ? undefined : new Date(d.last_review),
  } as Card;
}

export function newCard(id: string, kind: CardKind, ref: string, now = Date.now()): SrsCard {
  return { id, kind, ref, fsrs: toData(createEmptyCard(new Date(now))), createdAt: now, updatedAt: now };
}

export function review(card: SrsCard, grade: Grade, now = Date.now()): SrsCard {
  const next = scheduler.next(fromData(card.fsrs), new Date(now), grade);
  return { ...card, fsrs: toData(next.card), updatedAt: now };
}

/** Preview of the interval each grade would give, e.g. { 1: "1 min", 3: "3 d" }. */
export function previewIntervals(card: SrsCard, now = Date.now()): Record<number, string> {
  const res = scheduler.repeat(fromData(card.fsrs), new Date(now));
  const out: Record<number, string> = {};
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    out[g] = humanInterval(res[g as Grade].card.due.getTime() - now);
  }
  return out;
}

export function humanInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} d`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} mes`;
  return `${(d / 365).toFixed(1)} a`;
}

/**
 * Cards to review now. `aheadMs` lets a running session pull in cards that
 * come due in a moment, so it doesn't end on a 1-minute wait.
 */
export function dueCards(cards: SrsCard[], now = Date.now(), aheadMs = 0): SrsCard[] {
  return cards.filter((c) => !c.suspended && c.fsrs.due <= now + aheadMs).sort((a, b) => a.fsrs.due - b.fsrs.due);
}

/** Next due time among cards still in (re)learning steps, if any. */
export function nextLearningDue(cards: SrsCard[], now = Date.now()): number | null {
  const l = cards.filter((c) => !c.suspended && (c.fsrs.state === 1 || c.fsrs.state === 3) && c.fsrs.due > now);
  return l.length ? Math.min(...l.map((c) => c.fsrs.due)) : null;
}

/** A card counts as "known" once it has survived a few days. */
export function isMature(card: SrsCard): boolean {
  return card.fsrs.state === 2 && card.fsrs.stability >= 3;
}

export interface SyllabusEntry {
  id: string;
  kind: Exclude<CardKind, "vocab-rev" | "mined">;
}

/**
 * The order new items are introduced in:
 * 1. all hiragana (basic, dakuten, combined) — you can't read anything without them;
 * 2. then katakana, vocabulary, grammar, kanji and phrases interleaved, with
 *    kanji waiting until 60 words and phrases until 40, so they reuse known words.
 */
export function buildSyllabus(cur: Curriculum): SyllabusEntry[] {
  const out: SyllabusEntry[] = [];
  const hira = cur.kana.filter((k) => k.script === "hiragana").sort((a, b) => a.order - b.order);
  const kata = cur.kana.filter((k) => k.script === "katakana").sort((a, b) => a.order - b.order);
  const vocab = [...cur.vocab].sort((a, b) => a.phase - b.phase || b.priority - a.priority || a.order - b.order);
  const grammar = [...cur.grammar].sort((a, b) => a.phase - b.phase || a.order - b.order);
  const kanji = [...cur.kanji].sort((a, b) => a.phase - b.phase || a.order - b.order);
  const phrases = [...cur.phrases].sort((a, b) => a.phase - b.phase || a.order - b.order);

  for (const k of hira) out.push({ id: k.id, kind: "kana" });

  let v = 0, g = 0, kj = 0, p = 0, kt = 0;
  while (v < vocab.length || kt < kata.length || g < grammar.length || kj < kanji.length || p < phrases.length) {
    for (let i = 0; i < 2 && kt < kata.length; i++) out.push({ id: kata[kt++].id, kind: "kana" });
    for (let i = 0; i < 3 && v < vocab.length; i++) {
      out.push({ id: vocab[v++].id, kind: "vocab" });
      if (v % 8 === 0 && g < grammar.length) out.push({ id: grammar[g++].id, kind: "grammar" });
      if (v >= 60 && v % 5 === 0 && kj < kanji.length) out.push({ id: kanji[kj++].id, kind: "kanji" });
      if (v >= 40 && v % 6 === 0 && p < phrases.length) out.push({ id: phrases[p++].id, kind: "phrase" });
    }
    if (v >= vocab.length) {
      // Vocabulary finished: flush whatever is left.
      if (g < grammar.length) out.push({ id: grammar[g++].id, kind: "grammar" });
      if (kj < kanji.length) out.push({ id: kanji[kj++].id, kind: "kanji" });
      if (p < phrases.length) out.push({ id: phrases[p++].id, kind: "phrase" });
    }
  }
  return out;
}

/** Next `count` syllabus entries without a card yet. */
export function nextNew(syllabus: SyllabusEntry[], existing: Set<string>, count: number): SyllabusEntry[] {
  const out: SyllabusEntry[] = [];
  for (const e of syllabus) {
    if (out.length >= count) break;
    if (!existing.has(e.id)) out.push(e);
  }
  return out;
}
