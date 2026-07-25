// One drill rendered as a card — shared by Train (browse) and SessionRunner.
import { Text, View } from "react-native";
import { DrillRow } from "./contracts";
import { C, S, mono, space } from "./theme";

// Tag -> [label, color]. Text pills, not emoji (no-emoji-icons rule).
const TAG: Record<string, [string, string]> = {
  hero: ["HERO", C.acc], cv: ["CV", "#5b8def"],
  solo: ["SOLO", C.muted], pair: ["PAIR", C.low], team: ["TEAM", C.low],
};

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: color, borderRadius: 4,
                   paddingHorizontal: 6, paddingVertical: 2 }}>
      <Text style={{ color, fontFamily: mono, fontSize: 10, fontWeight: "700",
                     letterSpacing: 0.5 }}>{label}</Text>
    </View>
  );
}

export default function DrillCard({ drill, index }: { drill: DrillRow; index?: number }) {
  const tags = (drill.tags ?? []).filter((t) => TAG[t]);
  return (
    <View style={S.card}>
      <View style={S.rowSpace}>
        <Text style={[S.h2, { flex: 1 }]}>{index != null ? `${index}. ` : ""}{drill.name}</Text>
        <Text style={S.muted}>{drill.duration_min} min · {drill.difficulty}</Text>
      </View>
      {tags.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
          {tags.map((t) => <Badge key={t} label={TAG[t][0]} color={TAG[t][1]} />)}
        </View>
      )}
      {drill.equipment.length > 0 && (
        <Text style={[S.muted, { marginTop: 6 }]}>Needs: {drill.equipment.join(", ")}</Text>
      )}
      {drill.setup ? (
        <Text style={[S.muted, { marginTop: 6, fontStyle: "italic" }]}>{drill.setup}</Text>
      ) : null}
      {drill.steps.map((s, i) => (
        <Text style={[S.text, { marginTop: 6, fontSize: 13 }]} key={i}>
          <Text style={{ color: C.muted, fontFamily: mono }}>{i + 1}  </Text>{s}
        </Text>
      ))}
      {drill.coaching_points.map((p, i) => (
        <Text style={{ color: C.acc, fontSize: 12, marginTop: 6 }} key={i}>▸ {p}</Text>
      ))}
      {drill.progression ? (
        <Text style={{ color: C.low, fontSize: 12, marginTop: space.sm }}>
          <Text style={{ fontWeight: "700" }}>Progress · </Text>{drill.progression}
        </Text>
      ) : null}
    </View>
  );
}
