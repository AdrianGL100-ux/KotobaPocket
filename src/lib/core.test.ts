import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { checkMeaning, checkReading, checkRomaji } from "./answer";
import { parseSubtitles, cueAt, alignTranslation } from "./subtitles";
import { furigana } from "./furigana";
import { mergePayloads, emptyPayload, changedSince, minutesByDate } from "./merge";
import { buildSyllabus, nextNew, newCard, review, Rating, dueCards } from "./srs";
import { streak, addDays } from "./dates";
import { toToken } from "./tokenizer";
import { comprehension, knownSet } from "./knowledge";
import { indexRows, lookup } from "./dict";
import type { Curriculum, DayStat } from "./types";

const cur = JSON.parse(readFileSync("public/data/curriculum.json", "utf8")) as Curriculum;

describe("answers", () => {
  it("accepts romaji spelling variants", () => {
    expect(checkRomaji("si", "shi")).toBe(true);
    expect(checkRomaji("tu", "tsu")).toBe(true);
    expect(checkRomaji("ohayoo gozaimasu", "ohayō gozaimasu")).toBe(true);
    expect(checkRomaji("ka", "ki")).toBe(false);
  });
  it("checks readings typed as kana or romaji", () => {
    expect(checkReading("taberu", "たべる")).toBe(true);
    expect(checkReading("たべる", "たべる")).toBe(true);
    expect(checkReading("hito", "いち、ひと")).toBe(true);
    expect(checkReading("nomu", "たべる")).toBe(false);
  });
  it("checks meanings with accents, articles and small typos", () => {
    expect(checkMeaning("detras", "detrás")).toBe(true);
    expect(checkMeaning("el perro", "perro")).toBe(true);
    expect(checkMeaning("pesdo", "pesado")).toBe(true);
    expect(checkMeaning("comer", "comer / tomar")).toBe(true);
    expect(checkMeaning("beber", "comer")).toBe(false);
    expect(checkMeaning("", "comer")).toBe(false);
  });
});

describe("subtitles", () => {
  const srt = "1\n00:00:01,000 --> 00:00:02,500\n<i>こんにちは</i>\n\n2\n00:00:03,000 --> 00:00:04,000\n元気？\n";
  const ass = `[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:05.00,0:00:06.50,Default,,0,0,0,,{\\an8}行くぞ、みんな！\\N早く\nDialogue: 0,0:00:07.00,0:00:08.00,Sign,,0,0,0,,{\\p1}m 0 0 l 10 10\n`;
  it("parses SRT", () => {
    const c = parseSubtitles(srt);
    expect(c).toHaveLength(2);
    expect(c[0]).toEqual({ start: 1, end: 2.5, text: "こんにちは" });
  });
  it("parses ASS and drops drawings", () => {
    const c = parseSubtitles(ass);
    expect(c).toHaveLength(1);
    expect(c[0].text).toBe("行くぞ、みんな！\n早く");
    expect(c[0].start).toBe(5);
  });
  it("finds the active cue and aligns translations", () => {
    const c = parseSubtitles(srt);
    expect(cueAt(c, 0.5)).toBe(-1);
    expect(cueAt(c, 3.2)).toBe(1);
    expect(alignTranslation(c[0], [{ start: 0.9, end: 2.4, text: "Hola" }])).toBe("Hola");
  });
});

describe("furigana", () => {
  it("puts ruby only over kanji", () => {
    expect(furigana("食べる", "タベル")).toEqual([{ text: "食", ruby: "た" }, { text: "べる" }]);
    expect(furigana("お茶", "オチャ")).toEqual([{ text: "お" }, { text: "茶", ruby: "ちゃ" }]);
    expect(furigana("ひらがな", "ヒラガナ")).toEqual([{ text: "ひらがな" }]);
  });
});

describe("merge", () => {
  const day = (date: string, deviceId: string, seconds: number, updatedAt: number): DayStat => ({
    key: `${date}|${deviceId}`, date, deviceId, seconds, reviews: 0, newItems: 0, lines: 0, sentencesRead: 0,
    morning: false, evening: false, updatedAt,
  });
  it("keeps the newest record per key and sums minutes across devices", () => {
    const a = emptyPayload();
    const b = emptyPayload();
    const c1 = newCard("kana:あ", "kana", "kana:あ", 1000);
    a.cards[c1.id] = c1;
    b.cards[c1.id] = { ...c1, updatedAt: 2000, suspended: true };
    a.days["2026-12-08|m-1"] = day("2026-12-08", "m-1", 600, 1);
    b.days["2026-12-08|pc"] = day("2026-12-08", "pc", 300, 1);
    const m = mergePayloads(a, b);
    expect(m.cards[c1.id].suspended).toBe(true);
    expect(minutesByDate(m.days)["2026-12-08"]).toBe(15);
    expect(changedSince(a.cards, m.cards)).toHaveLength(1);
    expect(changedSince(m.cards, m.cards)).toHaveLength(0);
  });
});

describe("srs", () => {
  it("starts with hiragana and interleaves the rest", () => {
    const s = buildSyllabus(cur);
    const hira = cur.kana.filter((k) => k.script === "hiragana").length;
    expect(s.slice(0, hira).every((e) => e.kind === "kana")).toBe(true);
    const ids = new Set(s.map((e) => e.id));
    const total = cur.kana.length + cur.vocab.length + cur.kanji.length + cur.grammar.length + cur.phrases.length;
    expect(ids.size).toBe(total);
    expect(nextNew(s, new Set([s[0].id]), 2).map((e) => e.id)).toEqual([s[1].id, s[2].id]);
  });
  it("schedules reviews further out after Good", () => {
    const now = Date.UTC(2026, 11, 8, 9);
    let c = newCard("x", "kana", "x", now);
    expect(dueCards([c], now)).toHaveLength(1);
    c = review(c, Rating.Good, now);
    c = review(c, Rating.Good, c.fsrs.due);
    c = review(c, Rating.Good, c.fsrs.due);
    expect(c.fsrs.due - now).toBeGreaterThan(24 * 3600 * 1000);
    expect(c.fsrs.reps).toBe(3);
  });
});

describe("dates", () => {
  it("counts streaks ending today or yesterday", () => {
    const t = "2026-12-08";
    expect(streak(new Set([t, addDays(t, -1), addDays(t, -2)]), t)).toBe(3);
    expect(streak(new Set([addDays(t, -1), addDays(t, -2)]), t)).toBe(2);
    expect(streak(new Set([addDays(t, -3)]), t)).toBe(0);
  });
});

describe("knowledge", () => {
  it("measures comprehension over content words only", () => {
    const tokens = [
      ["猫", "猫", "ネコ", "名詞", "一般"],
      ["が", "が", "ガ", "助詞", "格助詞"],
      ["食べ", "食べる", "タベ", "動詞", "自立"],
      ["た", "た", "タ", "助動詞", "*"],
    ].map((t) => toToken(t as [string, string, string, string, string]));
    const vocab = cur.vocab.find((v) => v.word === "食べる")!;
    const card = { ...newCard(vocab.id, "vocab", vocab.id), fsrs: { ...newCard("a", "vocab", "a").fsrs, reps: 1 } };
    const known = knownSet(cur, [card], [], []);
    const c = comprehension([tokens], known);
    expect(c.total).toBe(2);
    expect(c.ratio).toBe(0.5);
    expect(c.unknownTop[0].lemma).toBe("猫");
  });
  it("looks words up preferring the matching reading", () => {
    const idx = indexRows([
      ["上手", "じょうず|うわて", "skillful", 1000, 0],
      ["", "ねこ", "cat", 2000, 0],
    ]);
    expect(lookup(idx, "上手", "上手", "ジョウズ")[0].senses).toBe("skillful");
    expect(lookup(idx, "ねこ", "ねこ", "")[0].senses).toBe("cat");
  });
});

describe("closed-caption cleanup", () => {
  it("drops readings, speakers and music lines", async () => {
    const { cleanCaption, parseSubtitles } = await import("./subtitles");
    expect(cleanCaption("（西片(にしかた)）フッフッフ…")).toBe("フッフッフ…");
    expect(cleanCaption("（サナエ）何 その顔\n（ミナ）うえ〜")).toBe("何 その顔\nうえ〜");
    expect(cleanCaption("高木(たかぎ)さんが来た")).toBe("高木さんが来た");
    expect(cleanCaption("♪〜")).toBe("");
    const cues = parseSubtitles("1\n00:00:01,000 --> 00:00:02,000\n♪〜\n\n2\n00:00:03,000 --> 00:00:04,000\n（教師）よ〜し\n");
    expect(cues.map((c) => c.text)).toEqual(["よ〜し"]);
  });
});
