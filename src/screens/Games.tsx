import { useEffect, useMemo, useRef, useState } from "react";
import { useStudy } from "../data";
import { checkRomaji } from "../lib/answer";
import { recordBest } from "../lib/achievements";
import { bump, markActivity } from "../lib/stats";
import type { Kana } from "../lib/types";
import { speak } from "../lib/media";

type Pool = "known" | "hiragana" | "katakana" | "all";
type Game = "menu" | "sprint" | "pairs" | "rain";

const GAMES: { id: Exclude<Game, "menu">; kanji: string; title: string; desc: string }[] = [
  { id: "rain", kanji: "雨", title: "Lluvia de kana", desc: "Escribe el romaji antes de que lleguen al suelo. 3 vidas." },
  { id: "sprint", kanji: "速", title: "Contrarreloj", desc: "60 segundos: todos los kana que puedas leer." },
  { id: "pairs", kanji: "対", title: "Parejas", desc: "Une cada kana con su romaji lo más rápido posible." },
];

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export default function Games({ onClose }: { onClose: () => void }) {
  const { cur, cards } = useStudy();
  const learned = useMemo(() => new Set(cards.filter((c) => c.kind === "kana" && c.fsrs.reps > 0).map((c) => c.ref)), [cards]);
  const [pool, setPool] = useState<Pool>(learned.size >= 8 ? "known" : "hiragana");
  const [game, setGame] = useState<Game>("menu");
  const [best, setBest] = useState<Record<string, number>>({});

  useEffect(() => {
    void import("../lib/achievements").then((m) =>
      m.loadEvents().then((ev) =>
        setBest({ rain: ev["best:rain"] ?? 0, sprint: ev["best:sprint"] ?? 0, pairs: ev["best:pairs"] ?? 0 }),
      ),
    );
  }, [game]);

  const kana: Kana[] = useMemo(() => {
    if (!cur) return [];
    const basic = (k: Kana) => k.group.startsWith("grupo") || k.group.startsWith("Dakuten") || k.group.startsWith("Handakuten");
    switch (pool) {
      case "known":
        return cur.kana.filter((k) => learned.has(k.id));
      case "hiragana":
        return cur.kana.filter((k) => k.script === "hiragana" && basic(k));
      case "katakana":
        return cur.kana.filter((k) => k.script === "katakana" && basic(k));
      default:
        return cur.kana.filter(basic);
    }
  }, [cur, pool, learned]);

  async function finish(id: string, score: number) {
    void bump("reviews", 1);
    const b = await recordBest(id, score);
    setBest((x) => ({ ...x, [id]: b }));
  }

  if (game === "sprint") return <Sprint kana={kana} onEnd={(s) => void finish("sprint", s)} onExit={() => setGame("menu")} />;
  if (game === "pairs") return <Pairs kana={kana} onEnd={(s) => void finish("pairs", s)} onExit={() => setGame("menu")} />;
  if (game === "rain") return <Rain kana={kana} onEnd={(s) => void finish("rain", s)} onExit={() => setGame("menu")} />;

  return (
    <>
      <header className="topbar" data-k="遊">
        <button className="iconbtn" onClick={onClose} aria-label="Volver">←</button>
        <h1>
          Minijuegos
          <small>Para repasar kana jugando. Cuentan como estudio.</small>
        </h1>
      </header>
      <main className="main">
        <label className="lbl" style={{ marginTop: 0 }}>Con qué kana</label>
        <div className="seg" style={{ marginBottom: 14 }}>
          {(
            [
              ["known", `Los que sé (${learned.size})`],
              ["hiragana", "Hiragana"],
              ["katakana", "Katakana"],
              ["all", "Todos"],
            ] as [Pool, string][]
          ).map(([id, label]) => (
            <button key={id} className={`chip ${pool === id ? "on" : ""}`} disabled={id === "known" && learned.size < 4} onClick={() => setPool(id)}>
              {label}
            </button>
          ))}
        </div>
        {GAMES.map((g) => (
          <button key={g.id} className="card btn game-card" onClick={() => setGame(g.id)} disabled={kana.length < 4}>
            <span className="k">{g.kanji}</span>
            <span className="t">
              <b>{g.title}</b>
              <span>{g.desc}</span>
            </span>
            {best[g.id] ? <span className="chip">Récord {best[g.id]}{g.id === "pairs" ? " pts" : ""}</span> : null}
          </button>
        ))}
        {kana.length < 4 && <p className="muted small">Aprende al menos 4 kana para jugar con «Los que sé».</p>}
      </main>
    </>
  );
}

// ---------- Contrarreloj ----------
function Sprint({ kana, onEnd, onExit }: { kana: Kana[]; onEnd: (s: number) => void; onExit: () => void }) {
  const [left, setLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [cur, setCur] = useState(() => kana[Math.floor(Math.random() * kana.length)]);
  const [val, setVal] = useState("");
  const [flash, setFlash] = useState<"good" | "bad" | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (over) return;
    const t = setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          setOver(true);
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [over]);
  useEffect(() => {
    if (over) onEnd(score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    markActivity();
    if (checkRomaji(val, cur.romaji)) {
      setScore(score + 1);
      setFlash("good");
    } else setFlash("bad");
    setVal("");
    let next = cur;
    while (kana.length > 1 && next.id === cur.id) next = kana[Math.floor(Math.random() * kana.length)];
    setCur(next);
    setTimeout(() => setFlash(null), 250);
  }

  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onExit} aria-label="Salir">✕</button>
        <div className="progress" style={{ flex: 1 }}><div style={{ width: `${(left / 60) * 100}%` }} /></div>
        <span className="chip">{left} s</span>
      </div>
      {over ? (
        <GameOver title="Contrarreloj" score={score} unit="kana" onAgain={() => { setScore(0); setLeft(60); setOver(false); }} onExit={onExit} />
      ) : (
        <>
          <div className={`face game-face ${flash ?? ""}`}>
            <div className="big-kana">{cur.char}</div>
            <div className="game-score">{score}</div>
          </div>
          <form onSubmit={submit} className="answer-box">
            <input className="field" autoFocus autoCapitalize="off" autoComplete="off" placeholder="romaji + Enter" value={val} onChange={(e) => setVal(e.target.value)} />
          </form>
        </>
      )}
    </main>
  );
}

// ---------- Parejas ----------
function Pairs({ kana, onEnd, onExit }: { kana: Kana[]; onEnd: (s: number) => void; onExit: () => void }) {
  const N = Math.min(6, kana.length);
  const [round, setRound] = useState(0);
  const set = useMemo(() => {
    // Unique romaji so pairs are unambiguous.
    const seen = new Set<string>();
    return shuffle(kana).filter((k) => !seen.has(k.romaji) && seen.add(k.romaji)).slice(0, N);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kana, round]);
  const left = useMemo(() => shuffle(set), [set]);
  const right = useMemo(() => shuffle(set), [set]);
  const [pickL, setPickL] = useState<string | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<string | null>(null);
  const [errors, setErrors] = useState(0);
  const start = useRef(Date.now());
  const [result, setResult] = useState<number | null>(null);

  function pickRight(k: Kana) {
    if (!pickL || matched.has(k.id)) return;
    markActivity();
    if (pickL === k.id) {
      const m = new Set(matched).add(k.id);
      setMatched(m);
      setPickL(null);
      void speak(k.char);
      if (m.size === set.length) {
        const secs = (Date.now() - start.current) / 1000;
        const pts = Math.max(1, Math.round(100 - secs * 2 - errors * 10));
        setResult(pts);
        onEnd(pts);
      }
    } else {
      setErrors(errors + 1);
      setWrong(k.id);
      setTimeout(() => setWrong(null), 400);
    }
  }

  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onExit} aria-label="Salir">✕</button>
        <div className="progress" style={{ flex: 1 }}><div style={{ width: `${(matched.size / Math.max(1, set.length)) * 100}%` }} /></div>
        <span className="chip">{errors} fallos</span>
      </div>
      {result !== null ? (
        <GameOver
          title="Parejas"
          score={result}
          unit="puntos"
          onAgain={() => {
            setRound(round + 1);
            setMatched(new Set());
            setErrors(0);
            setResult(null);
            start.current = Date.now();
          }}
          onExit={onExit}
        />
      ) : (
        <div className="pairs">
          <div className="col">
            {left.map((k) => (
              <button key={k.id} disabled={matched.has(k.id)} className={`pair jp ${pickL === k.id ? "sel" : ""} ${matched.has(k.id) ? "done" : ""}`} onClick={() => setPickL(k.id)}>
                {k.char}
              </button>
            ))}
          </div>
          <div className="col">
            {right.map((k) => (
              <button key={k.id} disabled={matched.has(k.id)} className={`pair ${matched.has(k.id) ? "done" : ""} ${wrong === k.id ? "bad" : ""}`} onClick={() => pickRight(k)}>
                {k.romaji}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

// ---------- Lluvia de kana ----------
interface Drop {
  id: number;
  k: Kana;
  x: number; // %
  y: number; // %
}

function Rain({ kana, onEnd, onExit }: { kana: Kana[]; onEnd: (s: number) => void; onExit: () => void }) {
  const [drops, setDrops] = useState<Drop[]>([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [val, setVal] = useState("");
  const [over, setOver] = useState(false);
  const [pop, setPop] = useState<Drop | null>(null);
  const nextId = useRef(1);
  const dropsRef = useRef<Drop[]>([]);
  const state = useRef({ score: 0, lives: 3, last: 0, spawnIn: 0 });

  useEffect(() => {
    if (over) return;
    let raf = 0;
    state.current.last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - state.current.last) / 1000);
      state.current.last = now;
      const s = state.current;
      const speed = 9 + s.score * 0.6; // % of the height per second
      s.spawnIn -= dt;
      let lost = 0;
      const moved = dropsRef.current
        .map((d) => ({ ...d, y: d.y + speed * dt }))
        .filter((d) => {
          if (d.y >= 100) {
            lost++;
            return false;
          }
          return true;
        });
      if (s.spawnIn <= 0 && moved.length < 5) {
        s.spawnIn = Math.max(0.7, 2.2 - s.score * 0.06);
        moved.push({ id: nextId.current++, k: kana[Math.floor(Math.random() * kana.length)], x: 8 + Math.random() * 80, y: -8 });
      }
      dropsRef.current = moved;
      setDrops(moved);
      if (lost) {
        s.lives = Math.max(0, s.lives - lost);
        setLives(s.lives);
        if (s.lives === 0) {
          setOver(true);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [over, kana]);

  useEffect(() => {
    if (over) onEnd(state.current.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  function onInput(v: string, force = false) {
    setVal(v);
    markActivity();
    const typed = v.trim().toLowerCase();
    // Wait if what you typed could still become a longer one on screen (n -> na).
    const longer = dropsRef.current.some((d) => d.k.romaji.length > typed.length && d.k.romaji.startsWith(typed));
    if (longer && !force) return;
    // The lowest drop that matches what you typed.
    const hit = [...dropsRef.current].sort((a, b) => b.y - a.y).find((d) => checkRomaji(v, d.k.romaji));
    if (hit) {
      dropsRef.current = dropsRef.current.filter((d) => d.id !== hit.id);
      setDrops(dropsRef.current);
      state.current.score++;
      setScore(state.current.score);
      setPop(hit);
      setTimeout(() => setPop(null), 300);
      setVal("");
    }
  }

  function restart() {
    state.current = { score: 0, lives: 3, last: performance.now(), spawnIn: 0 };
    setScore(0);
    setLives(3);
    dropsRef.current = [];
    setDrops([]);
    setOver(false);
  }

  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onExit} aria-label="Salir">✕</button>
        <span className="game-lives" aria-label={`${lives} vidas`}>{"●".repeat(lives)}{"○".repeat(3 - lives)}</span>
        <span className="spacer" />
        <span className="chip">{score} puntos</span>
      </div>
      {over ? (
        <GameOver title="Lluvia de kana" score={score} unit="puntos" onAgain={restart} onExit={onExit} />
      ) : (
        <>
          <div className="rain" aria-live="polite">
            {drops.map((d) => (
              <span key={d.id} className="drop jp" style={{ left: `${d.x}%`, top: `${d.y}%` }}>
                {d.k.char}
              </span>
            ))}
            {pop && (
              <span className="drop jp popped" style={{ left: `${pop.x}%`, top: `${pop.y}%` }}>
                {pop.k.char}
              </span>
            )}
          </div>
          <form
            className="answer-box"
            onSubmit={(e) => {
              e.preventDefault();
              onInput(val, true);
            }}
          >
            <input className="field" autoFocus autoCapitalize="off" autoComplete="off" placeholder="escribe el romaji" value={val} onChange={(e) => onInput(e.target.value)} />
          </form>
        </>
      )}
    </main>
  );
}

function GameOver({ title, score, unit, onAgain, onExit }: { title: string; score: number; unit: string; onAgain: () => void; onExit: () => void }) {
  return (
    <div className="empty">
      <div className="big">終了</div>
      <p>
        {title}: <b>{score}</b> {unit}.
      </p>
      <div className="row">
        <button className="btn primary" style={{ flex: 1 }} onClick={onAgain}>Otra vez</button>
        <button className="btn" style={{ flex: 1 }} onClick={onExit}>Volver</button>
      </div>
    </div>
  );
}
