// Builds public/data/curriculum.json from the Opus OS Japanese trainer, so the
// phone app and the PC trainer share the same syllabus. Run it again after
// adding words in Opus, then push: the phone picks up the new words.
//
// Usage: node scripts/build-content.mjs [path-to-opus-dashboard]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const opus = resolve(process.argv[2] ?? process.env.OPUS_ROOT ?? join(root, "..", "opus-dashboard"));
const lib = join(opus, "src", "lib", "japanese");

// curriculum.generated.ts is a JSON literal wrapped in `export const curriculum = … as const;`
const src = readFileSync(join(lib, "curriculum.generated.ts"), "utf8");
const start = src.indexOf("{", src.indexOf("export const curriculum"));
const end = src.lastIndexOf("} as const;");
const cur = JSON.parse(src.slice(start, end + 1));

// Mnemonics: `  あ: "texto",` lines.
const mnemonics = {};
const mnSrc = readFileSync(join(lib, "kanaMnemonics.ts"), "utf8");
for (const m of mnSrc.matchAll(/^\s*([぀-ヿ]+):\s*"((?:[^"\\]|\\.)*)",?\s*$/gm)) {
  mnemonics[m[1]] = JSON.parse(`"${m[2]}"`);
}

// Opus only ships the 46 basic kana per script; add dakuten, handakuten and yōon.
const H = (s) => s;
const extraHira = [
  ["が", "ga"], ["ぎ", "gi"], ["ぐ", "gu"], ["げ", "ge"], ["ご", "go"],
  ["ざ", "za"], ["じ", "ji"], ["ず", "zu"], ["ぜ", "ze"], ["ぞ", "zo"],
  ["だ", "da"], ["ぢ", "ji"], ["づ", "zu"], ["で", "de"], ["ど", "do"],
  ["ば", "ba"], ["び", "bi"], ["ぶ", "bu"], ["べ", "be"], ["ぼ", "bo"],
  ["ぱ", "pa"], ["ぴ", "pi"], ["ぷ", "pu"], ["ぺ", "pe"], ["ぽ", "po"],
  ["きゃ", "kya"], ["きゅ", "kyu"], ["きょ", "kyo"], ["しゃ", "sha"], ["しゅ", "shu"], ["しょ", "sho"],
  ["ちゃ", "cha"], ["ちゅ", "chu"], ["ちょ", "cho"], ["にゃ", "nya"], ["にゅ", "nyu"], ["にょ", "nyo"],
  ["ひゃ", "hya"], ["ひゅ", "hyu"], ["ひょ", "hyo"], ["みゃ", "mya"], ["みゅ", "myu"], ["みょ", "myo"],
  ["りゃ", "rya"], ["りゅ", "ryu"], ["りょ", "ryo"], ["ぎゃ", "gya"], ["ぎゅ", "gyu"], ["ぎょ", "gyo"],
  ["じゃ", "ja"], ["じゅ", "ju"], ["じょ", "jo"], ["びゃ", "bya"], ["びゅ", "byu"], ["びょ", "byo"],
  ["ぴゃ", "pya"], ["ぴゅ", "pyu"], ["ぴょ", "pyo"],
];
const toKata = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
const group = (kana) => (kana.length > 1 ? "Combinadas (yōon)" : /[ぱぴぷぺぽ]/.test(kana) ? "Handakuten (゜)" : "Dakuten (゛)");

const kana = [];
const basicHira = cur.kana.filter((k) => k.category === "Hiragana");
const basicKata = cur.kana.filter((k) => k.category === "Katakana");
const romajiOf = new Map([...cur.kana.map((k) => [k.prompt, k.answer]), ...extraHira, ...extraHira.map(([c, r]) => [toKata(c), r])]);
function derivedMnemonic(char) {
  if (char.length > 1) {
    const [a, b] = [...char];
    return `${a} (${romajiOf.get(a)}) + ${b} pequeña: se funden en una sola sílaba, «${romajiOf.get(char)}».`;
  }
  const nfd = char.normalize("NFD");
  if (nfd.length === 2) {
    const base = nfd[0];
    const mark = nfd.charCodeAt(1) === 0x309a ? "el circulito ゜" : "las dos rayitas ゛";
    return `Es ${base} (${romajiOf.get(base)}) con ${mark}: el sonido cambia a «${romajiOf.get(char)}».`;
  }
  return null;
}
const pushKana = (char, romaji, script, sub, order) =>
  kana.push({
    id: `kana:${char}`,
    char,
    romaji,
    script,
    group: sub,
    order,
    mnemonic: mnemonics[char] ?? derivedMnemonic(char),
  });
let order = 0;
for (const k of basicHira) pushKana(k.prompt, k.answer, "hiragana", k.hint.replace(/^Hiragana · /, ""), order++);
for (const [c, r] of extraHira) pushKana(H(c), r, "hiragana", group(c), order++);
for (const k of basicKata) pushKana(k.prompt, k.answer, "katakana", k.hint.replace(/^Katakana · /, ""), order++);
for (const [c, r] of extraHira) pushKana(toKata(c), r, "katakana", group(c), order++);

const vocab = cur.vocab.map((v, i) => ({
  id: `vocab:${v.id}`,
  word: v.prompt,
  reading: v.reading ?? v.prompt,
  meaning: v.answer,
  category: v.category,
  phase: v.phase ?? 1,
  priority: v.priority ?? 3,
  order: i,
}));

const kanji = cur.kanji.map((k, i) => ({
  id: `kanji:${k.id}`,
  char: k.prompt,
  meaning: k.answer,
  readings: k.reading ?? "",
  examples: k.tags ?? [],
  phase: k.phase ?? 1,
  order: i,
}));

const grammar = cur.grammar.map((g, i) => ({
  id: `grammar:${g.id}`,
  pattern: g.prompt,
  meaning: g.answer,
  example: g.example ?? "",
  mistake: g.mistake ?? "",
  phase: g.phase ?? 1,
  order: i,
}));

// Phrases come with recorded audio in Opus: public/japanese/audio/phrases/pN.mp3
const audioSrc = join(opus, "public", "japanese", "audio", "phrases");
const audioDst = join(root, "public", "audio", "phrases");
mkdirSync(audioDst, { recursive: true });
const audioFiles = existsSync(audioSrc) ? new Set(readdirSync(audioSrc)) : new Set();
for (const f of audioFiles) copyFileSync(join(audioSrc, f), join(audioDst, f));
const phrases = cur.phrases.map((p, i) => ({
  id: `phrase:${p.id}`,
  jp: p.jp,
  kana: p.kana,
  romaji: p.romaji,
  es: p.es,
  category: p.category,
  phase: p.phase ?? 1,
  audio: audioFiles.has(`${p.id}.mp3`) ? `audio/phrases/${p.id}.mp3` : null,
  order: i,
}));

const out = {
  version: Date.now(),
  source: "Opus OS · entrenador Japonés",
  kana,
  vocab,
  kanji,
  grammar,
  phrases,
};
mkdirSync(join(root, "public", "data"), { recursive: true });
writeFileSync(join(root, "public", "data", "curriculum.json"), JSON.stringify(out));
console.log(
  `curriculum: ${kana.length} kana, ${vocab.length} vocab, ${kanji.length} kanji, ${grammar.length} grammar, ${phrases.length} phrases (${audioFiles.size} audio)`,
);
