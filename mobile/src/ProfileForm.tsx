// Shared profile editor — the fields onboarding collects and Profile settings edits.
// Renders plain content (no scroll wrapper); the caller supplies scroll + insets.
import { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { api, unreachable } from "./api";
import { Goal, Level, PlayerProfile, Position } from "./contracts";
import { C, S, space } from "./theme";

const POSITIONS: [Position, string][] = [
  ["goalkeeper", "Goalkeeper"], ["defender", "Defender"],
  ["midfielder", "Midfielder"], ["forward", "Forward"],
];
const LEVELS: [Level, string][] = [
  ["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"],
];
const GOALS: [Goal, string][] = [
  ["finishing", "Finishing & shooting"], ["first_touch", "First touch & control"],
  ["passing", "Passing & range"], ["dribbling", "Dribbling & close control"],
  ["fitness", "Speed & fitness"],
];

// ponytail: slug is the whole username story — collisions share data, fine for a
// no-auth personal tracker. Add uniqueness when accounts land.
const slug = (name: string) =>
  name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

function Pick<T extends string>({ label, value, options, onChange }:
    { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={S.eyebrow}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }}>
        {options.map(([v, lbl]) => (
          <TouchableOpacity key={v} onPress={() => onChange(v)} hitSlop={6}
            accessibilityRole="radio" accessibilityState={{ selected: v === value }}
            style={[S.chip, { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 },
                    v === value && { borderColor: C.acc, backgroundColor: "#132015" }]}>
            <Text style={{ color: v === value ? C.acc : C.muted, fontSize: 13 }}>{lbl}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function ProfileForm({ initial, lockHandle, cta, onSaved }: {
  initial?: Partial<PlayerProfile>; lockHandle?: boolean; cta: string;
  onSaved: (p: PlayerProfile) => void;
}) {
  const [name, setName] = useState(initial?.display_name ?? "");
  const [handle, setHandle] = useState(initial?.handle ?? "");
  const [handleTouched, setHandleTouched] = useState(!!initial?.handle);
  const [position, setPosition] = useState<Position>(initial?.position ?? "midfielder");
  const [level, setLevel] = useState<Level>(initial?.level ?? "beginner");
  const [goal, setGoal] = useState<Goal>(initial?.main_goal ?? "passing");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const effHandle = handleTouched ? handle : slug(name);  // auto-derive until edited

  const save = async () => {
    if (!name.trim()) return setErr("Enter your name.");
    if (!effHandle.trim()) return setErr("Pick a username.");
    setSaving(true); setErr("");
    const profile: PlayerProfile = {
      handle: effHandle.trim(), display_name: name.trim(), position, level, main_goal: goal };
    try {
      await api("/profile", profile, "PUT");
      onSaved(profile);  // parent navigates away; leave `saving` true
    } catch (e) { setErr(unreachable(e)); setSaving(false); }
  };

  return (
    <View>
      <View style={{ marginBottom: space.lg }}>
        <Text style={S.eyebrow}>Your name</Text>
        <TextInput style={[S.input, { marginTop: space.sm }]} placeholder="e.g. Sam"
          placeholderTextColor={C.muted} value={name} onChangeText={setName} />
      </View>

      {!lockHandle && (
        <View style={{ marginBottom: space.lg }}>
          <Text style={S.eyebrow}>Username</Text>
          <TextInput style={[S.input, { marginTop: space.sm }]} placeholder="auto from your name"
            placeholderTextColor={C.muted} autoCapitalize="none" value={effHandle}
            onChangeText={(t) => { setHandleTouched(true); setHandle(t); }} />
        </View>
      )}

      <Pick label="Position" value={position} options={POSITIONS} onChange={setPosition} />
      <Pick label="Level" value={level} options={LEVELS} onChange={setLevel} />
      <Pick label="Main goal" value={goal} options={GOALS} onChange={setGoal} />

      {err ? <Text style={[S.warn, { marginBottom: space.sm }]}>{err}</Text> : null}
      <TouchableOpacity style={[S.btn, { alignSelf: "stretch", alignItems: "center" }, saving && S.btnDisabled]}
        disabled={saving} onPress={save}>
        <Text style={S.btnText}>{saving ? "Saving…" : cta}</Text>
      </TouchableOpacity>
    </View>
  );
}
