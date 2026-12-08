import { useEffect, useState } from "react";
import { useStudy } from "../data";
import { loadAllStories } from "../lib/content";
import { tokenizeMany, type Token } from "../lib/tokenizer";
import { db, saveSettings } from "../lib/db";
import { speak } from "../lib/media";
import { mineWord } from "../lib/mining";
import { bump } from "../lib/stats";
import type { Story } from "../lib/types";
import RubyLine from "../components/RubyLine";
import Pronounce from "../components/Pronounce";
import WordSheet, { type MinePick } from "../components/WordSheet";
import { toast } from "../ui";

export default function StoryView({ id, onClose }: { id: string; onClose: () => void }) {
  const { known, ignored, settings } = useStudy();
  const [story, setStory] = useState<Story | null>(null);
  const [tokens, setTokens] = useState<Token[][] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showEs, setShowEs] = useState<Set<number>>(new Set());
  const [sel, setSel] = useState<{ t: Token; line: number; i: number } | null>(null);
  const furi = settings?.furigana ?? "unknown";
  const rate = settings?.speechRate ?? 0.9;

  useEffect(() => {
    loadAllStories().then((all) => {
      const s = all.find((x) => x.id === id) ?? null;
      setStory(s);
      if (s) tokenizeMany(s.sentences.map((x) => x.jp)).then(setTokens, (e) => setErr(String(e.message ?? e)));
    });
  }, [id]);

  async function finish() {
    if (!story) return;
    const row = await db.kv.get("storiesRead");
    const read = { ...((row?.value as Record<string, number>) ?? {}), [story.id]: Date.now() };
    await db.kv.put({ key: "storiesRead", value: read });
    await bump("sentencesRead", story.sentences.length);
    toast("¡Historia leída! 読んだ！");
    onClose();
  }

  async function mine(pick: MinePick) {
    if (!story || !sel) return;
    const s = story.sentences[sel.line];
    await mineWord({ ...pick, sentence: s.jp, translation: s.es, source: `Lectura: ${story.title}` });
  }

  if (!story) return null;
  return (
    <main className="main">
      <div className="row" style={{ marginBottom: 8 }}>
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <div style={{ flex: 1 }}>
          <div className="jp" style={{ fontSize: 20 }}>{story.title}</div>
          <div className="muted small">{story.titleEs}</div>
        </div>
        <button
          className="chip on"
          onClick={() => void saveSettings({ furigana: furi === "unknown" ? "all" : furi === "all" ? "none" : "unknown" })}
        >
          ふ {furi === "all" ? "todas" : furi === "unknown" ? "nuevas" : "no"}
        </button>
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>
        Toca una palabra para verla. 🔊 lee la frase; «ES» enseña la traducción.
      </p>
      {err && <p className="error small">No se pudo cargar el analizador: {err}</p>}
      {story.sentences.map((s, li) => (
        <div key={li} className="story-sent">
          {tokens ? (
            <RubyLine
              tokens={tokens[li]}
              known={known}
              ignored={ignored}
              mode={furi}
              selected={sel?.line === li ? sel.i : null}
              onTap={(t, i) => setSel({ t, line: li, i })}
            />
          ) : (
            <div className="rt-line">{s.jp}</div>
          )}
          <div className="row">
            <button className="btn sm ghost" onClick={() => void speak(s.jp, rate)}>🔊</button>
            <button
              className="btn sm ghost"
              onClick={() => {
                const n = new Set(showEs);
                if (n.has(li)) n.delete(li);
                else n.add(li);
                setShowEs(n);
              }}
            >
              ES
            </button>
            {showEs.has(li) && <span className="es">{s.es}</span>}
          </div>
          <Pronounce text={s.jp} />
        </div>
      ))}
      {story.newWords?.length ? (
        <div className="card small">
          <b>Palabras nuevas de hoy:</b>{" "}
          {story.newWords.map((w, i) => (
            <span key={i}>
              {i > 0 && " · "}
              <span className="jp">{w.word}</span> ({w.reading}) = {w.meaning}
            </span>
          ))}
        </div>
      ) : null}
      <button className="btn primary block" style={{ marginTop: 16 }} onClick={() => void finish()}>
        He terminado ✓
      </button>
      <p className="muted small center">
        {story.source === "opus" ? "Escrita por Opus en tu PC con las palabras que ya sabes." : "Historias originales escritas para KotobaPocket."}
      </p>
      {sel && <WordSheet token={sel.t} onClose={() => setSel(null)} onMine={mine} />}
    </main>
  );
}
