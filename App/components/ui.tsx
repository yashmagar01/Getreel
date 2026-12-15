import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Alert, Image, Platform, Pressable, StyleSheet, Text as RNText, ToastAndroid, View, type ImageSourcePropType } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { colors } from "../../shared/design-tokens";
import { useApp } from "../store/useApp";

export const FONT = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  bold: "Inter_700Bold",
  xbold: "Inter_800ExtraBold",
} as const;

// ponytail: dark surfaces live here, not in tokens — case-study spec is light-only,
// this is the minimal override set for the drawer toggle.
const D = { bg: "#0E0E15", card: "#181824", text: "#FFFFFF", sub: "#B9B9C7", border: "rgba(255,255,255,0.12)" };
export const dark = D;

type Tone = "primary" | "secondary" | "tertiary" | "muted" | "white" | "blue" | "navy" | "red" | "green";
const TONES: Record<Tone, string> = {
  primary: colors.text.primary,
  secondary: colors.text.secondary,
  tertiary: colors.text.tertiary,
  muted: colors.text.muted,
  white: "#FFFFFF",
  blue: colors.brand.solid,
  navy: colors.brand.navy,
  red: colors.accent.red,
  green: colors.accent.green,
};

// ponytail: RN doesn't inherit fontFamily — every Text goes through Tx so Inter +
// dark mode apply app-wide from one place. No font-* classes with Tx (use weight prop).
export function Tx({
  tone = "primary",
  weight = "regular",
  className = "",
  numberOfLines,
  style,
  children,
}: {
  tone?: Tone;
  weight?: keyof typeof FONT;
  className?: string;
  numberOfLines?: number;
  style?: any;
  children: ReactNode;
}) {
  const darkMode = useApp((s) => s.dark);
  const color =
    darkMode && tone === "primary" ? D.text : darkMode && tone === "secondary" ? D.sub : TONES[tone];
  return (
    <RNText numberOfLines={numberOfLines} style={[{ fontFamily: FONT[weight], color }, style]} className={className}>
      {children}
    </RNText>
  );
}

export function Screen({ children, className = "" }: { children: ReactNode; className?: string }) {
  const darkMode = useApp((s) => s.dark);
  return (
    <SafeAreaView
      edges={["top"]}
      style={darkMode ? { backgroundColor: D.bg } : undefined}
      className={`flex-1 ${darkMode ? "" : "bg-bg-primary"} ${className}`}
    >
      <LinearGradient
        pointerEvents="none"
        colors={darkMode ? [D.bg, D.bg] : ["#E5EEFF", "#FFFFFF"]}
        locations={[0, 0.78]}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </SafeAreaView>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  const darkMode = useApp((s) => s.dark);
  return (
    <View
      style={{
        backgroundColor: darkMode ? D.card : "#FFFFFF",
        borderColor: darkMode ? D.border : colors.border.card,
        borderWidth: 1,
      }}
      className={`rounded-[20px] ${className}`}
    >
      {children}
    </View>
  );
}

export function VsButton({
  title,
  onPress,
  variant = "blue",
  disabled,
}: {
  title: string;
  onPress?: () => void;
  variant?: "blue" | "navy" | "outline" | "disabled";
  disabled?: boolean;
}) {
  const darkMode = useApp((s) => s.dark);
  const bg =
    variant === "blue" ? "bg-brand" : variant === "navy" ? "bg-navy" : variant === "disabled" ? "bg-[#9AA0AE]" : "";
  const bordered = variant === "outline";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled ?? variant === "disabled"}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
      className={`min-h-[52px] items-center justify-center rounded-pill ${bg} ${
        bordered ? (darkMode ? "border border-white/20" : "border border-black/15") : ""
      }`}
    >
      <Tx tone={bordered ? "primary" : "white"} weight="bold" style={{ fontSize: 15 }}>
        {title}
      </Tx>
    </Pressable>
  );
}

export function IconBtn({
  onPress,
  children,
  navy,
  size = 46,
}: {
  onPress?: () => void;
  children: ReactNode;
  navy?: boolean;
  size?: number;
}) {
  const darkMode = useApp((s) => s.dark);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        {
          opacity: pressed ? 0.8 : 1,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: navy ? colors.brand.navy : darkMode ? D.card : "#FFFFFF",
          borderColor: navy ? colors.brand.navy : darkMode ? D.border : colors.border.card,
          borderWidth: 1,
        },
      ]}
      className="items-center justify-center"
    >
      {children}
    </Pressable>
  );
}

// VidSave wordmark follows the case-study lockup: "Vid" navy + "Save" blue.
export function Wordmark({ size = 17 }: { size?: number }) {
  return (
    <Tx weight="xbold" style={{ fontSize: size }}>
      Vid<Tx weight="xbold" tone="blue" style={{ fontSize: size }}>Save</Tx>
    </Tx>
  );
}

// Blue/white VidSave mark from the case-study wordmark and app icon.
export function Logo({ size = 72 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size * 0.72 }} className="items-center justify-center">
      <View style={{ position: "absolute", left: 0, width: size * 0.68, height: size * 0.68, borderRadius: size * 0.34, backgroundColor: colors.brand.solid }} />
      <View style={{ position: "absolute", right: 0, width: size * 0.68, height: size * 0.68, borderRadius: size * 0.34, backgroundColor: "#FFFFFF" }} />
      <View style={{ width: size * 0.44, height: size * 0.44, borderRadius: size * 0.22, backgroundColor: colors.brand.solid }} className="items-center justify-center">
        <Feather name="download" size={size * 0.24} color="#FFFFFF" />
      </View>
    </View>
  );
}

// Placeholder thumb until the real thumbnail loads (uri = wsrv-proxied backend thumb).
const DEMO_THUMBNAILS: Record<string, ImageSourcePropType> = {
  travel: require("../assets/images/demo-travel.png"),
  food: require("../assets/images/demo-food.png"),
  city: require("../assets/images/demo-city.png"),
};

export function demoThumbSource(key?: string): ImageSourcePropType | undefined {
  return key ? DEMO_THUMBNAILS[key] : undefined;
}

export function Thumb({ tint, size = 64, uri, localImage }: { tint: string; size?: number; uri?: string; localImage?: ImageSourcePropType }) {
  if (localImage) return <Image source={localImage} style={{ width: size, height: size, borderRadius: 14 }} resizeMode="cover" />;
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 14 }} />;
  return (
    <View
      style={{ width: size, height: size, borderRadius: 14, backgroundColor: tint }}
      className="items-center justify-center"
    >
      <Feather name="play" size={size * 0.32} color="#FFFFFF" />
    </View>
  );
}

export function TopBar({ center }: { center: ReactNode }) {
  const open = useApp((s) => s.setDrawerOpen);
  const darkMode = useApp((s) => s.dark);
  return (
    <View className="flex-row items-center justify-between px-5 pb-1 pt-2">
      <IconBtn size={40} onPress={() => open(true)}>
        <Feather name="menu" size={20} color={darkMode ? "#FFF" : colors.text.primary} />
      </IconBtn>
      {center}
      <IconBtn size={40} onPress={() => router.push("/premium")}>
        <MaterialCommunityIcons name="crown-outline" size={20} color={darkMode ? "#FFF" : colors.text.primary} />
      </IconBtn>
    </View>
  );
}

// ponytail: honest stubs — toast, never a dead button. Upgraded to real flows per phase.
export function soon(what = "This") {
  const m = `${what} coming soon`;
  if (Platform.OS === "android") ToastAndroid.show(m, ToastAndroid.SHORT);
  else Alert.alert(m);
}
