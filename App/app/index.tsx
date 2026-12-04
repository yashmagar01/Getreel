import { router } from "expo-router";
import { useEffect } from "react";
import { Logo, Screen, Tx, Wordmark } from "../components/ui";

// Splash (slide 15): logo lockup, auto-advance.
export default function Splash() {
  useEffect(() => {
    const t = setTimeout(() => router.replace("/onboarding"), 1400);
    return () => clearTimeout(t);
  }, []);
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
