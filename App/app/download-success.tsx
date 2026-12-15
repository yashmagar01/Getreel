import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { View } from "react-native";
import { Card, Screen, Thumb, Tx, VsButton } from "../components/ui";
import { useApp } from "../store/useApp";
import { formatMB, wsrv } from "../lib/api";
import { colors } from "../../shared/design-tokens";

// Download Success: receipt + where the real file landed.
export default function DownloadSuccess() {
  const item = useApp((s) => s.history.find((h) => h.id === s.currentPlayerId));
  if (!item) {
    return (
      <Screen className="items-center justify-center px-8">
        <Tx weight="bold" style={{ fontSize: 16 }}>
          Nothing downloaded yet
        </Tx>
        <View className="mt-4 w-full">
          <VsButton title="Go to Home" onPress={() => router.replace("/home")} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen className="px-6 pt-10">
      <View className="items-center">
        <View
          style={{ backgroundColor: colors.brand.navy }}
          className="h-[68px] w-[68px] items-center justify-center rounded-full"
        >
          <Feather name="check" size={30} color="#FFFFFF" />
        </View>
        <Tx tone="blue" weight="xbold" style={{ fontSize: 26, textAlign: "center" }} className="mt-4">
          Download complete!
        </Tx>
        <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }} className="mt-1">
          {item.inGallery ? "Saved to your gallery" : "Saved locally on this device"}
        </Tx>
      </View>
      <Card className="mt-6 flex-row items-center gap-3 p-4">
        <Thumb tint="#FF0000" uri={item.thumb ? wsrv(item.thumb) : undefined} size={64} />
        <View className="flex-1">
          <Tx weight="bold" numberOfLines={2} style={{ fontSize: 15 }}>
            {item.title || "Untitled media"}
          </Tx>
          <Tx tone="secondary" style={{ fontSize: 13 }} className="mt-0.5">
            {item.partialNote ?? formatMB(item.size) ?? "Saved file"}
          </Tx>
        </View>
      </Card>
      <Card className="mt-3 flex-row items-center gap-2.5 p-4">
        <Feather name="folder" size={19} color={colors.brand.solid} />
        <Tx weight="medium" style={{ fontSize: 14 }} className="flex-1">
          {item.inGallery === false
            ? "Stored in Getreel app storage"
            : "Find it in Gallery › Getreel album"}
        </Tx>
      </Card>
      <View className="mt-auto gap-2.5 pb-8">
        <VsButton title="▶  Open Media" onPress={() => router.replace("/player")} />
        <VsButton title="Back to Home" variant="outline" onPress={() => router.replace("/home")} />
      </View>
    </Screen>
  );
}
