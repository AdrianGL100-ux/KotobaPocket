import { useEffect, useMemo, useState } from "react";
import { useStudy } from "../data";
import type { Nav } from "../nav";
import { dueCards, humanInterval, isMature } from "../lib/srs";
import { deleteMined } from "../lib/mining";
import { db } from "../lib/db";
import type { CardKind, MinedCard } from "../lib/types";
import { Empty, toast } from "../ui";

const KIND_LABEL: Record<CardKind, string> = {
  kana: "Kana",
  vocab: "Vocabulario",
  "vocab-rev": "Vocabulario ES→JP",
  kanji: "Kanji",
  grammar: "Gramática",
  phrase: "Frases",
  mined: "Minadas",
};

export default function Cards({ nav }: { nav: Nav }) {
  const { cards, mined } = useStudy();
  const due = useMemo(() => dueCards(cards), [cards]);
  const byKind = useMemo(() => {
    const m = new Map<CardKind, { total: number; mature: number; due: number }>();
    const now = Date.now();
    for (const c of cards) {
      if (c.suspended) continue;
      const s = m.get(c.kind) ?? { total: 0, mature: 0, due: 0 };
      s.total++;
      if (isMature(c)) s.mature++;
      if (c.fsrs.due <= now) s.due++;
      m.set(c.kind, s);
    }
    return m;
  }, [cards]);
  const nextDue = useMemo(() => {
    const future = cards.filter((c) => !c.suspended && c.fsrs.due > Date.now()).sort((a, b) => a.fsrs.due - b.fsrs.due)[0];
    return future ? humanInterval(future.fsrs.due - Date.now()) : null;
  }, [cards]);

  return (
    <>
      <header className="topbar" data-k="札">
        <h1>Tarjetas</h1>
      </header>
      <main className="main">
        <section className="card">
          <div className="row">
            <div>
              <div style={{ fontSize: 34, fontWeight: 700 }}>{due.length}</div>
              <div className="muted small">para repasar ahora{!due.length && nextDue ? ` · la próxima en ${nextDue}` : ""}</div>
            </div>
            <span className="spacer" />
            <button className="btn primary" disabled={!due.length} onClick={() => nav.open({ kind: "session", mode: "review" })}>
              Repasar
            </button>
          </div>
          <button className="btn block" style={{ marginTop: 10 }} onClick={() => nav.open({ kind: "session", mode: "learn" })}>
            Aprender nuevos
          </button>
        </section>

        <section className="card">
          <h3>Tus mazos</h3>
          {byKind.size === 0 && <p className="muted small">Aún no tienes tarjetas. Empieza una sesión en «Hoy».</p>}
          {[...byKind.entries()].map(([k, s]) => (
            <div key={k} className="row" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ flex: 1 }}>{KIND_LABEL[k]}</span>
              <span className="chip">{s.total}</span>
              <span className="chip good" title="Consolidadas">✓ {s.mature}</span>
              {s.due > 0 && <span className="chip rare">{s.due} ahora</span>}
            </div>
          ))}
        </section>

        <section>
          <h3 style={{ margin: "16px 4px 8px" }}>Minadas de escenas y lecturas</h3>
          {mined.length === 0 ? (
            <Empty big="札">
              <p className="small">Toca una palabra en una escena o lectura y pulsa «＋ Tarjeta».</p>
            </Empty>
          ) : (
            [...mined].sort((a, b) => b.createdAt - a.createdAt).map((m) => <MinedRow key={m.id} m={m} />)
          )}
        </section>
      </main>
    </>
  );
}

function MinedRow({ m }: { m: MinedCard }) {
  const [img, setImg] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    if (m.hasMedia) {
      void db.media.get(m.id).then((x) => {
        if (x?.image) {
          url = URL.createObjectURL(x.image);
          setImg(url);
        }
      });
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [m.id, m.hasMedia]);
  return (
    <div className="card row" style={{ alignItems: "flex-start" }}>
      {img && <img src={img} alt="" style={{ width: 84, height: 56, objectFit: "cover", borderRadius: 8 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div>
          <span className="jp" style={{ fontSize: 20 }}>{m.word}</span> <span className="jp muted small">{m.reading}</span>
        </div>
        <div className="small">{m.meaning}</div>
        <div className="jp muted small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.sentence}</div>
        <div className="muted small">{m.source}</div>
      </div>
      <button
        className="iconbtn"
        aria-label="Borrar tarjeta"
        onClick={async () => {
          if (window.confirm(`¿Borrar la tarjeta «${m.word}»?`)) {
            await deleteMined(m.id);
            toast("Tarjeta borrada");
          }
        }}
      >
        🗑
      </button>
    </div>
  );
}
