import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Card, demoThumbSource, Thumb, Tx, VsButton } from "../components/ui";
import { useApp, type DownloadItem, type MediaKind } from "../store/useApp";
import {
  downloadInstagramStream,
  downloadThumbnail,
  downloadYoutubeStream,
  haptics,
  safeName,
  saveToGallery,
} from "../lib/download";
import {
  backendConfigured,
  formatDuration,
  formatMB,
  wsrv,
  type IgFormat,
  type YtQuality,
} from "../lib/api";
import { colors } from "../../shared/design-tokens";

type ChoiceId = YtQuality | IgFormat | "thumb";

type ChoiceOption = {
  id: ChoiceId;
  label: string;
  sub: string;
  sizeBytes?: number | null;
};

const DEMO_CHOICES: ChoiceOption[] = [
  { id: "best", label: "Best quality", sub: "MP4 · highest available" },
  { id: "1080p", label: "1080p Full HD", sub: "MP4" },
  { id: "720p", label: "720p HD", sub: "MP4" },
  { id: "480p", label: "480p", sub: "MP4 · smaller file" },
  { id: "audio", label: "Audio only", sub: "M4A" },
  { id: "thumb", label: "Thumbnail", sub: "JPG cover image" },
];

const IG_FORMAT_LABELS: Record<IgFormat, { label: string; sub: string }> = {
  original: { label: "Original quality", sub: "Source media" },
  zip: { label: "Carousel ZIP", sub: "All items in original order" },
  pdf: { label: "PDF document", sub: "Images combined in order" },
  audio: { label: "Audio only", sub: "M4A extracted track" },
};

// Video Found bottom sheet: manifest-driven quality picker + direct-to-disk download + resource discovery.
export default function VideoFound() {
  const pending = useApp((s) => s.pending);
  const upsert = useApp((s) => s.upsertHistory);
  const clearPending = useApp((s) => s.clearPending);
  const setCurrentPlayerId = useApp((s) => s.setCurrentPlayerId);
  const setActiveResourceUrl = useApp((s) => s.setActiveResourceUrl);
  const findExistingDownload = useApp((s) => s.findExistingDownload);
  const darkMode = useApp((s) => s.dark);

  const demoMode =
    Boolean(pending?.demo) ||
    !backendConfigured() ||
    (pending?.platform !== "youtube" && pending?.platform !== "instagram");

  const choices = useMemo<ChoiceOption[]>(() => {
    if (!pending || demoMode) return DEMO_CHOICES;
    const list: ChoiceOption[] = [];
    if (pending.platform === "youtube") {
      const manifest = pending.availableQualities;
      if (manifest && manifest.length > 0) {
        for (const q of manifest) {
          list.push({
            id: q.id,
            label: q.label,
            sub: q.sub,
            sizeBytes: q.filesize_approx,
          });
        }
      } else {
        list.push(
          { id: "best", label: "Best quality", sub: "MP4 · highest available" },
          { id: "audio", label: "Audio only", sub: "M4A" }
        );
      }
    } else if (pending.platform === "instagram") {
      const fmts = pending.igMeta?.available_formats ?? ["original"];
      const kind = pending.igMeta?.media_type;
      for (const f of fmts) {
        if (f === "original" && kind === "carousel") continue;
        const meta = IG_FORMAT_LABELS[f];
        list.push({
          id: f,
          label: meta.label,
          sub:
            f === "original" && kind === "image"
              ? "Original JPG/PNG"
              : f === "original" && kind === "video"
              ? "Original MP4"
              : meta.sub,
        });
      }
      if (list.length === 0) {
        list.push({ id: "zip", label: "Carousel ZIP", sub: "All items in original order" });
      }
    }
    if (pending.thumb) {
      list.push({ id: "thumb", label: "Thumbnail", sub: "JPG cover image" });
    }
    return list;
  }, [pending, demoMode]);

  const [choice, setChoice] = useState<ChoiceId>(choices[0]?.id ?? "best");
  const [qualityOpen, setQualityOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pct, setPct] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeChoice = choices.find((c) => c.id === choice) ?? choices[0];
  const existing = pending && !demoMode ? findExistingDownload(pending.url) : undefined;

  const close = () => {
    if (busy) {
      abortRef.current?.abort();
      return;
    }
    router.back();
  };

  if (!pending) {
    return (
      <View className="flex-1 items-center justify-center bg-black/40 px-8">
        <Card className="w-full items-center gap-3 p-6">
          <Tx weight="bold" style={{ fontSize: 15 }}>
            No video selected
          </Tx>
          <VsButton title="Back" onPress={() => router.back()} />
        </Card>
      </View>
    );
  }

  const duration = formatDuration(pending.duration);
  const qualityLabel = activeChoice?.label ?? "Best quality";
  const sizeLabel = demoMode
    ? "8.9 MB"
    : formatMB(activeChoice?.sizeBytes) ?? (pending.igMeta?.media_type === "carousel" ? `${pending.igMeta.media_count} items` : "—");

  const onDownload = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setPct(0);
    const controller = new AbortController();
    abortRef.current = controller;

    const id = Date.now().toString();
    const chosenId = activeChoice?.id ?? choice;
    const base: DownloadItem = {
      id,
      url: pending.url,
      platform: pending.platform,
      status: "downloading",
      progress: 0,
      title: pending.title,
      desc: `${pending.desc} · ${qualityLabel}`,
      thumb: pending.thumb,
      author: pending.author,
      duration: pending.duration,
      demoThumbKey: pending.demoThumbKey,
      at: Date.now(),
    };
    upsert(base);

    if (demoMode) {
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
      let mediaKind: MediaKind = "video";
      let partial = false;
      let partialNote: string | undefined;

      const exportGallery = async (uri: string) => {
        try {
          await saveToGallery(uri);
          inGallery = true;
        } catch {
          inGallery = false;
        }
      };

      if (chosenId === "thumb") {
        if (!pending.thumb) throw new Error("No thumbnail for this media.");
        const dest = await downloadThumbnail(pending.thumb, safeName(pending.title, ".jpg"), onProg);
        localUri = dest.uri;
        size = dest.size;
        mediaKind = "image";
        await exportGallery(dest.uri);
      } else if (pending.platform === "instagram") {
        const igFmt = (chosenId as IgFormat) || "original";
        const ext =
          igFmt === "zip" ? ".zip" : igFmt === "pdf" ? ".pdf" : igFmt === "audio" ? ".m4a" : ".mp4";
        const res = await downloadInstagramStream(
          pending.url,
          igFmt,
          safeName(pending.title, ext),
          undefined,
          onProg,
          controller.signal
        );
        localUri = res.file.uri;
        size = res.file.size;
        partial = res.partial;
        if (res.partial) {
          partialNote = `Saved ${res.mediaCount} of ${res.expectedCount} carousel items.`;
        }
        if (res.mediaType.includes("zip")) mediaKind = "zip";
        else if (res.mediaType.includes("pdf")) mediaKind = "pdf";
        else if (res.mediaType.startsWith("audio/")) mediaKind = "audio";
        else if (res.mediaType.startsWith("image/")) {
          mediaKind = "image";
          await exportGallery(res.file.uri);
        } else {
          mediaKind = "video";
          await exportGallery(res.file.uri);
        }
      } else {
        const ytQuality = (chosenId as YtQuality) || "best";
        const dest = await downloadYoutubeStream(
          pending.url,
          ytQuality,
          safeName(pending.title, ytQuality === "audio" ? ".m4a" : ".mp4"),
          onProg,
          controller.signal
        );
        localUri = dest.uri;
        size = dest.size;
        mediaKind = ytQuality === "audio" ? "audio" : "video";
        if (mediaKind === "video") {
          await exportGallery(dest.uri);
        }
      }

      upsert({
        ...base,
        status: "complete",
        progress: 100,
        localUri,
        size,
        inGallery,
        mediaKind,
        partial,
        partialNote,
      });
      setCurrentPlayerId(id);
      clearPending();
      router.back();
      router.replace("/download-success");
    } catch (e) {
      upsert({ ...base, status: "failed" });
      haptics.error();
      setError(e instanceof Error ? e.message : "Download failed.");
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const openDiscover = () => {
    setActiveResourceUrl(pending.url);
    router.back();
    router.push("/resource-discovery" as any);
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable onPress={busy ? undefined : close} className="absolute inset-0 bg-black/40" />
      <View className="items-center">
        <View style={{ zIndex: 5, elevation: 5 }}>
          <Pressable
            onPress={close}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: colors.brand.navy,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Feather name="x" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
        <Card className="mt-2 w-full rounded-[28px] p-5 pb-8">
          <Tx weight="xbold" style={{ fontSize: 17, textAlign: "center" }}>
            {pending.platform === "instagram" && pending.igMeta?.media_type === "image"
              ? "Post Found"
              : pending.platform === "instagram" && pending.igMeta?.media_type === "carousel"
              ? "Carousel Found"
              : "Video Found"}
          </Tx>
          <View className="mt-4 flex-row items-center gap-3">
            <Thumb
              tint="#FF0000"
              uri={pending.thumb ? wsrv(pending.thumb) : undefined}
              localImage={demoMode ? demoThumbSource(pending.demoThumbKey) : undefined}
              size={72}
            />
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
          ) : existing ? (
            <Tx tone="blue" weight="medium" style={{ fontSize: 12 }} className="mt-2">
              Already downloaded on this device · downloading again creates a new copy
            </Tx>
          ) : null}
          <View className="mt-3 gap-0.5">
            <View className="flex-row items-center gap-2.5 py-2.5">
              <Feather name="hard-drive" size={17} color={darkMode ? "#FFF" : colors.text.primary} />
              <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">
                {pending.igMeta?.media_type === "carousel" ? "Items / Size" : "Media Size"}
              </Tx>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>
                {sizeLabel}
              </Tx>
            </View>
            <View className="flex-row items-center gap-2.5 py-2.5">
              <Feather name="clock" size={17} color={darkMode ? "#FFF" : colors.text.primary} />
              <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">
                Duration
              </Tx>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>
                {duration ?? "—"}
              </Tx>
            </View>
            <Pressable
              onPress={() => !busy && setQualityOpen(!qualityOpen)}
              className="flex-row items-center gap-2.5 py-2.5"
            >
              <Feather name="film" size={17} color={darkMode ? "#FFF" : colors.text.primary} />
              <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">
                Format & Quality
              </Tx>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }}>
                {qualityLabel}
              </Tx>
              <Feather name={qualityOpen ? "chevron-up" : "chevron-down"} size={16} color={colors.text.muted} />
            </Pressable>
            {qualityOpen ? (
              <View className="mt-1 gap-1.5 rounded-[16px] bg-bg-elevated p-2">
                {choices.map((c) => {
                  const active = activeChoice?.id === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => {
                        setChoice(c.id);
                        setQualityOpen(false);
                      }}
                      className="flex-row items-center gap-2.5 rounded-[12px] px-2.5 py-2.5"
                      style={{ backgroundColor: active ? colors.brand.dim : "transparent" }}
                    >
                      <Tx weight={active ? "bold" : "regular"} style={{ flex: 1, fontSize: 13 }}>
                        {c.label}
                      </Tx>
                      <Tx tone="secondary" style={{ fontSize: 11 }}>
                        {c.sizeBytes ? `${c.sub} · ${formatMB(c.sizeBytes)}` : c.sub}
                      </Tx>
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
              <VsButton
                title={busy ? "Stop" : "Cancel"}
                variant="outline"
                onPress={() => {
                  if (busy) {
                    abortRef.current?.abort();
                  } else {
                    clearPending();
                    close();
                  }
                }}
              />
            </View>
            <View className="flex-1">
              <VsButton
                title={busy ? (pct !== null && pct > 0 ? `${pct}%` : "Working…") : "Downloads"}
                onPress={onDownload}
              />
            </View>
          </View>
          {pending.platform === "instagram" && !demoMode ? (
            <View className="mt-2.5">
              <VsButton
                title="Discover Resources & AI Guide"
                variant="outline"
                onPress={openDiscover}
              />
            </View>
          ) : null}
        </Card>
      </View>
    </View>
  );
}
