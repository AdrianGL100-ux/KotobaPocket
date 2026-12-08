import Dexie, { type Table } from "dexie";
import type { DayStat, MinedCard, MinedMedia, Settings, SrsCard, VideoMeta, WordMark } from "./types";

class KotobaDB extends Dexie {
  cards!: Table<SrsCard, string>;
  mined!: Table<MinedCard, string>;
  media!: Table<MinedMedia, string>;
  words!: Table<WordMark, string>;
  days!: Table<DayStat, string>;
  videos!: Table<VideoMeta, string>;
  kv!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super("kotobapocket");
    this.version(1).stores({
      cards: "id, kind, ref, fsrs.due, updatedAt",
      mined: "id, updatedAt",
      media: "id",
      words: "lemma, status, updatedAt",
      days: "key, date, updatedAt",
      videos: "id, createdAt",
      kv: "key",
    });
  }
}

export const db = new KotobaDB();

export const DEFAULT_SETTINGS: Omit<Settings, "deviceId"> = {
  newPerDay: 10,
  goalMinutes: 20,
  autoPause: true,
  furigana: "unknown",
  showTranslation: false,
  speechRate: 0.9,
  sync: null,
  lastSyncAt: null,
  lastSyncRev: null,
};

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get("settings");
  const stored = (row?.value ?? {}) as Partial<Settings>;
  const settings: Settings = { ...DEFAULT_SETTINGS, deviceId: "", ...stored };
  if (!settings.deviceId) {
    settings.deviceId = `m-${crypto.randomUUID().slice(0, 8)}`;
    await db.kv.put({ key: "settings", value: settings });
  }
  return settings;
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await db.kv.put({ key: "settings", value: next });
  window.dispatchEvent(new CustomEvent("kp-settings", { detail: next }));
  return next;
}

/** Notifies screens that study data changed (cards, words, stats…). */
export function emitChange() {
  window.dispatchEvent(new Event("kp-data"));
}
