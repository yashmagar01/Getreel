import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Card, Screen, Thumb, TopBar, Tx, Wordmark, soon } from "../../components/ui";
import { useApp } from "../../store/useApp";
import { pasteUrl, haptics } from "../../lib/download";
import { detectPlatform, healthDetailed, wsrv, ytInfo, type HealthState } from "../../lib/api";
import { colors } from "../../../shared/design-tokens";

const QUICK: { icon: React.ComponentProps<typeof Feather>["name"]; label: string; act: () => void }[] = [
  { icon: "globe", label: "Open Browser", act: () => WebBrowser.openBrowserAsync("https://www.youtube.com/") },
  { icon: "download", label: "How to Download", act: () => soon("How to Download") },
  { icon: "message-circle", label: "FAQ", act: () => soon("FAQ") },
  { icon: "star", label: "Upgrade to Premium", act: () => router.push("/premium") },
];

// Home: YouTube-only Convert → metadata → Video Found sheet.
export default function Home() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [backend, setBackend] = useState<HealthState | null>(null);
  const pushRecent = useApp((s) => s.pushRecent);
  const setPending = useApp((s) => s.setPending);
  const history = useApp((s) => s.history);
  const darkMode = useApp((s) => s.dark);

  useEffect(() => {
    healthDetailed().then(setBackend);
  }, []);

  const convert = async () => {
    const t = url.trim();
    if (!t || busy) return;
    if (!detectPlatform(t)) {
      setError("Paste a YouTube link to start — watch, shorts, or youtu.be.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      pushRecent(t);
      haptics.fetch();
      const m = await ytInfo(t);
      setPending({
        url: t,
        platform: "youtube",
        title: m.title || "YouTube video",
        desc: m.uploader || "YouTube",
        thumb: m.thumbnail ?? undefined,
        duration: m.duration ?? undefined,
      });
      router.push("/video-found");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't fetch video info.");
    } finally {
      setBusy(false);
    }
  };

  const recent = history.slice(0, 2);
  return (
    <Screen>
      <TopBar center={<Wordmark />} />
      <View className="mt-2 flex-1 px-5 pb-32">
        <Tx tone="secondary" style={{ fontSize: 13 }}>
          Welcome
        </Tx>
        <Tx weight="xbold" style={{ fontSize: 28, lineHeight: 34 }}>
          YouTube Video{"\n"}Downloader
        </Tx>
        {backend && !backend.ok && (
          <Card className="mt-3 p-3.5">
            <Tx tone="red" weight="medium" style={{ fontSize: 13 }}>
              Backend unreachable. {backend.reason}
            </Tx>
          </Card>
        )}
        <Card className="mt-4 overflow-hidden p-0">
          <View className="flex-row items-center gap-2.5 p-4">
            <Feather name="link" size={19} color={colors.brand.navy} />
            <TextInput
              value={url}
              onChangeText={setUrl}
              placeholder="Paste your YouTube link here"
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
            style={{ backgroundColor: url.trim() && !busy ? colors.brand.navy : "#9AA0AE" }}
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
                <Feather name={q.icon} size={19} color={darkMode ? "#FFF" : colors.text.primary} />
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
                  <Thumb tint="#FF0000" uri={d.thumb ? wsrv(d.thumb) : undefined} size={56} />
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
      </View>
    </Screen>
  );
}
