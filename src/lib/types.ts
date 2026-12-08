// ---- Content (public/data/curriculum.json, built from Opus OS) ----
export interface Kana {
  id: string;
  char: string;
  romaji: string;
  script: "hiragana" | "katakana";
  group: string;
  order: number;
  mnemonic: string | null;
}
export interface Vocab {
  id: string;
  word: string;
  reading: string;
  meaning: string;
  category: string;
  phase: number;
  priority: number;
  order: number;
}
export interface Kanji {
  id: string;
  char: string;
  meaning: string;
  readings: string;
  examples: string[];
  phase: number;
  order: number;
}
export interface Grammar {
  id: string;
  pattern: string;
  meaning: string;
  example: string;
  mistake: string;
  phase: number;
  order: number;
}
export interface Phrase {
  id: string;
  jp: string;
  kana: string;
  romaji: string;
  es: string;
  category: string;
  phase: number;
  audio: string | null;
  order: number;
}
export interface Curriculum {
  version: number;
  kana: Kana[];
  vocab: Vocab[];
  kanji: Kanji[];
  grammar: Grammar[];
  phrases: Phrase[];
}
export interface Story {
  id: string;
  title: string;
  titleEs: string;
  level: number;
  sentences: { jp: string; es: string }[];
  /** Written by Opus for you (synced). */
  source?: "opus";
  newWords?: { word: string; reading: string; meaning: string }[];
  createdAt?: number;
  updatedAt?: number;
}

// ---- Study state (IndexedDB, synced) ----
/** How a card is quizzed. */
export type CardKind = "kana" | "vocab" | "vocab-rev" | "kanji" | "grammar" | "phrase" | "mined";

/** FSRS card with dates as epoch ms so it serialises to JSON. */
export interface FsrsData {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: number | null;
}

export interface SrsCard {
  id: string; // "<contentId>" or "<contentId>:rev" or "mined:<uuid>"
  kind: CardKind;
  ref: string; // content id or mined id
  fsrs: FsrsData;
  createdAt: number;
  updatedAt: number;
  suspended?: boolean;
}

export interface MinedCard {
  id: string;
  word: string; // dictionary form
  reading: string; // hiragana
  meaning: string;
  sentence: string;
  translation: string;
  source: string; // "Episode name · 12:31" or "Lectura: título"
  hasMedia: boolean; // image/audio stored locally only (not synced)
  /** "dict": English JMdict gloss, so the card is self-graded instead of typed. */
  meaningSource?: "syllabus" | "dict" | "user";
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface MinedMedia {
  id: string; // same as MinedCard.id
  image?: Blob;
  audio?: Blob;
}

export type WordStatus = "known" | "ignored";
export interface WordMark {
  lemma: string;
  status: WordStatus | "none";
  updatedAt: number;
}

export interface DayStat {
  key: string; // `${date}|${deviceId}`
  date: string; // YYYY-MM-DD in Europe/Madrid
  deviceId: string;
  seconds: number;
  reviews: number;
  newItems: number;
  lines: number; // subtitle lines studied
  sentencesRead: number;
  morning: boolean; // studied before 14:00
  evening: boolean; // studied after 20:00
  hours?: number[]; // seconds studied per Madrid hour (0-23); Opus OS uses it for the game lock
  updatedAt: number;
}

export interface VideoMeta {
  id: string;
  name: string;
  size: number;
  subs: string; // raw Japanese subtitle text
  subsName: string;
  trans?: string; // raw translation subtitle text
  transName?: string;
  lastLine: number;
  stored: boolean; // video copied into app storage (else re-pick the file each time)
  lines: number;
  comprehension?: number; // 0..1
  offset?: number; // seconds added to every subtitle (to fix out-of-sync subs)
  createdAt: number;
}

export interface SyncConfig {
  url: string;
  anonKey: string;
  syncKey: string;
}

export interface Settings {
  deviceId: string;
  newPerDay: number;
  goalMinutes: number;
  autoPause: boolean;
  furigana: "all" | "unknown" | "none";
  showTranslation: boolean;
  speechRate: number;
  sync: SyncConfig | null;
  lastSyncAt: number | null;
  lastSyncRev: number | null;
}
