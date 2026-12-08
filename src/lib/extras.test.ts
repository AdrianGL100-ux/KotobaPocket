import { describe, expect, it } from "vitest";
import { checkStroke, resample, type Point } from "./strokes";
import { kanaSimilarity, normalizeKana } from "./speech";
import { ACHIEVEMENTS, evaluate, type AchContext } from "./achievements";
import type { Curriculum } from "./types";

const line = (x0: number, y0: number, x1: number, y1: number, n = 20): Point[] =>
  Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), y0 + ((y1 - y0) * i) / (n - 1)] as Point);

describe("stroke check", () => {
  const ref = line(20, 30, 90, 30);
  it("accepts a close stroke in the right direction", () => {
    expect(checkStroke(line(22, 34, 88, 33, 7), ref).ok).toBe(true);
  });
  it("rejects the reverse direction", () => {
    expect(checkStroke(line(90, 30, 20, 30), ref)).toEqual({ ok: false, reason: "direction" });
  });
  it("rejects a stroke in the wrong place", () => {
    expect(checkStroke(line(20, 90, 90, 90), ref).reason).toBe("position");
  });
  it("rejects a tiny scribble for a long stroke", () => {
    expect(checkStroke(line(20, 30, 28, 30), ref).reason).toBe("short");
  });
  it("resamples to the requested size", () => {
    expect(resample(line(0, 0, 10, 0, 3), 11)).toHaveLength(11);
  });
});

describe("pronunciation similarity", () => {
  it("ignores katakana/hiragana and punctuation", () => {
    expect(normalizeKana("コンニチハ。")).toBe("こんにちは");
    expect(kanaSimilarity("こんにちは", "コンニチハ")).toBe(1);
  });
  it("drops with mistakes", () => {
    expect(kanaSimilarity("ありがとう", "ありがと")).toBeGreaterThan(0.7);
    expect(kanaSimilarity("ありがとう", "さようなら")).toBeLessThan(0.4);
  });
});

describe("seals", () => {
  const cur = {
    version: 1,
    kana: [{ id: "kana:あ", char: "あ", romaji: "a", script: "hiragana", group: "grupo 1", order: 0, mnemonic: null }],
    vocab: [],
    kanji: [],
    grammar: [],
    phrases: [],
  } as unknown as Curriculum;
  const ctx = (learned: boolean): AchContext => ({
    cur,
    cards: learned
      ? [{ id: "kana:あ", ref: "kana:あ", kind: "kana", fsrs: { reps: 1, state: 1, stability: 1 } } as never]
      : [],
    mined: [],
    days: [{ date: "2026-12-08", seconds: 1500, reviews: 3, hours: [...Array(24).fill(0)] }],
    videos: [],
    storiesRead: 0,
    events: { "best:rain": 31 },
  });
  it("unlocks from data and events", () => {
    const before = evaluate(ctx(false));
    const after = evaluate(ctx(true));
    expect(before.find((s) => s.a.id === "first")!.done).toBe(false);
    expect(after.find((s) => s.a.id === "first")!.done).toBe(true);
    expect(after.find((s) => s.a.id === "hira-basic")!.done).toBe(true);
    expect(after.find((s) => s.a.id === "game")!.done).toBe(true);
    expect(after).toHaveLength(ACHIEVEMENTS.length);
  });
});
