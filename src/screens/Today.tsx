import { useEffect, useMemo, useState } from "react";
import { useStudy } from "../data";
import type { Nav } from "../nav";
import { dueCards, nextNew } from "../lib/srs";
import { addDays, esWeekdayLetter, jpDate, madridDate, streak } from "../lib/dates";
import { db } from "../lib/db";
import type { VideoMeta } from "../lib/types";
import { ProgressBar, Split } from "../ui";
import SyncBadge from "../components/SyncBadge";
import Hanko, { useAppearance } from "../components/Hanko";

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
  const look = useAppearance();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const morningDone = morningMin >= 20;
  const nightDone = nightMin >= 20;
  const fresh = (slot: string, done: boolean) => {
    if (!done) return false;
    const k = `kp-stamped-${today}-${slot}`;
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, "1");
    return true;
  };
  const [animMorning] = useState(() => fresh("m", morningDone));
  const [animNight] = useState(() => fresh("n", nightDone));
  const R = 48;
  const C = 2 * Math.PI * R;

  return (
    <>
      <header className="today-head">
        <span className="date-v" aria-label={today}>{jpDate(today)}</span>
        <div className="hello">
          <span className="jp">
            <Split text={`${greeting}${look.name ? `、${look.name}` : ""}`} />
          </span>
          <div className="sub">
            {due + newAvail > 0
              ? `Hoy tienes ${due} repasos y ${newAvail} palabras nuevas.`
              : "Tarjetas al día. Toca inmersión."}
          </div>
        </div>
        <div className="actions">
          <SyncBadge />
          <button className="iconbtn" aria-label="Ajustes" onClick={() => nav.open({ kind: "settings" })}>
            ⚙
          </button>
        </div>
      </header>
      <main className="main">
        <section className="card hero">
          <div className="ring-wrap">
            <svg className="ring-svg" viewBox="0 0 112 112" aria-hidden="true">
              <circle className="track" cx="56" cy="56" r={R} fill="none" strokeWidth="10" />
              <circle
                className="val"
                cx="56"
                cy="56"
                r={R}
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - pct / 100)}
                transform="rotate(-90 56 56)"
              />
            </svg>
            <div className="lab">
              <div>
                <b data-count>{minutes}</b>de {goal} min
              </div>
            </div>
          </div>
          <div>
            <div className="streak">
              <span className="n" data-count>{st}</span>
              <span className="k">日</span>
              <span className="muted small">{st === 1 ? "día seguido" : "días seguidos"}</span>
            </div>
            <div className="week">
              {week.map((w) => (
                <span key={w} className={`d ${studied.has(w) ? "on" : ""} ${w === today ? "today" : ""}`}>
                  <i />
                  {esWeekdayLetter(w)}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="slots">
          <div className={`card slot ${morningDone ? "done" : ""}`}>
            <Hanko text="朝" stamped={morningDone} size={50} animate={animMorning} label={morningDone ? "Sesión de mañana hecha" : undefined} />
            <div>
              <div className="t">Mañana</div>
              <div className="m">{morningDone ? "Sellada" : `${morningMin} de 20 min`}</div>
            </div>
          </div>
          <div className={`card slot ${nightDone ? "done" : ""}`}>
            <Hanko text="夜" stamped={nightDone} size={50} animate={animNight} label={nightDone ? "Sesión de noche hecha" : undefined} />
            <div>
              <div className="t">Noche</div>
              <div className="m">{nightDone ? "Sellada" : `${nightMin} de 20 min`}</div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="grid2" style={{ marginBottom: 12 }}>
            <div className="stat">
              <b data-count>{due}</b>
              <span>repasos pendientes</span>
            </div>
            <div className="stat">
              <b data-count>{newAvail}</b>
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

        <section className="quick">
          <button className="card btn quick-btn" onClick={() => nav.open({ kind: "games" })}>
            <span className="k">遊</span>
            <span>Minijuegos</span>
          </button>
          <button
            className="card btn quick-btn"
            onClick={() => {
              const learnedKana = cards.filter((c) => c.kind === "kana" && c.fsrs.reps > 0).map((c) => c.ref);
              const refs = learnedKana.length ? learnedKana.slice(-10) : syllabus.filter((s) => s.kind === "kana").slice(0, 5).map((s) => s.id);
              nav.open({ kind: "write", refs });
            }}
          >
            <span className="k">書</span>
            <span>Escribir</span>
          </button>
          <button className="card btn quick-btn" onClick={() => nav.open({ kind: "seals" })}>
            <span className="k">印</span>
            <span>Sellos</span>
          </button>
        </section>

        <section className="grid2">
          <button className="card btn jump" onClick={() => (lastVideo ? nav.open({ kind: "player", id: lastVideo.id }) : nav.go("scenes"))}>
            <span className="k">映</span>
            <span className="t">{lastVideo ? "Seguir escena" : "Añadir episodio"}</span>
            {lastVideo && <span className="s">{lastVideo.name}</span>}
          </button>
          <button className="card btn jump" onClick={() => nav.go("reading")}>
            <span className="k">読</span>
            <span className="t">Leer una historia</span>
            <span className="s">20 historias graduadas</span>
          </button>
        </section>
      </main>
    </>
  );
}
