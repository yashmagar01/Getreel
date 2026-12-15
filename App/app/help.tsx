import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Switch, View } from "react-native";
import { Card, IconBtn, Logo, Screen, Tx, VsButton } from "../components/ui";
import { useApp } from "../store/useApp";
import { colors } from "../../shared/design-tokens";

const FAQ = [
  ["How do I download a video?", "Copy a supported video link, paste it on Home, choose a quality, then tap Downloads."],
  ["Which links are supported?", "The demo recognizes YouTube, Instagram Reels and TikTok links. Live YouTube downloads need a connected backend; Instagram and TikTok are preview-only until their services are integrated."],
  ["Where are my downloads saved?", "Real downloads are saved to the VidSave album when gallery access is available. Demo downloads are preview records only."],
  ["Can I watch videos offline?", "Downloaded files can be played from the Player screen. Demo records do not contain media files."],
];

export default function Help() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const dark = useApp((s) => s.dark);
  const setDark = useApp((s) => s.setDark);
  const clearHistory = useApp((s) => s.clearHistory);
  const title = tab === "how" ? "How to Use" : tab === "faq" ? "FAQ" : tab === "settings" ? "Settings" : "About VidSave";
  return (
    <Screen>
      <View className="flex-row items-center gap-3 px-5 pb-3 pt-2">
        <IconBtn onPress={() => router.back()}>
          <Feather name="chevron-left" size={22} color={dark ? "#FFF" : colors.text.primary} />
        </IconBtn>
        <Tx weight="xbold" style={{ fontSize: 18 }}>{title}</Tx>
      </View>
      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 36 }}>
        {tab === "how" ? (
          <View className="gap-3 pt-2">
            {[
              ["01", "Copy a video link", "Copy a public link from YouTube, Instagram or TikTok."],
              ["02", "Paste and preview", "Paste the link on Home and tap Convert to see its details."],
              ["03", "Choose your quality", "Pick the format and resolution that works for you."],
              ["04", "Save and play", "Track progress in Downloads, then open saved videos in the player."],
            ].map(([number, heading, body]) => (
              <Card key={number} className="flex-row gap-3 p-4">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-brand"><Tx tone="white" weight="bold">{number}</Tx></View>
                <View className="flex-1"><Tx weight="bold" style={{ fontSize: 15 }}>{heading}</Tx><Tx tone="secondary" style={{ fontSize: 13 }} className="mt-1">{body}</Tx></View>
              </Card>
            ))}
          </View>
        ) : null}
        {tab === "faq" ? (
          <View className="gap-2.5 pt-2">
            {FAQ.map(([question, answer], i) => (
              <Pressable key={question} onPress={() => setOpenFaq(openFaq === i ? null : i)}>
                <Card className="p-4">
                  <View className="flex-row items-center justify-between gap-3"><Tx weight="bold" style={{ flex: 1, fontSize: 14 }}>{question}</Tx><Feather name={openFaq === i ? "minus" : "plus"} size={18} color={colors.brand.solid} /></View>
                  {openFaq === i ? <Tx tone="secondary" style={{ fontSize: 13, lineHeight: 19 }} className="mt-2">{answer}</Tx> : null}
                </Card>
              </Pressable>
            ))}
          </View>
        ) : null}
        {tab === "settings" ? (
          <View className="gap-3 pt-2">
            <Card className="flex-row items-center gap-3 p-4"><Feather name="moon" size={19} color={dark ? "#FFF" : colors.text.primary} /><Tx weight="medium" style={{ flex: 1, fontSize: 14 }}>Dark appearance</Tx><Switch value={dark} onValueChange={setDark} trackColor={{ true: colors.brand.solid }} /></Card>
            <Pressable onPress={() => Alert.alert("Clear download history?", "This removes the saved list from this device.", [{ text: "Cancel", style: "cancel" }, { text: "Clear history", style: "destructive", onPress: clearHistory }])}>
              <Card className="flex-row items-center gap-3 p-4"><Feather name="trash-2" size={19} color={colors.accent.red} /><Tx weight="medium" style={{ fontSize: 14 }}>Clear download history</Tx></Card>
            </Pressable>
          </View>
        ) : null}
        {tab === "about" || !tab ? (
          <View className="items-center pt-8">
            <Logo size={80} />
            <Tx weight="xbold" style={{ fontSize: 23 }} className="mt-4">Vid<Tx tone="blue" weight="xbold">Save</Tx></Tx>
            <Tx tone="secondary" style={{ fontSize: 13 }} className="mt-1">Video Download App · Version 1.0</Tx>
            <Card className="mt-6 w-full p-4"><Tx tone="secondary" style={{ fontSize: 13, lineHeight: 20 }}>A simple place to preview, save and manage your favorite videos. Use only with content you have permission to download.</Tx></Card>
          </View>
        ) : null}
        {tab !== "settings" && tab !== "faq" && tab !== "how" && tab !== "about" ? <View className="mt-6"><VsButton title="Back to VidSave" onPress={() => router.back()} /></View> : null}
      </ScrollView>
    </Screen>
  );
}
