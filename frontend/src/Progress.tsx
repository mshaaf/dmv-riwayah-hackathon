// Screen 06 "Profile & Progress" — header, trend chart, skill ratings, sessions list.
// ponytail: wireframe's Progress/Sessions/Badges sub-tabs are stacked sections instead; badges have no data model yet.
import { useEffect, useRef, useState } from "react";
import { api, UNREACHABLE } from "./api";
import { ProgressPoint, SessionRow } from "./contracts";

export default function Progress({ handle, setHandle }:
    { handle: string; setHandle: (h: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [points, setPoints] = useState<ProgressPoint[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [msg, setMsg] = useState("");

  const load = async (h: string) => {
    if (!h.trim()) { setMsg("Enter a handle to see your progress."); return; }
    try {
      const [prog, sess] = await Promise.all([
        api<ProgressPoint[]>(`/progress?handle=${encodeURIComponent(h.trim())}`),
        api<SessionRow[]>(`/sessions?handle=${encodeURIComponent(h.trim())}`),
      ]);
      setPoints(prog.ok ? prog.body : []);
      setSessions(sess.ok ? sess.body : []);
      setMsg(prog.ok && prog.body.length
        ? `${prog.body.length} session(s) · latest score ${prog.body[prog.body.length - 1].overall_score}`
        : `No sessions saved for "${h.trim()}" yet.`);
    } catch {
      setMsg(UNREACHABLE);
    }
  };

  useEffect(() => { if (handle) load(handle); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    const w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    if (!points.length) return;
    const x = (i: number) => 15 + (i / (points.length - 1 || 1)) * (w - 30);
    const y = (s: number) => h - 12 - (s / 100) * (h - 24);   // scores are 0–100 by contract
    ctx.strokeStyle = "#2fe06b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) =>
      i ? ctx.lineTo(x(i), y(p.overall_score)) : ctx.moveTo(x(i), y(p.overall_score)));
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "10px system-ui";
    points.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(x(i), y(p.overall_score), 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(String(p.overall_score), x(i) - 6, y(p.overall_score) - 7);
    });
  }, [points]);

  // Latest score per drill (sessions arrive newest-first) → skill bars.
  const skills: Record<string, number> = {};
  for (const s of sessions)
    if (s.overall_score != null && !(s.drill in skills)) skills[s.drill] = s.overall_score;

  return (
    <>
      <div className="profile-head">
        <div className="avatar">{(handle.trim()[0] ?? "?").toUpperCase()}</div>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>{handle.trim() || "Profile"}</h1>
          <div className="muted">{sessions.length} session{sessions.length === 1 ? "" : "s"}</div>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 10 }}>
        <input type="text" placeholder="handle" value={handle}
               onChange={(e) => setHandle(e.target.value)} size={12}
               onKeyDown={(e) => e.key === "Enter" && load(handle)} />
        <button className="btn secondary" onClick={() => load(handle)}>Load</button>
      </div>
      <div className="card">
        <p className="eyebrow">Shot score trend</p>
        <canvas ref={canvasRef} className="trend" width={420} height={140} />
        <p className="muted">{msg}</p>
      </div>
      {Object.keys(skills).length > 0 && (
        <div className="card">
          <p className="eyebrow">Skill ratings</p>
          {Object.entries(skills).map(([drill, score]) => (
            <div className="skill" key={drill}>
              <div className="row space"><span>{drill.replace(/_/g, " ")}</span><b>{score}</b></div>
              <div className="bar">
                <i style={{ width: `${score}%`, background: score >= 50 ? "var(--acc)" : "var(--low)" }} />
              </div>
            </div>
          ))}
        </div>
      )}
      {sessions.length > 0 && (
        <div className="card">
          <p className="eyebrow">Sessions</p>
          {sessions.map((s) => (
            <div className="session-row" key={s.id}>
              <span>{s.drill.replace(/_/g, " ")}</span>
              <span>{s.overall_score != null && <b className="score-sm">{s.overall_score}</b>}
                {" "}<span className="muted">{new Date(s.created_at).toLocaleDateString()}</span></span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
