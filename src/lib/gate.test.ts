import { beforeEach, describe, expect, it, vi } from "vitest";

// Uses whatever src/gate.json holds; the test fixture below replaces it.
vi.mock("../gate.json", async () => {
  const c = await import("node:crypto");
  const salt = Buffer.from("0123456789abcdef");
  const hash = c.pbkdf2Sync("prueba1234", salt, 1000, 32, "sha256");
  return { default: { enabled: true, salt: salt.toString("base64"), iterations: 1000, hash: hash.toString("base64") } };
});

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});

describe("password gate", () => {
  it("rejects a wrong password and stays locked", async () => {
    const g = await import("./gate");
    expect(g.isUnlocked()).toBe(false);
    expect(await g.checkPassword("malamala")).toBe(false);
    expect(g.isUnlocked()).toBe(false);
  });
  it("accepts the right password and remembers the device", async () => {
    const g = await import("./gate");
    expect(await g.checkPassword("prueba1234")).toBe(true);
    expect(g.isUnlocked()).toBe(true);
  });
});
