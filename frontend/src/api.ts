export const API = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

// POST/GET json; returns {ok, status, body} or throws on network failure (same as the harness).
export async function api<T = unknown>(path: string, body?: unknown):
    Promise<{ ok: boolean; status: number; body: T }> {
  const resp = await fetch(API + path, body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: resp.ok, status: resp.status, body: await resp.json() };
}

export const UNREACHABLE = `Backend unreachable at ${API} — is it running?`;
