import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Card, demoThumbSource, Thumb, Tx, VsButton } from "../components/ui";
import { useApp, type DownloadItem } from "../store/useApp";
import { downloadThumbnail, downloadYoutubeStream, haptics, safeName, saveToGallery } from "../lib/download";
import { backendConfigured, formatDuration, wsrv, type YtQuality } from "../lib/api";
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
  const demoMode = Boolean(pending?.demo) || !backendConfigured() || pending?.platform !== "youtube";
  const [choice, setChoice] = useState<Choice>("best");
  const [qualityOpen, setQualityOpen] = useState(false);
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
  const qualityLabel = CHOICES.find((c) => c.id === choice)?.label ?? "Best quality";
  const sizeLabel = demoMode ? "8.9 MB" : "—";
  const onDownload = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setPct(0);
    const id = Date.now().toString();
    const base: DownloadItem = {
      id,
      url: pending.url,
      platform: pending.platform,
      status: "downloading",
      progress: 0,
      title: pending.title,
      desc: `${pending.desc} · ${CHOICES.find((c) => c.id === choice)?.label}`,
      thumb: pending.thumb,
      author: pending.author,
      duration: pending.duration,
      demoThumbKey: pending.demoThumbKey,
      at: Date.now(),
    };
    upsert(base);
    if (demoMode) {
      // A timed local simulation keeps the complete preview flow usable before API wiring.
      for (const progress of [24, 58, 86, 100]) {
        await new Promise((resolve) => setTimeout(resolve, 240));
        setPct(progress);
        upsert({ ...base, progress });
      }
      upsert({ ...base, status: "complete", progress: 100, demo: true, inGallery: false, size: 0 });
      setCurrentPlayerId(id);
      clearPending();
      router.dismiss();
      router.replace("/download-success");
      setBusy(false);
      return;
    }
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
        <View style={{ zIndex: 5, elevation: 5 }}>
          <Pressable
            onPress={busy ? undefined : close}
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand.navy, alignItems: "center", justifyContent: "center" }}
          >
            <Feather name="x" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
        <Card className="mt-2 w-full rounded-[28px] p-5 pb-8">
          <Tx weight="xbold" style={{ fontSize: 17, textAlign: "center" }}>
            Video Found
          </Tx>
          <View className="mt-4 flex-row items-center gap-3">
            <Thumb tint="#FF0000" uri={pending.thumb ? wsrv(pending.thumb) : undefined} localImage={demoMode ? demoThumbSource(pending.demoThumbKey) : undefined} size={72} />
            <View className="flex-1">
              <Tx weight="bold" numberOfLines={1} style={{ fontSize: 15 }}>
                {pending.title}
              </Tx>
              <Tx tone="secondary" numberOfLines={2} style={{ fontSize: 12 }}>
                {pending.desc}
              </Tx>
            </View>
          </View>
          {demoMode ? (
            <Tx tone="blue" weight="medium" style={{ fontSize: 12 }} className="mt-2">
              Preview mode · no file will be saved
            </Tx>
          ) : null}
          <View className="mt-3 gap-0.5">
            <View className="flex-row items-center gap-2.5 py-2.5">
              <Feather name="hard-drive" size={17} color={darkMode ? "#FFF" : colors.text.primary} />
              <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">Video Size</Tx>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>{sizeLabel}</Tx>
            </View>
            <View className="flex-row items-center gap-2.5 py-2.5">
              <Feather name="clock" size={17} color={darkMode ? "#FFF" : colors.text.primary} />
              <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">Video Duration</Tx>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>{duration ?? "—"}</Tx>
            </View>
            <Pressable onPress={() => !busy && setQualityOpen(!qualityOpen)} className="flex-row items-center gap-2.5 py-2.5">
              <Feather name="film" size={17} color={darkMode ? "#FFF" : colors.text.primary} />
              <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">Video Quality</Tx>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>{choice === "best" ? "HD" : qualityLabel}</Tx>
              <Feather name={qualityOpen ? "chevron-up" : "chevron-down"} size={16} color={colors.text.muted} />
            </Pressable>
            {qualityOpen ? (
              <View className="mt-1 gap-1.5 rounded-[16px] bg-bg-elevated p-2">
                {CHOICES.map((c) => {
                  const active = choice === c.id;
                  return (
                    <Pressable key={c.id} onPress={() => { setChoice(c.id); setQualityOpen(false); }} className="flex-row items-center gap-2.5 rounded-[12px] px-2.5 py-2.5" style={{ backgroundColor: active ? colors.brand.dim : "transparent" }}>
                      <Tx weight={active ? "bold" : "regular"} style={{ flex: 1, fontSize: 13 }}>{c.label}</Tx>
                      <Tx tone="secondary" style={{ fontSize: 11 }}>{c.sub}</Tx>
                      {active ? <Feather name="check" size={15} color={colors.brand.solid} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
          {error ? (
            <Tx tone="red" weight="medium" style={{ fontSize: 13 }} className="mb-2 mt-1">
              {error}
            </Tx>
          ) : null}
          <View className="mt-3 flex-row gap-2.5">
            <View className="flex-1">
              <VsButton title="Cancel" variant="outline" onPress={() => { clearPending(); close(); }} />
            </View>
            <View className="flex-1">
              <VsButton
                title={busy ? (pct !== null && pct > 0 ? `${pct}%` : "Working…") : "Downloads"}
                onPress={onDownload}
              />
            </View>
          </View>
        </Card>
      </View>
    </View>
  );
}
