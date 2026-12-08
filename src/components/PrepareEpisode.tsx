import { useEffect, useMemo, useState } from "react";
import { toHiragana } from "wanakana";
import { useStudy } from "../data";
import { loadDict, lookup, frequencyLabel, type DictEntry } from "../lib/dict";
import { mineWord } from "../lib/mining";
import { alignTranslation, type Cue } from "../lib/subtitles";
import type { Token } from "../lib/tokenizer";
import type { VideoMeta } from "../lib/types";
import { fmtTime } from "../lib/dates";
import { Sheet, toast } from "../ui";
import type { DrillRef } from "../screens/Drill";

interface Candidate {
  lemma: string;
  reading: string;
  meaning: string;
  source: "syllabus" | "dict";
  count: number;
  line: number;
  rank: number;
}

/**
 * "Prepara el capítulo": the words that come up most in the episode and you
 * don't know yet. Pick them, they become cards (with the sentence where they
 * appear) and you practise them before watching.
 */
export default function PrepareEpisode({
  meta,
  cues,
  trans,
  tokens,
  unknownTop,
  onClose,
  onDrill,
}: {
  meta: VideoMeta;
  cues: Cue[];
  trans: Cue[];
  tokens: Token[][];
  unknownTop: { lemma: string; reading: string; count: number }[];
  onClose: () => void;
  onDrill: (refs: DrillRef[]) => void;
}) {
  const { cur, mined } = useStudy();
  const [dict, setDict] = useState<Map<string, DictEntry[]> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadDict().then(setDict, (e) => setErr(String(e.message ?? e)));
  }, []);

  const candidates: Candidate[] = useMemo(() => {
    if (!dict) return [];
    const minedWords = new Set(mined.map((m) => m.word));
    const out: Candidate[] = [];
    for (const u of unknownTop) {
      if (minedWords.has(u.lemma)) continue;
      const line = tokens.findIndex((l) => l.some((t) => t.lemma === u.lemma));
      const tok = line >= 0 ? tokens[line].find((t) => t.lemma === u.lemma)! : null;
      const syl = cur?.vocab.find((v) => v.word === u.lemma);
      const entries = lookup(dict, u.lemma, tok?.surface ?? u.lemma, tok?.reading ?? u.reading);
      const best = entries[0];
      const meaning = syl?.meaning ?? best?.senses.split(" / ")[0] ?? "";
      if (!meaning) continue;
      out.push({
        lemma: u.lemma,
        reading: syl?.reading ?? best?.kana[0] ?? (u.reading ? toHiragana(u.reading, { passRomaji: true }) : u.lemma),
        meaning,
        source: syl ? "syllabus" : "dict",
        count: u.count,
        line: Math.max(0, line),
        rank: best?.rank ?? 99999,
      });
      if (out.length >= 20) break;
    }
    return out;
  }, [dict, unknownTop, tokens, cur, mined]);

  // Pre-select the 12 most useful: frequent in the episode and common in Japanese.
  useEffect(() => {
    if (picked || !candidates.length) return;
    const top = [...candidates].sort((a, b) => b.count - a.count || a.rank - b.rank).slice(0, 12);
    setPicked(new Set(top.map((c) => c.lemma)));
  }, [candidates, picked]);

  async function learn() {
    if (!picked?.size) return;
    setBusy(true);
    try {
      const refs: DrillRef[] = [];
      for (const c of candidates.filter((x) => picked.has(x.lemma))) {
        const cue = cues[c.line];
        const m = await mineWord({
          word: c.lemma,
          reading: c.reading,
          meaning: c.meaning,
          meaningSource: c.source,
          sentence: cue ? cue.text.replace(/\n/g, " ") : "",
          translation: cue && trans.length ? alignTranslation(cue, trans) : "",
          source: `${meta.name} · ${cue ? fmtTime(cue.start) : ""}`,
        });
        refs.push({ ref: m.id, kind: "mined" });
      }
      toast(`${refs.length} palabras añadidas. ¡A practicarlas!`);
      onDrill(refs);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose}>
      <h3 style={{ marginTop: 0 }}>Prepara el capítulo</h3>
      <p className="muted small">
        Las palabras que más salen en «{meta.name}» y aún no sabes. Apréndelas antes de verlo y entenderás mucho más.
      </p>
      {err && <p className="error small">Diccionario no disponible: {err}</p>}
      {!dict && !err && <p className="muted">Buscando significados…</p>}
      {dict && candidates.length === 0 && <p className="muted">No quedan palabras frecuentes por aprender en este capítulo. ¡Adelante!</p>}
      <ul className="alist prep">
        {candidates.map((c) => {
          const on = picked?.has(c.lemma) ?? false;
          const f = frequencyLabel(c.rank);
          return (
            <li key={c.lemma}>
              <label className="arow prep-row">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    const n = new Set(picked);
                    if (on) n.delete(c.lemma);
                    else n.add(c.lemma);
                    setPicked(n);
                  }}
                />
                <span className="jp w">{c.lemma}</span>
                {c.reading !== c.lemma && <span className="jp r">{c.reading}</span>}
                <span className="m">
                  {c.meaning}
                  <br />
                  <span className="small">
                    sale {c.count} {c.count === 1 ? "vez" : "veces"} · <span className={`freq ${f.tone}`}>{f.label.toLowerCase()}</span>
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {candidates.length > 0 && (
        <button className="btn primary block" disabled={busy || !picked?.size} onClick={() => void learn()} style={{ marginTop: 10 }}>
          {busy ? "Preparando…" : `Aprender estas ${picked?.size ?? 0}`}
        </button>
      )}
      {candidates.some((c) => c.source === "dict") && (
        <p className="muted small" style={{ marginBottom: 0 }}>
          Los significados que no están en el temario vienen del diccionario JMdict, en inglés. Esas tarjetas las corriges tú («Lo sabía» / «No»).
        </p>
      )}
    </Sheet>
  );
}
