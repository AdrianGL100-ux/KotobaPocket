import { useEffect, useMemo, useState } from "react";
import { useStudy } from "../data";
import type { Nav } from "../nav";
import { dueCards, nextNew } from "../lib/srs";
import { madridDate, streak } from "../lib/dates";
import { db } from "../lib/db";
import type { VideoMeta } from "../lib/types";
import { ProgressBar } from "../ui";
import SyncBadge from "../components/SyncBadge";

export default function Today({ nav }: { nav: Nav }) {
  const { cards, syllabus, days, settings } = useStudy();
  const [lastVideo, setLastVideo] = useState<VideoMeta | null>(null);

  useEffect(() => {
    void db.videos.orderBy("createdAt").reverse().first().then((v) => setLastVideo(v ?? null));
  }, []);

  const today = madridDate();
  const d = days.get(today);
  const minutes = Math.floor((d?.seconds ?? 0) / 60);
  const goal = settings?.goalMinutes ?? 20;
  const due = useMemo(() => dueCards(cards).length, [cards]);
  const existing = useMemo(() => new Set(cards.map((c) => c.ref)), [cards]);
  const newLeft = Math.max(0, (settings?.newPerDay ?? 10) - (d?.newItems ?? 0));
  const newAvail = useMemo(() => nextNew(syllabus, existing, newLeft).length, [syllabus, existing, newLeft]);
  const studied = useMemo(() => new Set([...days.values()].filter((x) => x.seconds >= 60 || x.reviews > 0).map((x) => x.date)), [days]);
  const st = streak(studied, today);
  const learnedKana = cards.filter((c) => c.kind === "kana" && c.fsrs.reps > 0).length;
  const totalKana = syllabus.filter((s) => s.kind === "kana").length;
  const words = cards.filter((c) => (c.kind === "vocab" || c.kind === "mined") && c.fsrs.reps > 0).length;
  const pct = Math.min(100, Math.round((minutes / goal) * 100));
  // Opus OS game lock: 20 min between 05:00-20:00 and 20 min between 20:00-05:00.
  const slotMin = (from: number, to: number) => Math.floor((d?.hours ?? []).slice(from, to).reduce((a, b) => a + b, 0) / 60);
  const morningMin = slotMin(5, 20);
  const nightMin = slotMin(20, 24);
  const hour = new Date().getHours();
  const greeting = hour < 6 ? "こんばんは" : hour < 12 ? "おはよう" : hour < 19 ? "こんにちは" : "こんばんは";

  return (
    <>
      <header className="topbar">
        <h1>
          <span className="jp">{greeting}</span>
          <small>KotobaPocket</small>
        </h1>
        <SyncBadge />
        <button className="iconbtn" aria-label="Ajustes" onClick={() => nav.open({ kind: "settings" })}>
          ⚙
        </button>
      </header>
      <main className="main">
        <section className="card hero">
          <div className="ring" style={{ ["--p" as string]: pct }}>
            <div>
              <b>{minutes}</b>de {goal} min
            </div>
          </div>
          <div className="stack" style={{ flex: 1 }}>
            <div className="row">
              <span style={{ fontSize: 22 }}>🔥</span>
              <b style={{ fontSize: 20 }}>{st}</b>
              <span className="muted">{st === 1 ? "día seguido" : "días seguidos"}</span>
            </div>
            <div className="sessions">
              <span className={`chip ${morningMin >= 20 ? "good" : ""}`}>{morningMin >= 20 ? "✓" : `${morningMin}/20`} Mañana</span>
              <span className={`chip ${nightMin >= 20 ? "good" : ""}`}>{nightMin >= 20 ? "✓" : `${nightMin}/20`} Noche</span>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="grid2" style={{ marginBottom: 12 }}>
            <div className="stat">
              <b>{due}</b>
              <span>repasos pendientes</span>
            </div>
            <div className="stat">
              <b>{newAvail}</b>
              <span>nuevos para hoy</span>
            </div>
          </div>
          <button
            className="btn primary block"
            disabled={due === 0 && newAvail === 0}
            onClick={() => nav.open({ kind: "session", mode: "full" })}
          >
            {due === 0 && newAvail === 0 ? "Todo hecho por hoy ✓" : "Empezar sesión"}
          </button>
          {due === 0 && newAvail === 0 && (
            <p className="muted small center" style={{ marginBottom: 0 }}>
              Ahora toca inmersión: una escena o una lectura.
            </p>
          )}
        </section>

        <section className="card">
          <div className="row">
            <h3 style={{ margin: 0 }}>Kana</h3>
            <span className="spacer" />
            <span className="muted small">
              {learnedKana}/{totalKana}
            </span>
          </div>
          <div style={{ margin: "8px 0" }}>
            <ProgressBar value={totalKana ? learnedKana / totalKana : 0} />
          </div>
          <span className="muted small">{words > 0 ? `Palabras aprendidas: ${words}` : "Empieza por el hiragana."}</span>
        </section>

        <section className="grid2">
          <button className="card btn" style={{ flexDirection: "column", height: 110 }} onClick={() => (lastVideo ? nav.open({ kind: "player", id: lastVideo.id }) : nav.go("scenes"))}>
            <span className="jp" style={{ fontSize: 28 }}>映</span>
            <span className="small">{lastVideo ? "Seguir escena" : "Añadir episodio"}</span>
            {lastVideo && <span className="muted small" style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{lastVideo.name}</span>}
          </button>
          <button className="card btn" style={{ flexDirection: "column", height: 110 }} onClick={() => nav.go("reading")}>
            <span className="jp" style={{ fontSize: 28 }}>読</span>
            <span className="small">Leer una historia</span>
          </button>
        </section>
      </main>
    </>
  );
}
