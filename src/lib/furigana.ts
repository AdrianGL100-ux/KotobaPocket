import { toHiragana } from "wanakana";

export interface RubyPart {
  text: string;
  ruby?: string; // reading over kanji parts only
}

const KANA = /[぀-ヿー]/;
const hasKanji = (s: string) => /[㐀-鿿々]/.test(s);

/**
 * Splits a word into parts with ruby only over the kanji runs:
 * ("食べる", "たべる") -> [{text:"食",ruby:"た"},{text:"べる"}].
 * Falls back to ruby over the whole word when the kana don't line up.
 */
export function furigana(surface: string, readingKata: string): RubyPart[] {
  if (!hasKanji(surface) || !readingKata) return [{ text: surface }];
  const reading = toHiragana(readingKata, { passRomaji: true });
  // Split surface into alternating kanji / kana runs.
  const runs: { text: string; kana: boolean }[] = [];
  for (const ch of surface) {
    const isK = KANA.test(ch);
    const last = runs[runs.length - 1];
    if (last && last.kana === isK) last.text += ch;
    else runs.push({ text: ch, kana: isK });
  }
  // Build a regex: kana runs literal, kanji runs as (.+?)
  const pattern = runs.map((r) => (r.kana ? escape(toHiragana(r.text, { passRomaji: true })) : "(.+?)")).join("");
  const m = new RegExp(`^${pattern}$`).exec(reading);
  if (!m) return [{ text: surface, ruby: reading }];
  let g = 1;
  return runs.map((r) => (r.kana ? { text: r.text } : { text: r.text, ruby: m[g++] }));
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
