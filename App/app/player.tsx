import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { Alert, Image, ImageBackground, Pressable, ScrollView, Share, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { demoThumbSource, IconBtn, Screen, Thumb, Tx, VsButton } from "../components/ui";
import { useApp, type MediaKind } from "../store/useApp";
import { wsrv } from "../lib/api";
import { colors } from "../../shared/design-tokens";

// Player: plays saved files and offers an interactive timeline for backend-free previews.
export default function Player() {
  const item = useApp((s) => s.history.find((h) => h.id === s.currentPlayerId));
  const history = useApp((s) => s.history);
  const setCurrent = useApp((s) => s.setCurrentPlayerId);
  const darkMode = useApp((s) => s.dark);
  const list = history.filter((h) => h.status === "complete" && h.id !== item?.id);

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-1 pt-2">
        <IconBtn onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}>
          <Feather name="chevron-left" size={22} color={darkMode ? "#FFF" : colors.text.primary} />
        </IconBtn>
        <Tx weight="xbold" style={{ fontSize: 17 }}>
          Video Player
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
          title={item.title || "Untitled video"}
          author={item.author || "Unknown"}
          tint="#FF0000"
          thumb={item.thumb ? wsrv(item.thumb) : undefined}
          localUri={item.localUri}
          mediaKind={item.mediaKind}
          demo={item.demo}
          url={item.url}
          duration={item.duration}
          demoThumbKey={item.demoThumbKey}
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
  demo,
  url,
  duration,
  demoThumbKey,
  list,
}: {
  title: string;
  author: string;
  tint: string;
  thumb?: string;
  localUri?: string;
  mediaKind?: MediaKind;
  demo?: boolean;
  url: string;
  duration?: number | null;
  demoThumbKey?: "travel" | "food" | "city";
  list: ReturnType<typeof useApp.getState>["history"];
}) {
  const setCurrent = useApp((s) => s.setCurrentPlayerId);
  const darkMode = useApp((s) => s.dark);
  const demoImage = demoThumbSource(demoThumbKey);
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
        demoImage ? (
          <ImageBackground
            source={demoImage}
            resizeMode="cover"
            imageStyle={{ borderRadius: 20 }}
            style={{ width: "100%", aspectRatio: 16 / 9, justifyContent: "center", alignItems: "center", overflow: "hidden" }}
          >
            <View className="absolute inset-0 bg-black/20" />
            <PreviewControls duration={duration ?? 24} />
          </ImageBackground>
        ) : (
          <View className="items-center gap-2 rounded-[20px] bg-black/5 py-10">
            <Thumb tint={tint} uri={thumb} size={72} />
            <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }}>
              {demo ? "Preview record · connect a backend to play downloaded media." : "Saved to gallery — open the full file from your photos app."}
            </Tx>
          </View>
        )
      )}
      <View className="mt-3 flex-row items-center gap-2.5">
        <Thumb tint={tint} uri={thumb} localImage={demo ? demoImage : undefined} size={44} />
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
            { icon: "share-2", act: () => Share.share({ message: `Watch ${title} via Getreel` }) },
            { icon: "download", act: () => Alert.alert("Save to Gallery", demo ? "This is a demo preview. Connect a backend to save the video file." : "The saved media is available in the Getreel album.") },
            { icon: "film", act: () => Alert.alert("Video details", `${title}\n${author}\n${duration ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, "0")}` : "Duration unavailable"}`) },
            { icon: "music", act: () => Alert.alert("Audio only", "Choose Audio only from the quality list when you fetch a video.") },
            { icon: "copy", act: async () => { await Clipboard.setStringAsync(url); Alert.alert("Link copied", "Video link copied to clipboard."); } },
            { icon: "more-horizontal", act: () => Share.share({ message: `${title}\n${url}` }) },
          ] as const
        ).map((a, i) => (
          <IconBtn key={i} size={46} onPress={a.act}>
            <Feather name={a.icon} size={19} color={darkMode ? "#FFF" : colors.text.primary} />
          </IconBtn>
        ))}
      </View>
      <Tx weight="bold" style={{ fontSize: 15 }} className="mb-2.5 mt-4">
        Downloaded Videos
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
                <Thumb tint="#FF0000" uri={d.thumb ? wsrv(d.thumb) : undefined} localImage={d.demo ? demoThumbSource(d.demoThumbKey) : undefined} size={56} />
                <View className="flex-1">
                  <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
                    {d.title || "Untitled video"}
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

function PreviewControls({ duration }: { duration: number }) {
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [trackWidth, setTrackWidth] = useState(1);

  useEffect(() => {
    if (!playing) return;
    if (position >= duration) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setPosition(position + 1), 1000);
    return () => clearTimeout(timer);
  }, [duration, playing, position]);

  const seek = (x: number) => setPosition(Math.max(0, Math.min(duration, Math.round((x / trackWidth) * duration))));
  const stamp = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const progress = duration > 0 ? position / duration : 0;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? "Pause preview" : "Play preview"}
        onPress={() => {
          if (position >= duration) setPosition(0);
          setPlaying((value) => !value);
        }}
      >
        <Feather name={playing ? "pause-circle" : "play-circle"} size={58} color="#FFFFFF" />
      </Pressable>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.55)" }} className="px-3 py-2">
        <View className="flex-row items-center justify-center gap-8 pb-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Back 10 seconds" onPress={() => setPosition((value) => Math.max(0, value - 10))}>
            <Feather name="rewind" size={18} color="#FFFFFF" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Pause preview" : "Play preview"} onPress={() => setPlaying((value) => !value)}>
            <Feather name={playing ? "pause" : "play"} size={19} color="#FFFFFF" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Forward 10 seconds" onPress={() => setPosition((value) => Math.min(duration, value + 10))}>
            <Feather name="fast-forward" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
        <View className="flex-row items-center gap-2">
          <Tx tone="white" style={{ fontSize: 11 }}>{stamp(position)}</Tx>
          <Pressable
            accessibilityRole="adjustable"
            accessibilityLabel="Preview position"
            onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
            onPress={(event) => seek(event.nativeEvent.locationX)}
            className="h-5 flex-1 justify-center"
          >
            <View className="h-1 overflow-hidden rounded-pill bg-white/45">
              <View style={{ width: `${progress * 100}%`, backgroundColor: "#FFFFFF" }} className="h-full rounded-pill" />
            </View>
          </Pressable>
          <Tx tone="white" style={{ fontSize: 11 }}>{stamp(duration)}</Tx>
        </View>
      </View>
    </>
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
