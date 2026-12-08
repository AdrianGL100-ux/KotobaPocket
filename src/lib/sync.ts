import { db, emitChange, getSettings, saveSettings } from "./db";
import { changedSince, emptyPayload, mergePayloads, type SyncPayload, type SyncedStory } from "./merge";
import type { SyncConfig } from "./types";

export function newSyncKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** One string with everything another device (or Opus OS) needs to join. */
export function linkCode(cfg: SyncConfig): string {
  return `kp1.${btoa(JSON.stringify({ u: cfg.url, a: cfg.anonKey, k: cfg.syncKey }))}`;
}

export function parseLinkCode(code: string): SyncConfig | null {
  try {
    const raw = code.trim();
    if (!raw.startsWith("kp1.")) return null;
    const o = JSON.parse(atob(raw.slice(4)));
    if (!o.u || !o.a || !o.k) return null;
    return { url: String(o.u), anonKey: String(o.a), syncKey: String(o.k) };
  } catch {
    return null;
  }
}

async function rpc<T>(cfg: SyncConfig, fn: string, body: object): Promise<T> {
  const base = cfg.url.replace(/\/+$/, "");
  const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
    method: "POST",
    // New Supabase keys (sb_publishable_…) are not JWTs: they only go in apikey.
    // Legacy anon keys (eyJ…) also go as Bearer.
    headers: {
      apikey: cfg.anonKey,
      ...(cfg.anonKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${cfg.anonKey}` }),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${fn}: ${res.status} ${text.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

/** Stories from Opus, kept in kv as `{ id: story }`. */
export async function localStories(): Promise<Record<string, SyncedStory>> {
  return ((await db.kv.get("opusStories"))?.value as Record<string, SyncedStory>) ?? {};
}

async function localPayload(): Promise<SyncPayload> {
  const p = emptyPayload();
  for (const c of await db.cards.toArray()) p.cards[c.id] = c;
  for (const m of await db.mined.toArray()) p.mined[m.id] = m;
  for (const w of await db.words.toArray()) p.words[w.lemma] = w;
  for (const d of await db.days.toArray()) p.days[d.key] = d;
  p.stories = await localStories();
  return p;
}

export interface SyncResult {
  pulled: number;
  rev: number;
}

let running: Promise<SyncResult> | null = null;

/** Pull → merge → write local changes → push. Safe to call often; runs one at a time. */
export function syncNow(): Promise<SyncResult> {
  if (!running) running = doSync().finally(() => (running = null));
  return running;
}

async function doSync(): Promise<SyncResult> {
  const settings = await getSettings();
  const cfg = settings.sync;
  if (!cfg) throw new Error("Sincronización sin configurar");
  if (!navigator.onLine) throw new Error("Sin conexión");

  for (let attempt = 0; attempt < 4; attempt++) {
    const local = await localPayload();
    const remote = await rpc<{ data: SyncPayload; rev: number } | null>(cfg, "kp_pull", { p_key: cfg.syncKey });
    const remoteData = remote?.data ?? emptyPayload();
    const baseRev = remote?.rev ?? 0;
    const merged = mergePayloads(local, remoteData);

    const newCards = changedSince(local.cards, merged.cards);
    const newMined = changedSince(local.mined, merged.mined);
    const newWords = changedSince(local.words, merged.words);
    const newDays = changedSince(local.days, merged.days);
    const newStories = changedSince(local.stories ?? {}, merged.stories ?? {});
    if (newStories.length) await db.kv.put({ key: "opusStories", value: merged.stories });
    const pulled = newCards.length + newMined.length + newWords.length + newDays.length + newStories.length;
    if (pulled) {
      await db.transaction("rw", [db.cards, db.mined, db.words, db.days], async () => {
        await db.cards.bulkPut(newCards);
        await db.mined.bulkPut(newMined);
        await db.words.bulkPut(newWords);
        await db.days.bulkPut(newDays);
      });
      emitChange();
    }

    const push = await rpc<{ ok: boolean; rev: number }>(cfg, "kp_push", {
      p_key: cfg.syncKey,
      p_data: merged,
      p_base_rev: baseRev,
    });
    if (push.ok) {
      await saveSettings({ lastSyncAt: Date.now(), lastSyncRev: push.rev });
      return { pulled, rev: push.rev };
    }
    // Someone else pushed in between: loop and merge again.
  }
  throw new Error("Conflicto de sincronización repetido; vuelve a intentarlo");
}

/** Syncs in the background when configured and online; never throws. */
export async function syncQuietly(): Promise<void> {
  try {
    const s = await getSettings();
    if (s.sync && navigator.onLine) await syncNow();
  } catch (e) {
    console.warn("[kp] sync", e);
  }
}
