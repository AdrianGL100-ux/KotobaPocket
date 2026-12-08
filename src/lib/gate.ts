// Password gate for the public web app. It keeps out people who just open the
// link; it is not real security (the code is public), and the study data never
// lives on the website anyway.
import gate from "../gate.json";

interface GateConfig {
  enabled: boolean;
  salt?: string;
  iterations?: number;
  hash?: string;
}

const cfg = gate as GateConfig;
const KEY = "kp-unlocked";

function b64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function gateEnabled(): boolean {
  return Boolean(cfg.enabled && cfg.salt && cfg.hash && cfg.iterations);
}

/** True when this device already entered the current password once. */
export function isUnlocked(): boolean {
  return !gateEnabled() || localStorage.getItem(KEY) === cfg.hash;
}

export async function checkPassword(pass: string): Promise<boolean> {
  if (!gateEnabled()) return true;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: b64(cfg.salt!), iterations: cfg.iterations! },
    key,
    256,
  );
  const got = new Uint8Array(bits);
  const want = b64(cfg.hash!);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  if (diff !== 0) return false;
  // Remember the hash, so changing the password asks again on every device.
  localStorage.setItem(KEY, cfg.hash!);
  return true;
}
