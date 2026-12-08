import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "../lib/db";
import { cueAt, parseSubtitles, type Cue } from "../lib/subtitles";
import { loadVideo } from "../lib/videos";
import { bump, setBackgroundPlaying } from "../lib/stats";
import { recordAchievement } from "../lib/achievements";
import type { VideoMeta } from "../lib/types";
import { ProgressBar } from "../ui";

const base = import.meta.env.BASE_URL;

/**
 * Bus mode: only the episode's audio, with the screen off if you like.
 * Each line can be repeated 1-3 times; the lock screen / headphones buttons
 * jump between lines. Time keeps counting for the game lock.
 */
export default function Bus({ id, onClose }: { id: string; onClose: () => void }) {
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(true);
  const [repeat, setRepeat] = useState(2);
  const [rate, setRate] = useState(1);
  const [showText, setShowText] = useState(true);
  const audioRef = useRef<HTMLAudioElement>(null);
  const played = useRef(0); // times the current line has been played
  const listened = useRef(0); // seconds, for the "Viajero" seal
  const playStart = useRef(0);

  const cues: Cue[] = useMemo(() => {
    if (!meta) return [];
    const off = meta.offset ?? 0;
    return parseSubtitles(meta.subs).map((c) => ({ ...c, start: c.start + off, end: c.end + off }));
  }, [meta]);
  const cue = cues[idx];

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
      } else setMissing(true);
    })();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, onClose]);

  // Save position.
  useEffect(() => {
    if (!meta) return;
    const t = setTimeout(() => void db.videos.update(meta.id, { lastLine: idx }), 800);
    return () => clearTimeout(t);
  }, [idx, meta]);

  // Stop counting time if we leave while playing.
  useEffect(() => {
    return () => {
      // The <audio> ref is already detached here, so rely on playStart.
      if (playStart.current) {
        setBackgroundPlaying(false);
        listened.current += (Date.now() - playStart.current) / 1000;
      }
      if (listened.current > 0) void recordAchievement("bus", Math.round(listened.current));
    };
  }, []);

  function go(i: number, play = true) {
    const a = audioRef.current;
    const c = cues[i];
    if (!a || !c) return;
    played.current = 0;
    setIdx(i);
    a.currentTime = Math.max(0, c.start - 0.05);
    if (play) void a.play();
  }

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) void a.play();
    else a.pause();
  }

  // Lock screen / headphones controls.
  useEffect(() => {
    if (!("mediaSession" in navigator) || !meta) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: meta.name,
      artist: "KotobaPocket · modo bus",
      artwork: [{ src: `${base}icon-512.png`, sizes: "512x512", type: "image/png" }],
    });
    ms.setActionHandler("play", () => void audioRef.current?.play());
    ms.setActionHandler("pause", () => audioRef.current?.pause());
    ms.setActionHandler("previoustrack", () => go(Math.max(0, idx - 1)));
    ms.setActionHandler("nexttrack", () => go(Math.min(cues.length - 1, idx + 1)));
    ms.setActionHandler("seekbackward", () => go(idx));
    return () => {
      for (const a of ["play", "pause", "previoustrack", "nexttrack", "seekbackward"] as MediaSessionAction[]) ms.setActionHandler(a, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, idx, cues]);

  function onTime() {
    const a = audioRef.current;
    if (!a || !cues.length) return;
    const t = a.currentTime;
    const c = cues[idx];
    if (c && t >= c.end && t < c.end + 1.5) {
      played.current++;
      if (played.current < repeat) {
        a.currentTime = c.start;
        return;
      }
      played.current = 0;
      void bump("lines");
      if (idx + 1 < cues.length) {
        // Jump the gap to the next line (skips long silences and the opening song).
        const next = cues[idx + 1];
        setIdx(idx + 1);
        if (next.start - c.end > 4) a.currentTime = next.start - 0.3;
        return;
      }
    }
    const i = cueAt(cues, t);
    if (i >= 0 && i !== idx && t >= cues[i].start && t < cues[i].end) {
      played.current = 0;
      setIdx(i);
    }
  }

  if (!meta) return null;

  return (
    <main className="main bus">
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>🚌 {meta.name}</div>
          <div className="muted small">
            Frase {idx + 1}/{cues.length}. Puedes apagar la pantalla.
          </div>
        </div>
      </div>

      {missing ? (
        <div className="card">
          <p>El vídeo de este capítulo no está guardado en la app. Ábrelo una vez en Escenas y elige el archivo para guardarlo.</p>
        </div>
      ) : (
        src && (
          <audio
            ref={audioRef}
            src={src}
            preload="auto"
            onLoadedMetadata={() => {
              const a = audioRef.current;
              if (a && cues[idx]) a.currentTime = cues[idx].start;
              if (a) a.playbackRate = rate;
            }}
            onTimeUpdate={onTime}
            onPlay={() => {
              setPaused(false);
              setBackgroundPlaying(true);
              playStart.current = Date.now();
            }}
            onPause={() => {
              setPaused(true);
              setBackgroundPlaying(false);
              if (playStart.current) listened.current += (Date.now() - playStart.current) / 1000;
              playStart.current = 0;
            }}
          />
        )
      )}

      <section className="card bus-line" onClick={() => setShowText(!showText)}>
        {cue ? (
          showText ? (
            <div className="jp bus-text">{cue.text}</div>
          ) : (
            <div className="muted">Texto oculto. Toca para verlo.</div>
          )
        ) : (
          <div className="muted">Sin frases.</div>
        )}
        <ProgressBar value={cues.length ? idx / cues.length : 0} />
      </section>

      <div className="bus-controls">
        <button className="iconbtn" onClick={() => go(Math.max(0, idx - 1))} aria-label="Frase anterior">⏮</button>
        <button className="iconbtn" onClick={() => go(idx)} aria-label="Repetir frase">↺</button>
        <button className="bus-play" onClick={toggle} aria-label={paused ? "Reproducir" : "Pausa"}>{paused ? "▶" : "⏸"}</button>
        <button className="iconbtn" onClick={() => go(Math.min(cues.length - 1, idx + 1))} aria-label="Frase siguiente">⏭</button>
        <button
          className="iconbtn"
          style={{ fontSize: 14, fontWeight: 900 }}
          onClick={() => {
            const next = rate === 1 ? 0.85 : rate === 0.85 ? 0.7 : 1;
            setRate(next);
            if (audioRef.current) audioRef.current.playbackRate = next;
          }}
          aria-label="Velocidad"
        >
          {rate}×
        </button>
      </div>

      <section className="card">
        <label className="lbl" style={{ marginTop: 0 }}>Cada frase suena</label>
        <div className="seg">
          {[1, 2, 3].map((n) => (
            <button key={n} className={`chip ${repeat === n ? "on" : ""}`} onClick={() => setRepeat(n)}>
              {n === 1 ? "1 vez" : `${n} veces`}
            </button>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          Con los botones del auricular o de la pantalla de bloqueo: ⏭ siguiente frase, ⏮ anterior. Los silencios largos y la canción se saltan solos. Cuenta para tus minutos del día.
        </p>
      </section>
    </main>
  );
}
