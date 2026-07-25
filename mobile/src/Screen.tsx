// One place that owns safe-area top inset + tab-bar bottom clearance for every
// scroll screen. Replaces the raw `<ScrollView style={S.screen} contentContainerStyle={S.pad}>`
// so titles stop rendering under the Dynamic Island and the last card clears the tab bar.
import { ScrollView, ScrollViewProps, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { C, space } from "./theme";

export default function Screen({ children, contentContainerStyle, ...rest }: ScrollViewProps) {
  const insets = useSafeAreaInsets();
  const tabH = useBottomTabBarHeight(); // includes the bottom safe-area inset
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        { paddingTop: insets.top + space.md,
          paddingHorizontal: space.lg,
          paddingBottom: tabH + space.lg },
        contentContainerStyle,
      ]}
      {...rest}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: C.bg } });
