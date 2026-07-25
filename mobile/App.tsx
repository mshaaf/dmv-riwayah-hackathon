import { useState } from "react";
import { DarkTheme, NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Today from "./src/screens/Today";
import Train from "./src/screens/Train";
import Record from "./src/screens/Record";
import Analysis, { Shot } from "./src/screens/Analysis";
import Coach from "./src/screens/Coach";
import Profile from "./src/screens/Profile";
import Onboarding from "./src/screens/Onboarding";
import { useHandle } from "./src/handle";
import { C, mono } from "./src/theme";

const Tab = createBottomTabNavigator();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: "#101310",
            border: C.line, text: C.text, primary: C.acc },
};

export default function App() {
  const [handle, setHandle, ready] = useHandle();
  // Analysis is a post-record view under the Record tab, not a tab of its own (v2 wireframe).
  const [shot, setShot] = useState<Shot | null>(null);

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;   // avoid onboarding flash
  if (!handle) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Onboarding onDone={setHandle} />
      </SafeAreaProvider>
    );
  }
  return (
    <SafeAreaProvider>
    <NavigationContainer theme={theme}>
      <StatusBar style="light" />
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          lazy: true,
          tabBarActiveTintColor: route.name === "Record" ? "#ff5c5c" : C.acc,
          tabBarInactiveTintColor: route.name === "Record" ? "#ff8080" : C.muted,
          tabBarIconStyle: { display: "none" }, // no icon set installed — collapse the slot so the label centers
          tabBarLabel: ({ color }) => (
            <Text style={{ color, fontFamily: mono, fontSize: 11, fontWeight: "700",
                           textTransform: "uppercase", letterSpacing: 1 }}>
              {route.name === "Record" ? "● rec" : route.name}
            </Text>
          ),
        })}>
        <Tab.Screen name="Today">{() => <Today handle={handle} />}</Tab.Screen>
        <Tab.Screen name="Train" component={Train} />
        <Tab.Screen name="Record">
          {() => shot
            ? <Analysis shot={shot} handle={handle} setHandle={setHandle} onDone={() => setShot(null)} />
            : <Record handle={handle} onShot={setShot} />}
        </Tab.Screen>
        <Tab.Screen name="Coach">{() => <Coach handle={handle} />}</Tab.Screen>
        <Tab.Screen name="Profile">{() => <Profile handle={handle} setHandle={setHandle} />}</Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
    </SafeAreaProvider>
  );
}
