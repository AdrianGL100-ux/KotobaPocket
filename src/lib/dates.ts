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

const KANJI_DIGITS = ["〇", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
/** 1-99 in kanji numerals (十二, 二十八...). */
export function kanjiNumber(n: number): string {
  if (n < 10) return KANJI_DIGITS[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens > 1 ? KANJI_DIGITS[tens] : ""}十${ones ? KANJI_DIGITS[ones] : ""}`;
}

const WEEKDAYS_JP = ["日", "月", "火", "水", "木", "金", "土"];
const WEEKDAYS_ES = ["D", "L", "M", "X", "J", "V", "S"];
/** Day of week 0-6 (Sunday = 0) of a YYYY-MM-DD date. */
export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}
/** 十二月八日（火） */
export function jpDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${kanjiNumber(m)}月${kanjiNumber(d)}日（${WEEKDAYS_JP[weekday(date)]}）`;
}
export function esWeekdayLetter(date: string): string {
  return WEEKDAYS_ES[weekday(date)];
}
