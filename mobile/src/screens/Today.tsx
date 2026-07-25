// Screen 01 "Today" — curated homepage: greeting hero + rule-assembled sessions.
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { cachedGet } from "../api";
import { CuratedSession, PlayerProfile, ProgressPoint, SessionRow } from "../contracts";
import { C, S, mono, space } from "../theme";
import Screen from "../Screen";
import SessionRunner from "./SessionRunner";

export default function Today({ handle }: { handle: string }) {
  const nav = useNavigation<any>();
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [sessions, setSessions] = useState<CuratedSession[]>([]);
  const [points, setPoints] = useState<ProgressPoint[]>([]);
  const [history, setHistory] = useState<SessionRow[]>([]);
  const [active, setActive] = useState<CuratedSession | null>(null);

  useFocusEffect(useCallback(() => {
    if (!handle) return;
    const h = encodeURIComponent(handle);
    cachedGet<PlayerProfile>(`/profile?handle=${h}`).then((b) => b && setProfile(b));
    cachedGet<CuratedSession[]>(`/sessions/curated?handle=${h}`).then((b) => b && setSessions(b));
    cachedGet<ProgressPoint[]>(`/progress?handle=${h}`).then((b) => b && setPoints(b));
    cachedGet<SessionRow[]>(`/sessions?handle=${h}`).then((b) => b && setHistory(b));
  }, [handle]));

  if (active) {
    return <SessionRunner session={active} onBack={() => setActive(null)}
                          onRecord={() => { setActive(null); nav.navigate("Record"); }} />;
  }

  // Streak = consecutive local days with a session, ending today; XP = summed scores.
  const days = new Set(history.map((s) => new Date(s.created_at).toDateString()));
  let streak = 0;
  for (const d = new Date(); days.has(d.toDateString()); d.setDate(d.getDate() - 1)) streak++;
  const xp = history.reduce((sum, s) => sum + (s.overall_score ?? 0), 0);

  const last = points[points.length - 1], prev = points[points.length - 2];
  const delta = last && prev ? last.overall_score - prev.overall_score : null;
  const weekday = new Date().toLocaleDateString(undefined, { weekday: "long" });
  const firstName = (profile?.display_name || "").split(" ")[0];

  return (
    <Screen>
      <View style={S.rowSpace}>
        <Text style={S.h1}>Today</Text>
        {history.length > 0 && (
          <View style={S.row}>
            <Text style={S.chip}>🔥 {streak}</Text>
            <Text style={S.chip}>⚡ {xp.toLocaleString()}</Text>
          </View>
        )}
      </View>

      <LinearGradient colors={["#143a20", "#0c1810"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }}
                      style={[S.card, { borderColor: "#1e4a2b" }]}>
        <Text style={S.eyebrow}>{weekday}</Text>
        <Text style={[S.h2, { fontSize: 22, marginBottom: space.md }]}>
          {firstName ? `Ready to train, ${firstName}?` : "Ready to train?"}
        </Text>
        <TouchableOpacity style={S.btn} onPress={() => nav.navigate("Record")}>
          <Text style={S.btnText}>Record a shot</Text>
        </TouchableOpacity>
      </LinearGradient>

      <Text style={[S.eyebrow, { marginTop: space.sm, marginBottom: space.sm }]}>Curated for you</Text>
      {sessions.map((s, i) => (
        <TouchableOpacity key={s.id} style={S.card} onPress={() => setActive(s)}>
          <Text style={S.eyebrow}>{s.est_min} min · {s.drills.length} drills</Text>
          <Text style={S.h2}>{s.title}</Text>
          <Text style={S.muted}>{s.subtitle}</Text>
          {i === 0 && profile?.position === "goalkeeper" && (
            <Text style={[S.warn, { marginTop: 6, fontSize: 12 }]}>
              GK-specific drills coming soon — this is an outfield base.
            </Text>
          )}
        </TouchableOpacity>
      ))}

      {last && (
        <View style={S.card}>
          <Text style={S.eyebrow}>Last shot score</Text>
          <View style={[S.row, { alignItems: "baseline" }]}>
            <Text style={{ color: C.acc, fontSize: 52, fontWeight: "800", fontFamily: mono }}>
              {last.overall_score}
            </Text>
            {delta !== null && (
              <Text style={{ color: delta >= 0 ? C.acc : C.high, fontSize: 14 }}>
                {delta >= 0 ? "↑" : "↓"} {Math.abs(delta)} pts
              </Text>
            )}
          </View>
        </View>
      )}
    </Screen>
  );
}
