// Copies the kuromoji tokenizer and its dictionary into public/kuromoji.
// The dictionary files are renamed *.dat.gz -> *.dat.gzbin: some static servers
// (Vite dev among them) answer .gz files with `Content-Encoding: gzip`, the
// browser inflates them and kuromoji then fails to gunzip them a second time.
import { mkdirSync, copyFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const pkg = join(root, "node_modules", "kuromoji");
if (!existsSync(pkg)) {
  console.log("prepare-public: kuromoji not installed yet, skipping");
  process.exit(0);
}
const out = join(root, "public", "kuromoji");
mkdirSync(join(out, "dict"), { recursive: true });
copyFileSync(join(pkg, "build", "kuromoji.js"), join(out, "kuromoji.js"));
for (const f of readdirSync(join(pkg, "dict"))) {
  if (f.endsWith(".dat.gz")) copyFileSync(join(pkg, "dict", f), join(out, "dict", f.replace(/\.gz$/, ".gzbin")));
}
console.log("prepare-public: kuromoji copied to public/kuromoji");
