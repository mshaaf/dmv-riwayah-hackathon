// Port of frontend/src/api.ts + 10s timeout and an offline cache for GETs.
import AsyncStorage from "@react-native-async-storage/async-storage";

export const API = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

// GETs are cheap (cache falls back fast); POSTs wait on a local LLM — qwen2.5:7b takes
// ~25s for a plan and more on the first call after boot. 10s here read as "unreachable".
export const GET_TIMEOUT_MS = 10_000;
export const LLM_TIMEOUT_MS = 120_000;

export async function api<T = unknown>(path: string, body?: unknown, method = "POST",
                                       timeoutMs = body === undefined ? GET_TIMEOUT_MS : LLM_TIMEOUT_MS):
    Promise<{ ok: boolean; status: number; body: T }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const resp = await fetch(API + path, body === undefined ? { signal: ctl.signal } : {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    return { ok: resp.ok, status: resp.status, body: await resp.json() };
  } finally {
    clearTimeout(timer);
  }
}

// Never print a bare "unreachable": a timeout, a DNS failure and a bad JSON body all
// land in the same catch, and hiding which one it was makes this undebuggable on a phone.
export function unreachable(e: unknown): string {
  if ((e as Error)?.name === "AbortError")
    return `Timed out waiting for ${API}. The local LLM takes 25s+ per answer — is \`ollama serve\` running?`;
  return `Backend unreachable at ${API} — is it running? (${e instanceof Error ? e.message : String(e)})`;
}

// GET with last-good fallback: Today/Train/Profile render instantly offline.
export async function cachedGet<T>(path: string): Promise<T | null> {
  try {
    const r = await api<T>(path);
    if (r.ok) {
      AsyncStorage.setItem(`cache:${path}`, JSON.stringify(r.body)).catch(() => {});
      return r.body;
    }
  } catch { /* fall through to cache */ }
  const raw = await AsyncStorage.getItem(`cache:${path}`).catch(() => null);
  return raw ? (JSON.parse(raw) as T) : null;
}
