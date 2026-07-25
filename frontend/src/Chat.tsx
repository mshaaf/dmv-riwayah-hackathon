// Screen 04 "AI Coach Chat" — tone chips, plan card, chat thread.
// ponytail: tone is a client-side prompt prefix (spec gap #2) — no backend field until tone needs persistence.
import { useEffect, useState } from "react";
import { api, UNREACHABLE } from "./api";
import { SessionRow } from "./contracts";

const TONES = ["Tiki-Taka", "Balanced", "Gegenpress"] as const;
type Msg = { role: "user" | "assistant"; content: string };

export default function Chat({ handle, onStartPlan }:
    { handle: string; onStartPlan: () => void }) {
  const [tone, setTone] = useState<(typeof TONES)[number]>("Balanced");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [plan, setPlan] = useState("");
  const [busy, setBusy] = useState(false);
  const [nSessions, setNSessions] = useState<number | null>(null);

  useEffect(() => {
    if (!handle.trim()) return;
    api<SessionRow[]>(`/sessions?handle=${encodeURIComponent(handle.trim())}`)
      .then((r) => r.ok && setNSessions(r.body.length)).catch(() => {});
  }, [handle]);

  const getPlan = async () => {
    setBusy(true);
    try {
      const { ok, body } = await api<{ plan: string }>("/coach/plan", {
        level: "beginner",
        focus: `shooting, coached in a ${tone} style`,
        days_per_week: 3,
        handle: handle.trim() || null,
      });
      setPlan(ok ? body.plan : JSON.stringify(body));
    } catch {
      setPlan(UNREACHABLE);
    }
    setBusy(false);
  };

  const send = async () => {
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    const history = messages;
    setMessages([...history, { role: "user", content: q }]);
    setBusy(true);
    try {
      const { ok, body } = await api<{ reply: string }>("/coach/chat", {
        question: `(Answer in a ${tone} coaching tone.) ${q}`,
        history,
      });
      setMessages((m) => [...m, { role: "assistant", content: ok ? body.reply : JSON.stringify(body) }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: UNREACHABLE }]);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="profile-head">
        <div className="avatar">◎</div>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Coach</h1>
          <div className="muted">
            {nSessions ? `Online · knows your last ${nSessions} session${nSessions > 1 ? "s" : ""}` : "Online"}
          </div>
        </div>
      </div>
      <p className="eyebrow">Coaching tone</p>
      <div className="tones">
        {TONES.map((t) => (
          <button key={t} className={t === tone ? "active" : ""} onClick={() => setTone(t)}>{t}</button>
        ))}
      </div>
      <div className="card">
        <p className="eyebrow">Today's plan</p>
        {plan
          ? <>
              <p className="plan-text">{plan}</p>
              <button className="btn" onClick={onStartPlan}>Start plan</button>
            </>
          : <button className="btn" disabled={busy} onClick={getPlan}>
              {busy ? "Working…" : "Get a plan"}
            </button>}
      </div>
      {messages.map((m, i) => (
        <div key={i} className={`msg ${m.role === "user" ? "user" : "coach"}`}>{m.content}</div>
      ))}
      <div className="row" style={{ marginTop: 10 }}>
        <input type="text" placeholder="Ask your coach…" value={input} style={{ flex: 1 }}
               onChange={(e) => setInput(e.target.value)}
               onKeyDown={(e) => e.key === "Enter" && send()} />
        <button className="btn" disabled={busy || !input.trim()} onClick={send}>Send</button>
      </div>
    </>
  );
}
