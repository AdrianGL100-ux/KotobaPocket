import Hanko from "../components/Hanko";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStudy } from "../data";
import { db, emitChange } from "../lib/db";
import { dueCards, humanInterval, newCard, nextLearningDue, previewIntervals, review, Rating, type Grade } from "../lib/srs";
import { bump } from "../lib/stats";
import { playBlob, playUrl, speak } from "../lib/media";
import { AnswerInput, quizFor } from "../components/quiz";
import type { SrsCard } from "../lib/types";
import { Empty, ProgressBar } from "../ui";

const GRADES: { g: Grade; label: string; cls: string }[] = [
  { g: Rating.Again, label: "Otra vez", cls: "again" },
  { g: Rating.Hard, label: "Difícil", cls: "" },
  { g: Rating.Good, label: "Bien", cls: "good" },
  { g: Rating.Easy, label: "Fácil", cls: "" },
];

export default function Review({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const { cards, index, mined, settings } = useStudy();
  // Local copy so the queue doesn't jump around while context reloads.
  const [local, setLocal] = useState<Map<string, SrsCard>>(() => new Map(cards.map((c) => [c.id, c])));
  const [loaded, setLoaded] = useState(false);
  // Read straight from IndexedDB: cards learned a moment ago may not be in context yet.
  useEffect(() => {
    void db.cards.toArray().then((all) => {
      setLocal(new Map(all.map((c) => [c.id, c])));
      startTotal.current = dueCards(all).length;
      setLoaded(true);
    });
  }, []);
  const [lastId, setLastId] = useState<string | null>(null);
  const [done, setDone] = useState(0);
  const [verdict, setVerdict] = useState<null | boolean>(null);
  const [revealed, setRevealed] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const audioRef = useRef<Blob | null>(null);
  const startTotal = useRef(dueCards(cards).length);
  const rate = settings?.speechRate ?? 0.9;

  // Cards failed during this session come back within the session (up to 10 min early).
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const queue = useMemo(() => {
    const now = Date.now();
    return [...local.values()]
      .filter((c) => !c.suspended && (c.fsrs.due <= now || (seen.has(c.id) && c.fsrs.due <= now + 10 * 60000)))
      .sort((a, b) => a.fsrs.due - b.fsrs.due);
  }, [local, seen]);
  const later = useMemo(() => nextLearningDue([...local.values()]), [local]);
  const current = useMemo(() => {
    if (!queue.length) return null;
    const now = Date.now();
    const ready = queue.filter((c) => c.fsrs.due <= now);
    const pool = ready.length ? ready : queue;
    return pool.find((c) => c.id !== lastId) ?? pool[0];
  }, [queue, lastId]);

  const minedCard = current?.kind === "mined" ? mined.find((m) => m.id === current.ref) : undefined;
  const content = current && current.kind !== "mined" ? index.get(current.ref) ?? null : null;
  const spec = useMemo(
    () => (current ? quizFor(current.kind, content, minedCard, image) : null),
    [current, content, minedCard, image],
  );
  const intervals = useMemo(() => (current ? previewIntervals(current) : {}), [current]);

  // Load local media for mined cards.
  useEffect(() => {
    let url: string | null = null;
    audioRef.current = null;
    setImage(null);
    if (current?.kind === "mined") {
      void db.media.get(current.ref).then((m) => {
        if (m?.image) {
          url = URL.createObjectURL(m.image);
          setImage(url);
        }
        audioRef.current = m?.audio ?? null;
      });
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [current?.id, current?.kind, current?.ref]);

  // Listening cards play straight away.
  useEffect(() => {
    if (spec?.audioUrl) void playUrl(spec.audioUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  // Content removed from the syllabus (or a mined card deleted): suspend quietly.
  const orphan = !!current && !spec;
  useEffect(() => {
    if (!orphan || !current) return;
    void db.cards.put({ ...current, suspended: true, updatedAt: Date.now() }).then(emitChange);
    setLocal((prev) => {
      const m = new Map(prev);
      m.delete(current.id);
      return m;
    });
  }, [orphan, current]);

  if (!loaded) return null;
  if (!current) {
    return (
      <main className="main">
        <Empty big={done > 0 ? "お疲れ様！" : "完了"}>
          {done > 0 && (
            <div className="done-stamp">
              <Hanko size={96} animate label="Sesión sellada" />
            </div>
          )}
          <p>{done > 0 ? `Sesión terminada: ${done} repasos.` : "No hay repasos pendientes."}</p>
          {later && (
            <p className="small">
              Lo que acabas de aprender vuelve en {humanInterval(later - Date.now())}: repásalo entonces para fijarlo.
            </p>
          )}
          <button className="btn primary" onClick={done > 0 ? onDone : onClose}>Volver</button>
        </Empty>
      </main>
    );
  }
  if (!spec) return null;

  function playSound() {
    if (audioRef.current) void playBlob(audioRef.current);
    else if (spec?.audioUrl) void playUrl(spec.audioUrl);
    else if (spec?.speakText) void speak(spec.speakText, rate);
  }

  async function grade(g: Grade) {
    if (!current) return;
    const updated = review(current, g);
    const m = new Map(local);
    m.set(updated.id, updated);
    const writes: SrsCard[] = [updated];
    // Once a word is solid in one direction, add the reverse card (ES → JP).
    if (current.kind === "vocab" && updated.fsrs.reps >= 3 && !m.has(`${current.ref}:rev`)) {
      const rev = newCard(`${current.ref}:rev`, "vocab-rev", current.ref);
      m.set(rev.id, rev);
      writes.push(rev);
    }
    await db.cards.bulkPut(writes);
    void bump("reviews");
    setLocal(m);
    setLastId(current.id);
    setSeen((s) => new Set(s).add(current.id));
    setDone((d) => d + 1);
    setVerdict(null);
    setRevealed(false);
    emitChange();
  }

  const showAnswer = verdict !== null || revealed;
  const suggested: Grade = verdict === false ? Rating.Again : Rating.Good;

  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <ProgressBar value={done / Math.max(1, startTotal.current, done + queue.length)} />
        <span className="chip">{queue.length}</span>
      </div>
      <div className="face">
        <div className="prompt-label">{spec.label}</div>
        {spec.prompt}
        {(spec.audioUrl || spec.speakText || audioRef.current) && (showAnswer || spec.audioUrl || current.kind === "mined") && (
          <button className="btn sm ghost" onClick={playSound}>🔊 Escuchar</button>
        )}
        {verdict !== null && (
          <div className={`verdict ${verdict ? "good" : "bad"}`}>{verdict ? "¡Correcto!" : "Incorrecto"}</div>
        )}
        {showAnswer && <div className="reveal">{spec.answer}</div>}
      </div>

      {!showAnswer && spec.mode === "type" && (
        <>
          <AnswerInput
            spec={spec}
            onSubmit={(v) => {
              const ok = !!spec.check?.(v);
              setVerdict(ok);
              if (spec.speakText && current.kind !== "kana") void speak(spec.speakText, rate);
            }}
          />
          <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => setVerdict(false)}>
            No lo sé
          </button>
        </>
      )}
      {!showAnswer && spec.mode === "self" && (
        <button className="btn primary block" onClick={() => setRevealed(true)}>
          Mostrar respuesta
        </button>
      )}
      {showAnswer && (
        <div className="grades">
          {GRADES.map(({ g, label, cls }) => (
            <button
              key={g}
              className={`btn ${cls} ${verdict !== null && g === suggested ? "primary" : ""}`}
              onClick={() => void grade(g)}
            >
              {label}
              <small>{intervals[g]}</small>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
