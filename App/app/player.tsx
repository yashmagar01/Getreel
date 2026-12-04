import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { Pressable, Share, View } from "react-native";
import { IconBtn, Screen, Thumb, Tx, VsButton, soon } from "../components/ui";
import { useApp } from "../store/useApp";
import { wsrv } from "../lib/api";
import { colors } from "../../shared/design-tokens";

// Player: plays the downloaded file. No item yet → empty state (no demo content).
export default function Player() {
  const item = useApp((s) => s.history.find((h) => h.id === s.currentPlayerId));
  const history = useApp((s) => s.history);
  const setCurrent = useApp((s) => s.setCurrentPlayerId);
  const darkMode = useApp((s) => s.dark);
  const list = history.filter((h) => h.status === "complete" && h.id !== item?.id);

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-1 pt-2">
        <IconBtn onPress={() => router.back()}>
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
  list,
}: {
  title: string;
  author: string;
  tint: string;
  thumb?: string;
  localUri?: string;
  list: ReturnType<typeof useApp.getState>["history"];
}) {
  const setCurrent = useApp((s) => s.setCurrentPlayerId);
  const darkMode = useApp((s) => s.dark);
  // ponytail: hooks can't run conditionally — player mounts only when localUri exists.
  const player = useVideoPlayer(localUri ?? "", (p) => {
    p.showNowPlayingNotification = false;
  });
  return (
    <View className="mt-2 flex-1 px-5">
      {localUri ? (
        <View className="overflow-hidden rounded-[20px] bg-black">
          <VideoView player={player} nativeControls fullscreenOptions={{ enable: true }} style={{ width: "100%", aspectRatio: 16 / 9 }} />
        </View>
      ) : (
        <View className="items-center gap-2 rounded-[20px] bg-black/5 py-10">
          <Thumb tint={tint} uri={thumb} size={72} />
          <Tx tone="secondary" style={{ fontSize: 13 }}>
            Saved to gallery — open the full file from your photos app.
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
            { icon: "share-2", act: () => Share.share({ message: `Watch ${title} via Getreel` }) },
            { icon: "download", act: () => soon("Save to gallery") },
            { icon: "film", act: () => soon("Details") },
            { icon: "music", act: () => soon("Extract audio") },
            { icon: "copy", act: () => soon("Copy link") },
            { icon: "more-horizontal", act: () => soon("More") },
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
                <Thumb tint="#FF0000" uri={d.thumb ? wsrv(d.thumb) : undefined} size={56} />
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
    </View>
  );
}
