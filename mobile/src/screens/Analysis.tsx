// Screen 03/04 "Shot Analysis" — port of frontend/src/Analysis.tsx.
// still + skeleton + fault callout, score ring, metric tiles, cues, save bar.
// canvas → react-native-svg; the pure heuristics below are copied verbatim from web.
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";
import { api, unreachable } from "../api";
import { EDGES, NAMES } from "../cv/pose";
import { Frame, FeedbackPayload, LandmarkPayload, Metric, SessionCreated } from "../contracts";
import { C, S, mono } from "../theme";
import Screen from "../Screen";
import { ClipPlayer, expiresIn } from "../ClipLocker";

export interface Shot {
  payload: LandmarkPayload;
  feedback: FeedbackPayload;
  still?: string;      // captured frame URI — set by Record once the pose spike lands
  stillFrame?: number; // index into payload.frames matching the still
  clipUrl?: string | null;        // path under /clips on the API, while it's still retained
  clipExpiresAt?: string | null;  // ISO-8601 — after this the backend has deleted it
}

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

// Skeleton + callout over the still. Coords are normalized 0..1 → viewBox units 0..100;
// preserveAspectRatio="none" maps x*100 → x·boxWidth, matching web's x·imgWidth.
function Overlay({ shot }: { shot: Shot }) {
  const frames = shot.payload.frames;
  const frame = shot.stillFrame != null ? frames[shot.stillFrame] : frames[frames.length - 1];
  const [ar, setAr] = useState(3 / 4); // portrait-phone default until the still measures
  useEffect(() => {
    if (shot.still) Image.getSize(shot.still, (w, h) => h && setAr(w / h), () => {});
  }, [shot.still]);
  if (!frame) return null;

  const at = (name: string) => {
    const l = frame.landmarks.find((p) => p.name === name);
    return l ? { x: l.x * 100, y: l.y * 100 } : null;
  };
  const co = shot.feedback.metrics ? calloutFor(shot.feedback.metrics, frames) : null;
  const cp = co ? at(co.lm) : null;

  return (
    <View style={{ width: "100%", aspectRatio: ar, borderRadius: 12, overflow: "hidden",
                   marginBottom: 12, backgroundColor: "#000" }}>
      {shot.still && <Image source={{ uri: shot.still }} style={StyleSheet.absoluteFill} resizeMode="stretch" />}
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none">
        {EDGES.map(([a, b], i) => {
          const p = at(NAMES[a]), q = at(NAMES[b]);
          return p && q
            ? <Line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={C.acc} strokeWidth={0.6} />
            : null;
        })}
        {frame.landmarks.map((l, i) => (
          <Circle key={i} cx={l.x * 100} cy={l.y * 100} r={0.9} fill={C.acc} />
        ))}
        {co && cp && <Circle cx={cp.x} cy={cp.y} r={4} fill="none" stroke={C.high} strokeWidth={0.7} />}
      </Svg>
      {co && cp && (
        <View style={{ position: "absolute", backgroundColor: C.high, borderRadius: 3,
                       paddingHorizontal: 5, paddingVertical: 2,
                       left: `${Math.min(Math.max(cp.x - 8, 2), 60)}%`,
                       top: `${Math.min(cp.y + 6, 88)}%` }}>
          <Text style={{ color: "#140505", fontFamily: mono, fontWeight: "700", fontSize: 11 }}>{co.text}</Text>
        </View>
      )}
    </View>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <Svg width={76} height={76}>
      <Circle cx={38} cy={38} r={r} stroke={C.line} strokeWidth={6} fill="none" />
      <Circle cx={38} cy={38} r={r} stroke={C.acc} strokeWidth={6} fill="none" strokeLinecap="round"
              strokeDasharray={`${(score / 100) * c} ${c}`} rotation={-90} origin="38, 38" />
      <SvgText x={38} y={44} fill={C.text} fontSize={20} fontWeight="700" textAnchor="middle">
        {String(score)}
      </SvgText>
    </Svg>
  );
}

const tint = (s: Metric["status"]) => (s === "ok" ? C.acc : s === "high" ? C.high : C.low);

export default function Analysis({ shot, handle, setHandle, onDone }:
    { shot: Shot; handle: string; setHandle: (h: string) => void; onDone?: () => void }) {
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
    } catch (e) {
      setSaveMsg(unreachable(e));
    }
    setSaving(false);
  };

  return (
    <Screen>
      <Text style={S.h1}>Shot Analysis</Text>
      <Overlay shot={shot} />

      {shot.clipUrl && (
        <View style={S.card}>
          <View style={S.rowSpace}>
            <Text style={S.eyebrow}>your clip</Text>
            {shot.clipExpiresAt
              ? <Text style={[S.chip, { color: C.muted, borderColor: C.line }]}>
                  {expiresIn(shot.clipExpiresAt)}
                </Text>
              : null}
          </View>
          <ClipPlayer url={shot.clipUrl} />
          <Text style={[S.muted, { marginTop: 6 }]}>
            Saved for a week so you can review it later — find it under Profile → Clip locker.
          </Text>
        </View>
      )}

      <View style={S.card}>
        <View style={S.row}>
          <ScoreRing score={feedback.overall_score} />
          <View style={{ flex: 1 }}>
            <Text style={S.eyebrow}>Shot score</Text>
            <Text style={[S.h2, { marginVertical: 0 }]}>{feedback.headline}</Text>
          </View>
        </View>
        {feedback.confidence_note && <Text style={[S.warn, { marginTop: 8 }]}>{feedback.confidence_note}</Text>}
      </View>

      {feedback.metrics && (
        <View style={S.grid}>
          {Object.entries(feedback.metrics).map(([name, m]) => (
            <View key={name} style={[S.card, S.tile, { borderColor: tint(m.status) }]}>
              <Text style={[S.eyebrow, { color: C.muted }]}>{pretty(name)}</Text>
              <View style={[S.row, { marginVertical: 2 }]}>
                <Text style={[S.h2, { marginVertical: 0 }]}>{m.value}</Text>
                <Text style={[S.chip, { color: tint(m.status), borderColor: tint(m.status) }]}>{m.status}</Text>
              </View>
              <Text style={S.muted}>ideal {m.ideal}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={S.card}>
        {feedback.cues.map((c, i) => (
          <View key={i} style={{ marginBottom: i === feedback.cues.length - 1 ? 0 : 10 }}>
            <Text style={S.text}><Text style={{ color: C.high, fontWeight: "700" }}>Issue</Text> · {c.issue}</Text>
            <Text style={S.text}><Text style={{ color: C.acc, fontWeight: "700" }}>Fix</Text> · {c.fix}</Text>
            <Text style={S.text}><Text style={{ fontWeight: "700" }}>Drill</Text> · {c.drill}</Text>
          </View>
        ))}
      </View>

      <View style={S.card}>
        <View style={S.row}>
          <TextInput style={[S.input, { flex: 1 }]} placeholder="handle" placeholderTextColor={C.muted}
                     value={handle} onChangeText={setHandle} autoCapitalize="none" />
          <TouchableOpacity style={[S.btn, saving && S.btnDisabled]} disabled={saving} onPress={save}>
            <Text style={S.btnText}>Save session</Text>
          </TouchableOpacity>
        </View>
        {saveMsg ? <Text style={[S.muted, { marginTop: 8 }]}>{saveMsg}</Text> : null}
        {onDone && (
          <TouchableOpacity onPress={onDone} style={{ marginTop: 10 }} hitSlop={8}>
            <Text style={[S.eyebrow, { color: C.muted }]}>↻ Record another</Text>
          </TouchableOpacity>
        )}
      </View>
    </Screen>
  );
}
