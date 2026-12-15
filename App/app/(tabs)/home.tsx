import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Card, demoThumbSource, Screen, Thumb, TopBar, Tx, Wordmark } from "../../components/ui";
import { useApp } from "../../store/useApp";
import { pasteUrl, haptics } from "../../lib/download";
import { backendConfigured, detectPlatform, igInfo, wsrv, ytInfo } from "../../lib/api";
import { colors } from "../../../shared/design-tokens";

const QUICK: { icon: React.ComponentProps<typeof Feather>["name"]; crown?: boolean; label: string; act: () => void }[] = [
  { icon: "globe", label: "Open Browser", act: () => WebBrowser.openBrowserAsync("https://www.instagram.com/") },
  { icon: "info", label: "How to Download", act: () => router.push({ pathname: "/help", params: { tab: "how" } } as any) },
  { icon: "message-circle", label: "FAQ", act: () => router.push({ pathname: "/help", params: { tab: "faq" } } as any) },
  { icon: "star", crown: true, label: "Upgrade to Premium", act: () => router.push("/premium") },
];

// Home: supported links → metadata preview → Video Found sheet.
export default function Home() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pushRecent = useApp((s) => s.pushRecent);
  const setPending = useApp((s) => s.setPending);
  const history = useApp((s) => s.history);
  const darkMode = useApp((s) => s.dark);

  const demoMode = !backendConfigured();

  const convert = async () => {
    const t = url.trim();
    if (!t || busy) return;
    if (!detectPlatform(t)) {
      setError("Paste a YouTube, Instagram Reel, or TikTok link to start.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      pushRecent(t);
      haptics.fetch();
      const platform = detectPlatform(t);
      const demoThumbs = ["travel", "food", "city"] as const;
      const demoThumbKey = demoThumbs[Array.from(t).reduce((sum, char) => sum + char.charCodeAt(0), 0) % demoThumbs.length];

      if (demoMode || platform === "tiktok" || !platform) {
        setPending({
          url: t,
          platform: platform ?? "youtube",
          title: t.includes("instagram") ? "Instagram Reel preview" : t.includes("tiktok") ? "TikTok video preview" : "YouTube video preview",
          desc: "Demo creator",
          demo: true,
          author: "Demo creator",
          duration: 24,
          demoThumbKey,
        });
      } else if (platform === "instagram") {
        const m = await igInfo(t);
        setPending({
          url: t,
          platform: "instagram",
          title: m.title || `Instagram ${m.media_type}`,
          desc: m.uploader ? `@${m.uploader} · ${m.media_type}` : `Instagram · ${m.media_type}`,
          demo: false,
          author: m.uploader || "Instagram creator",
          thumb: m.thumbnail ?? undefined,
          duration: m.duration ?? undefined,
          igMeta: m,
        });
      } else {
        const m = await ytInfo(t);
        setPending({
          url: t,
          platform: "youtube",
          title: m.title || "YouTube video",
          desc: m.uploader || (m.is_short ? "YouTube Shorts" : "YouTube"),
          demo: false,
          author: m.uploader || "YouTube creator",
          thumb: m.thumbnail ?? undefined,
          duration: m.duration ?? undefined,
          availableQualities: m.available_qualities,
        });
      }
      router.push("/video-found");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't fetch video info.");
    } finally {
      setBusy(false);
    }
  };

  const recent = history.slice(0, 1);
  return (
    <Screen>
      <TopBar center={<Wordmark />} />
      <ScrollView className="mt-2 flex-1 px-5" contentContainerStyle={{ paddingBottom: 120 }}>
        <Tx tone="secondary" style={{ fontSize: 13 }}>
          Welcome
        </Tx>
        <Tx weight="medium" style={{ fontSize: 20, lineHeight: 25 }}>
          Instagram Video{"\n"}Downloader
        </Tx>
        <Card className="mt-4 overflow-hidden p-0">
          <View className="flex-row items-center gap-2.5 p-4">
            <Feather name="link" size={19} color={colors.brand.navy} />
            <TextInput
              value={url}
              onChangeText={setUrl}
              placeholder="Paste a video link here"
              placeholderTextColor={colors.text.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: darkMode ? "#FFF" : colors.text.primary }}
              className="flex-1"
            />
            {url ? (
              <Pressable onPress={() => setUrl("")}>
                <Feather name="x" size={18} color={colors.text.muted} />
              </Pressable>
            ) : (
              <Pressable
                onPress={async () => {
                  const clip = await pasteUrl();
                  if (clip) setUrl(clip);
                }}
              >
                <Feather name="clipboard" size={18} color={colors.brand.solid} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={convert}
            disabled={!url.trim() || busy}
            style={{ backgroundColor: colors.brand.navy }}
            className="h-[52px] items-center justify-center"
          >
            <Tx tone="white" weight="bold" style={{ fontSize: 15 }}>
              {busy ? "Finding video…" : "Convert"}
            </Tx>
          </Pressable>
        </Card>
        {error ? (
          <Tx tone="red" weight="medium" style={{ fontSize: 13 }} className="mt-2">
            {error}
          </Tx>
        ) : null}
        <Tx weight="bold" style={{ fontSize: 15 }} className="mb-2.5 mt-5">
          Quick Links
        </Tx>
        <View className="gap-2.5">
          {QUICK.map((q) => (
            <Pressable key={q.label} onPress={q.act}>
              <Card className="flex-row items-center gap-3 px-4 py-3.5">
                {q.crown ? (
                  <MaterialCommunityIcons name="crown-outline" size={19} color={darkMode ? "#FFF" : colors.text.primary} />
                ) : (
                  <Feather name={q.icon} size={19} color={darkMode ? "#FFF" : colors.text.primary} />
                )}
                <Tx weight="medium" style={{ fontSize: 14 }}>
                  {q.label}
                </Tx>
              </Card>
            </Pressable>
          ))}
        </View>
        <Tx weight="bold" style={{ fontSize: 15 }} className="mb-2.5 mt-5">
          Recent Downloads
        </Tx>
        {recent.length === 0 ? (
          <Tx tone="secondary" style={{ fontSize: 13 }}>
            Nothing yet — paste a link above.
          </Tx>
        ) : (
          <View className="gap-2.5">
            {recent.map((d) => (
              <Pressable key={d.id} onPress={() => router.push("/downloads")}>
                <Card className="flex-row items-center gap-3 p-3">
                  <Thumb tint="#FF0000" uri={d.thumb ? wsrv(d.thumb) : undefined} localImage={d.demo ? demoThumbSource(d.demoThumbKey) : undefined} size={56} />
                  <View className="flex-1">
                    <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
                      {d.title || "Untitled video"}
                    </Tx>
                    <Tx tone="secondary" numberOfLines={1} style={{ fontSize: 12 }}>
                      {d.desc || d.url}
                    </Tx>
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
