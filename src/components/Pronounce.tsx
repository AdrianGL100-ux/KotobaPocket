import { useState } from "react";
import { canRecognize, listenJapanese, pronunciationLabel, scorePronunciation, type PronunciationResult } from "../lib/speech";
import { bump } from "../lib/stats";
import { recordAchievement } from "../lib/achievements";

/** "Say it" button: listens, compares with the sentence and shows how close it was. */
export default function Pronounce({ text, onStart }: { text: string; onStart?: () => void }) {
  const [state, setState] = useState<"idle" | "listening" | "checking">("idle");
  const [res, setRes] = useState<PronunciationResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!canRecognize()) return null;

  async function go() {
    onStart?.();
    setErr(null);
    setRes(null);
    setState("listening");
    try {
      const alts = await listenJapanese();
      if (!alts.length) {
        setErr("No te he oído. Pulsa y habla cerca del micro.");
        return;
      }
      setState("checking");
      const r = await scorePronunciation(text, alts);
      setRes(r);
      void bump("lines");
      if (r.score >= 0.85) void recordAchievement("pronounce");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setState("idle");
    }
  }

  const label = res ? pronunciationLabel(res.score) : null;
  return (
    <div className="pronounce">
      <button className={`chip ${state !== "idle" ? "on" : ""}`} onClick={() => void go()} disabled={state !== "idle"}>
        {state === "listening" ? "🎙 Te escucho…" : state === "checking" ? "Comprobando…" : "🗣 Pronuncia"}
      </button>
      {res && label && (
        <div className={`pron-res ${label.tone}`} role="status">
          <b>{Math.round(res.score * 100)} %</b> {label.text}
          <div className="jp small">Entendí: {res.heard}</div>
        </div>
      )}
      {err && <div className="error small" role="alert">{err}</div>}
    </div>
  );
}
