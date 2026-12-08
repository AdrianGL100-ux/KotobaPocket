// Stroke-order checking for hand-written kana. Reference strokes are KanjiVG
// paths in a 109×109 box; a drawn stroke passes if it follows the expected
// stroke closely enough and in the right direction.

export type Point = [number, number];

let loading: Promise<Record<string, string[]>> | null = null;

export function loadStrokes(): Promise<Record<string, string[]>> {
  if (!loading) {
    loading = fetch(`${import.meta.env.BASE_URL}data/strokes.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`strokes ${r.status}`);
        return r.json();
      })
      .then((d: { strokes: Record<string, string[]> }) => d.strokes)
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

let sampler: SVGPathElement | null = null;

/** Points along an SVG path (uses a hidden <path> to measure it). */
export function samplePath(d: string, n = 32): Point[] {
  if (!sampler) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    svg.style.visibility = "hidden";
    sampler = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(sampler);
    document.body.appendChild(svg);
  }
  sampler.setAttribute("d", d);
  const len = sampler.getTotalLength();
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const p = sampler.getPointAtLength((len * i) / (n - 1));
    out.push([p.x, p.y]);
  }
  return out;
}

export function pathLength(pts: Point[]): number {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}

/** Evenly spaced points along a polyline. */
export function resample(pts: Point[], n = 32): Point[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: n }, () => pts[0]);
  const total = pathLength(pts);
  if (total === 0) return Array.from({ length: n }, () => pts[0]);
  const step = total / (n - 1);
  const out: Point[] = [pts[0]];
  let acc = 0;
  let i = 1;
  let prev = pts[0];
  while (out.length < n - 1 && i < pts.length) {
    const cur = pts[i];
    const seg = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    if (acc + seg >= step && seg > 0) {
      const t = (step - acc) / seg;
      const p: Point = [prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t];
      out.push(p);
      prev = p;
      acc = 0;
    } else {
      acc += seg;
      prev = cur;
      i++;
    }
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out;
}

function meanDist(a: Point[], b: Point[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);
  return s / a.length;
}

export interface StrokeCheck {
  ok: boolean;
  reason?: "position" | "direction" | "short";
}

/**
 * Compares a drawn stroke with the expected one (both in the 109 box).
 * Tolerance grows a little for short strokes (dots, small kana).
 */
export function checkStroke(drawn: Point[], ref: Point[], tolerance = 15): StrokeCheck {
  const a = resample(drawn, 32);
  const b = resample(ref, 32);
  const lenA = pathLength(drawn);
  const lenB = pathLength(ref);
  if (lenB > 20 && lenA < lenB * 0.3) return { ok: false, reason: "short" };
  const tol = tolerance + (lenB < 25 ? 5 : 0);
  const forward = meanDist(a, b);
  const backward = meanDist(a, [...b].reverse());
  if (forward <= tol && forward <= backward + 1) return { ok: true };
  if (backward <= tol && backward < forward) return { ok: false, reason: "direction" };
  return { ok: false, reason: "position" };
}

/** The glyphs to write for a kana item (きゃ -> き, ゃ). */
export function glyphs(char: string): string[] {
  return [...char];
}
