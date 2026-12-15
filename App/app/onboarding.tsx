import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Logo, Screen, Tx, VsButton } from "../components/ui";
import { colors } from "../../shared/design-tokens";
import { useApp } from "../store/useApp";

const SLIDES = [
  { top: "Download Instagram", highlight: "Videos & Reels", bottom: "Instantly" },
  { top: "Save Instagram", highlight: "Stories in HD", bottom: "Effortlessly" },
  { top: "Keep your favorite", highlight: "Videos & Reels", bottom: "Close at hand" },
];

// Onboarding slides follow the case study's download illustration, headline and step controls.
export default function Onboarding() {
  const [idx, setIdx] = useState(0);
  const setHasSeenOnboarding = useApp((s) => s.setHasSeenOnboarding);
  const done = () => {
    setHasSeenOnboarding(true);
    router.replace("/home");
  };
  return (
    <Screen className="px-6 pt-10">
      <View className="-mx-6 h-[300px] items-center justify-center overflow-hidden">
        <View style={{ position: "absolute", left: -92, top: -50, width: 300, height: 360, borderRadius: 180, backgroundColor: colors.brand.solid, transform: [{ rotate: "-18deg" }] }} />
        <View style={{ position: "absolute", right: -112, top: -36, width: 304, height: 348, borderRadius: 174, backgroundColor: "#FFFFFF", transform: [{ rotate: "18deg" }] }} />
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 90, backgroundColor: "rgba(255,255,255,0.92)" }} />
        <View style={{ zIndex: 2 }}><Logo size={176} /></View>
      </View>
      <View className="mt-8 items-center">
        <Tx weight="xbold" style={{ fontSize: 26, textAlign: "center" }}>
          {SLIDES[idx].top}
        </Tx>
        <View className="my-1.5 rounded-pill bg-navy px-5 py-1.5">
          <Tx tone="white" weight="xbold" style={{ fontSize: 22 }}>
            {SLIDES[idx].highlight}
          </Tx>
        </View>
        <Tx weight="xbold" style={{ fontSize: 26 }}>
          {SLIDES[idx].bottom}
        </Tx>
      </View>
      <View className="mt-5 flex-row justify-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{ backgroundColor: i === idx ? colors.brand.solid : "#C7C7CC" }}
            className={i === idx ? "h-2 w-6 rounded-pill" : "h-2 w-2 rounded-full"}
          />
        ))}
      </View>
      <View className="mt-auto gap-2.5 pb-8">
        <VsButton title="Continue" onPress={() => (idx < 2 ? setIdx(idx + 1) : done())} />
        <VsButton title="Skip All" variant="outline" onPress={done} />
      </View>
    </Screen>
  );
}
