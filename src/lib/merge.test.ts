import { describe, expect, it } from "vitest";
import { emptyPayload, mergePayloads } from "./merge";

describe("opus stories", () => {
  it("merges stories by id, newest wins, and keeps payloads without them", () => {
    const a = { ...emptyPayload() };
    delete (a as { stories?: unknown }).stories;
    const s1 = { id: "opus-1", title: "ねこ", titleEs: "Gato", level: 1, sentences: [], updatedAt: 1 };
    const b = { ...emptyPayload(), stories: { "opus-1": s1 } };
    expect(mergePayloads(a, b).stories?.["opus-1"]?.title).toBe("ねこ");
    const newer = { ...s1, title: "いぬ", updatedAt: 2 };
    expect(mergePayloads(b, { ...emptyPayload(), stories: { "opus-1": newer } }).stories?.["opus-1"]?.title).toBe("いぬ");
  });
});
