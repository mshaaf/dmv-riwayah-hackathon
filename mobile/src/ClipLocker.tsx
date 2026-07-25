// Clip locker — the uploaded shot clips the backend is still holding, newest first.
// Uploading already sends the video for pose extraction, so keeping it a few days costs
// nothing and lets a player re-watch a shot on their own time. The backend deletes each
// clip once it ages out (CLIP_RETENTION_DAYS), so this list shrinks by itself.
import { useCallback, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useVideoPlayer, VideoView } from "expo-video";
import { API, cachedGet } from "./api";
import { ClipRow } from "./contracts";
import { C, S, mono } from "./theme";

const day = 86_400_000;

// "expires in 6d" / "expires today" — a countdown reads better than a raw timestamp here.
export function expiresIn(iso: string): string {
  const left = new Date(iso).getTime() - Date.now();
  if (left <= 0) return "expired";
  const days = Math.floor(left / day);
  return days >= 1 ? `expires in ${days}d` : `expires in ${Math.max(1, Math.round(left / 3_600_000))}h`;
}

const shot = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function ClipPlayer({ url, height = 200 }: { url: string; height?: number }) {
  const player = useVideoPlayer(API + url, (p) => { p.loop = true; });
  return (
    <VideoView player={player} nativeControls contentFit="contain"
               style={{ width: "100%", height, borderRadius: 10, backgroundColor: "#000" }} />
  );
}

export default function ClipLocker({ handle }: { handle: string }) {
  const [clips, setClips] = useState<ClipRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!handle.trim()) return;
    cachedGet<ClipRow[]>(`/clips?handle=${encodeURIComponent(handle.trim())}`)
      .then((b) => setClips(b ?? []));
  }, [handle]));

  return (
    <View style={S.card}>
      <Text style={S.eyebrow}>clip locker</Text>
      {clips.length === 0 ? (
        <Text style={S.muted}>No clips stored. Uploads from Record stay here for 7 days.</Text>
      ) : clips.map((c) => (
        <View key={c.url} style={{ marginTop: 10 }}>
          <TouchableOpacity onPress={() => setOpen(open === c.url ? null : c.url)} hitSlop={6}>
            <View style={S.row}>
              <Text style={[S.text, { flex: 1 }]}>{open === c.url ? "▾" : "▸"} {shot(c.created_at)}</Text>
              <Text style={[S.chip, { color: C.muted, borderColor: C.line }]}>{expiresIn(c.expires_at)}</Text>
            </View>
          </TouchableOpacity>
          <Text style={[S.muted, { fontFamily: mono, fontSize: 11 }]}>
            {(c.size_bytes / 1e6).toFixed(1)} MB
          </Text>
          {open === c.url && <View style={{ marginTop: 8 }}><ClipPlayer url={c.url} /></View>}
        </View>
      ))}
    </View>
  );
}
