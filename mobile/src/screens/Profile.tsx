// Screen 06 "Profile & Progress" — identity header + edit, then the progress trend.
import { useCallback, useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import Svg, { Circle, Polyline } from "react-native-svg";
import { cachedGet } from "../api";
import { PlayerProfile, ProgressPoint, SessionRow } from "../contracts";
import { C, S, mono, space } from "../theme";
import Screen from "../Screen";
import ProfileForm from "../ProfileForm";
import ClipLocker from "../ClipLocker";

const cap = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

function Trend({ points }: { points: ProgressPoint[] }) {
  // viewBox is 100×40; y: score 0-100 → 36..4 (contract guarantees 0-100).
  const x = (i: number) => 4 + (i / (points.length - 1 || 1)) * 92;
  const y = (s: number) => 36 - (s / 100) * 32;
  return (
    <Svg width="100%" height={140} viewBox="0 0 100 40" preserveAspectRatio="none"
         style={{ backgroundColor: "#000", borderRadius: 10 }}>
      <Polyline points={points.map((p, i) => `${x(i)},${y(p.overall_score)}`).join(" ")}
                fill="none" stroke={C.acc} strokeWidth={1} />
      {points.map((p, i) => (
        <Circle key={i} cx={x(i)} cy={y(p.overall_score)} r={1.4} fill="#fff" />
      ))}
    </Svg>
  );
}

export default function Profile({ handle, setHandle }:
    { handle: string; setHandle: (h: string) => void }) {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [points, setPoints] = useState<ProgressPoint[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [msg, setMsg] = useState("");

  const load = useCallback((h: string) => {
    if (!h.trim()) { setMsg("Enter a handle to see your progress."); return; }
    const q = encodeURIComponent(h.trim());
    cachedGet<PlayerProfile>(`/profile?handle=${q}`).then((b) => b && setProfile(b));
    cachedGet<ProgressPoint[]>(`/progress?handle=${q}`).then((b) => {
      setPoints(b ?? []);
      setMsg(b?.length
        ? `${b.length} session(s) · latest score ${b[b.length - 1].overall_score}`
        : `No sessions saved for "${h.trim()}" yet.`);
    });
    cachedGet<SessionRow[]>(`/sessions?handle=${q}`).then((b) => setSessions(b ?? []));
  }, []);

  useFocusEffect(useCallback(() => { if (handle) load(handle); }, [handle, load]));

  // Latest score per drill (sessions arrive newest-first) → skill bars.
  const skills: Record<string, number> = {};
  for (const s of sessions)
    if (s.overall_score != null && !(s.drill in skills)) skills[s.drill] = s.overall_score;

  const name = profile?.display_name?.trim() || handle.trim() || "Profile";

  return (
    <Screen>
      {editing ? (
        <View style={{ marginBottom: space.md }}>
          <Text style={S.h1}>Edit profile</Text>
          <ProfileForm initial={profile ?? { handle }} lockHandle cta="Save"
            onSaved={(p) => { setProfile(p); setEditing(false); }} />
          <TouchableOpacity onPress={() => setEditing(false)} hitSlop={8} style={{ marginTop: space.md }}>
            <Text style={[S.eyebrow, { color: C.muted }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[S.rowSpace, { marginBottom: space.lg }]}>
          <View style={[S.row, { flex: 1 }]}>
            <View style={S.avatar}>
              <Text style={S.avatarText}>{name[0].toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[S.h2, { marginVertical: 0 }]}>{name}</Text>
              <Text style={S.muted}>
                {profile
                  ? `${cap(profile.position)} · ${cap(profile.level)} · ${cap(profile.main_goal)}`
                  : `${sessions.length} session${sessions.length === 1 ? "" : "s"}`}
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => setEditing(true)} hitSlop={8}
            style={[S.chip, { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 }]}>
            <Text style={{ color: C.acc, fontSize: 13 }}>Edit</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={[S.row, { marginBottom: 10 }]}>
        <TextInput style={[S.input, { flex: 1 }]} placeholder="handle" placeholderTextColor={C.muted}
                   value={handle} onChangeText={setHandle} autoCapitalize="none"
                   onSubmitEditing={() => load(handle)} />
        <TouchableOpacity style={[S.btn, { backgroundColor: "#222722" }]} onPress={() => load(handle)}>
          <Text style={[S.btnText, { color: C.text }]}>Load</Text>
        </TouchableOpacity>
      </View>

      <View style={S.card}>
        <Text style={S.eyebrow}>Shot score trend</Text>
        {points.length > 0 && <Trend points={points} />}
        <Text style={[S.muted, { marginTop: 6 }]}>{msg}</Text>
      </View>

      <ClipLocker handle={handle} />

      {Object.keys(skills).length > 0 && (
        <View style={S.card}>
          <Text style={S.eyebrow}>Skill ratings</Text>
          {Object.entries(skills).map(([drill, score]) => (
            <View key={drill} style={{ marginVertical: 6 }}>
              <View style={S.rowSpace}>
                <Text style={[S.text, { fontSize: 13, textTransform: "capitalize" }]}>
                  {drill.replace(/_/g, " ")}
                </Text>
                <Text style={[S.text, { fontWeight: "700" }]}>{score}</Text>
              </View>
              <View style={{ height: 6, backgroundColor: "#222722", borderRadius: 3, marginTop: 4 }}>
                <View style={{ width: `${score}%`, height: 6, borderRadius: 3,
                               backgroundColor: score >= 50 ? C.acc : C.low }} />
              </View>
            </View>
          ))}
        </View>
      )}

      {sessions.length > 0 && (
        <View style={S.card}>
          <Text style={S.eyebrow}>Sessions</Text>
          {sessions.map((s) => (
            <View key={s.id} style={[S.rowSpace, { borderTopWidth: 1, borderColor: C.line,
                                                   paddingVertical: 8 }]}>
              <Text style={[S.text, { fontSize: 13, textTransform: "capitalize" }]}>
                {s.drill.replace(/_/g, " ")}
              </Text>
              <Text style={S.muted}>
                {s.overall_score != null && (
                  <Text style={[S.text, { fontFamily: mono, fontWeight: "700" }]}>{s.overall_score}  </Text>
                )}
                {new Date(s.created_at).toLocaleDateString()}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
