import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import "react-native-reanimated";
import "../global.css";
import { useApp } from "../store/useApp";

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from "expo-router";

export const unstable_settings = {
  initialRouteName: "index",
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

const SHEET = {
  presentation: "transparentModal" as const,
  animation: "slide_from_bottom" as const,
  headerShown: false,
  contentStyle: { backgroundColor: "transparent" },
};

export default function RootLayout() {
  const darkMode = useApp((s) => s.dark);
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <>
      <StatusBar style={darkMode ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="player" />
        <Stack.Screen name="help" />
        <Stack.Screen name="success" />
        <Stack.Screen name="download-success" />
        <Stack.Screen name="resource-discovery" />
        <Stack.Screen name="reel-intelligence" />
        <Stack.Screen name="resource-detail" />
        <Stack.Screen name="video-found" options={SHEET} />
        <Stack.Screen name="premium" options={SHEET} />
      </Stack>
    </>
  );
}
