// Screen 02 "Train" — category grid fed by GET /drills; tap a category to list its drills.
import { useEffect, useState } from "react";
import { api } from "./api";
import { DrillRow } from "./contracts";

const META: Record<string, { code: string; color: string }> = {
  shooting: { code: "SH", color: "#2fe06b" },
  ball_control: { code: "BC", color: "#5b8def" },
  passing: { code: "PA", color: "#a78bfa" },
  first_touch: { code: "FT", color: "#f0b429" },
  agility: { code: "AG", color: "#2dd4bf" },
  conditioning: { code: "CO", color: "#f87171" },
};
const pretty = (s: string) => s.replace(/_/g, " ");

export default function Train({ onCoach }: { onCoach: () => void }) {
  const [drills, setDrills] = useState<DrillRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);   // category slug

  useEffect(() => {
    api<DrillRow[]>("/drills").then((r) => r.ok && setDrills(r.body)).catch(() => {});
  }, []);

  const cats = Object.keys(META).map((slug) => ({
    slug, ...META[slug], drills: drills.filter((d) => d.category === slug),
  }));

  if (open) {
    const cat = cats.find((c) => c.slug === open)!;
    return (
      <>
        <button className="btn secondary" onClick={() => setOpen(null)}>← Train</button>
        <h1 style={{ marginTop: 12 }}>{pretty(open)}</h1>
        {cat.drills.map((d) => (
          <div className="card" key={d.id}>
            <div className="row space">
              <h2 style={{ margin: 0 }}>{d.name}</h2>
              <span className="muted">{d.duration_min} min · {d.difficulty}</span>
            </div>
            {d.equipment.length > 0 && <p className="muted">Needs: {d.equipment.join(", ")}</p>}
            <ol className="drill-steps">{d.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            {d.coaching_points.map((p, i) => <p className="fix-note" key={i}>▸ {p}</p>)}
          </div>
        ))}
      </>
    );
  }

  return (
    <>
      <h1>Train</h1>
      <div className="train-grid">
        {cats.map((c) => (
          <div className="card cat" key={c.slug} role="button" tabIndex={0}
               onClick={() => c.drills.length && setOpen(c.slug)}
               onKeyDown={(e) => e.key === "Enter" && c.drills.length && setOpen(c.slug)}>
            <span className="cat-badge" style={{ color: c.color, background: `${c.color}26` }}>{c.code}</span>
            <div className="cat-name" style={{ textTransform: "capitalize" }}>{pretty(c.slug)}</div>
            <div className="cat-count">{c.drills.length} drills</div>
          </div>
        ))}
      </div>
      <div className="card program" role="button" tabIndex={0} onClick={onCoach}
           onKeyDown={(e) => e.key === "Enter" && onCoach()}>
        <p className="eyebrow">Programs</p>
        <h2>2-Week Shot Fix</h2>
        <p className="muted">12 sessions · beginner — ask the coach to start it.</p>
      </div>
    </>
  );
}
