// Identity = one string in AsyncStorage, same as the web app's localStorage handle.
// `ready` gates the onboarding check in App so existing users don't flash onboarding.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

export function useHandle(): [string, (h: string) => void, boolean] {
  const [handle, set] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem("handle").then((h) => { if (h) set(h); setReady(true); });
  }, []);
  const setHandle = (h: string) => { set(h); AsyncStorage.setItem("handle", h).catch(() => {}); };
  return [handle, setHandle, ready];
}
