import { useEffect, useRef, useState, type ReactNode } from "react";
import { toHiragana } from "wanakana";
import type { ContentItem } from "../lib/content";
import { checkMeaning, checkReading, checkRomaji } from "../lib/answer";
import type { CardKind, MinedCard } from "../lib/types";

export interface QuizSpec {
  label: string;
  prompt: ReactNode;
  /** "type": user types and we check; "self": reveal and self-grade. */
  mode: "type" | "self";
  placeholder?: string;
  kanaInput?: boolean; // show live romaji→kana preview
  check?: (input: string) => boolean;
  answer: ReactNode; // shown after answering / revealing
  speakText?: string;
  audioUrl?: string;
}

const base = import.meta.env.BASE_URL;

export function quizFor(kind: CardKind, c: ContentItem | null, mined?: MinedCard, minedImage?: string | null): QuizSpec | null {
  if (kind === "mined" && mined) {
    const parts = mined.sentence.split(mined.word);
    return {
      label: "Palabra minada",
      // Dictionary meanings are English glosses: typing them in Spanish would never match.
      mode: mined.meaningSource === "dict" ? "self" : "type",
      placeholder: "¿Qué significa la palabra marcada?",
      check: (s) => checkMeaning(s, mined.meaning),
      prompt: (
        <>
          {minedImage && <img className="mined-img" src={minedImage} alt="" />}
          <div className="jp" style={{ fontSize: 22, lineHeight: 1.6 }}>
            {parts.length > 1
              ? parts.map((p, i) => (
                  <span key={i}>
                    {p}
                    {i < parts.length - 1 && <span className="hl">{mined.word}</span>}
                  </span>
                ))
              : mined.sentence}
          </div>
          <div className="big-word" style={{ fontSize: 34 }}>{mined.word}</div>
        </>
      ),
      answer: (
        <>
          <div className="jp">
            {mined.word} <span className="muted">【{mined.reading}】</span>
          </div>
          <div>{mined.meaning}</div>
          {mined.translation && <div className="muted small" style={{ marginTop: 6 }}>{mined.translation}</div>}
          <div className="muted small" style={{ marginTop: 6 }}>{mined.source}</div>
        </>
      ),
      speakText: mined.sentence,
    };
  }
  if (!c) return null;
  switch (c.type) {
    case "kana":
      return {
        label: "¿Cómo se lee?",
        mode: "type",
        placeholder: "romaji",
        prompt: <div className="big-kana">{c.item.char}</div>,
        check: (s) => checkRomaji(s, c.item.romaji),
        answer: (
          <>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{c.item.char} = {c.item.romaji}</div>
            {c.item.mnemonic && <div className="muted small">{c.item.mnemonic}</div>}
          </>
        ),
        speakText: c.item.char,
      };
    case "vocab":
      if (kind === "vocab-rev") {
        return {
          label: "Escríbelo en japonés",
          mode: "type",
          placeholder: "lectura (romaji o kana)",
          kanaInput: true,
          prompt: <div className="big-word" style={{ fontSize: 32, fontFamily: "inherit" }}>{c.item.meaning}</div>,
          check: (s) => checkReading(s, c.item.reading) || s.trim() === c.item.word,
          answer: (
            <div className="jp" style={{ fontSize: 24 }}>
              {c.item.word} {c.item.reading !== c.item.word && <span className="muted">【{c.item.reading}】</span>}
            </div>
          ),
          speakText: c.item.word,
        };
      }
      return {
        label: "¿Qué significa?",
        mode: "type",
        placeholder: "significado en español",
        prompt: <div className="big-word">{c.item.word}</div>,
        check: (s) => checkMeaning(s, c.item.meaning),
        answer: (
          <>
            <div className="jp" style={{ fontSize: 20 }}>
              {c.item.word} {c.item.reading !== c.item.word && <span className="muted">【{c.item.reading}】</span>}
            </div>
            <div style={{ fontWeight: 700 }}>{c.item.meaning}</div>
          </>
        ),
        speakText: c.item.word,
      };
    case "kanji":
      return {
        label: "¿Qué significa este kanji?",
        mode: "type",
        placeholder: "significado",
        prompt: <div className="big-kana">{c.item.char}</div>,
        check: (s) => checkMeaning(s, c.item.meaning),
        answer: (
          <>
            <div style={{ fontWeight: 700 }}>{c.item.meaning}</div>
            <div className="jp muted">{c.item.readings}</div>
            {c.item.examples.length > 0 && <div className="jp">{c.item.examples.join("・")}</div>}
          </>
        ),
      };
    case "grammar":
      return {
        label: "¿Qué expresa esta estructura?",
        mode: "self",
        prompt: (
          <>
            <div className="big-word" style={{ fontSize: 28 }}>{c.item.pattern}</div>
            {c.item.example && <div className="jp" style={{ fontSize: 20 }}>{c.item.example}</div>}
          </>
        ),
        answer: (
          <>
            <div style={{ fontWeight: 700 }}>{c.item.meaning}</div>
            {c.item.mistake && <div className="muted small">⚠ {c.item.mistake}</div>}
          </>
        ),
        speakText: c.item.example,
      };
    case "phrase":
      return {
        label: "Escucha: ¿qué dice?",
        mode: "self",
        prompt: <div className="big-word" style={{ fontSize: 26 }}>{c.item.jp}</div>,
        answer: (
          <>
            <div style={{ fontWeight: 700 }}>{c.item.es}</div>
            <div className="muted small">{c.item.romaji}</div>
          </>
        ),
        audioUrl: c.item.audio ? `${base}${c.item.audio}` : undefined,
        speakText: c.item.jp,
      };
  }
}

/** Answer input with a live kana preview when typing a Japanese reading. */
export function AnswerInput({
  spec,
  onSubmit,
  disabled,
}: {
  spec: QuizSpec;
  onSubmit: (value: string) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setValue("");
    ref.current?.focus();
  }, [spec]);
  return (
    <form
      className="answer-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) onSubmit(value);
      }}
    >
      <input
        ref={ref}
        className="field"
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        placeholder={spec.placeholder}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
      />
      {spec.kanaInput && value && <div className="jp muted center" style={{ marginTop: 6 }}>{toHiragana(value, { IMEMode: true })}</div>}
      <button className="btn primary block" style={{ marginTop: 10 }} disabled={disabled}>
        Comprobar
      </button>
    </form>
  );
}
