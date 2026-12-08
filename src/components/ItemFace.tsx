import type { ContentItem } from "../lib/content";
import { playUrl, speak } from "../lib/media";

const base = import.meta.env.BASE_URL;

export function sayItem(c: ContentItem, rate = 0.9) {
  if (c.type === "phrase" && c.item.audio) return playUrl(`${base}${c.item.audio}`);
  if (c.type === "kana") return speak(c.item.char, rate);
  if (c.type === "vocab") return speak(c.item.word, rate);
  if (c.type === "kanji") return speak(c.item.examples[0] ?? c.item.char, rate);
  if (c.type === "grammar") return speak(c.item.example, rate);
  if (c.type === "phrase") return speak(c.item.jp, rate);
  return Promise.resolve();
}

/** Full explanation of an item, shown when it's introduced for the first time. */
export default function ItemFace({ c }: { c: ContentItem }) {
  switch (c.type) {
    case "kana":
      return (
        <>
          <div className="prompt-label">{c.item.script === "hiragana" ? "Hiragana" : "Katakana"} · {c.item.group}</div>
          <div className="big-kana">{c.item.char}</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{c.item.romaji}</div>
          {c.item.mnemonic && <div className="mnemonic">💡 {c.item.mnemonic}</div>}
        </>
      );
    case "vocab":
      return (
        <>
          <div className="prompt-label">Vocabulario · {c.item.category}</div>
          <div className="big-word">{c.item.word}</div>
          {c.item.reading !== c.item.word && <div className="jp muted" style={{ fontSize: 20 }}>{c.item.reading}</div>}
          <div style={{ fontSize: 22, fontWeight: 700 }}>{c.item.meaning}</div>
        </>
      );
    case "kanji":
      return (
        <>
          <div className="prompt-label">Kanji</div>
          <div className="big-kana">{c.item.char}</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{c.item.meaning}</div>
          <div className="jp muted">{c.item.readings}</div>
          {c.item.examples.length > 0 && <div className="jp">{c.item.examples.join("・")}</div>}
        </>
      );
    case "grammar":
      return (
        <>
          <div className="prompt-label">Gramática</div>
          <div className="big-word" style={{ fontSize: 30 }}>{c.item.pattern}</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>{c.item.meaning}</div>
          {c.item.example && <div className="jp" style={{ fontSize: 20 }}>{c.item.example}</div>}
          {c.item.mistake && <div className="mnemonic">⚠ {c.item.mistake}</div>}
        </>
      );
    case "phrase":
      return (
        <>
          <div className="prompt-label">Frase · {c.item.category}</div>
          <div className="big-word" style={{ fontSize: 28 }}>{c.item.jp}</div>
          <div className="jp muted">{c.item.kana}</div>
          <div className="muted">{c.item.romaji}</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>{c.item.es}</div>
        </>
      );
  }
}
