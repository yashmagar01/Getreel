import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { Alert, Image, Pressable, ScrollView, Share, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { IconBtn, Screen, Thumb, Tx, VsButton } from "../components/ui";
import { saveToGallery } from "../lib/download";
import { useApp, type MediaKind } from "../store/useApp";
import { wsrv } from "../lib/api";
import { colors } from "../../shared/design-tokens";

// Player: plays locally saved video/audio and previews saved images/archives.
export default function Player() {
  const item = useApp((s) => s.history.find((h) => h.id === s.currentPlayerId));
  const history = useApp((s) => s.history);
  const darkMode = useApp((s) => s.dark);
  const list = history.filter((h) => h.status === "complete" && h.id !== item?.id);

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-1 pt-2">
        <IconBtn onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}>
          <Feather name="chevron-left" size={22} color={darkMode ? "#FFF" : colors.text.primary} />
        </IconBtn>
        <Tx weight="xbold" style={{ fontSize: 17 }}>
          Media Player
        </Tx>
        <IconBtn onPress={() => router.push("/premium")}>
          <MaterialCommunityIcons name="crown-outline" size={20} color={darkMode ? "#FFF" : colors.text.primary} />
        </IconBtn>
      </View>
      {!item ? (
        <View className="flex-1 items-center justify-center gap-3 px-8">
          <Tx weight="bold" style={{ fontSize: 16, textAlign: "center" }}>
            Nothing to play yet
          </Tx>
          <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }}>
            Download a video first — then it plays here.
          </Tx>
          <View className="mt-2 w-full">
            <VsButton title="Go to Home" onPress={() => router.replace("/home")} />
          </View>
        </View>
      ) : (
        <LoadedPlayer
          title={item.title || "Untitled media"}
          author={item.author || "Unknown"}
          tint="#FF0000"
          thumb={item.thumb ? wsrv(item.thumb) : undefined}
          localUri={item.localUri}
          mediaKind={item.mediaKind}
          platform={item.platform}
          url={item.url}
          duration={item.duration}
          list={list}
        />
      )}
    </Screen>
  );
}

function LoadedPlayer({
  title,
  author,
  tint,
  thumb,
  localUri,
  mediaKind,
  platform,
  url,
  duration,
  list,
}: {
  title: string;
  author: string;
  tint: string;
  thumb?: string;
  localUri?: string;
  mediaKind?: MediaKind;
  platform?: "youtube" | "instagram";
  url: string;
  duration?: number | null;
  list: ReturnType<typeof useApp.getState>["history"];
}) {
  const setCurrent = useApp((s) => s.setCurrentPlayerId);
  const darkMode = useApp((s) => s.dark);
  return (
    <ScrollView className="mt-2 flex-1 px-5" contentContainerStyle={{ paddingBottom: 28 }}>
      {localUri ? (
        mediaKind === "image" ? (
          <Image
            source={{ uri: localUri }}
            resizeMode="contain"
            style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.06)" }}
          />
        ) : mediaKind === "zip" || mediaKind === "pdf" ? (
          <View className="items-center gap-3 rounded-[20px] bg-black/5 px-6 py-10">
            <Feather name={mediaKind === "zip" ? "archive" : "file-text"} size={36} color={colors.brand.solid} />
            <Tx weight="bold" style={{ fontSize: 15, textAlign: "center" }}>
              {mediaKind === "zip" ? "Carousel ZIP Archive Saved" : "PDF Document Saved"}
            </Tx>
            <Tx tone="secondary" style={{ fontSize: 12, textAlign: "center" }}>
              Stored locally on your device. Tap Share below to open or export it.
            </Tx>
          </View>
        ) : (
          <OfflineVideo uri={localUri} />
        )
      ) : (
        <View className="items-center gap-2 rounded-[20px] bg-black/5 px-6 py-10">
          <Thumb tint={tint} uri={thumb} size={72} />
          <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }}>
            Local media file is unavailable on this device. Re-download from Downloads if needed.
          </Tx>
        </View>
      )}
      <View className="mt-3 flex-row items-center gap-2.5">
        <Thumb tint={tint} uri={thumb} size={44} />
        <View className="flex-1">
          <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
            {title}
          </Tx>
          <View className="flex-row items-center gap-1">
            <MaterialCommunityIcons name="check-decagram" size={14} color={colors.platform.verified} />
            <Tx tone="secondary" style={{ fontSize: 12 }}>
              {author}
            </Tx>
          </View>
        </View>
      </View>
      <View className="mt-3 flex-row justify-between">
        {(
          [
            { icon: "share-2", act: () => Share.share({ message: `Watch ${title} via Getreel\n${url}` }) },
            {
              icon: "download",
              act: async () => {
                if (!localUri) {
                  Alert.alert("Unavailable", "No local file found to export.");
                  return;
                }
                try {
                  await saveToGallery(localUri, platform);
                  Alert.alert("Saved to Gallery", "Added to your phone's Movies / Gallery.");
                } catch (e) {
                  Alert.alert("Gallery export failed", e instanceof Error ? e.message : "Permission denied.");
                }
              },
            },
            { icon: "film", act: () => Alert.alert("Media details", `${title}\n${author}\n${duration ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, "0")}` : "Duration unavailable"}`) },
            { icon: "music", act: () => Alert.alert("Audio only", "Choose Audio only from the format list when fetching a video or Reel.") },
            { icon: "copy", act: async () => { await Clipboard.setStringAsync(url); Alert.alert("Link copied", "Media link copied to clipboard."); } },
            { icon: "more-horizontal", act: () => Share.share({ message: `${title}\n${url}` }) },
          ] as const
        ).map((a, i) => (
          <IconBtn key={i} size={46} onPress={a.act}>
            <Feather name={a.icon} size={19} color={darkMode ? "#FFF" : colors.text.primary} />
          </IconBtn>
        ))}
      </View>
      <Tx weight="bold" style={{ fontSize: 15 }} className="mb-2.5 mt-4">
        Downloaded Media
      </Tx>
      {list.length === 0 ? (
        <Tx tone="secondary" style={{ fontSize: 13 }}>
          No other downloads yet.
        </Tx>
      ) : (
        <View className="gap-2.5 pb-8">
          {list.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => {
                setCurrent(d.id);
                router.replace("/player");
              }}
            >
              <View className="flex-row items-center gap-3 rounded-[16px] px-1 py-1.5">
                <Thumb tint="#FF0000" uri={d.thumb ? wsrv(d.thumb) : undefined} size={56} />
                <View className="flex-1">
                  <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
                    {d.title || "Untitled media"}
                  </Tx>
                  <Tx tone="secondary" numberOfLines={1} style={{ fontSize: 12 }}>
                    {d.desc || d.url}
                  </Tx>
                </View>
                <Feather name="more-vertical" size={20} color={colors.text.muted} />
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function OfflineVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.showNowPlayingNotification = false;
  });
  return (
    <View className="overflow-hidden rounded-[20px] bg-black">
      <VideoView player={player} nativeControls fullscreenOptions={{ enable: true }} style={{ width: "100%", aspectRatio: 16 / 9 }} />
    </View>
  );
}
