// Screen 02 "Record a Shot" — port of spike/dev-harness.html (the reference implementation).
import { useEffect, useRef, useState } from "react";
import { FilesetResolver, PoseLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { api, UNREACHABLE } from "../api";
import { FeedbackPayload, Frame, LandmarkPayload } from "../contracts";
import type { Shot } from "../App";

// MediaPipe Pose: 33 landmarks, fixed index → name mapping. Exported for the Analysis overlay.
export const NAMES = [
  "nose","left_eye_inner","left_eye","left_eye_outer","right_eye_inner","right_eye","right_eye_outer",
  "left_ear","right_ear","mouth_left","mouth_right","left_shoulder","right_shoulder","left_elbow","right_elbow",
  "left_wrist","right_wrist","left_pinky","right_pinky","left_index","right_index","left_thumb","right_thumb",
  "left_hip","right_hip","left_knee","right_knee","left_ankle","right_ankle","left_heel","right_heel",
  "left_foot_index","right_foot_index",
];
export const EDGES = [[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],
  [23,25],[25,27],[27,29],[29,31],[27,31],[24,26],[26,28],[28,30],[30,32],[28,32]];
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

type Phase = "loading" | "ready" | "extracting" | "extracted" | "submitting";

export default function PoseExtractor({ onResult }: { onResult: (s: Shot) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const framesRef = useRef<Frame[]>([]);
  const runningRef = useRef(false);
  const fpsRef = useRef(30);

  const [phase, setPhase] = useState<Phase>("loading");
  const [status, setStatus] = useState("Loading pose model…");
  const [hasClip, setHasClip] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const [manualCf, setManualCf] = useState(false);
  const [cf, setCf] = useState(0);
  const [error, setError] = useState<string | null>(null);   // 422 re-record guidance lives here

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM);
        const lm = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numPoses: 1,
        });
        if (cancelled) { lm.close(); return; }
        landmarkerRef.current = lm;
        setPhase("ready");
        setStatus("Model ready. Load a clip.");
      } catch (e) {
        setStatus("Model failed to load: " + (e as Error).message + " (check your network).");
      }
    })();
    return () => { cancelled = true; runningRef.current = false; landmarkerRef.current?.close(); };
  }, []);

  const onFile = (f: File | undefined) => {
    const video = videoRef.current!;
    if (!f) return;
    video.src = URL.createObjectURL(f);
    video.onloadedmetadata = () => {
      overlayRef.current!.width = video.videoWidth;
      overlayRef.current!.height = video.videoHeight;
      setHasClip(true);
      setStatus(`Clip loaded (${video.videoWidth}×${video.videoHeight}, ${video.duration.toFixed(1)}s).`);
    };
  };

  const drawSkeleton = (lm: NormalizedLandmark[]) => {
    const overlay = overlayRef.current!;
    const octx = overlay.getContext("2d")!;
    octx.clearRect(0, 0, overlay.width, overlay.height);
    octx.fillStyle = "#2fe06b";
    for (const p of lm) {
      octx.beginPath();
      octx.arc(p.x * overlay.width, p.y * overlay.height, 3, 0, Math.PI * 2);
      octx.fill();
    }
    octx.strokeStyle = "#2fe06b";
    octx.lineWidth = 2;
    for (const [a, b] of EDGES) {
      if (!lm[a] || !lm[b]) continue;
      octx.beginPath();
      octx.moveTo(lm[a].x * overlay.width, lm[a].y * overlay.height);
      octx.lineTo(lm[b].x * overlay.width, lm[b].y * overlay.height);
      octx.stroke();
    }
  };

  const run = async () => {
    const video = videoRef.current!;
    const landmarker = landmarkerRef.current;
    if (!landmarker) return;
    framesRef.current = [];
    setError(null);
    runningRef.current = true;
    setPhase("extracting");
    video.currentTime = 0;
    await video.play().catch(() => {});
    let last = -1;
    const step = () => {
      if (!runningRef.current || video.paused || video.ended) { finish(); return; }
      const tMs = video.currentTime * 1000;
      if (tMs > last) {
        const res = landmarker.detectForVideo(video, tMs);
        if (res.landmarks && res.landmarks[0]) {
          const lm = res.landmarks[0];
          framesRef.current.push({
            t: +video.currentTime.toFixed(4),
            landmarks: lm.map((p, i) => ({
              name: NAMES[i], x: +p.x.toFixed(5), y: +p.y.toFixed(5),
              z: +(p.z ?? 0).toFixed(5), visibility: +(p.visibility ?? 0).toFixed(4),
            })),
          });
          drawSkeleton(lm);
        }
        last = tMs;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const stop = () => { runningRef.current = false; videoRef.current?.pause(); };

  const finish = () => {
    runningRef.current = false;
    const frames = framesRef.current;
    if (frames.length > 1) {
      fpsRef.current = Math.round(
        (frames.length - 1) / Math.max(frames[frames.length - 1].t - frames[0].t, 1e-6));
      setFrameCount(frames.length);
      setCf(0);
      setPhase("extracted");
      setStatus(`Done: ${frames.length} frames, ~${fpsRef.current} fps.`);
    } else {
      setPhase("ready");
      setStatus("No pose detected. Try a clearer, side-on clip.");
    }
  };

  const scrubTo = (i: number) => {
    setCf(i);
    const t = framesRef.current[i]?.t;
    if (t !== undefined) videoRef.current!.currentTime = t;   // seek preview to the scrubbed frame
  };

  const buildPayload = (): LandmarkPayload => ({
    drill: "shooting_form", sport: "soccer", fps: fpsRef.current,
    contact_frame: manualCf ? cf : null, frames: framesRef.current,
  });

  // Still of the currently shown video frame + the nearest extracted frame index,
  // so Analysis can draw the skeleton + fault callout over a real image.
  const captureStill = (): { still?: string; stillFrame?: number } => {
    const video = videoRef.current!;
    if (!video.videoWidth || !framesRef.current.length) return {};
    const c = document.createElement("canvas");
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext("2d")!.drawImage(video, 0, 0);
    const idx = framesRef.current.findIndex((f) => f.t >= video.currentTime);
    return { still: c.toDataURL("image/jpeg", 0.7),
             stillFrame: idx < 0 ? framesRef.current.length - 1 : idx };
  };

  const analyze = async () => {
    setPhase("submitting");
    setError(null);
    try {
      const payload = buildPayload();
      const { ok, status: st, body } = await api<FeedbackPayload>("/analyze", payload);
      if (!ok) {
        const detail = (body as { detail?: string }).detail ?? JSON.stringify(body);
        setError(`Backend says (${st}): ${detail}`);
        setPhase("extracted");
        return;
      }
      onResult({ payload, feedback: body, ...captureStill() });
    } catch {
      setError(UNREACHABLE);
      setPhase("extracted");
    }
  };

  return (
    <>
      <h1>Record Shot</h1>
      <div className="stage">
        <video ref={videoRef} playsInline muted />
        <canvas ref={overlayRef} />
        <span className="framing-chip">side-on · full body</span>
        <span className="stage-toast">ⓘ Stand 3m back, phone level · record one shot</span>
      </div>
      <div className="card">
        <div className="row">
          <input type="file" accept="video/*" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" disabled={phase !== "ready" && phase !== "extracted" || !hasClip} onClick={run}>
            Run pose over clip
          </button>
          <button className="btn secondary" disabled={phase !== "extracting"} onClick={stop}>Stop</button>
        </div>
        <p className="muted">{status}</p>
      </div>
      {phase === "extracted" || phase === "submitting" ? (
        <div className="card">
          <div className="row">
            <label className="muted">
              <input type="checkbox" checked={manualCf} onChange={(e) => setManualCf(e.target.checked)} />
              {" "}manual contact frame
            </label>
            <input type="range" min={0} max={frameCount - 1} value={cf} disabled={!manualCf}
                   onChange={(e) => scrubTo(+e.target.value)} />
            <span className="muted">
              {manualCf ? `frame ${cf} (t≈${framesRef.current[cf]?.t ?? 0}s)` : "auto"}
            </span>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn" disabled={phase === "submitting"} onClick={analyze}>
              {phase === "submitting" ? "Analyzing…" : "Analyze"}
            </button>
          </div>
        </div>
      ) : null}
      {error && <div className="error-panel">{error}</div>}
    </>
  );
}
