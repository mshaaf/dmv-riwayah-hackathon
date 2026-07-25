// Port of frontend/src/styles.css tokens — dark only, one acid-green accent.
import { Platform, StyleSheet } from "react-native";

export const C = {
  bg: "#0a0c0a", card: "#141714", line: "#242a24", text: "#e9ede9",
  muted: "#8a948a", acc: "#2fe06b", low: "#f0b429", high: "#f87171",
  inputBg: "#0f120f", btnText: "#04140a",
};

export const mono = Platform.select({ ios: "Menlo", android: "monospace" }) ?? "monospace";

// 4/8pt spacing scale — one rhythm for padding, gaps, and section spacing.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: space.lg, paddingBottom: space.xl },
  h1: { color: C.text, fontSize: 28, fontWeight: "800", textTransform: "uppercase",
        letterSpacing: 1, marginBottom: space.xl },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  tile: { width: "48%" },
  h2: { color: C.text, fontSize: 18, fontWeight: "700", marginVertical: 4 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
          borderRadius: 12, padding: 14, marginBottom: 12 },
  eyebrow: { fontFamily: mono, fontSize: 11, textTransform: "uppercase",
             letterSpacing: 1.4, color: C.acc, marginBottom: 6 },
  text: { color: C.text, fontSize: 14 },
  muted: { color: C.muted, fontSize: 13 },
  warn: { color: C.low, fontSize: 13 },
  btn: { backgroundColor: C.acc, borderRadius: 999, paddingVertical: 10,
         paddingHorizontal: 18, alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  btnDisabled: { backgroundColor: "#3a423a" },
  btnText: { color: C.btnText, fontSize: 14, fontWeight: "700" },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  rowSpace: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  input: { backgroundColor: C.inputBg, color: C.text, borderWidth: 1, borderColor: C.line,
           borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  chip: { fontFamily: mono, fontSize: 11, color: C.text, backgroundColor: C.card,
          borderWidth: 1, borderColor: C.line, borderRadius: 999,
          paddingHorizontal: 10, paddingVertical: 4, overflow: "hidden" },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#1c2b1f",
            borderWidth: 1, borderColor: C.acc, alignItems: "center", justifyContent: "center" },
  avatarText: { color: C.acc, fontWeight: "700", fontSize: 16 },
});
