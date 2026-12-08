import { toHiragana } from "wanakana";
import type { Curriculum, MinedCard, SrsCard, WordMark } from "./types";
import type { Token } from "./tokenizer";

/**
 * Words you know, keyed by dictionary form AND hiragana reading, so a word
 * learned as 食べる still counts when the subtitle writes たべる.
 * - vocabulary/mined cards that have been reviewed at least once (state ≥ 1 learning)
 * - words marked "known" from a subtitle or a story
 */
export function knownSet(cur: Curriculum | null, cards: SrsCard[], mined: MinedCard[], words: WordMark[]): Set<string> {
  const known = new Set<string>();
  const add = (w: string) => {
    if (!w) return;
    known.add(w);
    known.add(toHiragana(w, { passRomaji: true }));
  };
  const reviewed = new Set(cards.filter((c) => c.fsrs.reps > 0).map((c) => c.ref));
  if (cur) {
    for (const v of cur.vocab) {
      if (reviewed.has(v.id)) {
        add(v.word);
        // Stories and casual subtitles often write N5 words in kana (いく for 行く).
        // Homophones like はし (bridge/chopsticks) may over-count slightly; worth it.
        add(v.reading);
      }
    }
  }
  const minedById = new Map(mined.map((m) => [m.id, m]));
  for (const c of cards) {
    if (c.kind !== "mined" || c.fsrs.reps === 0) continue;
    const m = minedById.get(c.ref);
    if (m && !m.deleted) add(m.word);
  }
  for (const w of words) if (w.status === "known") add(w.lemma);
  return known;
}

export function ignoredSet(words: WordMark[]): Set<string> {
  return new Set(words.filter((w) => w.status === "ignored").map((w) => w.lemma));
}

export function isKnown(t: Token, known: Set<string>, ignored?: Set<string>): boolean {
  if (!t.content) return true;
  if (ignored?.has(t.lemma)) return true;
  if (known.has(t.lemma) || known.has(t.surface)) return true;
  // Kana-only tokens: compare by reading.
  if (t.reading && !/[㐀-鿿]/.test(t.surface) && known.has(toHiragana(t.reading, { passRomaji: true }))) return true;
  return false;
}

export interface Comprehension {
  ratio: number; // share of content-word occurrences you know
  total: number;
  unknownTop: { lemma: string; reading: string; count: number }[];
}

/** How much of a text (episode or story) you'd understand, plus the most useful unknown words. */
export function comprehension(lines: Token[][], known: Set<string>, ignored?: Set<string>): Comprehension {
  let total = 0, ok = 0;
  const unknown = new Map<string, { lemma: string; reading: string; count: number }>();
  for (const line of lines) {
    for (const t of line) {
      if (!t.content) continue;
      total++;
      if (isKnown(t, known, ignored)) ok++;
      else {
        const u = unknown.get(t.lemma) ?? { lemma: t.lemma, reading: t.reading, count: 0 };
        u.count++;
        unknown.set(t.lemma, u);
      }
    }
  }
  const unknownTop = [...unknown.values()].sort((a, b) => b.count - a.count).slice(0, 30);
  return { ratio: total ? ok / total : 0, total, unknownTop };
}
