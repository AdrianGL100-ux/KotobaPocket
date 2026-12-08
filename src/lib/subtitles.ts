export interface Cue {
  start: number; // seconds
  end: number;
  text: string;
}

function ts(h: string, m: string, s: string, frac: string): number {
  const f = frac ? Number(frac.padEnd(3, "0").slice(0, 3)) / 1000 : 0;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + f;
}

/** SRT and WebVTT. */
export function parseSrt(text: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = text.replace(/\r/g, "").replace(/^﻿/, "").split(/\n{2,}/);
  const re = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
  for (const block of blocks) {
    const lines = block.split("\n");
    const idx = lines.findIndex((l) => re.test(l));
    if (idx < 0) continue;
    const m = re.exec(lines[idx])!;
    const body = lines
      .slice(idx + 1)
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\{\\[^}]*\}/g, "")
      .trim();
    if (!body) continue;
    cues.push({ start: ts(m[1] ?? "0", m[2], m[3], m[4]), end: ts(m[5] ?? "0", m[6], m[7], m[8]), text: body });
  }
  return cues;
}

/** Advanced SubStation Alpha (.ass/.ssa). Drops signs/songs drawn with \pos or \p. */
export function parseAss(text: string): Cue[] {
  const lines = text.replace(/\r/g, "").split("\n");
  let format: string[] = [];
  const cues: Cue[] = [];
  let inEvents = false;
  for (const line of lines) {
    const t = line.trim();
    if (/^\[events\]/i.test(t)) {
      inEvents = true;
      continue;
    }
    if (/^\[/.test(t)) {
      inEvents = false;
      continue;
    }
    if (!inEvents) continue;
    if (/^format:/i.test(t)) {
      format = t.slice(7).split(",").map((x) => x.trim().toLowerCase());
      continue;
    }
    if (!/^dialogue:/i.test(t) || !format.length) continue;
    const parts = t.slice(9).split(",");
    const fields = parts.slice(0, format.length - 1);
    fields.push(parts.slice(format.length - 1).join(","));
    const get = (k: string) => fields[format.indexOf(k)]?.trim() ?? "";
    const raw = get("text");
    if (/\\p[1-9]/.test(raw)) continue; // vector drawing
    const tm = (s: string) => {
      const m = /(\d+):(\d{2}):(\d{2})[.](\d{1,3})/.exec(s);
      return m ? ts(m[1], m[2], m[3], m[4]) : NaN;
    };
    const body = raw
      .replace(/\{[^}]*\}/g, "")
      .replace(/\\N|\\n/g, "\n")
      .replace(/\\h/g, " ")
      .trim();
    const start = tm(get("start"));
    const end = tm(get("end"));
    if (!body || Number.isNaN(start) || Number.isNaN(end)) continue;
    cues.push({ start, end, text: body });
  }
  return cues;
}

/**
 * Cleans closed-caption style Japanese subtitles (the usual ones on jimaku.cc):
 * - inline readings after kanji: 西片(にしかた) -> 西片
 * - speaker names and sound notes in full-width brackets: （高木）, （ドアの音）
 * - lines that are only music marks: ♪〜
 */
export function cleanCaption(text: string): string {
  return text
    .replace(/([㐀-鿿々〆ヶ]+)[(（]([ぁ-ゖァ-ヺー]+)[)）]/g, "$1")
    .replace(/（[^（）\n]*）|\([^()\n]*[぀-ヿ㐀-鿿][^()\n]*\)/g, "")
    .split("\n")
    .map((l) => l.replace(/[\s　]+/g, " ").trim())
    .filter((l) => l && !/^[♪〜～~\s・…]+$/.test(l))
    .join("\n");
}

/** Parses by content, cleans captions, merges duplicates (same text overlapping) and sorts. */
export function parseSubtitles(text: string): Cue[] {
  const raw = /\[events\]/i.test(text) ? parseAss(text) : parseSrt(text);
  const cues = raw.map((c) => ({ ...c, text: cleanCaption(c.text) })).filter((c) => c.text);
  cues.sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Cue[] = [];
  for (const c of cues) {
    const prev = out[out.length - 1];
    if (prev && prev.text === c.text && c.start <= prev.end + 0.05) {
      prev.end = Math.max(prev.end, c.end);
      continue;
    }
    out.push({ ...c });
  }
  return out;
}

/** Translation line(s) overlapping a Japanese cue the most. */
export function alignTranslation(cue: Cue, trans: Cue[]): string {
  const hits = trans.filter((t) => Math.min(t.end, cue.end) - Math.max(t.start, cue.start) > 0.2);
  return hits.map((h) => h.text).join(" ");
}

/** Index of the cue active at time t (or the last one that started). */
export function cueAt(cues: Cue[], t: number): number {
  let lo = 0, hi = cues.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t + 0.01) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
