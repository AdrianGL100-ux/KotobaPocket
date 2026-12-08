import { useEffect, useState } from "react";
import { useStudy } from "../data";
import type { Nav } from "../nav";
import { db } from "../lib/db";
import { episodeComprehension, importEpisode, removeEpisode } from "../lib/episodes";
import { opfsAvailable, storageEstimate } from "../lib/videos";
import type { VideoMeta } from "../lib/types";
import { Empty, ProgressBar, Sheet, toast } from "../ui";

export default function Scenes({ nav }: { nav: Nav }) {
  const { known, ignored, cards } = useStudy();
  const [videos, setVideos] = useState<VideoMeta[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [space, setSpace] = useState<{ usage: number; quota: number } | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});

  async function refresh() {
    setVideos(await db.videos.orderBy("createdAt").reverse().toArray());
    setSpace(await storageEstimate());
  }
  useEffect(() => {
    void refresh();
    const on = () => void refresh();
    window.addEventListener("kp-data", on);
    return () => window.removeEventListener("kp-data", on);
  }, []);

  // Comprehension per episode (recomputed when your known words change).
  useEffect(() => {
    if (!videos?.length) return;
    let alive = true;
    (async () => {
      for (const v of videos) {
        try {
          const c = await episodeComprehension(v, known, ignored);
          if (!alive) return;
          setScores((s) => ({ ...s, [v.id]: c.ratio }));
        } catch {
          /* tokenizer not ready offline yet */
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [videos, known, ignored, cards.length]);

  return (
    <>
      <header className="topbar" data-k="映">
        <h1>Escenas</h1>
        <button className="btn sm primary" onClick={() => setAdding(true)}>＋ Episodio</button>
      </header>
      <main className="main">
        {videos && videos.length === 0 && (
          <Empty big="映">
            <p>Añade un episodio que tengas en el móvil y sus subtítulos en japonés.</p>
            <button className="btn primary" onClick={() => setAdding(true)}>Añadir episodio</button>
          </Empty>
        )}
        {videos?.map((v) => {
          const s = scores[v.id];
          return (
            <div key={v.id} className="card episode" onClick={() => nav.open({ kind: "player", id: v.id })} style={{ cursor: "pointer" }}>
              <div className="pct" style={{ color: s == null ? "var(--muted)" : s >= 0.9 ? "var(--good)" : s >= 0.7 ? "var(--accent2)" : "var(--bad)" }}>
                {s == null ? "…" : `${Math.round(s * 100)}%`}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</div>
                <div className="muted small">
                  {v.lines} frases · vas por la {Math.min(v.lastLine + 1, v.lines)}
                  {!v.stored && " · hay que volver a elegir el vídeo"}
                </div>
                <div style={{ marginTop: 6 }}>
                  <ProgressBar value={v.lines ? v.lastLine / v.lines : 0} />
                </div>
              </div>
              <button
                className="iconbtn"
                aria-label="Borrar"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (confirmDelete(v.name)) {
                    await removeEpisode(v.id);
                    toast("Episodio borrado del móvil");
                  }
                }}
              >
                🗑
              </button>
            </div>
          );
        })}

        <div className="card small muted">
          <b style={{ color: "var(--text)" }}>¿De dónde saco los subtítulos?</b>
          <p style={{ margin: "6px 0" }}>
            Busca el anime en <b>jimaku.cc</b> o <b>kitsunekko.net</b> y baja el .srt o .ass japonés del mismo episodio. Si los tiempos no cuadran, prueba otra versión del fichero.
          </p>
          <p style={{ margin: "6px 0" }}>
            El % es cuánto del episodio entenderías con las palabras que ya sabes. Por encima del 90 % es ideal; por debajo del 70 % costará.
          </p>
          <p style={{ margin: 0 }}>Los vídeos se quedan solo en este móvil: no se suben a ningún sitio.</p>
          {space && (
            <p style={{ margin: "6px 0 0" }}>
              Espacio usado: {(space.usage / 1e9).toFixed(2)} GB de {(space.quota / 1e9).toFixed(0)} GB disponibles.
            </p>
          )}
        </div>
      </main>
      {adding && <ImportSheet onClose={() => setAdding(false)} onDone={(id) => nav.open({ kind: "player", id })} />}
    </>
  );
}

function confirmDelete(name: string) {
  // Native confirm is fine on mobile and blocks double taps.
  return window.confirm(`¿Borrar «${name}» del móvil? Las tarjetas que hayas minado se quedan.`);
}

function ImportSheet({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [video, setVideo] = useState<File | null>(null);
  const [subs, setSubs] = useState<File | null>(null);
  const [trans, setTrans] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  return (
    <Sheet onClose={() => progress == null && onClose()}>
      <h3 style={{ marginTop: 0 }}>Añadir episodio</h3>
      <label className="file-pick">
        <span style={{ fontSize: 22 }}>🎬</span>
        <span style={{ flex: 1 }}>{video ? video.name : "Vídeo (mp4, mkv, webm)"}</span>
        <input
          type="file"
          accept="video/*,.mkv"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setVideo(f);
            if (f && !name) setName(f.name.replace(/\.[^.]+$/, ""));
          }}
        />
      </label>
      <label className="file-pick" style={{ marginTop: 8 }}>
        <span style={{ fontSize: 22 }}>字</span>
        <span style={{ flex: 1 }}>{subs ? subs.name : "Subtítulos japoneses (.srt, .ass, .vtt)"}</span>
        <input type="file" accept=".srt,.ass,.ssa,.vtt,text/plain" onChange={(e) => setSubs(e.target.files?.[0] ?? null)} />
      </label>
      <label className="file-pick" style={{ marginTop: 8 }}>
        <span style={{ fontSize: 22 }}>ES</span>
        <span style={{ flex: 1 }}>{trans ? trans.name : "Traducción (opcional, español o inglés)"}</span>
        <input type="file" accept=".srt,.ass,.ssa,.vtt,text/plain" onChange={(e) => setTrans(e.target.files?.[0] ?? null)} />
      </label>
      <label className="lbl">Nombre</label>
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Frieren 01" />
      {!opfsAvailable() && <p className="small muted">Este navegador no guarda vídeos: tendrás que elegirlo cada vez.</p>}
      {err && <p className="error small">{err}</p>}
      {progress != null && (
        <div style={{ margin: "12px 0" }}>
          <div className="small muted">Copiando el vídeo al almacenamiento de la app…</div>
          <ProgressBar value={progress} />
        </div>
      )}
      <button
        className="btn primary block"
        style={{ marginTop: 12 }}
        disabled={!video || !subs || progress != null}
        onClick={async () => {
          if (!video || !subs) return;
          setErr(null);
          setProgress(0);
          try {
            const meta = await importEpisode({ video, subs, trans, name }, setProgress);
            onClose();
            onDone(meta.id);
          } catch (e) {
            setErr((e as Error).message);
            setProgress(null);
          }
        }}
      >
        Importar
      </button>
    </Sheet>
  );
}
