/* Classic worker: tokenizes Japanese with kuromoji (Apache-2.0).
 * Messages in:  { id, type: "tokenize", texts: string[] }
 * Messages out: { id, ok: true, result: Token[][] } | { id, ok: false, error }
 * A Token is [surface, basicForm, reading(katakana or ""), pos, posDetail]. */
const base = self.location.href.replace(/[^/]*$/, "");

// kuromoji asks for "*.dat.gz"; we ship them as "*.dat.gzbin" (see scripts/prepare-public.mjs).
const RealXHR = self.XMLHttpRequest;
self.XMLHttpRequest = function () {
  const xhr = new RealXHR();
  const open = xhr.open;
  xhr.open = function (method, url, ...rest) {
    return open.call(this, method, String(url).replace(/\.dat\.gz$/, ".dat.gzbin"), ...rest);
  };
  return xhr;
};

importScripts(base + "kuromoji/kuromoji.js");

let ready = null;
function getTokenizer() {
  if (!ready) {
    ready = new Promise((resolve, reject) => {
      // Relative on purpose: kuromoji runs dicPath through path.join, which
      // mangles absolute URLs ("https://" -> "https:/"). XHR resolves it
      // against this worker's own URL.
      self.kuromoji.builder({ dicPath: "kuromoji/dict/" }).build((err, tk) => (err ? reject(err) : resolve(tk)));
    });
  }
  return ready;
}

self.onmessage = async (e) => {
  const { id, type, texts } = e.data || {};
  try {
    if (type === "warm") {
      await getTokenizer();
      self.postMessage({ id, ok: true, result: null });
      return;
    }
    const tk = await getTokenizer();
    const result = texts.map((t) =>
      tk.tokenize(t).map((x) => [
        x.surface_form,
        x.basic_form === "*" ? x.surface_form : x.basic_form,
        x.reading === "*" || !x.reading ? "" : x.reading,
        x.pos,
        x.pos_detail_1,
      ]),
    );
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
