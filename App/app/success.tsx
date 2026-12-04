import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { View } from "react-native";
import { Logo, Screen, Tx, VsButton } from "../components/ui";
import { colors } from "../../shared/design-tokens";

// Success (slide 18): post-premium confirmation.
export default function Success() {
  return (
    <Screen className="items-center justify-center px-8">
      <View className="items-center">
        <Logo size={88} />
        <View
          style={{ backgroundColor: colors.brand.navy, marginTop: -22, marginLeft: 56 }}
          className="h-11 w-11 items-center justify-center rounded-full"
        >
          <Feather name="check" size={22} color="#FFFFFF" />
        </View>
      </View>
      <Tx tone="blue" weight="xbold" style={{ fontSize: 27, textAlign: "center" }} className="mt-6">
        Congratulations!
      </Tx>
      <Tx weight="bold" style={{ fontSize: 18 }}>
        You're Premium now.
      </Tx>
      <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }} className="mt-2">
        Enjoy an ad-free experience with faster downloads and exclusive features.
      </Tx>
      <View className="mt-8 w-full">
        <VsButton title="Continue" onPress={() => router.replace("/home")} />
      </View>
    </Screen>
  );
}
