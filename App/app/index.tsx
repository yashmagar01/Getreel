import { router } from "expo-router";
import { useEffect } from "react";
import { Logo, Screen, Tx, Wordmark } from "../components/ui";
import { useApp } from "../store/useApp";

// Splash (slide 15): logo lockup, auto-advance.
export default function Splash() {
  const hasSeenOnboarding = useApp((s) => s.hasSeenOnboarding);
  const hasHydrated = useApp((s) => s.hasHydrated);
  useEffect(() => {
    if (!hasHydrated) return;
    const t = setTimeout(() => router.replace(hasSeenOnboarding ? "/home" : "/onboarding"), 1400);
    return () => clearTimeout(t);
  }, [hasHydrated, hasSeenOnboarding]);
  return (
    <Screen className="items-center justify-center gap-3">
      <Logo size={88} />
      <Wordmark size={26} />
      <Tx tone="secondary" style={{ fontSize: 13 }}>
        Video Download App
      </Tx>
    </Screen>
  );
}
