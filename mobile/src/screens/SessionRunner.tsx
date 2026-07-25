// A curated session opened from Today: its drills in order, then the Record CTA.
// No new persistence — recording a shot goes through the existing /sessions flow.
import { Text, TouchableOpacity } from "react-native";
import { CuratedSession } from "../contracts";
import { S, space } from "../theme";
import Screen from "../Screen";
import DrillCard from "../DrillCard";

export default function SessionRunner({ session, onBack, onRecord }:
    { session: CuratedSession; onBack: () => void; onRecord: () => void }) {
  return (
    <Screen>
      <TouchableOpacity onPress={onBack} hitSlop={8}>
        <Text style={[S.eyebrow, { fontSize: 13 }]}>← Today</Text>
      </TouchableOpacity>
      <Text style={S.h1}>{session.title}</Text>
      <Text style={[S.muted, { marginTop: -space.md, marginBottom: space.lg }]}>
        {session.est_min} min · {session.drills.length} drills · {session.subtitle}
      </Text>
      {session.drills.map((d, i) => <DrillCard drill={d} index={i + 1} key={d.id} />)}
      <TouchableOpacity style={[S.btn, { marginTop: space.sm }]} onPress={onRecord}>
        <Text style={S.btnText}>Record a shot</Text>
      </TouchableOpacity>
    </Screen>
  );
}
