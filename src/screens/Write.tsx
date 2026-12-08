import { useEffect, useMemo, useRef, useState } from "react";
import { useStudy } from "../data";
import { checkStroke, loadStrokes, samplePath, type Point } from "../lib/strokes";
import { speak } from "../lib/media";
import { recordAchievement } from "../lib/achievements";
import { markActivity } from "../lib/stats";
import Hanko from "../components/Hanko";
import { Empty, ProgressBar } from "../ui";

interface Glyph {
  char: string;
  romaji: string; // of the whole item (きゃ -> kya)
  item: string; // whole item text
}

/**
 * Write kana with your finger. Each stroke is checked against the right
 * order and direction; a wrong one shows how it goes. "Guía" shows the
 * character underneath, "Memoria" only the romaji.
 */
export default function Write({ refs, onClose }: { refs: string[]; onClose: () => void }) {
  const { index, settings } = useStudy();
  const [strokes, setStrokes] = useState<Record<string, string[]> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<"guide" | "memory">("guide");
  const [gi, setGi] = useState(0);
  const [k, setK] = useState(0); // strokes done of the current glyph
  const [drawing, setDrawing] = useState<Point[] | null>(null);
  const [hint, setHint] = useState<number | null>(null); // stroke index being shown as a hint
  const [demo, setDemo] = useState(false);
  const [misses, setMisses] = useState(0);
  const [clean, setClean] = useState(0); // glyphs written without mistakes
  const [msg, setMsg] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const missesHere = useRef(0);
  const glyphMissRef = useRef(0); // mistakes on the current glyph
  const rate = settings?.speechRate ?? 0.9;

  useEffect(() => {
    loadStrokes().then(setStrokes, (e) => setErr(String(e.message ?? e)));
  }, []);

  const list: Glyph[] = useMemo(() => {
    const out: Glyph[] = [];
    for (const id of refs) {
      const c = index.get(id);
      if (c?.type !== "kana") continue;
      for (const ch of c.item.char) out.push({ char: ch, romaji: c.item.romaji, item: c.item.char });
    }
    return out;
  }, [refs, index]);

  const g = list[gi];
  const paths = g && strokes ? strokes[g.char] ?? [] : [];
  const refPts = useMemo(() => paths.map((d) => samplePath(d, 40)), [paths]);

  useEffect(() => {
    if (g) void speak(g.item, rate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gi]);

  function toBox(e: React.PointerEvent): Point {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 109, ((e.clientY - r.top) / r.height) * 109];
  }

  function down(e: React.PointerEvent) {
    if (k >= paths.length || demo) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setHint(null);
    setMsg(null);
    setDrawing([toBox(e)]);
    markActivity();
  }
  function move(e: React.PointerEvent) {
    if (!drawing) return;
    setDrawing([...drawing, toBox(e)]);
  }
  function up() {
    if (!drawing) return;
    const pts = drawing;
    setDrawing(null);
    if (pts.length < 2 && refPts[k] && refPts[k].length) pts.push([pts[0][0] + 0.5, pts[0][1] + 0.5]);
    const res = checkStroke(pts, refPts[k]);
    if (res.ok) {
      missesHere.current = 0;
      const next = k + 1;
      setK(next);
      if (next >= paths.length) finishGlyph();
    } else {
      missesHere.current++;
      glyphMissRef.current++;
      setMisses((m) => m + 1);
      setMsg(
        res.reason === "direction"
          ? "Al revés: este trazo va en el otro sentido."
          : res.reason === "short"
            ? "Muy corto: dibuja el trazo entero."
            : `Ese no es el trazo ${k + 1}. Mira cómo va.`,
      );
      setHint(k);
    }
  }

  function finishGlyph() {
    const glyphMisses = glyphMissRef.current;
    if (glyphMisses === 0) {
      setClean((c) => c + 1);
      void recordAchievement("write");
    }
    setMsg(glyphMisses === 0 ? "¡Perfecto!" : "Hecho.");
  }

  function nextGlyph() {
    setGi(gi + 1);
    setK(0);
    setHint(null);
    setMsg(null);
    missesHere.current = 0;
    glyphMissRef.current = 0;
  }

  function playDemo() {
    setK(0);
    setDemo(true);
    setTimeout(() => setDemo(false), paths.length * 700 + 300);
  }

  if (err) return <main className="main"><p className="error">No se pudieron cargar los trazos: {err}</p></main>;
  if (!strokes) return <main className="main"><p className="muted">Cargando trazos…</p></main>;

  if (!g) {
    return (
      <main className="main">
        <Empty big="上手！">
          <div className="done-stamp">
            <Hanko text="書" size={88} animate label="Escritura terminada" />
          </div>
          <p>
            {clean} de {list.length} sin fallos.
          </p>
          <div className="row">
            <button className="btn" style={{ flex: 1 }} onClick={() => { setGi(0); setK(0); setClean(0); }}>Otra vez</button>
            <button className="btn primary" style={{ flex: 1 }} onClick={onClose}>Terminar</button>
          </div>
        </Empty>
      </main>
    );
  }

  const done = k >= paths.length;
  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <ProgressBar value={gi / list.length} />
        <span className="chip">{gi + 1}/{list.length}</span>
      </div>

      <div className="write-top">
        <div>
          <div className="write-romaji">{g.romaji}</div>
          <div className="muted small">
            {g.item.length > 1 ? `Escribe ${g.item} (${[...g.item].indexOf(g.char) + 1}/${g.item.length})` : "Escríbelo"}. Trazo {Math.min(k + 1, paths.length)} de {paths.length}.
          </div>
        </div>
        <span className="spacer" />
        <button className="iconbtn" onClick={() => void speak(g.item, rate)} aria-label="Escuchar">🔊</button>
      </div>

      <div className="write-box">
        <svg
          ref={svgRef}
          viewBox="0 0 109 109"
          className="write-svg"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setDrawing(null)}
        >
          <line x1="54.5" y1="0" x2="54.5" y2="109" className="grid" />
          <line x1="0" y1="54.5" x2="109" y2="54.5" className="grid" />
          {(mode === "guide" || done) && paths.map((d, i) => <path key={`g${i}`} d={d} className="ghost" />)}
          {!demo && paths.slice(0, k).map((d, i) => <path key={`d${i}`} d={d} className="ink" />)}
          {demo &&
            paths.map((d, i) => (
              <path key={`m${i}`} d={d} pathLength={1} className="ink anim" style={{ animationDelay: `${i * 0.7}s` }} />
            ))}
          {hint !== null && paths[hint] && <path key={`h${hint}-${misses}`} d={paths[hint]} pathLength={1} className="hint anim" />}
          {hint !== null && refPts[hint]?.[0] && <circle cx={refPts[hint][0][0]} cy={refPts[hint][0][1]} r="3" className="start" />}
          {drawing && drawing.length > 1 && <polyline points={drawing.map((p) => p.join(",")).join(" ")} className="pen" />}
        </svg>
      </div>

      {msg && <div className={`verdict ${done ? "good" : "bad"}`} style={{ margin: "10px 0" }}>{msg}</div>}

      <div className="row" style={{ marginTop: 10 }}>
        <button className={`chip ${mode === "guide" ? "on" : ""}`} onClick={() => setMode("guide")}>Guía</button>
        <button className={`chip ${mode === "memory" ? "on" : ""}`} onClick={() => setMode("memory")}>Memoria</button>
        <span className="spacer" />
        <button className="btn sm" onClick={playDemo}>Ver orden</button>
        <button className="btn sm" onClick={() => { setK(0); setHint(null); setMsg(null); }}>Borrar</button>
      </div>
      {done && (
        <button className="btn primary block" style={{ marginTop: 12 }} onClick={nextGlyph} autoFocus>
          {gi + 1 < list.length ? "Siguiente" : "Terminar"}
        </button>
      )}
    </main>
  );
}
