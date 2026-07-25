// Screen 01 "Today" — streak/XP chips, hero plan card, featured card, last shot score.
import { useEffect, useState } from "react";
import { api } from "./api";
import { PlanRow, ProgressPoint, SessionRow } from "./contracts";

export default function Today({ handle, onRecord }:
    { handle: string; onRecord: () => void }) {
  const [plan, setPlan] = useState<PlanRow | null>(null);
  const [points, setPoints] = useState<ProgressPoint[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  useEffect(() => {
    if (!handle) return;
    const h = encodeURIComponent(handle);
    api<PlanRow[]>(`/plans?handle=${h}`)
      .then((r) => { if (r.ok && r.body.length) setPlan(r.body[0]); }).catch(() => {});
    api<ProgressPoint[]>(`/progress?handle=${h}`)
      .then((r) => r.ok && setPoints(r.body)).catch(() => {});
    api<SessionRow[]>(`/sessions?handle=${h}`)
      .then((r) => r.ok && setSessions(r.body)).catch(() => {});
  }, [handle]);

  // Streak = consecutive local days with a session, ending today; XP = summed scores.
  const days = new Set(sessions.map((s) => new Date(s.created_at).toDateString()));
  let streak = 0;
  for (const d = new Date(); days.has(d.toDateString()); d.setDate(d.getDate() - 1)) streak++;
  const xp = sessions.reduce((sum, s) => sum + (s.overall_score ?? 0), 0);

  const last = points[points.length - 1], prev = points[points.length - 2];
  const delta = last && prev ? last.overall_score - prev.overall_score : null;
  const weekday = new Date().toLocaleDateString(undefined, { weekday: "long" });

  return (
    <>
      <div className="row space">
        <h1>Today</h1>
        {sessions.length > 0 && (
          <div className="statchips">
            <span className="statchip">🔥 {streak}</span>
            <span className="statchip">⚡ {xp.toLocaleString()}</span>
          </div>
        )}
      </div>
      <div className="card hero">
        <p className="eyebrow">{weekday} · your plan</p>
        {plan
          ? <><h2>{plan.drill_focus}</h2><p className="plan-text">{plan.plan_text}</p></>
          : <p className="muted">No plan yet — ask the coach, or just record a shot.</p>}
        <button className="btn" onClick={onRecord}>Record a shot</button>
      </div>
      <div className="card">
        <p className="eyebrow">Featured</p>
        <h2>Tiki-Taka Week</h2>
        <p className="muted">Short passing under pressure — ask the coach for a tiki-taka plan.</p>
      </div>
      {last && (
        <div className="card">
          <p className="eyebrow">Last shot score</p>
          <div className="score">
            <b>{last.overall_score}</b>
            {delta !== null && (
              <span className={delta >= 0 ? "delta-up" : "delta-down"}>
                {delta >= 0 ? "↑" : "↓"} {Math.abs(delta)} pts
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );
}
