// ponytail: structural props — no @react-navigation/* dep for one tab bar.
type PillBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation: { navigate: (name: string) => void };
};
import { Feather } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { Tx, dark } from "./ui";
import { useApp } from "../store/useApp";
import { colors } from "../../shared/design-tokens";

type IconName = React.ComponentProps<typeof Feather>["name"];
const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: "home", label: "Home", icon: "home" },
  { name: "downloads", label: "Downloads", icon: "download" },
];

// Floating pill nav (slide 14/16): active = blue pill, inactive = plain.
export function PillNav({ state, navigation }: PillBarProps) {
  const darkMode = useApp((s) => s.dark);
  return (
    <View
      style={{
        backgroundColor: darkMode ? dark.card : "#FFFFFF",
        borderColor: darkMode ? dark.border : colors.border.card,
        borderWidth: 1,
        shadowColor: "#141428",
        shadowOpacity: 0.12,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
      }}
      className="flex-row items-center rounded-pill p-2"
    >
      {state.routes.map((r, i) => {
        const tab = TABS.find((t) => t.name === r.name);
        if (!tab) return null;
        const active = state.index === i;
        return (
          <Pressable
            key={r.key}
            onPress={() => navigation.navigate(r.name)}
            className={`flex-1 flex-row items-center justify-center gap-2 rounded-pill py-3 ${active ? "bg-brand" : ""}`}
          >
            <Feather
              name={tab.icon}
              size={18}
              color={active ? "#FFFFFF" : darkMode ? "#FFF" : colors.brand.navy}
            />
            <Tx
              tone={active ? "white" : darkMode ? "white" : "navy"}
              weight="bold"
              style={{ fontSize: 14 }}
            >
              {tab.label}
            </Tx>
          </Pressable>
        );
      })}
    </View>
  );
}
