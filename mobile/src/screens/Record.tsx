// Screen 03 "Record" — pick a clip of your shot and upload it; pose runs on the backend
// (POST /analyze/video). On-device pose needs native modules + a dev-client build, so in
// Expo Go the clip is uploaded instead. onShot() swaps this tab to Analysis (App holds the shot).
import { useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File, UploadType } from "expo-file-system";
import { API, unreachable } from "../api";
import type { VideoAnalysis } from "../contracts";
import { C, S, mono } from "../theme";
import Screen from "../Screen";
import type { Shot } from "./Analysis";

export default function Record({ handle, onShot }:
    { handle: string; onShot?: (s: Shot) => void }) {
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [msg, setMsg] = useState("");

  const pick = async () => {
    // SDK 57: videos from the library need library permission when allowsEditing is off.
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setMsg("Photo-library access denied — enable it in Settings."); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "videos", quality: 1 });
    if (res.canceled) return;
    const a = res.assets[0];

    setBusy(true);
    setPct(0);
    setMsg("Uploading + extracting pose — 10–40s depending on clip length…");
    try {
      // expo-file-system's uploader, not fetch + FormData: RN 0.86 rejects the classic
      // {uri,name,type} part with "Unsupported form data part implementation".
      const r = await new File(a.uri).upload(`${API}/analyze/video`, {
        uploadType: UploadType.MULTIPART,
        fieldName: "file",
        mimeType: a.mimeType ?? "video/mp4",
        parameters: { handle, drill: "shooting_form", sport: "soccer" },
        onProgress: ({ bytesSent, totalBytes }) =>
          setPct(totalBytes ? Math.round((bytesSent / totalBytes) * 100) : 0),
      });
      const body = JSON.parse(r.body);
      if (r.status >= 200 && r.status < 300) {
        const v = body as VideoAnalysis;
        setMsg("");
        onShot?.({ payload: v.payload, feedback: v.feedback,
                   clipUrl: v.clip_url ?? null, clipExpiresAt: v.clip_expires_at ?? null });
      } else {
        setMsg(`Backend says (${r.status}): ${body.detail ?? r.body}`);
      }
    } catch (e) {
      setMsg(unreachable(e));
    }
    setBusy(false);
  };

  return (
    <Screen>
      <Text style={S.h1}>Record Shot</Text>
      <View style={[S.card, { borderColor: C.acc }]}>
        <Text style={S.eyebrow}>side-on · full body</Text>
        <Text style={S.text}>ⓘ Stand 3m back, phone level · one shot · 3–8s · both feet in frame</Text>
      </View>

      <View style={S.card}>
        <TouchableOpacity style={[S.btn, busy && S.btnDisabled]} disabled={busy} onPress={pick}>
          <Text style={S.btnText}>
            {busy ? (pct < 100 ? `Uploading ${pct}%` : "Analyzing…") : "Upload a shot clip"}
          </Text>
        </TouchableOpacity>
        {busy && <ActivityIndicator color={C.acc} style={{ marginTop: 12 }} />}
        {msg ? <Text style={[S.muted, { marginTop: 10 }]}>{msg}</Text> : null}
      </View>

      <View style={S.card}>
        <Text style={S.eyebrow}>clip locker</Text>
        <Text style={[S.muted, { fontFamily: mono, fontSize: 12 }]}>
          Record with your phone's camera app, then pick the clip here. Every upload is kept
          for 7 days — re-watch it under Profile → Clip locker whenever you want, then it
          deletes itself.
        </Text>
      </View>
    </Screen>
  );
}
