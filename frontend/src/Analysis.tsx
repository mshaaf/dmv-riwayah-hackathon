// Screen 03/04 "Shot Analysis" — still + skeleton + fault callout, score ring, metric tiles, cues, save bar.
import { useEffect, useRef, useState } from "react";
import { api, UNREACHABLE } from "./api";
import { Frame, Metric, SessionCreated } from "./contracts";
import { EDGES, NAMES } from "./cv/PoseExtractor";
import type { Shot } from "./App";

const pretty = (k: string) => k.replace(/_/g, " ");

// Plant foot = the ankle that moved least over the clip.
// ponytail: heuristic — the backend knows the real side but doesn't return it; add to FeedbackPayload if this misfires.
function plantSide(frames: Frame[]): "left" | "right" {
  const disp = (name: string) => {
    let d = 0, prev: { x: number; y: number } | undefined;
    for (const f of frames) {
      const l = f.landmarks.find((p) => p.name === name);
      if (l && prev) d += Math.hypot(l.x - prev.x, l.y - prev.y);
      if (l) prev = l;
    }
    return d;
  };
  return disp("left_ankle") <= disp("right_ankle") ? "left" : "right";
}

// Worst metric (low beats high) → landmark to ring + chip text, e.g. "PLANT KNEE 18°".
function calloutFor(metrics: Record<string, Metric>, frames: Frame[]) {
  const entries = Object.entries(metrics);
  const worst = entries.find(([, m]) => m.status === "low")
             ?? entries.find(([, m]) => m.status !== "ok");
  if (!worst) return null;
  const plant = plantSide(frames), kick = plant === "left" ? "right" : "left";
  const spot: Record<string, [string, string]> = {
    knee_flexion_at_contact: [`${plant}_knee`, "plant knee"],
    plant_foot_angle_deg: [`${plant}_foot_index`, "plant foot"],
    hip_rotation_deg: [`${plant}_hip`, "hips"],
    follow_through: [`${kick}_ankle`, "follow-through"],
  };
  const [key, m] = worst;
  const [lm, label] = spot[key] ?? [`${plant}_knee`, pretty(key)];
  const value = typeof m.value === "number" ? `${Math.round(m.value)}°` : String(m.value);
  return { lm, text: `${label} ${value}`.toUpperCase() };
}

function Overlay({ shot }: { shot: Shot }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const frame = shot.stillFrame != null ? shot.payload.frames[shot.stillFrame] : undefined;
    if (!shot.still || !frame) return;
    const img = new Image();
    img.onload = () => {
      const c = ref.current;
      if (!c) return;
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const at = (name: string) => {
        const l = frame.landmarks.find((p) => p.name === name);
        return l ? { x: l.x * img.width, y: l.y * img.height } : null;
      };
      ctx.strokeStyle = "#2fe06b"; ctx.fillStyle = "#2fe06b"; ctx.lineWidth = 3;
      for (const [a, b] of EDGES) {
        const p = at(NAMES[a]), q = at(NAMES[b]);
        if (!p || !q) continue;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      for (const l of frame.landmarks) {
        ctx.beginPath(); ctx.arc(l.x * img.width, l.y * img.height, 4, 0, Math.PI * 2); ctx.fill();
      }
      const co = shot.feedback.metrics && calloutFor(shot.feedback.metrics, shot.payload.frames);
      const p = co ? at(co.lm) : null;
      if (co && p) {
        const fs = Math.max(14, img.width / 34);
        ctx.strokeStyle = "#f87171"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, fs, 0, Math.PI * 2); ctx.stroke();
        ctx.font = `bold ${fs}px ui-monospace, monospace`;
        const w = ctx.measureText(co.text).width + fs;
        const x = Math.min(Math.max(p.x - w / 2, 8), img.width - w - 8);
        const y = Math.min(p.y + fs * 1.6, img.height - fs * 1.8);
        ctx.fillStyle = "#f87171"; ctx.fillRect(x, y, w, fs * 1.6);
        ctx.fillStyle = "#140505"; ctx.fillText(co.text, x + fs / 2, y + fs * 1.15);
      }
    };
    img.src = shot.still;
  }, [shot]);
  return shot.still ? <canvas ref={ref} className="overlay-still" /> : null;
}

function ScoreRing({ score }: { score: number }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" className="ring" role="img"
         aria-label={`Shot score ${score} out of 100`}>
      <circle cx="38" cy="38" r={r} stroke="var(--line)" strokeWidth="6" fill="none" />
      <circle cx="38" cy="38" r={r} stroke="var(--acc)" strokeWidth="6" fill="none"
              strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`}
              transform="rotate(-90 38 38)" />
      <text x="38" y="46" textAnchor="middle">{score}</text>
    </svg>
  );
}

export default function Analysis({ shot, handle, setHandle }:
    { shot: Shot; handle: string; setHandle: (h: string) => void }) {
  const { feedback } = shot;
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const save = async () => {
    if (!handle.trim()) { setSaveMsg("Enter a handle first."); return; }
    setSaving(true);
    setSaveMsg("Saving…");
    try {
      const { ok, status, body } = await api<SessionCreated>("/sessions",
        { handle: handle.trim(), payload: shot.payload });
      setSaveMsg(ok
        ? `Saved ${body.session_id.slice(0, 8)} · score ${body.feedback.overall_score} — see Profile`
        : `Backend says (${status}): ${(body as { detail?: string }).detail ?? JSON.stringify(body)}`);
    } catch {
      setSaveMsg(UNREACHABLE);
    }
    setSaving(false);
  };

  return (
    <>
      <h1>Shot Analysis</h1>
      <Overlay shot={shot} />
      <div className="card">
        <div className="row">
          <ScoreRing score={feedback.overall_score} />
          <div style={{ flex: 1 }}>
            <p className="eyebrow">Shot score</p>
            <h2 style={{ margin: 0 }}>{feedback.headline}</h2>
          </div>
        </div>
        {feedback.confidence_note && <p className="warn">{feedback.confidence_note}</p>}
      </div>
      {feedback.metrics && (
        <div className="metric-grid">
          {Object.entries(feedback.metrics).map(([name, m]) => (
            <div className={`tile ${m.status}`} key={name}>
              <div className="name">{pretty(name)}</div>
              <div className="value">
                {m.value}{" "}<span className={`chip ${m.status}`}>{m.status}</span>
              </div>
              <div className="muted">ideal {m.ideal}</div>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        {feedback.cues.map((c, i) => (
          <div className="cue" key={i}>
            <div><b className="issue">Issue</b> · {c.issue}</div>
            <div><b className="fix">Fix</b> · {c.fix}</div>
            <div><b>Drill</b> · {c.drill}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <div className="row">
          <input type="text" placeholder="handle" value={handle}
                 onChange={(e) => setHandle(e.target.value)} size={12} />
          <button className="btn" disabled={saving} onClick={save}>Save session</button>
        </div>
        {saveMsg && <p className="muted">{saveMsg}</p>}
      </div>
    </>
  );
}
