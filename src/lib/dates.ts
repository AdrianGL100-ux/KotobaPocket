const TZ = "Europe/Madrid";

/** Calendar date YYYY-MM-DD in Madrid time. */
export function madridDate(ms: number = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(ms),
  );
  return parts; // en-CA formats as YYYY-MM-DD
}

/** Hour 0-23 in Madrid time. */
export function madridHour(ms: number = Date.now()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date(ms)));
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Days studied in a row ending today (or yesterday, if today is still empty). */
export function streak(studiedDates: Set<string>, today: string): number {
  let day = studiedDates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (studiedDates.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function fmtTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
