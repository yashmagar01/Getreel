import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Card, Tx, VsButton } from "../components/ui";
import { useApp } from "../store/useApp";
import { haptics } from "../lib/download";
// Static plan content (case-study slide 18) — prices change only when billing ships.
const FEATURES = [
  "Multiple Resolutions",
  "Smart Auto-Download",
  "Background Downloads",
  "No Watermark",
  "4K Quality Support",
];

const PLANS = [
  { id: "w", label: "Weekly", price: "$2.99", note: "Billed Weekly" },
  { id: "y", label: "Yearly", price: "$19.99", note: "Popular", hot: true },
  { id: "l", label: "Lifetime", price: "$39.99", note: "Special Offer" },
];
import { colors } from "../../shared/design-tokens";

// Premium sheet (slide 18): features card, plans, Continue → success.
export default function Premium() {
  const [plan, setPlan] = useState("y");
  // The case study opens this section in its compact state with "Show All" visible.
  const [showAll, setShowAll] = useState(false);
  const upgrade = useApp((s) => s.upgrade);
  const darkMode = useApp((s) => s.dark);
  const close = () => router.back();
  const shown = showAll ? FEATURES : FEATURES.slice(0, 2);
  return (
    <View className="flex-1 justify-end">
      <Pressable onPress={close} className="absolute inset-0 bg-black/40" />
      <View className="items-center">
        <View style={{ zIndex: 5, elevation: 5 }}>
          <Pressable
            onPress={close}
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand.navy, alignItems: "center", justifyContent: "center" }}
          >
            <Feather name="x" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
        <Card className="mt-2 w-full rounded-[28px] p-5 pb-8">
          <View className="flex-row items-center justify-center gap-1.5">
            <Tx weight="xbold" style={{ fontSize: 17 }}>
              Upgrade to Premium
            </Tx>
            <Feather name="info" size={16} color={colors.text.muted} />
          </View>
          <LinearGradient
            colors={[colors.brand.navy, colors.brand.solid]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ borderRadius: 20, padding: 16, marginTop: 16 }}
          >
            <Tx tone="white" weight="xbold" style={{ fontSize: 16 }}>
              Features List
            </Tx>
            <Tx style={{ fontSize: 12, color: "rgba(255,255,255,0.7)" }}>Ad-Free Experience</Tx>
            <View style={{ backgroundColor: "#FFFFFF" }} className="mt-3 rounded-[16px] p-4">
              {shown.map((f) => (
                <View key={f} className="flex-row items-center gap-2.5 py-1.5">
                  <Feather name="check-circle" size={19} color={colors.brand.navy} />
                  <Tx style={{ fontSize: 14, color: colors.text.primary }}>{f}</Tx>
                </View>
              ))}
              <Pressable onPress={() => setShowAll(!showAll)} className="flex-row items-center gap-1.5 pt-1.5">
                <Feather name={showAll ? "chevron-up" : "chevron-down"} size={16} color={colors.brand.solid} />
                <Tx tone="blue" weight="bold" style={{ fontSize: 13 }}>
                  {showAll ? "Show Less" : "Show All"}
                </Tx>
              </Pressable>
            </View>
          </LinearGradient>
          <View className="mt-3 gap-2.5">
            {PLANS.map((p) => {
              const active = plan === p.id;
              return (
                <Pressable key={p.id} onPress={() => setPlan(p.id)}>
                  <Card
                    className="flex-row items-center gap-2.5 px-4 py-3.5"
                    // ponytail: selected plan ring via border color — no extra wrapper view
                  >
                    <View
                      style={{
                        borderColor: active ? colors.brand.solid : colors.border.default,
                        backgroundColor: active ? colors.brand.solid : "transparent",
                        borderWidth: active ? 0 : 1.5,
                      }}
                      className="h-6 w-6 items-center justify-center rounded-full"
                    >
                      {active && <Feather name="check" size={14} color="#FFF" />}
                    </View>
                    <Tx weight={active ? "bold" : "regular"} style={{ fontSize: 14 }} className="flex-1">
                      {p.label} <Tx weight="xbold" tone={active ? "blue" : "primary"} style={{ fontSize: 15 }}>{p.price}</Tx>
                    </Tx>
                    {p.hot && active ? (
                      <View className="rounded-pill bg-brand px-3 py-1">
                        <Tx tone="white" weight="bold" style={{ fontSize: 11 }}>
                          {p.note}
                        </Tx>
                      </View>
                    ) : (
                      <Tx tone="secondary" style={{ fontSize: 12 }}>
                        {p.note}
                      </Tx>
                    )}
                  </Card>
                </Pressable>
              );
            })}
          </View>
          <View className="mt-4">
            <Tx tone="secondary" style={{ fontSize: 12, textAlign: "center" }} className="mb-3">
              Subscriptions are not yet connected in this build
            </Tx>
            <VsButton
              title="Continue"
              onPress={() => {
                haptics.fetch();
                Alert.alert(
                  "Billing Unavailable",
                  "In-app subscriptions are not yet connected. All core Getreel features are currently available without a subscription."
                );
              }}
            />
          </View>
        </Card>
      </View>
    </View>
  );
}
