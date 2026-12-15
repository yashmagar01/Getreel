import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Card, demoThumbSource, Screen, Thumb, TopBar, Tx, dark } from "../../components/ui";
import { useApp, type DownloadItem } from "../../store/useApp";
import { formatMB, wsrv } from "../../lib/api";
import { colors } from "../../../shared/design-tokens";

const FILTERS = ["All", "Complete", "Failed"] as const;

function dayLabel(at: number) {
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function Row({ item }: { item: DownloadItem }) {
  const setCurrent = useApp((s) => s.setCurrentPlayerId);
  const setPending = useApp((s) => s.setPending);
  const setActiveResourceUrl = useApp((s) => s.setActiveResourceUrl);
  const darkMode = useApp((s) => s.dark);
  const removeDownload = useApp((s) => s.removeDownload);
  const open = () => {
    setCurrent(item.id);
    router.push("/player");
  };
  const retry = () => {
    setPending({
      url: item.url,
      platform: item.platform,
      title: item.title || "Untitled video",
      desc: item.desc || item.url,
      demo: item.demo,
      thumb: item.thumb,
      author: item.author,
      duration: item.duration,
      demoThumbKey: item.demoThumbKey,
    });
    router.push("/video-found");
  };
  return (
    <Pressable onPress={open}>
      <Card className="flex-row items-center gap-3 p-3">
        <Thumb tint="#FF0000" uri={item.thumb ? wsrv(item.thumb) : undefined} localImage={item.demo ? demoThumbSource(item.demoThumbKey) : undefined} size={60} />
        <View className="flex-1">
          <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
            {item.title || "Untitled video"}
          </Tx>
          <Tx tone="secondary" numberOfLines={1} style={{ fontSize: 12 }}>
            {item.desc || item.url}
          </Tx>
          {item.status === "downloading" ? (
            <View className="mt-1.5 flex-row items-center gap-2">
              <View className="h-1.5 flex-1 overflow-hidden rounded-pill bg-black/10">
                <View
                  style={{ width: `${item.progress}%`, backgroundColor: colors.brand.solid }}
                  className="h-full rounded-pill"
                />
              </View>
              <Tx tone="blue" weight="medium" style={{ fontSize: 12 }}>
                {item.bytes ? `${formatMB(item.bytes)} downloaded` : "Downloading…"}
              </Tx>
            </View>
          ) : item.status === "failed" ? (
            <Tx tone="red" weight="bold" style={{ fontSize: 12 }} className="mt-0.5">
              Failed — tap retry
            </Tx>
          ) : (
            <Tx tone="secondary" style={{ fontSize: 12 }} className="mt-0.5">
              {item.demo
                ? "Demo preview · no file saved"
                : item.partialNote
                ? item.partialNote
                : formatMB(item.size) ?? "Saved locally"}
            </Tx>
          )}
        </View>
        {item.status === "downloading" ? (
          <Pressable onPress={(event) => { event.stopPropagation(); Alert.alert("Download in progress", "Pause and resume will be available with the connected download service."); }}>
            <Feather name="pause-circle" size={22} color={colors.text.muted} />
          </Pressable>
        ) : item.status === "failed" ? (
          <Pressable onPress={(event) => { event.stopPropagation(); retry(); }}>
            <Feather name="rotate-ccw" size={20} color={colors.accent.red} />
          </Pressable>
        ) : (
          <Pressable onPress={(event) => {
            event.stopPropagation();
            const actions: { text: string; style?: "cancel" | "destructive"; onPress?: () => void }[] = [
              { text: "Cancel", style: "cancel" },
              ...(item.platform === "instagram" && !item.demo
                ? [
                    {
                      text: "Discover Resources",
                      onPress: () => {
                        setActiveResourceUrl(item.url);
                        router.push("/resource-discovery" as any);
                      },
                    },
                  ]
                : []),
              { text: "Remove & delete file", style: "destructive", onPress: () => removeDownload(item.id) },
            ];
            Alert.alert(item.title || "Download options", "Choose an action", actions);
          }}>
            <Feather name="more-vertical" size={20} color={darkMode ? dark.sub : colors.text.muted} />
          </Pressable>
        )}
      </Card>
    </Pressable>
  );
}

// Downloads: real history (All/Complete/Failed), live progress, retry.
export default function Downloads() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const history = useApp((s) => s.history);
  const items = history.filter((d) =>
    filter === "All" ? true : filter === "Complete" ? d.status === "complete" : d.status === "failed"
  );
  const dates = [...new Set(items.map((d) => dayLabel(d.at)))];
  return (
    <Screen>
      <TopBar
        center={
          <Tx weight="xbold" style={{ fontSize: 17 }}>
            Downloads
          </Tx>
        }
      />
      <ScrollView className="mt-2 flex-1 px-5" contentContainerStyle={{ paddingBottom: 120 }}>
        <View className="flex-row gap-2.5">
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={active ? { backgroundColor: colors.brand.navy } : undefined}
                className={`flex-1 items-center rounded-pill border py-2.5 ${active ? "border-transparent" : "border-black/15"}`}
              >
                <Tx tone={active ? "white" : "primary"} weight="bold" style={{ fontSize: 13 }}>
                  {f}
                </Tx>
              </Pressable>
            );
          })}
        </View>
        {items.length === 0 ? (
          <Card className="mt-4 items-center p-6">
            <Tx tone="secondary" style={{ fontSize: 13 }}>
              {filter === "All" ? "No downloads yet — paste a link on Home." : `Nothing ${filter.toLowerCase()} yet.`}
            </Tx>
          </Card>
        ) : (
          dates.map((date) => (
            <View key={date}>
              <Tx tone="secondary" weight="medium" style={{ fontSize: 13 }} className="mb-2.5 mt-4">
                {date}
              </Tx>
              <View className="gap-2.5">
                {items
                  .filter((d) => dayLabel(d.at) === date)
                  .map((d) => (
                    <Row key={d.id} item={d} />
                  ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
