// Turns JMdict_e.gz (EDRDG, CC BY-SA 4.0) into a compact dictionary for the app.
// Usage: node scripts/build-dict.mjs vendor-data/JMdict_e.gz public/data/dict.json
// Only entries with a priority tag (news/ichi/spec/gai/nf) are kept, which
// covers the ~20k common words that show up in anime subtitles.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname } from "node:path";

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error("usage: build-dict.mjs <JMdict_e.gz> <out.json>");
  process.exit(1);
}

const xml = gunzipSync(readFileSync(src)).toString("utf8");

const decode = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function rankOf(pris) {
  // nfXX = frequency bucket of 500 words in the Mainichi corpus.
  let best = Infinity;
  for (const p of pris) {
    const nf = /^nf(\d\d)$/.exec(p);
    if (nf) best = Math.min(best, (Number(nf[1]) - 1) * 500 + 250);
    else if (p === "ichi1" || p === "news1" || p === "spec1") best = Math.min(best, 12000);
    else if (p === "gai1") best = Math.min(best, 15000);
    else best = Math.min(best, 22000);
  }
  return best;
}

const entries = [];
const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
let m;
while ((m = entryRe.exec(xml))) {
  const body = m[1];
  const pris = [...body.matchAll(/<(?:ke|re)_pri>([^<]+)<\/(?:ke|re)_pri>/g)].map((x) => x[1]);
  if (pris.length === 0) continue;
  const kanji = [...body.matchAll(/<keb>([^<]+)<\/keb>/g)].map((x) => decode(x[1]));
  const kana = [...body.matchAll(/<reb>([^<]+)<\/reb>/g)].map((x) => decode(x[1]));
  const senses = [];
  for (const s of body.matchAll(/<sense>([\s\S]*?)<\/sense>/g)) {
    const gl = [...s[1].matchAll(/<gloss(?: [^>]*)?>([^<]+)<\/gloss>/g)].map((x) => decode(x[1]));
    if (gl.length) senses.push(gl.slice(0, 3).join("; "));
    if (senses.length >= 3) break;
  }
  if (!senses.length) continue;
  const usuallyKana = /<misc>&uk;<\/misc>/.test(body) ? 1 : 0;
  entries.push([kanji.join("|"), kana.join("|"), senses.join(" / "), rankOf(pris), usuallyKana]);
}

entries.sort((a, b) => a[3] - b[3]);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify({
    license: "JMdict (EDRDG), CC BY-SA 4.0 — https://www.edrdg.org/edrdg/licence.html",
    fields: ["kanji", "kana", "senses", "rank", "usuallyKana"],
    entries,
  }),
);
console.log(`dict: ${entries.length} entries -> ${out}`);
