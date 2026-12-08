import { furigana } from "../lib/furigana";
import { isKnown } from "../lib/knowledge";
import type { Token } from "../lib/tokenizer";

/**
 * Tokenized Japanese line: tap a word to look it up. Unknown content words are
 * underlined; furigana can be on all words, only unknown ones, or none.
 */
export default function RubyLine({
  tokens,
  known,
  ignored,
  mode,
  selected,
  onTap,
  size,
}: {
  tokens: Token[];
  known: Set<string>;
  ignored?: Set<string>;
  mode: "all" | "unknown" | "none";
  selected?: number | null;
  onTap?: (t: Token, i: number) => void;
  size?: number;
}) {
  return (
    <div className="rt-line" style={size ? { fontSize: size } : undefined}>
      {tokens.map((t, i) => {
        if (t.surface === "\n") return <br key={i} />;
        const k = isKnown(t, known, ignored);
        const showRuby = mode === "all" || (mode === "unknown" && !k);
        const parts = furigana(t.surface, t.reading);
        return (
          <span
            key={i}
            className={`tok ${t.content ? "content" : ""} ${t.content && !k ? "unknown" : ""} ${selected === i ? "sel" : ""}`}
            onClick={t.content && onTap ? () => onTap(t, i) : undefined}
          >
            {parts.map((p, j) =>
              p.ruby && showRuby ? (
                <ruby key={j}>
                  {p.text}
                  <rt>{p.ruby}</rt>
                </ruby>
              ) : (
                <span key={j}>{p.text}</span>
              ),
            )}
          </span>
        );
      })}
    </div>
  );
}
