import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStudy } from "../data";
import { db, saveSettings } from "../lib/db";
import { alignTranslation, cueAt, parseSubtitles, type Cue } from "../lib/subtitles";
import { tokenizeMany, type Token } from "../lib/tokenizer";
import { loadVideo, storeVideo } from "../lib/videos";
import { captureFrame, playBlob, recordMic, recordSegment } from "../lib/media";
import { mineWord } from "../lib/mining";
import { bump, setPlaying } from "../lib/stats";
import { comprehension } from "../lib/knowledge";
import { fmtTime } from "../lib/dates";
import type { VideoMeta } from "../lib/types";
import RubyLine from "../components/RubyLine";
import WordSheet, { type MinePick } from "../components/WordSheet";
import { Sheet, toast } from "../ui";

type SubsMode = "show" | "listen"; // listen = hidden until the line ends

export default function Player({ id, onClose }: { id: string; onClose: () => void }) {
  const { known, ignored, settings } = useStudy();
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [needFile, setNeedFile] = useState(false);
  const [tokens, setTokens] = useState<Token[][] | null>(null);
  const [tokErr, setTokErr] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(true);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [subsMode, setSubsMode] = useState<SubsMode>("show");
  const [revealed, setRevealed] = useState(false);
  const [showTrans, setShowTrans] = useState(settings?.showTranslation ?? false);
  const [sel, setSel] = useState<{ t: Token; i: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [prelesson, setPrelesson] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pausedFor = useRef<number>(-1);
  const counted = useRef<Set<number>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const autoPause = settings?.autoPause ?? true;
  const furiMode = settings?.furigana ?? "unknown";

  const cues: Cue[] = useMemo(() => (meta ? parseSubtitles(meta.subs) : []), [meta]);
  const trans: Cue[] = useMemo(() => (meta?.trans ? parseSubtitles(meta.trans) : []), [meta]);
  const cue = cues[idx];

  // Load episode + video file.
  useEffect(() => {
    let url: string | null = null;
    (async () => {
      const m = await db.videos.get(id);
      if (!m) return onClose();
      setMeta(m);
      setIdx(Math.min(m.lastLine, Math.max(0, m.lines - 1)));
      const file = m.stored ? await loadVideo(id) : null;
      if (file) {
        url = URL.createObjectURL(file);
        setSrc(url);
      } else setNeedFile(true);
    })();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, onClose]);

  // Tokenize all lines once.
  useEffect(() => {
    if (!cues.length) return;
    tokenizeMany(cues.map((c) => c.text)).then(setTokens, (e) => setTokErr(String(e.message ?? e)));
  }, [cues]);

  // Resume at the saved line.
  const onLoaded = useCallback(() => {
    const v = videoRef.current;
    if (v && cues[idx]) v.currentTime = cues[idx].start;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues]);

  // Save position every few lines.
  useEffect(() => {
    if (!meta) return;
    const t = setTimeout(() => void db.videos.update(meta.id, { lastLine: idx }), 800);
    return () => clearTimeout(t);
  }, [idx, meta]);

  // Keep the current line visible in the transcript.
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${idx}"]`)?.scrollIntoView({ block: "nearest" });
    setRevealed(false);
  }, [idx]);

  function onTime() {
    const v = videoRef.current;
    if (!v || !cues.length || busy) return;
    const t = v.currentTime;
    const i = cueAt(cues, t);
    const cur = cues[idx];
    // End of the current line: loop it, or pause so you can read it.
    if (cur && t >= cur.end && t < cur.end + 1.2 && pausedFor.current !== idx && !v.paused) {
      if (!counted.current.has(idx)) {
        counted.current.add(idx);
        void bump("lines");
      }
      if (loop) {
        v.currentTime = cur.start;
        return;
      }
      if (autoPause) {
        pausedFor.current = idx;
        v.pause();
        setRevealed(true);
        return;
      }
    }
    if (i >= 0 && i !== idx && t >= cues[i].start) {
      setIdx(i);
      pausedFor.current = -1;
    }
  }

  function seekLine(i: number, play = true) {
    const v = videoRef.current;
    const c = cues[i];
    if (!v || !c) return;
    pausedFor.current = -1;
    setIdx(i);
    v.currentTime = Math.max(0, c.start - 0.05);
    if (play) void v.play();
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      // After an auto-pause at the end of a line, "play" moves on to the next one.
      if (pausedFor.current === idx && idx + 1 < cues.length) seekLine(idx + 1);
      else void v.play();
    } else v.pause();
  }

  async function shadow() {
    const v = videoRef.current;
    if (!v || !cue) return;
    setBusy("Escucha…");
    try {
      v.pause();
      v.currentTime = cue.start;
      await v.play();
      await waitUntil(v, cue.end);
      v.pause();
      setBusy("🎙 Repite ahora");
      const mine = await recordMic(cue.end - cue.start + 1);
      setBusy("Original…");
      v.currentTime = cue.start;
      await v.play();
      await waitUntil(v, cue.end);
      v.pause();
      if (mine) {
        setBusy("Tú…");
        await playBlob(mine);
      }
    } catch (e) {
      toast(`Micrófono no disponible: ${(e as Error).message}`);
    } finally {
      setBusy(null);
      pausedFor.current = idx;
    }
  }

  async function mine(pick: MinePick) {
    const v = videoRef.current;
    if (!v || !cue || !meta) return;
    setBusy("Guardando escena…");
    try {
      v.pause();
      v.currentTime = (cue.start + cue.end) / 2;
      await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
      const image = await captureFrame(v);
      const audio = await recordSegment(v, cue.start, cue.end).catch(() => null);
      await mineWord({
        ...pick,
        sentence: cue.text.replace(/\n/g, " "),
        translation: trans.length ? alignTranslation(cue, trans) : "",
        source: `${meta.name} · ${fmtTime(cue.start)}`,
        image,
        audio,
      });
    } finally {
      setBusy(null);
      pausedFor.current = idx;
    }
  }

  const hideSubs = subsMode === "listen" && !revealed;
  const comp = useMemo(() => (tokens ? comprehension(tokens, known, ignored) : null), [tokens, known, ignored]);

  if (!meta) return null;

  return (
    <main className="main">
      <div className="video-wrap">
        {src ? (
          <video
            ref={videoRef}
            src={src}
            playsInline
            preload="auto"
            onLoadedMetadata={onLoaded}
            onTimeUpdate={onTime}
            onPlay={() => {
              setPaused(false);
              setPlaying(true);
            }}
            onPause={() => {
              setPaused(true);
              setPlaying(false);
            }}
            onClick={togglePlay}
          />
        ) : (
          <div style={{ padding: 24, textAlign: "center" }}>
            {needFile ? (
              <label className="btn primary">
                Elegir el vídeo «{meta.name}»
                <input
                  type="file"
                  accept="video/*,.mkv"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setSrc(URL.createObjectURL(f));
                    setNeedFile(false);
                    try {
                      await storeVideo(meta.id, f);
                      await db.videos.update(meta.id, { stored: true });
                    } catch {
                      /* keep using it this time only */
                    }
                  }}
                />
              </label>
            ) : (
              <span className="muted">Cargando vídeo…</span>
            )}
          </div>
        )}
      </div>

      <div className="row" style={{ margin: "8px 0" }}>
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meta.name}</div>
          <div className="muted small">
            Frase {idx + 1}/{cues.length}
            {comp && ` · entiendes ${Math.round(comp.ratio * 100)} %`}
          </div>
        </div>
        {comp && comp.unknownTop.length > 0 && (
          <button className="btn sm" onClick={() => setPrelesson(true)}>Palabras clave</button>
        )}
      </div>

      <div className="player-bar">
        <button className="iconbtn" onClick={() => seekLine(Math.max(0, idx - 1))} aria-label="Frase anterior">⏮</button>
        <button className="iconbtn" onClick={() => seekLine(idx)} aria-label="Repetir frase">↺</button>
        <button className="iconbtn" style={{ fontSize: 30 }} onClick={togglePlay} aria-label="Play/pausa">{paused ? "▶" : "⏸"}</button>
        <button className="iconbtn" onClick={() => seekLine(Math.min(cues.length - 1, idx + 1))} aria-label="Frase siguiente">⏭</button>
        <button
          className="iconbtn"
          onClick={() => {
            const next = rate === 1 ? 0.75 : rate === 0.75 ? 0.5 : 1;
            setRate(next);
            if (videoRef.current) videoRef.current.playbackRate = next;
          }}
          aria-label="Velocidad"
          style={{ fontSize: 14, fontWeight: 700 }}
        >
          {rate}×
        </button>
      </div>
      <div className="row wrap" style={{ marginBottom: 10 }}>
        <button className={`chip ${autoPause ? "on" : ""}`} onClick={() => void saveSettings({ autoPause: !autoPause })}>⏸ Pausa por frase</button>
        <button className={`chip ${loop ? "on" : ""}`} onClick={() => setLoop(!loop)}>🔁 Bucle</button>
        <button className={`chip ${subsMode === "listen" ? "on" : ""}`} onClick={() => setSubsMode(subsMode === "listen" ? "show" : "listen")}>👂 Escucha primero</button>
        <button
          className={`chip ${furiMode !== "none" ? "on" : ""}`}
          onClick={() => void saveSettings({ furigana: furiMode === "unknown" ? "all" : furiMode === "all" ? "none" : "unknown" })}
        >
          ふ {furiMode === "all" ? "todas" : furiMode === "unknown" ? "nuevas" : "no"}
        </button>
        {trans.length > 0 && (
          <button className={`chip ${showTrans ? "on" : ""}`} onClick={() => setShowTrans(!showTrans)}>ES</button>
        )}
        <button className="chip" onClick={() => void shadow()} disabled={!!busy}>🎙 Shadowing</button>
      </div>

      <div className="line-card">
        {busy && <div className="chip ok" style={{ marginBottom: 6 }}>{busy}</div>}
        {tokErr && <div className="error small">No se pudo cargar el analizador: {tokErr}</div>}
        {cue && (
          <div className={hideSubs ? "veil" : ""} onClick={hideSubs ? () => setRevealed(true) : undefined}>
            {tokens ? (
              <RubyLine
                tokens={tokens[idx]}
                known={known}
                ignored={ignored}
                mode={furiMode}
                selected={sel?.i ?? null}
                onTap={hideSubs ? undefined : (t, i) => {
                  videoRef.current?.pause();
                  setSel({ t, i });
                }}
              />
            ) : (
              <div className="rt-line">{cue.text}</div>
            )}
            {showTrans && trans.length > 0 && <div className="trans">{alignTranslation(cue, trans)}</div>}
          </div>
        )}
        {!tokens && !tokErr && <div className="muted small">Preparando el analizador de japonés (la primera vez tarda un poco)…</div>}
      </div>

      <div className="transcript" ref={listRef}>
        {cues.map((c, i) => (
          <div key={i} data-i={i} className={`tl ${i === idx ? "on" : ""}`} onClick={() => seekLine(i)}>
            <time>{fmtTime(c.start)}</time>
            <span>{subsMode === "listen" && i >= idx && !(i === idx && revealed) ? "・・・" : c.text.replace(/\n/g, " ")}</span>
          </div>
        ))}
      </div>

      {sel && <WordSheet token={sel.t} onClose={() => setSel(null)} onMine={mine} />}
      {prelesson && comp && (
        <Sheet onClose={() => setPrelesson(false)}>
          <h3 style={{ marginTop: 0 }}>Palabras clave del episodio</h3>
          <p className="muted small">Las que más se repiten y todavía no sabes. Tócalas para verlas y añadirlas.</p>
          {comp.unknownTop.slice(0, 15).map((u) => {
            const lineIdx = tokens!.findIndex((line) => line.some((t) => t.lemma === u.lemma));
            const tok = lineIdx >= 0 ? tokens![lineIdx].find((t) => t.lemma === u.lemma)! : null;
            return (
              <div
                key={u.lemma}
                className="tl"
                style={{ display: "flex", gap: 10, padding: "8px 4px", cursor: "pointer" }}
                onClick={() => {
                  if (!tok) return;
                  setPrelesson(false);
                  seekLine(lineIdx, false);
                  setSel({ t: tok, i: tokens![lineIdx].indexOf(tok) });
                }}
              >
                <span className="jp" style={{ fontSize: 18, minWidth: 80 }}>{u.lemma}</span>
                <span className="muted small" style={{ flex: 1 }}>sale {u.count} {u.count === 1 ? "vez" : "veces"}</span>
                <span>›</span>
              </div>
            );
          })}
        </Sheet>
      )}
    </main>
  );
}

function waitUntil(v: HTMLVideoElement, end: number): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (v.currentTime >= end || v.paused || v.ended) {
        v.removeEventListener("timeupdate", check);
        resolve();
      }
    };
    v.addEventListener("timeupdate", check);
  });
}
