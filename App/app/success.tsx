import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { View } from "react-native";
import { Screen, Tx, VsButton } from "../components/ui";
import { colors } from "../../shared/design-tokens";

// Success (slide 18): premium confirmation with a clear local-preview note.
export default function Success() {
  return (
    <Screen className="items-center justify-center px-8">
      <View className="h-[220px] w-[250px] items-center justify-center">
        <View style={{ position: "absolute", top: 20, left: 28, width: 112, height: 112, borderRadius: 56, backgroundColor: colors.brand.dim }} />
        <View style={{ position: "absolute", top: 2, right: 31, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.brand.solid }} />
        <View style={{ position: "absolute", top: 43, right: 14, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.accent.orange }} />
        <View style={{ position: "absolute", bottom: 34, left: 14, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.brand.navy }} />
        <View style={{ position: "absolute", top: 32, width: 2, height: 135, backgroundColor: colors.brand.solid }} />
        <View style={{ position: "absolute", top: 25, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brand.solid }} />
        <View style={{ position: "absolute", bottom: 16, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brand.solid }} />
        <View
          style={{ backgroundColor: "#FFFFFF", borderColor: colors.border.card, borderWidth: 1, elevation: 5 }}
          className="h-[106px] w-[106px] items-center justify-center rounded-[26px]"
        >
          <View style={{ backgroundColor: colors.brand.navy }} className="h-[52px] w-[52px] items-center justify-center rounded-full">
            <Feather name="check" size={26} color="#FFFFFF" />
          </View>
        </View>
      </View>
      <Tx tone="blue" weight="xbold" style={{ fontSize: 27, textAlign: "center" }} className="mt-6">
        Congratulations!
      </Tx>
      <Tx weight="bold" style={{ fontSize: 18 }}>
        You're Premium now.
      </Tx>
      <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }} className="mt-2">
        Demo preview · no payment was processed.
      </Tx>
      <View className="mt-8 w-full">
        <VsButton title="Back to Home" onPress={() => router.replace("/home")} />
      </View>
    </Screen>
  );
}
