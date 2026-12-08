import { useEffect, useState } from "react";
import { toHiragana } from "wanakana";
import { useStudy } from "../data";
import { frequencyLabel, loadDict, lookup, type DictEntry } from "../lib/dict";
import { isKnown } from "../lib/knowledge";
import { setWordStatus } from "../lib/mining";
import { speak } from "../lib/media";
import type { Token } from "../lib/tokenizer";
import { Sheet, toast } from "../ui";

export interface MinePick {
  word: string;
  reading: string;
  meaning: string;
  meaningSource?: "syllabus" | "dict" | "user";
}

/** Bottom sheet for a tapped word: dictionary, frequency, and what to do with it. */
export default function WordSheet({
  token,
  onClose,
  onMine,
}: {
  token: Token;
  onClose: () => void;
  onMine: (pick: MinePick) => Promise<void> | void;
}) {
  const { known, ignored, cur, mined, settings } = useStudy();
  const [entries, setEntries] = useState<DictEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadDict().then(
      (idx) => setEntries(lookup(idx, token.lemma, token.surface, token.reading)),
      (e) => setErr(String(e.message ?? e)),
    );
  }, [token]);

  const reading = token.reading ? toHiragana(token.reading, { passRomaji: true }) : "";
  const fromSyllabus = cur?.vocab.find((v) => v.word === token.lemma || (v.reading === token.lemma && v.word === v.reading));
  const best = entries?.[0];
  const dictReading = best?.kana[0] ?? reading;
  const lemmaReading = best && best.kana.length ? dictReading : reading;
  const meaning = fromSyllabus?.meaning ?? best?.senses.split(" / ")[0] ?? "";
  const k = isKnown(token, known);
  const isIgnored = ignored.has(token.lemma);
  const alreadyMined = mined.some((m) => m.word === token.lemma);
  const freq = best ? frequencyLabel(best.rank) : null;

  return (
    <Sheet onClose={onClose}>
      <div className="row">
        <div>
          <div className="word">{token.lemma}</div>
          <div className="reading">
            {lemmaReading}
            {token.surface !== token.lemma && <span className="muted small"> · en el texto: {token.surface}</span>}
          </div>
        </div>
        <span className="spacer" />
        <button className="iconbtn" onClick={() => void speak(token.lemma, settings?.speechRate ?? 0.9)} aria-label="Escuchar">
          🔊
        </button>
      </div>
      <div className="row wrap" style={{ marginTop: 8 }}>
        {freq && <span className={`chip ${freq.tone}`}>{freq.label}</span>}
        {k && !isIgnored && <span className="chip good">La conoces</span>}
        {isIgnored && <span className="chip">Ignorada</span>}
        {alreadyMined && <span className="chip ok">Ya en tus tarjetas</span>}
        {fromSyllabus && <span className="chip ok">Temario: {fromSyllabus.category}</span>}
      </div>

      {fromSyllabus && <p style={{ fontWeight: 700, margin: "10px 0 0" }}>{fromSyllabus.meaning}</p>}
      {err && <p className="error small">Diccionario no disponible: {err}</p>}
      {entries === null && !err && <p className="muted">Buscando…</p>}
      {entries && entries.length === 0 && !fromSyllabus && <p className="muted">No está en el diccionario de palabras comunes.</p>}
      {entries && entries.length > 0 && (
        <ol className="senses">
          {entries.slice(0, 2).flatMap((e, ei) =>
            e.senses.split(" / ").map((s, si) => (
              <li key={`${ei}-${si}`}>
                {s}
                {si === 0 && e.kanji.length > 0 && ei > 0 && <span className="muted small"> ({e.kanji[0]})</span>}
              </li>
            )),
          )}
        </ol>
      )}
      {freq?.tone === "rare" && <p className="muted small">Palabra poco frecuente: mejor no minarla todavía.</p>}

      <div className="grid2" style={{ marginTop: 12 }}>
        <button
          className="btn primary"
          disabled={busy || alreadyMined}
          onClick={async () => {
            setBusy(true);
            try {
              await onMine({
                word: token.lemma,
                reading: lemmaReading,
                meaning: meaning || "(sin traducción)",
                meaningSource: fromSyllabus ? "syllabus" : "dict",
              });
              toast("Añadida a tus tarjetas");
              onClose();
            } catch (e) {
              toast(`No se pudo guardar: ${(e as Error).message}`);
            } finally {
              setBusy(false);
            }
          }}
        >
          ＋ Tarjeta
        </button>
        <button
          className="btn"
          onClick={async () => {
            await setWordStatus(token.lemma, k && !isIgnored ? "none" : "known");
            onClose();
          }}
        >
          {k && !isIgnored ? "Ya no la sé" : "La conozco"}
        </button>
      </div>
      <button
        className="btn ghost block"
        style={{ marginTop: 8 }}
        onClick={async () => {
          await setWordStatus(token.lemma, isIgnored ? "none" : "ignored");
          onClose();
        }}
      >
        {isIgnored ? "Dejar de ignorar" : "Ignorar (nombre propio, ruido…)"}
      </button>
      <p className="muted small" style={{ marginBottom: 0 }}>Diccionario: JMdict (EDRDG, CC BY-SA 4.0).</p>
    </Sheet>
  );
}
