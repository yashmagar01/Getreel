import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { Alert, View } from "react-native";
import { Card, IconBtn, Screen, Tx, VsButton } from "../components/ui";
import { useApp } from "../store/useApp";
import { colors } from "../../shared/design-tokens";

export default function ResourceDetail() {
  const res = useApp((s) => s.selectedResource);
  const savedResources = useApp((s) => s.savedResources);
  const saveResource = useApp((s) => s.saveResource);
  const removeSavedResource = useApp((s) => s.removeSavedResource);
  const dark = useApp((s) => s.dark);

  if (!res) {
    return (
      <Screen className="items-center justify-center px-8">
        <Tx weight="bold" style={{ fontSize: 16 }}>
          No resource selected
        </Tx>
        <View className="mt-4 w-full">
          <VsButton title="Back" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const isSaved = savedResources.some((r) => r.url === res.url);

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
        <IconBtn onPress={() => router.back()}>
          <Feather name="chevron-left" size={22} color={dark ? "#FFF" : colors.text.primary} />
        </IconBtn>
        <Tx weight="xbold" style={{ fontSize: 17 }}>
          Resource Detail
        </Tx>
        <IconBtn
          onPress={() => {
            if (isSaved) removeSavedResource(res.url);
            else
              saveResource({
                ...res,
                reelUrl: res.reelUrl ?? "",
                reelTitle: res.reelTitle,
                savedAt: Date.now(),
              });
          }}
        >
          <Feather
            name="bookmark"
            size={19}
            color={isSaved ? colors.brand.solid : dark ? "#FFF" : colors.text.primary}
          />
        </IconBtn>
      </View>

      <View className="flex-1 gap-3 px-5 pt-2">
        <Card className="gap-2 p-4">
          <Tx weight="bold" style={{ fontSize: 16 }}>
            {res.title}
          </Tx>
          <Tx tone="blue" style={{ fontSize: 13 }}>
            {res.url}
          </Tx>
          <Tx tone="secondary" style={{ fontSize: 13, lineHeight: 19 }} className="mt-1">
            {res.evidence}
          </Tx>
        </Card>

        <Card className="gap-2 p-4">
          <View className="flex-row justify-between">
            <Tx tone="secondary" style={{ fontSize: 13 }}>
              Source
            </Tx>
            <Tx weight="bold" style={{ fontSize: 13 }}>
              {res.source}
            </Tx>
          </View>
          <View className="flex-row justify-between">
            <Tx tone="secondary" style={{ fontSize: 13 }}>
              Confidence
            </Tx>
            <Tx weight="bold" tone="blue" style={{ fontSize: 13 }}>
              {Math.round(res.confidence * 100)}%
            </Tx>
          </View>
          <View className="flex-row justify-between">
            <Tx tone="secondary" style={{ fontSize: 13 }}>
              Verification
            </Tx>
            <Tx weight="bold" style={{ fontSize: 13 }}>
              {res.verification_status.replace("_", " ")}
            </Tx>
          </View>
        </Card>

        <View className="mt-auto gap-2.5 pb-8">
          <VsButton title="Open in Browser" onPress={() => WebBrowser.openBrowserAsync(res.url)} />
          <VsButton
            title="Copy Link"
            variant="outline"
            onPress={async () => {
              await Clipboard.setStringAsync(res.url);
              Alert.alert("Copied", "Resource link copied to clipboard.");
            }}
          />
        </View>
      </View>
    </Screen>
  );
}
