// Kana stroke order from KanjiVG (CC BY-SA 3.0, Ulrich Apel and contributors).
// Input: vendor-data/kanjivg/<codepoint>.svg (downloaded from github.com/KanjiVG/kanjivg).
// Output: public/data/strokes.json  { "あ": ["M31,33c...", ...], ... }
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const dir = new URL("../vendor-data/kanjivg/", import.meta.url);
const out = {};
for (const f of readdirSync(dir).filter((x) => x.endsWith(".svg")).sort()) {
  const svg = readFileSync(new URL(f, dir), "utf8");
  const ch = String.fromCodePoint(parseInt(f.slice(0, 5), 16));
  const paths = [...svg.matchAll(/<path[^>]*id="kvg:[0-9a-f]+-s\d+"[^>]*d="([^"]+)"/g)].map((m) => m[1]);
  if (paths.length) out[ch] = paths;
}
writeFileSync(
  new URL("../public/data/strokes.json", import.meta.url),
  JSON.stringify({ license: "KanjiVG, CC BY-SA 3.0, https://kanjivg.tagaini.net", strokes: out }),
);
console.log(`${Object.keys(out).length} kana con orden de trazos`);
