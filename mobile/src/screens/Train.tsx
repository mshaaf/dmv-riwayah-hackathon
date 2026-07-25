// Screen 02 "Train" — browse 80 drills by position or playing style, filter by tag.
import { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { cachedGet } from "../api";
import { DrillRow } from "../contracts";
import { C, S, mono, space } from "../theme";
import Screen from "../Screen";
import DrillCard from "../DrillCard";

type Meta = { slug: string; code: string; label: string; color: string };
const POS: Meta[] = [
  { slug: "goalkeeper", code: "GK", label: "Goalkeeper", color: "#f0b429" },
  { slug: "center_back", code: "CB", label: "Center Back", color: "#5b8def" },
  { slug: "fullback", code: "FB", label: "Fullback", color: "#5b8def" },
  { slug: "def_mid", code: "DM", label: "Def Mid", color: "#2dd4bf" },
  { slug: "central_mid", code: "CM", label: "Central Mid", color: "#2fe06b" },
  { slug: "att_mid", code: "#10", label: "Att Mid", color: "#a78bfa" },
  { slug: "winger", code: "W", label: "Winger", color: "#2dd4bf" },
  { slug: "striker", code: "ST", label: "Striker", color: "#f87171" },
];
const STYLE: Meta[] = [
  { slug: "tiki_taka", code: "TT", label: "Tiki-Taka", color: "#2fe06b" },
  { slug: "gegenpressing", code: "GP", label: "Gegenpress", color: "#f87171" },
  { slug: "brazilian", code: "BR", label: "Brazilian", color: "#f0b429" },
  { slug: "direct", code: "DC", label: "Direct", color: "#5b8def" },
];
const TAGS = ["solo", "pair", "team", "cv", "hero"];

export default function Train() {
  const [drills, setDrills] = useState<DrillRow[]>([]);
  const [mode, setMode] = useState<"position" | "style">("position");
  const [open, setOpen] = useState<Meta | null>(null);
  const [filters, setFilters] = useState<string[]>([]);

  useEffect(() => { cachedGet<DrillRow[]>("/drills").then((b) => b && setDrills(b)); }, []);

  const groups = mode === "position" ? POS : STYLE;
  const inGroup = (m: Meta) => drills.filter((d) => (mode === "position" ? d.position : d.style) === m.slug);
  const toggle = (t: string) =>
    setFilters((f) => (f.includes(t) ? f.filter((x) => x !== t) : [...f, t]));

  if (open) {
    const rows = inGroup(open).filter((d) => filters.every((t) => (d.tags ?? []).includes(t)));
    return (
      <Screen>
        <TouchableOpacity onPress={() => { setOpen(null); setFilters([]); }} hitSlop={8}>
          <Text style={[S.eyebrow, { fontSize: 13 }]}>← Train</Text>
        </TouchableOpacity>
        <Text style={S.h1}>{open.label}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginBottom: space.md }}>
          {TAGS.map((t) => (
            <TouchableOpacity key={t} onPress={() => toggle(t)} hitSlop={6}
              accessibilityRole="checkbox" accessibilityState={{ checked: filters.includes(t) }}
              style={[S.chip, { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 },
                      filters.includes(t) && { borderColor: C.acc, backgroundColor: "#132015" }]}>
              <Text style={{ color: filters.includes(t) ? C.acc : C.muted, fontSize: 12,
                             textTransform: "uppercase" }}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {rows.length === 0
          ? <Text style={S.muted}>No drills match those filters.</Text>
          : rows.map((d) => <DrillCard drill={d} key={d.id} />)}
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={S.h1}>Train</Text>
      <View style={[S.row, { marginBottom: space.md }]}>
        {(["position", "style"] as const).map((m) => (
          <TouchableOpacity key={m} onPress={() => { setMode(m); setOpen(null); }} hitSlop={6}
            accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
            style={[S.chip, { paddingVertical: 8, paddingHorizontal: 14, minHeight: 36 },
                    mode === m && { borderColor: C.acc, backgroundColor: "#132015" }]}>
            <Text style={{ color: mode === m ? C.acc : C.muted, fontSize: 13 }}>
              By {m === "position" ? "Position" : "Style"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={S.grid}>
        {groups.map((m) => {
          const count = inGroup(m).length;
          return (
            <TouchableOpacity key={m.slug} disabled={!count} onPress={() => setOpen(m)}
                              style={[S.card, S.tile]}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center",
                             justifyContent: "center", backgroundColor: `${m.color}26` }}>
                <Text style={{ color: m.color, fontFamily: mono, fontWeight: "700", fontSize: 11 }}>
                  {m.code}
                </Text>
              </View>
              <Text style={[S.text, { fontWeight: "600", marginTop: 12 }]}>{m.label}</Text>
              <Text style={{ color: C.muted, fontFamily: mono, fontSize: 10,
                             textTransform: "uppercase", letterSpacing: 1, marginTop: 2 }}>
                {count} drills
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </Screen>
  );
}
