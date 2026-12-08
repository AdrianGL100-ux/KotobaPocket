import { useEffect, useMemo, useRef, useState } from "react";
import { useStudy } from "../data";
import { db, emitChange } from "../lib/db";
import { newCard, review, Rating } from "../lib/srs";
import { bump } from "../lib/stats";
import { playBlob, speak } from "../lib/media";
import type { CardKind } from "../lib/types";
import ItemFace, { sayItem } from "../components/ItemFace";
import { AnswerInput, quizFor } from "../components/quiz";
import Hanko from "../components/Hanko";
import { Empty, ProgressBar, toast } from "../ui";

export interface DrillRef {
  ref: string; // content id, or mined card id
  kind: CardKind;
}

/**
 * Free practice of a chosen group from the album (a kana row, a vocab topic...).
 * It doesn't touch the review schedule: items you haven't learned yet are shown
 * first, and at the end you can add them to your cards.
 */
export default function Drill({ refs, title, onClose }: { refs: DrillRef[]; title: string; onClose: () => void }) {
  const { index, cards, mined, settings } = useStudy();
  const rate = settings?.speechRate ?? 0.9;
  const learned = useMemo(() => new Set(cards.filter((c) => c.fsrs.reps > 0).map((c) => c.ref)), [cards]);
  // Snapshot of what was new when the drill started.
  const [unseen] = useState(() => refs.filter((r) => r.kind !== "mined" && !learned.has(r.ref)));
  const [step, setStep] = useState<"see" | "practice" | "done">(unseen.length ? "see" : "practice");
  const [i, setI] = useState(0);
  const [queue, setQueue] = useState<DrillRef[]>(() => shuffle(refs));
  const [verdict, setVerdict] = useState<null | boolean>(null);
  const [selfShown, setSelfShown] = useState(false);
  const missed = useRef(new Set<string>());
  const [image, setImage] = useState<string | null>(null);
  const audioRef = useRef<Blob | null>(null);
  const [added, setAdded] = useState(false);

  const current = step === "see" ? unseen[i] : step === "practice" ? queue[0] : undefined;
  const content = current && current.kind !== "mined" ? index.get(current.ref) ?? null : null;
  const minedCard = current?.kind === "mined" ? mined.find((m) => m.id === current.ref) : undefined;
  const spec = useMemo(
    () => (current ? quizFor(current.kind, content, minedCard, image) : null),
    [current, content, minedCard, image],
  );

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
  }, [current?.ref, current?.kind]);

  useEffect(() => {
    if (step === "see" && content) void sayItem(content, rate);
  }, [step, i, content, rate]);

  function playCurrent() {
    if (minedCard) {
      if (audioRef.current) void playBlob(audioRef.current);
      else void speak(minedCard.sentence, rate);
    } else if (content) void sayItem(content, rate);
  }

  function advance() {
    const [head, ...rest] = queue;
    if (!verdict) missed.current.add(head.ref);
    const next = verdict ? rest : [...rest, head];
    setVerdict(null);
    setSelfShown(false);
    if (!next.length) {
      setStep("done");
      void bump("reviews", refs.length);
    } else setQueue(next);
  }

  async function addNew() {
    const now = Date.now();
    const fresh = unseen.filter((u) => !cards.some((c) => c.ref === u.ref));
    const list = fresh.map((u) => review(newCard(u.ref, u.kind, u.ref, now), missed.current.has(u.ref) ? Rating.Hard : Rating.Good, now));
    await db.cards.bulkPut(list);
    await bump("newItems", list.length);
    emitChange();
    setAdded(true);
    toast(`${list.length} añadidas a tus tarjetas.`);
  }

  if (step === "done") {
    const firstTry = refs.length - missed.current.size;
    return (
      <main className="main">
        <Empty big="できた！">
          <div className="done-stamp">
            <Hanko size={88} animate label="Práctica terminada" />
          </div>
          <p>
            {title}: {firstTry} de {refs.length} a la primera.
          </p>
          {unseen.length > 0 && !added && (
            <>
              <p className="small">
                {unseen.length === 1
                  ? "Esta aún no estaba en tus tarjetas. Añádela para repasarla con el resto."
                  : `${unseen.length} aún no estaban en tus tarjetas. Añádelas para repasarlas con el resto.`}
              </p>
              <button className="btn primary block" onClick={() => void addNew()}>
                Añadir {unseen.length} a mis tarjetas
              </button>
            </>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <button
              className="btn"
              style={{ flex: 1 }}
              onClick={() => {
                missed.current = new Set();
                setQueue(shuffle(refs));
                setStep("practice");
              }}
            >
              Otra vez
            </button>
            <button className="btn" style={{ flex: 1 }} onClick={onClose}>
              Volver al álbum
            </button>
          </div>
        </Empty>
      </main>
    );
  }

  if (!current) return null;
  const progress = step === "see" ? i / unseen.length : 1 - queue.length / Math.max(1, refs.length);

  return (
    <main className="main study">
      <div className="study-head">
        <button className="iconbtn" onClick={onClose} aria-label="Salir">✕</button>
        <ProgressBar value={progress} />
        <span className="chip">{step === "see" ? "Nuevo" : title}</span>
      </div>

      {step === "see" && content ? (
        <>
          <div className="face">
            <ItemFace c={content} />
            <button className="btn sm ghost" onClick={playCurrent}>🔊 Escuchar</button>
          </div>
          <button
            className="btn primary block"
            onClick={() => (i + 1 < unseen.length ? setI(i + 1) : setStep("practice"))}
          >
            {i + 1 < unseen.length ? "Siguiente" : "Practicar"}
          </button>
        </>
      ) : (
        spec && (
          <>
            <div className="face">
              <div className="prompt-label">{spec.label}</div>
              {spec.prompt}
              {(spec.audioUrl || spec.speakText) && (
                <button className="btn sm ghost" onClick={playCurrent}>🔊</button>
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
              <AnswerInput key={current.ref + queue.length} spec={spec} onSubmit={(v) => setVerdict(!!spec.check?.(v))} />
            ) : !selfShown ? (
              <button className="btn primary block" onClick={() => setSelfShown(true)}>
                Mostrar
              </button>
            ) : (
              <div className="row">
                <button className="btn" style={{ flex: 1 }} onClick={() => setVerdict(false)}>
                  No lo tenía
                </button>
                <button className="btn good" style={{ flex: 1 }} onClick={() => setVerdict(true)}>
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
