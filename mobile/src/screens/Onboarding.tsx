// First-run "Build your player profile". Lives outside the tab navigator, so it
// owns its own safe-area scroll (Screen relies on the tab bar, which isn't here yet).
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProfileForm from "../ProfileForm";
import { C, S, space } from "../theme";

export default function Onboarding({ onDone }: { onDone: (handle: string) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + space.xl, paddingHorizontal: space.lg,
                               paddingBottom: insets.bottom + space.xl }}>
      <Text style={S.eyebrow}>Welcome</Text>
      <Text style={S.h1}>Build your{"\n"}player profile</Text>
      <Text style={[S.muted, { marginTop: -space.md, marginBottom: space.xl }]}>
        Takes 20 seconds. We tailor your daily sessions to your position, level, and goal.
      </Text>
      <ProfileForm cta="Start training" onSaved={(p) => onDone(p.handle)} />
    </ScrollView>
  );
}
