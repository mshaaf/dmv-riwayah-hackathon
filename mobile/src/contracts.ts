// Mirrors backend/app/contracts.py — lockstep rule: change both or neither.

// --- A. Landmark JSON: browser -> backend ---
export interface Landmark { name: string; x: number; y: number; z: number; visibility: number; }
export interface Frame { t: number; landmarks: Landmark[]; }
export interface LandmarkPayload {
  drill: string;
  sport?: string;
  fps: number;
  contact_frame: number | null;
  frames: Frame[];
}

// --- B. Metric (from DescriptorPayload; surfaced on FeedbackPayload.metrics) ---
export interface Metric { value: number | string; ideal: string; status: "low" | "ok" | "high"; }

// --- C. Feedback JSON: backend -> browser ---
export interface Cue { issue: string; fix: string; drill: string; }
export interface FeedbackPayload {
  overall_score: number;
  headline: string;
  cues: Cue[];
  confidence_note?: string | null;
  metrics?: Record<string, Metric> | null;
}

// --- Persistence shapes ---
export interface SessionCreated { session_id: string; feedback: FeedbackPayload; }
export interface ProgressPoint { created_at: string; overall_score: number; }
export interface PlanRow { id: string; drill_focus: string; plan_text: string; created_at: string; }
export interface SessionRow { id: string; drill: string; created_at: string; overall_score: number | null; }
export interface DrillRow {
  id: string; category: string; name: string; duration_min: number;
  difficulty: "beginner" | "intermediate" | "advanced";
  equipment: string[]; steps: string[]; coaching_points: string[]; metric_focus?: string | null;
  // Library taxonomy (additive): a drill has either a position or a style.
  position?: string | null; style?: string | null;
  tags?: string[]; setup?: string | null; progression?: string | null;
}

// --- Player profile + curated sessions (keyed by handle) ---
export type Position = "goalkeeper" | "defender" | "midfielder" | "forward";
export type Level = "beginner" | "intermediate" | "advanced";
export type Goal = "finishing" | "first_touch" | "passing" | "dribbling" | "fitness";
export interface PlayerProfile {
  handle: string; display_name: string; position: Position; level: Level; main_goal: Goal;
}
export interface CuratedSession {
  id: string; title: string; subtitle: string; est_min: number; drills: DrillRow[];
}

// --- Video upload (mobile Record): backend extracts pose, returns A + C together.
// The clip itself is kept server-side for a retention window so it can be re-watched. ---
export interface VideoAnalysis {
  payload: LandmarkPayload; feedback: FeedbackPayload;
  clip_url?: string | null; clip_expires_at?: string | null;
}
export interface ClipRow { url: string; created_at: string; expires_at: string; size_bytes: number; }
