import { useEffect, useState } from "react";
import { useStudy } from "../data";
import type { Nav } from "../nav";
import { loadAllStories } from "../lib/content";
import { tokenizeMany } from "../lib/tokenizer";
import { comprehension } from "../lib/knowledge";
import { db } from "../lib/db";
import type { Story } from "../lib/types";
import { Empty } from "../ui";

export default function Reading({ nav }: { nav: Nav }) {
  const { known, ignored, cards } = useStudy();
  const [stories, setStories] = useState<Story[] | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [read, setRead] = useState<Record<string, number>>({});
  const [err, setErr] = useState<string | null>(null);
  const hiraDone = cards.filter((c) => c.kind === "kana" && c.fsrs.reps > 0).length;

  useEffect(() => {
    loadAllStories().then(setStories, (e) => setErr(e.message));
    void db.kv.get("storiesRead").then((r) => setRead((r?.value as Record<string, number>) ?? {}));
  }, []);

  useEffect(() => {
    if (!stories) return;
    let alive = true;
    (async () => {
      for (const s of stories) {
        try {
          const toks = await tokenizeMany(s.sentences.map((x) => x.jp));
          if (!alive) return;
          setScores((p) => ({ ...p, [s.id]: comprehension(toks, known, ignored).ratio }));
        } catch {
          return;
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [stories, known, ignored]);

  // Recommended: the unread story you understand best that's still ≤ 95 %, i.e. "i+1".
  const unread = (stories ?? []).filter((s) => !read[s.id] && scores[s.id] != null);
  const byScore = (a: Story, b: Story) => scores[b.id] - scores[a.id];
  const forYou = (stories ?? []).filter((s) => s.source === "opus");
  const builtin = (stories ?? []).filter((s) => s.source !== "opus");
  const recommended = unread.filter((s) => scores[s.id] <= 0.95).sort(byScore)[0] ?? unread.sort(byScore)[0];

  return (
    <>
      <header className="topbar" data-k="読">
        <h1>Lectura</h1>
      </header>
      <main className="main">
        {err && <p className="error">{err}</p>}
        {hiraDone < 20 && (
          <div className="card small">
            <b>Consejo:</b> las historias usan hiragana. Aprende primero unos cuantos kana en «Hoy»; aquí siempre puedes poner furigana y tocar cualquier palabra.
          </div>
        )}
        {recommended && (
          <div className="card" onClick={() => nav.open({ kind: "story", id: recommended.id })} style={{ cursor: "pointer", borderColor: "var(--accent2)" }}>
            <div className="muted small">Recomendada para ti</div>
            <div className="jp" style={{ fontSize: 22 }}>{recommended.title}</div>
            <div className="muted small">{recommended.titleEs} · entiendes el {Math.round(scores[recommended.id] * 100)} %</div>
          </div>
        )}
        {!stories && !err && <Empty big="読">Cargando historias…</Empty>}
        {forYou.length > 0 && (
          <>
            <h2 className="section-title">Para ti · de Opus</h2>
            {forYou.map((s) => (
              <div key={s.id} className="card episode for-you" style={{ cursor: "pointer" }} onClick={() => nav.open({ kind: "story", id: s.id })}>
                <div className="pct" style={{ color: scores[s.id] == null ? "var(--muted)" : scores[s.id] >= 0.9 ? "var(--good)" : "var(--accent2)" }}>
                  {scores[s.id] == null ? "…" : `${Math.round(scores[s.id] * 100)}%`}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="jp" style={{ fontSize: 18 }}>{s.title}</div>
                  <div className="muted small">
                    {s.titleEs} · {s.createdAt ? new Date(s.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : ""}
                    {s.newWords?.length ? ` · ${s.newWords.length} nuevas` : ""}
                  </div>
                </div>
                {read[s.id] ? <span className="chip good">✓ leída</span> : <span className="chip">nueva</span>}
              </div>
            ))}
            <h2 className="section-title">Biblioteca</h2>
          </>
        )}
        {builtin.map((s) => (
          <div key={s.id} className="card episode" style={{ cursor: "pointer" }} onClick={() => nav.open({ kind: "story", id: s.id })}>
            <div className="pct" style={{ color: scores[s.id] == null ? "var(--muted)" : scores[s.id] >= 0.9 ? "var(--good)" : scores[s.id] >= 0.6 ? "var(--accent2)" : "var(--bad)" }}>
              {scores[s.id] == null ? "…" : `${Math.round(scores[s.id] * 100)}%`}
            </div>
            <div style={{ flex: 1 }}>
              <div className="jp" style={{ fontSize: 18 }}>{s.title}</div>
              <div className="muted small">
                {Array.from({ length: s.level }, (_, i) => <span key={i} className="level-dot" />)} {s.titleEs} · {s.sentences.length} frases
              </div>
            </div>
            {read[s.id] && <span className="chip good">✓ leída</span>}
          </div>
        ))}
      </main>
    </>
  );
}
