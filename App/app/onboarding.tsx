import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Screen, Tx, VsButton } from "../components/ui";
import { colors } from "../../shared/design-tokens";

// Onboarding sliders (slide 15): blue panel + arrow, headline, dots, Continue + Skip All.
export default function Onboarding() {
  const [idx, setIdx] = useState(0);
  const done = () => router.replace("/home");
  return (
    <Screen className="px-6 pt-10">
      <View style={{ backgroundColor: colors.brand.solid }} className="h-[300px] items-center justify-center rounded-[28px]">
        <View
          style={{ borderColor: "rgba(255,255,255,0.85)", borderWidth: 10 }}
          className="h-36 w-36 items-center justify-center rounded-full"
        >
          <Feather name="arrow-down" size={64} color="#FFFFFF" />
        </View>
      </View>
      <View className="mt-8 items-center">
        <Tx weight="xbold" style={{ fontSize: 26, textAlign: "center" }}>
          Download YouTube
        </Tx>
        <View className="my-1.5 rounded-pill bg-navy px-5 py-1.5">
          <Tx tone="white" weight="xbold" style={{ fontSize: 22 }}>
            Videos in HD
          </Tx>
        </View>
        <Tx weight="xbold" style={{ fontSize: 26 }}>
          Instantly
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
