import { db, emitChange } from "./db";
import { comprehension, type Comprehension } from "./knowledge";
import { parseSubtitles } from "./subtitles";
import { tokenizeMany } from "./tokenizer";
import { deleteVideo, storeVideo } from "./videos";
import type { VideoMeta } from "./types";

export interface ImportInput {
  video: File;
  subs: File;
  trans?: File | null;
  name: string;
}

export async function importEpisode(input: ImportInput, onProgress?: (r: number) => void): Promise<VideoMeta> {
  const subsText = await readText(input.subs);
  const cues = parseSubtitles(subsText);
  if (!cues.length) throw new Error("El fichero de subtítulos no tiene líneas reconocibles (.srt, .ass o .vtt).");
  const transText = input.trans ? await readText(input.trans) : undefined;
  const id = crypto.randomUUID();
  let stored = true;
  try {
    await storeVideo(id, input.video, onProgress);
  } catch (e) {
    console.warn("[kp] OPFS store failed, will re-pick file", e);
    stored = false;
  }
  const meta: VideoMeta = {
    id,
    name: input.name.trim() || input.video.name,
    size: input.video.size,
    subs: subsText,
    subsName: input.subs.name,
    trans: transText,
    transName: input.trans?.name,
    lastLine: 0,
    stored,
    lines: cues.length,
    createdAt: Date.now(),
  };
  await db.videos.put(meta);
  emitChange();
  return meta;
}

export async function removeEpisode(id: string) {
  await deleteVideo(id);
  await db.videos.delete(id);
  emitChange();
}

/** Comprehension of an episode with your current known words. */
export async function episodeComprehension(meta: VideoMeta, known: Set<string>, ignored: Set<string>): Promise<Comprehension> {
  const cues = parseSubtitles(meta.subs);
  const tokens = await tokenizeMany(cues.map((c) => c.text));
  return comprehension(tokens, known, ignored);
}

/** Subtitles are often Shift-JIS on older fansub sites: detect and decode. */
export async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  const bad = (utf8.match(/�/g) ?? []).length;
  if (bad > 5) {
    try {
      return new TextDecoder("shift_jis").decode(buf);
    } catch {
      /* fall through */
    }
  }
  if (utf8.charCodeAt(0) === 0xfeff) return utf8.slice(1);
  // UTF-16 LE BOM
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  return utf8;
}
