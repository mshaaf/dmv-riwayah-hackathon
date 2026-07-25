import { useEffect, useState } from "react";
import { api } from "./api";
import { FeedbackPayload, LandmarkPayload } from "./contracts";
import PoseExtractor from "./cv/PoseExtractor";
import Analysis from "./Analysis";
import Chat from "./Chat";
import Progress from "./Progress";
import Today from "./Today";
import Train from "./Train";

export interface Shot {
  payload: LandmarkPayload;
  feedback: FeedbackPayload;
  still?: string;        // data-URL of the frame shown at analyze time
  stillFrame?: number;   // index into payload.frames matching the still
}

// Analysis is a post-record view under the record tab, not a tab of its own (v2 wireframe).
type Tab = "today" | "train" | "record" | "coach" | "profile";
type View = Tab | "analysis";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "today" },
  { id: "train", label: "train" },
  { id: "record", label: "● rec" },
  { id: "coach", label: "coach" },
  { id: "profile", label: "profile" },
];

export default function App() {
  const [view, setView] = useState<View>("today");
  const [shot, setShot] = useState<Shot | null>(null);
  const [handle, setHandleState] = useState(localStorage.getItem("handle") ?? "");
  const setHandle = (h: string) => { localStorage.setItem("handle", h); setHandleState(h); };
  const [healthy, setHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    api("/health").then((r) => setHealthy(r.ok)).catch(() => setHealthy(false));
  }, []);

  return (
    <div className="app">
      <main>
        {view === "today" && <Today handle={handle} onRecord={() => setView("record")} />}
        {view === "train" && <Train onCoach={() => setView("coach")} />}
        {view === "record" && (
          <PoseExtractor onResult={(s) => { setShot(s); setView("analysis"); }} />
        )}
        {view === "analysis" && shot &&
          <Analysis shot={shot} handle={handle} setHandle={setHandle} />}
        {view === "coach" && <Chat handle={handle} onStartPlan={() => setView("record")} />}
        {view === "profile" && <Progress handle={handle} setHandle={setHandle} />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id}
                  className={`${t.id === "record" ? "rec" : ""} ${t.id === view || (t.id === "record" && view === "analysis") ? "active" : ""}`}
                  onClick={() => setView(t.id === "record" && view === "record" && shot ? "analysis" : t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className="health">
        API {healthy === null ? "…" : healthy
          ? <span className="on">● online</span>
          : <span className="off">● offline</span>}
      </div>
    </div>
  );
}
