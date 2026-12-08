import { db, emitChange } from "./db";
import { newCard } from "./srs";
import type { MinedCard, WordStatus } from "./types";

export interface MineInput {
  word: string;
  reading: string;
  meaning: string;
  sentence: string;
  translation: string;
  source: string;
  image?: Blob | null;
  audio?: Blob | null;
  meaningSource?: MinedCard["meaningSource"];
}

/** Saves a word from a scene or story as a flashcard (text synced, media local). */
export async function mineWord(input: MineInput): Promise<MinedCard> {
  const now = Date.now();
  const id = crypto.randomUUID();
  const hasMedia = !!(input.image || input.audio);
  const mined: MinedCard = {
    id,
    word: input.word,
    reading: input.reading,
    meaning: input.meaning,
    sentence: input.sentence,
    translation: input.translation,
    source: input.source,
    hasMedia,
    meaningSource: input.meaningSource,
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction("rw", [db.mined, db.media, db.cards], async () => {
    await db.mined.put(mined);
    if (hasMedia) await db.media.put({ id, image: input.image ?? undefined, audio: input.audio ?? undefined });
    await db.cards.put(newCard(`mined:${id}`, "mined", id, now));
  });
  emitChange();
  return mined;
}

export async function deleteMined(id: string): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", [db.mined, db.media, db.cards], async () => {
    const m = await db.mined.get(id);
    if (m) await db.mined.put({ ...m, deleted: true, updatedAt: now });
    await db.media.delete(id);
    const c = await db.cards.get(`mined:${id}`);
    if (c) await db.cards.put({ ...c, suspended: true, updatedAt: now });
  });
  emitChange();
}

export async function setWordStatus(lemma: string, status: WordStatus | "none"): Promise<void> {
  await db.words.put({ lemma, status, updatedAt: Date.now() });
  emitChange();
}

/** Has this word already been mined (and not deleted)? */
export async function isMined(word: string): Promise<boolean> {
  const all = await db.mined.toArray();
  return all.some((m) => m.word === word && !m.deleted);
}
