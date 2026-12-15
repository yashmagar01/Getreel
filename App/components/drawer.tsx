import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Alert, Animated, Pressable, Share, Switch, useWindowDimensions, View } from "react-native";
import { colors } from "../../shared/design-tokens";
import { useApp } from "../store/useApp";
import { IconBtn, Tx, VsButton, Wordmark, dark } from "./ui";

type RowIcon = React.ComponentProps<typeof Feather>["name"];
const ROWS: { icon: RowIcon; label: string; go?: string; act?: () => void }[] = [
  { icon: "home", label: "Home", go: "/home" },
  { icon: "download", label: "Downloads", go: "/downloads" },
  { icon: "star", label: "Upgrade to Premium", go: "/premium" },
  { icon: "info", label: "How to Use", go: "/help?tab=how" },
  { icon: "help-circle", label: "FAQ", go: "/help?tab=faq" },
  { icon: "thumbs-up", label: "Rate Us", act: () => Alert.alert("Enjoying VidSave?", "Thanks for trying the VidSave demo!") },
  { icon: "settings", label: "Setting", go: "/help?tab=settings" },
  { icon: "file-text", label: "About", go: "/help?tab=about" },
];

// Custom slide-over (slide 16) — no drawer dep: hamburger modal only, no gestures.
export function Drawer() {
  const { drawerOpen, setDrawerOpen, dark: darkMode, setDark } = useApp();
  const anim = useRef(new Animated.Value(0)).current;
  const { width } = useWindowDimensions();
  useEffect(() => {
    Animated.timing(anim, { toValue: drawerOpen ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [drawerOpen]);
  return (
    <View pointerEvents={drawerOpen ? "auto" : "none"} className="absolute inset-0 z-50">
      <Animated.View
        style={{ opacity: anim }}
        className="absolute inset-0 bg-black/40"
      >
        <Pressable onPress={() => setDrawerOpen(false)} className="flex-1" />
      </Animated.View>
      <Animated.View
        style={{
          transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-(width * 0.84), 0] }) }],
          backgroundColor: darkMode ? dark.bg : "#FFFFFF",
        }}
        className="absolute bottom-0 left-0 top-0 w-[84%] rounded-r-[28px] p-5 pt-14"
      >
        <View className="flex-row items-center justify-between">
          <IconBtn navy size={44} onPress={() => setDrawerOpen(false)}>
            <Feather name="x" size={20} color="#FFFFFF" />
          </IconBtn>
          <Tx weight="xbold" style={{ fontSize: 17 }}>
            Menu
          </Tx>
          <IconBtn
            size={44}
            onPress={() => Share.share({ message: "VidSave — download Instagram videos, reels and stories" })}
          >
            <Feather name="share-2" size={18} color={darkMode ? "#FFF" : colors.text.primary} />
          </IconBtn>
        </View>
        <View className="mt-4 gap-2.5">
          {ROWS.map((r) => (
            <Pressable
              key={r.label}
              onPress={() => {
                setDrawerOpen(false);
                if (r.go) router.push(r.go as any);
                else r.act?.();
              }}
              style={{
                backgroundColor: darkMode ? dark.card : colors.bg.elevated,
              }}
              className="flex-row items-center gap-3 rounded-[16px] px-4 py-3.5"
            >
              {r.label === "Upgrade to Premium" ? (
                <MaterialCommunityIcons name="crown-outline" size={19} color={darkMode ? "#FFF" : colors.text.primary} />
              ) : (
                <Feather name={r.icon} size={19} color={darkMode ? "#FFF" : colors.text.primary} />
              )}
              <Tx weight="medium" style={{ fontSize: 14 }}>
                {r.label}
              </Tx>
            </Pressable>
          ))}
          <View
            style={{ backgroundColor: darkMode ? dark.card : colors.bg.elevated }}
            className="flex-row items-center gap-3 rounded-[16px] px-4 py-3.5"
          >
            <Feather name="sun" size={19} color={darkMode ? "#FFF" : colors.text.primary} />
            <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">
              Light / Dark
            </Tx>
            <Switch value={darkMode} onValueChange={setDark} trackColor={{ true: colors.brand.solid }} />
          </View>
        </View>
        <View className="mt-auto gap-2.5">
          <VsButton title="Log In" onPress={() => Alert.alert("No account needed", "Login will be available when account services are connected.")} />
          <VsButton title="Sign In" variant="outline" onPress={() => Alert.alert("No account needed", "You can use the downloader without signing in.")} />
        </View>
      </Animated.View>
    </View>
  );
}
