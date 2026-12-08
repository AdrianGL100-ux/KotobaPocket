import { useMemo } from "react";
import { useStudy } from "../data";
import { addDays, madridDate, streak } from "../lib/dates";
import { isMature } from "../lib/srs";

export default function Progress() {
  const { cur, cards, days, mined } = useStudy();
  const today = madridDate();
  const byRef = useMemo(() => new Map(cards.map((c) => [c.ref, c])), [cards]);

  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const mins = last14.map((d) => Math.round((days.get(d)?.seconds ?? 0) / 60));
  const maxMin = Math.max(20, ...mins);
  const all = [...days.values()];
  const totalMin = Math.round(all.reduce((a, d) => a + d.seconds, 0) / 60);
  const totalReviews = all.reduce((a, d) => a + d.reviews, 0);
  const totalLines = all.reduce((a, d) => a + d.lines, 0);
  const totalSentences = all.reduce((a, d) => a + d.sentencesRead, 0);
  const studied = new Set(all.filter((x) => x.seconds >= 60 || x.reviews > 0).map((x) => x.date));
  const st = streak(studied, today);

  const count = (kind: string) => {
    const list = cards.filter((c) => c.kind === kind && !c.suspended);
    return { learned: list.filter((c) => c.fsrs.reps > 0).length, mature: list.filter(isMature).length };
  };
  const vocab = count("vocab");
  const kanji = count("kanji");
  const grammar = count("grammar");

  const cell = (id: string) => {
    const c = byRef.get(id);
    if (!c || c.fsrs.reps === 0) return "";
    return isMature(c) ? "mature" : "learning";
  };

  return (
    <>
      <header className="topbar" data-k="進">
        <h1>Progreso</h1>
      </header>
      <main className="main">
        <section className="card">
          <div className="grid2">
            <div className="stat"><b>🔥 {st}</b><span>días seguidos</span></div>
            <div className="stat"><b>{Math.floor(totalMin / 60)} h {totalMin % 60} min</b><span>estudiado en total</span></div>
            <div className="stat"><b>{totalReviews}</b><span>repasos</span></div>
            <div className="stat"><b>{totalLines + totalSentences}</b><span>frases de anime y lectura</span></div>
          </div>
        </section>

        <section className="card">
          <h3>Minutos, últimos 14 días</h3>
          <div className="bars">
            {mins.map((m, i) => (
              <div key={i} style={{ height: `${(m / maxMin) * 100}%`, background: m >= 20 ? "var(--good)" : undefined }} title={`${last14[i]}: ${m} min`} />
            ))}
          </div>
          <div className="bars-labels">
            {last14.map((d) => (
              <span key={d}>{Number(d.slice(8))}</span>
            ))}
          </div>
        </section>

        <section className="card">
          <h3>Lo que sabes</h3>
          <div className="grid2">
            <div className="stat"><b>{vocab.learned}</b><span>palabras del temario ({vocab.mature} consolidadas)</span></div>
            <div className="stat"><b>{mined.length}</b><span>palabras minadas</span></div>
            <div className="stat"><b>{kanji.learned}</b><span>kanji ({kanji.mature} consolidados)</span></div>
            <div className="stat"><b>{grammar.learned}</b><span>puntos de gramática</span></div>
          </div>
        </section>

        {cur && (
          <>
            <section className="card">
              <h3>Hiragana</h3>
              <div className="kana-grid">
                {cur.kana.filter((k) => k.script === "hiragana").map((k) => (
                  <div key={k.id} className={`kana-cell ${cell(k.id)}`}>{k.char}</div>
                ))}
              </div>
            </section>
            <section className="card">
              <h3>Katakana</h3>
              <div className="kana-grid">
                {cur.kana.filter((k) => k.script === "katakana").map((k) => (
                  <div key={k.id} className={`kana-cell ${cell(k.id)}`}>{k.char}</div>
                ))}
              </div>
              <p className="muted small" style={{ marginBottom: 0 }}>Borde de color: aprendiendo. Relleno: dominado. Toca el Álbum para verlos uno a uno.</p>
            </section>
          </>
        )}
      </main>
    </>
  );
}
