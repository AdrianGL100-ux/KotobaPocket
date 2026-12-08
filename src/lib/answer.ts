import { toHiragana, toRomaji, isKana } from "wanakana";

/** Lowercase, no accents, no punctuation, single spaces. */
export function normalizeEs(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[¿?¡!.,;:«»"'’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ARTICLES = /^(el|la|los|las|un|una|unos|unas|to|a|an|the)\s+/;

/** Splits an answer like "comer / tomar; alimentarse" into accepted variants. */
export function variants(answer: string): string[] {
  const out = new Set<string>();
  for (const part of answer.split(/[\/;,]| o /)) {
    const n = normalizeEs(part);
    if (!n) continue;
    out.add(n);
    out.add(n.replace(ARTICLES, ""));
  }
  return [...out].filter(Boolean);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Meaning check: exact variant, or one typo per 5 letters. */
export function checkMeaning(input: string, answer: string): boolean {
  const got = normalizeEs(input).replace(ARTICLES, "");
  if (!got) return false;
  return variants(answer).some((v) => {
    if (v === got) return true;
    const allowed = Math.floor(v.length / 5);
    return allowed > 0 && levenshtein(v, got) <= allowed;
  });
}

/** Kana → romaji answer check, tolerant to Hepburn/Kunrei spellings (shi/si, tsu/tu…). */
export function canonicalRomaji(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s'’\-]/g, "")
    .replace(/[āâ]/g, "aa")
    .replace(/[īî]/g, "ii")
    .replace(/[ūû]/g, "uu")
    .replace(/[ēê]/g, "ee")
    .replace(/[ōô]/g, "ou")
    .replace(/oo/g, "ou")
    .replace(/si/g, "shi")
    .replace(/ti/g, "chi")
    .replace(/tu/g, "tsu")
    .replace(/hu/g, "fu")
    .replace(/zi/g, "ji")
    .replace(/di/g, "ji")
    .replace(/du/g, "zu")
    .replace(/sy([auo])/g, "sh$1")
    .replace(/ty([auo])/g, "ch$1")
    .replace(/[zj]y([auo])/g, "j$1")
    .replace(/nn/g, "n");
}

export function checkRomaji(input: string, expected: string): boolean {
  return canonicalRomaji(input) === canonicalRomaji(expected);
}

/** Reading check: accepts kana or romaji input against a kana reading. */
export function checkReading(input: string, reading: string): boolean {
  const clean = input.trim().replace(/\s+/g, "");
  if (!clean) return false;
  const alts = reading.split(/[、,・\/]/).map((r) => r.trim().replace(/[.\-]/g, "")).filter(Boolean);
  const asKana = isKana(clean) ? toHiragana(clean) : toHiragana(clean.replace(/nn/g, "n'"));
  return alts.some((r) => toHiragana(r) === asKana || canonicalRomaji(toRomaji(r)) === canonicalRomaji(clean));
}
