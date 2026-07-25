// Screen 05 "Coach" — port of frontend/src/Chat.tsx.
// ponytail: tone stays a client-side prompt prefix — no backend field until tone needs persistence.
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput,
         TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { api, cachedGet, unreachable } from "../api";
import { SessionRow } from "../contracts";
import { C, S, space } from "../theme";
import { plain } from "../md";

const TONES = ["Tiki-Taka", "Balanced", "Gegenpress"] as const;
type Msg = { role: "user" | "assistant"; content: string };

export default function Coach({ handle }: { handle: string }) {
  const insets = useSafeAreaInsets();
  const tabH = useBottomTabBarHeight();
  const [tone, setTone] = useState<(typeof TONES)[number]>("Balanced");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [plan, setPlan] = useState("");
  const [busy, setBusy] = useState(false);
  const [nSessions, setNSessions] = useState<number | null>(null);

  useEffect(() => {
    if (!handle.trim()) return;
    cachedGet<SessionRow[]>(`/sessions?handle=${encodeURIComponent(handle.trim())}`)
      .then((b) => b && setNSessions(b.length));
  }, [handle]);

  const getPlan = async () => {
    setBusy(true);
    try {
      const { ok, body } = await api<{ plan: string }>("/coach/plan", {
        level: "beginner",
        focus: `shooting, coached in a ${tone} style`,
        days_per_week: 3,
        handle: handle.trim() || null,
      });
      setPlan(ok ? plain(body.plan) : JSON.stringify(body));
    } catch (e) {
      setPlan(unreachable(e));
    }
    setBusy(false);
  };

  const send = async () => {
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    const history = messages;
    setMessages([...history, { role: "user", content: q }]);
    setBusy(true);
    try {
      const { ok, body } = await api<{ reply: string }>("/coach/chat", {
        question: `(Answer in a ${tone} coaching tone.) ${q}`,
        history,
      });
      setMessages((m) => [...m, { role: "assistant", content: ok ? plain(body.reply) : JSON.stringify(body) }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", content: unreachable(e) }]);
    }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={S.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}
                          keyboardVerticalOffset={tabH}>
      <ScrollView contentContainerStyle={[S.pad, { paddingTop: insets.top + space.md }]}>
        <View style={[S.row, { marginBottom: 14 }]}>
          <View style={S.avatar}><Text style={S.avatarText}>◎</Text></View>
          <View>
            <Text style={[S.h2, { marginVertical: 0 }]}>Coach</Text>
            <Text style={S.muted}>
              {nSessions ? `Online · knows your last ${nSessions} session${nSessions > 1 ? "s" : ""}` : "Online"}
            </Text>
          </View>
        </View>
        <Text style={S.eyebrow}>Coaching tone</Text>
        <View style={[S.row, { marginBottom: 10 }]}>
          {TONES.map((t) => (
            <TouchableOpacity key={t} onPress={() => setTone(t)} hitSlop={8}
                              style={[S.chip, t === tone && { borderColor: C.acc }]}>
              <Text style={{ color: t === tone ? C.acc : C.muted, fontSize: 12 }}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={S.card}>
          <Text style={S.eyebrow}>Today's plan</Text>
          {plan
            ? <Text style={[S.text, { fontSize: 13 }]}>{plan}</Text>
            : <TouchableOpacity style={[S.btn, busy && S.btnDisabled]} disabled={busy} onPress={getPlan}>
                <Text style={S.btnText}>{busy ? "Working…" : "Get a plan"}</Text>
              </TouchableOpacity>}
        </View>
        {messages.map((m, i) => (
          <View key={i}
                style={[S.card, { maxWidth: "85%", padding: 10 },
                        m.role === "user"
                          ? { alignSelf: "flex-end", backgroundColor: "#1c2b1f", borderColor: "#1c2b1f" }
                          : { alignSelf: "flex-start" }]}>
            <Text style={[S.text, { fontSize: 14 }]}>{m.content}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={[S.row, { padding: 12, borderTopWidth: 1, borderColor: C.line }]}>
        <TextInput style={[S.input, { flex: 1 }]} placeholder="Ask your coach…"
                   placeholderTextColor={C.muted} value={input} onChangeText={setInput}
                   onSubmitEditing={send} returnKeyType="send" />
        <TouchableOpacity style={[S.btn, (busy || !input.trim()) && S.btnDisabled]}
                          disabled={busy || !input.trim()} onPress={send}>
          <Text style={S.btnText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
