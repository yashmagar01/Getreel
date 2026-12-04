import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Card, IconBtn, Thumb, Tx, VsButton } from "../components/ui";
import { useApp, type DownloadItem } from "../store/useApp";
import { downloadThumbnail, downloadYoutubeStream, haptics, safeName, saveToGallery } from "../lib/download";
import { formatDuration, wsrv, type YtQuality } from "../lib/api";
import { colors } from "../../shared/design-tokens";

type Choice = YtQuality | "thumb";

const CHOICES: { id: Choice; label: string; sub: string }[] = [
  { id: "best", label: "Best quality", sub: "MP4 · highest available" },
  { id: "1080p", label: "1080p Full HD", sub: "MP4" },
  { id: "720p", label: "720p HD", sub: "MP4" },
  { id: "480p", label: "480p", sub: "MP4 · smaller file" },
  { id: "audio", label: "Audio only", sub: "M4A" },
  { id: "thumb", label: "Thumbnail", sub: "JPG cover image" },
];

// Video Found bottom sheet: real metadata + quality picker → real file → gallery.
export default function VideoFound() {
  const pending = useApp((s) => s.pending);
  const upsert = useApp((s) => s.upsertHistory);
  const clearPending = useApp((s) => s.clearPending);
  const setCurrentPlayerId = useApp((s) => s.setCurrentPlayerId);
  const darkMode = useApp((s) => s.dark);
  const [choice, setChoice] = useState<Choice>("best");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pct, setPct] = useState<number | null>(null);
  const close = () => router.back();

  if (!pending) {
    return (
      <View className="flex-1 items-center justify-center bg-black/40 px-8">
        <Card className="w-full items-center gap-3 p-6">
          <Tx weight="bold" style={{ fontSize: 15 }}>
            No video selected
          </Tx>
          <VsButton title="Back" onPress={close} />
        </Card>
      </View>
    );
  }

  const duration = formatDuration(pending.duration);
  const onDownload = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setPct(0);
    const id = Date.now().toString();
    const base: DownloadItem = {
      id,
      url: pending.url,
      platform: "youtube",
      status: "downloading",
      progress: 0,
      title: pending.title,
      desc: `${pending.desc} · ${CHOICES.find((c) => c.id === choice)?.label}`,
      thumb: pending.thumb,
      author: pending.author,
      duration: pending.duration,
      at: Date.now(),
    };
    upsert(base);
    const onProg = (p: { bytesWritten: number; totalBytes: number }) => {
      const v = p.totalBytes > 0 ? Math.round((p.bytesWritten / p.totalBytes) * 100) : 0;
      setPct(v);
      upsert({ ...base, progress: v, bytes: p.bytesWritten });
    };
    try {
      let localUri: string | undefined;
      let size: number | undefined;
      let inGallery = false;
      // ponytail: gallery export is best-effort (old Expo Go lacks the native
      // module) — a failed export still leaves a playable in-app file, not a failure.
      const exportGallery = async (uri: string) => {
        try {
          await saveToGallery(uri);
          inGallery = true;
        } catch {
          inGallery = false;
        }
      };
      if (choice === "thumb") {
        if (!pending.thumb) throw new Error("No thumbnail for this video.");
        const dest = await downloadThumbnail(pending.thumb, safeName(pending.title, ".jpg"), onProg);
        size = dest.size;
        await exportGallery(dest.uri);
      } else {
        const dest = await downloadYoutubeStream(
          pending.url,
          choice,
          safeName(pending.title, choice === "audio" ? ".m4a" : ".mp4"),
          onProg
        );
        localUri = dest.uri;
        size = dest.size;
        await exportGallery(dest.uri);
      }
      upsert({ ...base, status: "complete", progress: 100, localUri, size, inGallery });
      setCurrentPlayerId(id);
      clearPending();
      close();
      router.replace("/download-success");
    } catch (e) {
      upsert({ ...base, status: "failed" });
      haptics.error();
      setError(e instanceof Error ? e.message : "Download failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable onPress={busy ? undefined : close} className="absolute inset-0 bg-black/40" />
      <View className="items-center">
        <IconBtn navy size={48} onPress={busy ? undefined : close}>
          <Feather name="x" size={22} color="#FFFFFF" />
        </IconBtn>
        <Card className="mt-[-24px] w-full rounded-[28px] p-5 pb-8">
          <Tx weight="xbold" style={{ fontSize: 17, textAlign: "center" }}>
            Video Found
          </Tx>
          <View className="mt-4 flex-row items-center gap-3">
            <Thumb tint="#FF0000" uri={pending.thumb ? wsrv(pending.thumb) : undefined} size={72} />
            <View className="flex-1">
              <Tx weight="bold" numberOfLines={1} style={{ fontSize: 15 }}>
                {pending.title}
              </Tx>
              <Tx tone="secondary" numberOfLines={2} style={{ fontSize: 12 }}>
                {pending.desc}
              </Tx>
            </View>
          </View>
          <View className="mt-2 flex-row items-center gap-2.5 py-2">
            <Feather name="clock" size={18} color={darkMode ? "#FFF" : colors.text.primary} />
            <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">
              Video Duration
            </Tx>
            <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>
              {duration ?? "—"}
            </Tx>
          </View>
          <Tx weight="bold" style={{ fontSize: 14 }} className="mb-1.5 mt-1">
            Quality
          </Tx>
          <View className="gap-1.5">
            {CHOICES.map((c) => {
              const active = choice === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => !busy && setChoice(c.id)}
                  className="flex-row items-center gap-2.5 rounded-[14px] px-3 py-2.5"
                  style={{ backgroundColor: active ? colors.brand.dim : "transparent" }}
                >
                  <View
                    style={{
                      borderColor: active ? colors.brand.solid : colors.border.default,
                      backgroundColor: active ? colors.brand.solid : "transparent",
                      borderWidth: active ? 0 : 1.5,
                    }}
                    className="h-5 w-5 items-center justify-center rounded-full"
                  >
                    {active && <Feather name="check" size={12} color="#FFF" />}
                  </View>
                  <Tx weight={active ? "bold" : "regular"} style={{ fontSize: 14 }} className="flex-1">
                    {c.label}
                  </Tx>
                  <Tx tone="secondary" style={{ fontSize: 12 }}>
                    {c.sub}
                  </Tx>
                </Pressable>
              );
            })}
          </View>
          {error ? (
            <Tx tone="red" weight="medium" style={{ fontSize: 13 }} className="mb-2 mt-1">
              {error}
            </Tx>
          ) : null}
          <View className="mt-3 flex-row gap-2.5">
            <View className="flex-1">
              <VsButton title="✕  Cancel" variant="outline" onPress={() => { clearPending(); close(); }} />
            </View>
            <View className="flex-1">
              <VsButton
                title={busy ? (pct !== null && pct > 0 ? `${pct}%` : "Working…") : "⭳  Downloads"}
                onPress={onDownload}
              />
            </View>
          </View>
        </Card>
      </View>
    </View>
  );
}
