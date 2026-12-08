import { db, emitChange, getSettings } from "./db";
import { madridDate, madridHour } from "./dates";
import type { DayStat } from "./types";

type Counter = "reviews" | "newItems" | "lines" | "sentencesRead";

async function today(): Promise<DayStat> {
  const { deviceId } = await getSettings();
  const date = madridDate();
  const key = `${date}|${deviceId}`;
  return (
    (await db.days.get(key)) ?? {
      key,
      date,
      deviceId,
      seconds: 0,
      reviews: 0,
      newItems: 0,
      lines: 0,
      sentencesRead: 0,
      morning: false,
      evening: false,
      updatedAt: Date.now(),
    }
  );
}

let queue = Promise.resolve();
function update(fn: (d: DayStat) => void) {
  queue = queue.then(async () => {
    const d = await today();
    fn(d);
    const h = madridHour();
    // Same slots as the Opus OS game lock: morning 05-20, night 20-05.
    if (h >= 5 && h < 20) d.morning = true;
    if (h >= 20 || h < 5) d.evening = true;
    d.updatedAt = Date.now();
    await db.days.put(d);
    emitChange();
  });
  return queue;
}

export function bump(counter: Counter, n = 1) {
  return update((d) => {
    d[counter] += n;
  });
}

// ---- Active study time ----
// Counts time while the app is visible AND (you touched something in the last
// 60 s OR a video/audio is playing). Idle screens don't inflate minutes.
// Bus mode keeps counting with the screen off (background audio).
let lastActivity = 0;
let playing = 0;
let backgroundPlaying = 0;
let started = false;
let lastTick = 0;

export function markActivity() {
  lastActivity = Date.now();
}

export function setPlaying(on: boolean) {
  playing = Math.max(0, playing + (on ? 1 : -1));
  markActivity();
}

/** Audio that should count even with the screen off (bus mode). */
export function setBackgroundPlaying(on: boolean) {
  backgroundPlaying = Math.max(0, backgroundPlaying + (on ? 1 : -1));
  markActivity();
}

export function startTracking() {
  if (started) return;
  started = true;
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"]) {
    window.addEventListener(ev, markActivity, { passive: true, capture: true });
  }
  lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    // Timers can be throttled in the background: count the real time elapsed (capped).
    const secs = Math.round(Math.min(70000, now - lastTick) / 1000);
    lastTick = now;
    const visible = document.visibilityState === "visible";
    const active = backgroundPlaying > 0 || (visible && (playing > 0 || now - lastActivity < 60000));
    if (!active || secs <= 0) return;
    void update((d) => {
      d.seconds += secs;
      const hours = d.hours?.length === 24 ? d.hours : Array<number>(24).fill(0);
      hours[madridHour()] += secs;
      d.hours = hours;
    });
  }, 10000);
}

export interface DaySummary {
  date: string;
  seconds: number;
  reviews: number;
  newItems: number;
  lines: number;
  sentencesRead: number;
  morning: boolean;
  evening: boolean;
  hours: number[];
}

/** All devices summed per date. */
export async function daySummaries(): Promise<Map<string, DaySummary>> {
  const out = new Map<string, DaySummary>();
  for (const d of await db.days.toArray()) {
    const s = out.get(d.date) ?? {
      date: d.date,
      seconds: 0,
      reviews: 0,
      newItems: 0,
      lines: 0,
      sentencesRead: 0,
      morning: false,
      evening: false,
      hours: Array<number>(24).fill(0),
    };
    s.seconds += d.seconds;
    d.hours?.forEach((sec, h) => (s.hours[h] += sec));
    s.reviews += d.reviews;
    s.newItems += d.newItems;
    s.lines += d.lines;
    s.sentencesRead += d.sentencesRead;
    s.morning ||= d.morning;
    s.evening ||= d.evening;
    out.set(d.date, s);
  }
  return out;
}
