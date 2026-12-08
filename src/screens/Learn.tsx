import { useEffect, useMemo, useState } from "react";
import { useStudy } from "../data";
import { db, emitChange } from "../lib/db";
import { newCard, review, Rating, type SyllabusEntry } from "../lib/srs";
import { bump } from "../lib/stats";
import ItemFace, { sayItem } from "../components/ItemFace";
import { AnswerInput, quizFor } from "../components/quiz";
import { ProgressBar } from "../ui";

/**
 * Introduces a batch of new items:
 * 1. "Ver": one by one, with mnemonic and audio ("Ya lo sé" skips it as easy);
 * 2. "Practicar": type every answer; mistakes come back until all are right;
 * 3. the items enter the review queue.
 */
export default function Learn({ batch, onDone, onClose }: { batch: SyllabusEntry[]; onDone: () => void; onClose: () => void }) {
  const { index, settings } = useStudy();
  const [step, setStep] = useState<"see" | "practice">("see");
  const [i, setI] = useState(0);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<SyllabusEntry[]>([]);
  const [verdict, setVerdict] = useState<null | boolean>(null);
  const [selfShown, setSelfShown] = useState(false);
  const rate = settings?.speechRate ?? 0.9;

  const current = step === "see" ? batch[i] : queue[0];
  const content = current ? index.get(current.id) ?? null : null;
  const spec = useMemo(() => (current && content ? quizFor(current.kind, content) : null), [current, content]);

  useEffect(() => {
    if (step === "see" && content) void sayItem(content, rate);
  }, [step, i, content, rate]);

  async function finish(skippedNow: Set<string>) {
    const now = Date.now();
    const cards = batch.map((e) => {
      const c = newCard(e.id, e.kind, e.id, now);
      return review(c, skippedNow.has(e.id) ? Rating.Easy : Rating.Good, now);
    });
    await db.cards.bulkPut(cards);
    await bump("newItems", batch.length);
    emitChange();
    onDone();
  }

  function next(sk: Set<string> = skipped) {
    if (i + 1 < batch.length) setI(i + 1);
    else {
      const toPractice = batch.filter((e) => !sk.has(e.id));
      if (!toPractice.length) void finish(sk);
      else {
        setQueue(shuffle(toPractice));
        setStep("practice");
      }
    }
  }

  function answered(ok: boolean) {
    setVerdict(ok);
  }

  function advance() {
    const [head, ...rest] = queue;
    const nextQ = verdict ? rest : [...rest, head];
    setVerdict(null);
    setSelfShown(false);
    if (!nextQ.length) void finish(skipped);
    else setQueue(nextQ);
  }

  if (!current || !content) return null;
  const total = batch.length - skipped.size;
  const progress = step === "see" ? i / batch.length : 1 - queue.length / Math.max(1, total);

  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <ProgressBar value={progress} />
        <span className="chip">{step === "see" ? "Nuevo" : "Practica"}</span>
      </div>

      {step === "see" ? (
        <>
          <div className="face">
            <ItemFace c={content} />
            <button className="btn sm ghost" onClick={() => void sayItem(content, rate)}>🔊 Escuchar</button>
          </div>
          <div className="row">
            <button
              className="btn"
              style={{ flex: 1 }}
              onClick={() => {
                const sk = new Set(skipped).add(current.id);
                setSkipped(sk);
                next(sk);
              }}
            >
              Ya lo sé
            </button>
            <button className="btn primary" style={{ flex: 2 }} onClick={() => next()}>
              {i + 1 < batch.length ? "Siguiente" : "Practicar"}
            </button>
          </div>
        </>
      ) : (
        spec && (
          <>
            <div className="face">
              <div className="prompt-label">{spec.label}</div>
              {spec.prompt}
              {(spec.audioUrl || spec.speakText) && (
                <button className="btn sm ghost" onClick={() => void sayItem(content, rate)}>🔊</button>
              )}
              {verdict !== null && (
                <div className={`verdict ${verdict ? "good" : "bad"}`}>
                  {verdict ? "¡Bien!" : "Todavía no. Volverá al final."}
                  <div style={{ color: "var(--text)", marginTop: 6 }}>{spec.answer}</div>
                </div>
              )}
              {spec.mode === "self" && selfShown && verdict === null && <div className="reveal">{spec.answer}</div>}
            </div>
            {verdict !== null ? (
              <button className="btn primary block" onClick={advance} autoFocus>
                Continuar
              </button>
            ) : spec.mode === "type" ? (
              <AnswerInput spec={spec} onSubmit={(v) => answered(!!spec.check?.(v))} />
            ) : !selfShown ? (
              <button className="btn primary block" onClick={() => setSelfShown(true)}>
                Mostrar
              </button>
            ) : (
              <div className="row">
                <button className="btn" style={{ flex: 1 }} onClick={() => answered(false)}>
                  No lo tenía
                </button>
                <button className="btn good" style={{ flex: 1 }} onClick={() => answered(true)}>
                  Lo entendí
                </button>
              </div>
            )}
          </>
        )
      )}
    </main>
  );
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
