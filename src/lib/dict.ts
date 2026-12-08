import { toHiragana } from "wanakana";

export interface DictEntry {
  kanji: string[];
  kana: string[];
  senses: string;
  rank: number; // approx. frequency rank (lower = more common)
  usuallyKana: boolean;
}

type Row = [string, string, string, number, number];

let loading: Promise<Map<string, DictEntry[]>> | null = null;

export function loadDict(): Promise<Map<string, DictEntry[]>> {
  if (!loading) {
    loading = fetch(`${import.meta.env.BASE_URL}data/dict.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`dict ${r.status}`);
        return r.json();
      })
      .then((d: { entries: Row[] }) => indexRows(d.entries))
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

export function indexRows(rows: Row[]): Map<string, DictEntry[]> {
  const index = new Map<string, DictEntry[]>();
  const add = (k: string, e: DictEntry) => {
    const list = index.get(k);
    if (list) list.push(e);
    else index.set(k, [e]);
  };
  for (const [k, r, senses, rank, uk] of rows) {
    const e: DictEntry = { kanji: k ? k.split("|") : [], kana: r.split("|"), senses, rank, usuallyKana: uk === 1 };
    for (const x of e.kanji) add(x, e);
    for (const x of e.kana) add(x, e);
  }
  return index;
}

/** Best entries for a word: by lemma, then surface; prefers ones whose reading matches. */
export function lookup(index: Map<string, DictEntry[]>, lemma: string, surface: string, readingKata: string): DictEntry[] {
  const reading = readingKata ? toHiragana(readingKata, { passRomaji: true }) : "";
  const found = index.get(lemma) ?? index.get(surface) ?? [];
  return [...found].sort((a, b) => {
    const ra = reading && a.kana.includes(reading) ? 0 : 1;
    const rb = reading && b.kana.includes(reading) ? 0 : 1;
    return ra - rb || a.rank - b.rank;
  });
}

export function frequencyLabel(rank: number): { label: string; tone: "good" | "ok" | "rare" } {
  if (rank <= 5000) return { label: "Muy común", tone: "good" };
  if (rank <= 12000) return { label: "Común", tone: "ok" };
  return { label: "Poco común", tone: "rare" };
}
