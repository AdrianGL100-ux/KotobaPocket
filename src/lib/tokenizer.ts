/** [surface, basicForm, readingKatakana, pos, posDetail] */
export type RawToken = [string, string, string, string, string];

export interface Token {
  surface: string;
  lemma: string;
  reading: string; // katakana, "" if unknown
  pos: string;
  detail: string;
  content: boolean; // worth learning / counting (not particles, symbols, numbers…)
}

const SKIP_POS = new Set(["助詞", "助動詞", "記号", "フィラー", "感動詞", "接頭詞"]);

export function toToken(t: RawToken): Token {
  const [surface, lemma, reading, pos, detail] = t;
  const content =
    !SKIP_POS.has(pos) &&
    detail !== "数" &&
    detail !== "非自立" &&
    detail !== "接尾" &&
    !/^[\s\p{P}\p{S}0-9０-９a-zA-Zａ-ｚＡ-Ｚー]+$/u.test(surface);
  return { surface, lemma, reading, pos, detail, content };
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
const cache = new Map<string, Token[]>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(`${import.meta.env.BASE_URL}tokenizer-worker.js`);
    worker.onmessage = (e) => {
      const { id, ok, result, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok) p.resolve(result);
      else p.reject(new Error(error));
    };
  }
  return worker;
}

function call<T>(msg: object): Promise<T> {
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    getWorker().postMessage({ id, ...msg });
  });
}

/** Starts loading the dictionary (~17 MB, cached after the first time). */
export function warmTokenizer(): Promise<void> {
  return call<null>({ type: "warm" }).then(() => undefined);
}

export async function tokenizeMany(texts: string[]): Promise<Token[][]> {
  const missing = [...new Set(texts.filter((t) => !cache.has(t)))];
  for (let i = 0; i < missing.length; i += 200) {
    const chunk = missing.slice(i, i + 200);
    const res = await call<RawToken[][]>({ type: "tokenize", texts: chunk });
    chunk.forEach((t, j) => cache.set(t, res[j].map(toToken)));
  }
  return texts.map((t) => cache.get(t) ?? []);
}

export async function tokenize(text: string): Promise<Token[]> {
  return (await tokenizeMany([text]))[0];
}
