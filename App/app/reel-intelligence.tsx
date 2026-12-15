import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { Card, IconBtn, Screen, Tx, VsButton } from "../components/ui";
import { analyzeReelIntelligence, type ReelIntelligenceResult } from "../lib/api";
import { useApp } from "../store/useApp";
import { colors } from "../../shared/design-tokens";

export default function ReelIntelligence() {
  const url = useApp((s) => s.activeResourceUrl);
  const dark = useApp((s) => s.dark);
  const setSelectedResource = useApp((s) => s.setSelectedResource);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<ReelIntelligenceResult | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);

  const run = async () => {
    if (!url) {
      setLoading(false);
      setError("No Reel URL selected.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await analyzeReelIntelligence(url, true);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not analyze Reel.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    run();
  }, [url]);

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
        <IconBtn onPress={() => router.back()}>
          <Feather name="chevron-left" size={22} color={dark ? "#FFF" : colors.text.primary} />
        </IconBtn>
        <Tx weight="xbold" style={{ fontSize: 17 }}>
          Reel Intelligence
        </Tx>
        <IconBtn onPress={run}>
          <Feather name="refresh-cw" size={18} color={dark ? "#FFF" : colors.text.primary} />
        </IconBtn>
      </View>

      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 36 }}>
        {loading ? (
          <Card className="mt-4 items-center gap-3 p-6">
            <ActivityIndicator size="large" color={colors.brand.solid} />
            <Tx weight="bold" style={{ fontSize: 15 }}>
              Analyzing Reel & generating guide…
            </Tx>
            <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }}>
              Transcribing audio, extracting visual frames, and building a structured guide.
            </Tx>
          </Card>
        ) : error ? (
          <Card className="mt-4 gap-3 p-5">
            <Tx tone="red" weight="bold" style={{ fontSize: 15 }}>
              Analysis failed
            </Tx>
            <Tx tone="secondary" style={{ fontSize: 13 }}>
              {error}
            </Tx>
            <VsButton title="Retry" onPress={run} />
          </Card>
        ) : data ? (
          <View className="mt-2 gap-3">
            <Card className="gap-2 p-4">
              <Tx tone="blue" weight="bold" style={{ fontSize: 12 }}>
                EXTRACTED FROM REEL
              </Tx>
              <Tx weight="bold" style={{ fontSize: 16 }}>
                {data.extracted_from_reel.topic || "Reel Analysis"}
              </Tx>
              {data.extracted_from_reel.what_creator_shows ? (
                <Tx tone="secondary" style={{ fontSize: 13, lineHeight: 19 }}>
                  Shown: {data.extracted_from_reel.what_creator_shows}
                </Tx>
              ) : null}
              {data.extracted_from_reel.what_creator_withholds &&
              data.extracted_from_reel.what_creator_withholds.toLowerCase() !== "none" ? (
                <Tx tone="secondary" style={{ fontSize: 13, lineHeight: 19 }}>
                  Withheld / Gated: {data.extracted_from_reel.what_creator_withholds}
                </Tx>
              ) : null}
              {data.extracted_from_reel.tools_mentioned.length > 0 ? (
                <Tx tone="secondary" style={{ fontSize: 12 }}>
                  Tools mentioned: {data.extracted_from_reel.tools_mentioned.join(", ")}
                </Tx>
              ) : null}
              {data.extracted_from_reel.transcript ? (
                <Pressable onPress={() => setShowTranscript(!showTranscript)} className="pt-1">
                  <Tx tone="blue" weight="bold" style={{ fontSize: 13 }}>
                    {showTranscript ? "Hide Transcript" : "Show Transcript"}
                  </Tx>
                  {showTranscript ? (
                    <Tx tone="secondary" style={{ fontSize: 12, lineHeight: 18 }} className="mt-2">
                      {data.extracted_from_reel.transcript}
                    </Tx>
                  ) : null}
                </Pressable>
              ) : null}
            </Card>

            <Card className="gap-2.5 p-4">
              <Tx tone="blue" weight="bold" style={{ fontSize: 12 }}>
                SUPPLEMENTARY AI GUIDE
              </Tx>
              <Tx tone="secondary" style={{ fontSize: 11 }}>
                {data.ai_guide.attribution_note}
              </Tx>
              {data.ai_guide.summary ? (
                <Tx style={{ fontSize: 13, lineHeight: 20 }}>{data.ai_guide.summary}</Tx>
              ) : null}
              {data.ai_guide.required_tools.length > 0 ? (
                <View className="gap-1 pt-1">
                  <Tx weight="bold" style={{ fontSize: 14 }}>
                    Required Tools
                  </Tx>
                  {data.ai_guide.required_tools.map((t, idx) => (
                    <Tx key={idx} tone="secondary" style={{ fontSize: 13 }}>
                      • {t}
                    </Tx>
                  ))}
                </View>
              ) : null}
              {data.ai_guide.steps.length > 0 ? (
                <View className="gap-1.5 pt-1">
                  <Tx weight="bold" style={{ fontSize: 14 }}>
                    Step-by-Step Guide
                  </Tx>
                  {data.ai_guide.steps.map((step, idx) => (
                    <Tx key={idx} style={{ fontSize: 13, lineHeight: 19 }}>
                      {idx + 1}. {step}
                    </Tx>
                  ))}
                </View>
              ) : null}
              {data.ai_guide.common_mistakes.length > 0 ? (
                <View className="gap-1 pt-1">
                  <Tx weight="bold" style={{ fontSize: 14 }}>
                    Common Mistakes
                  </Tx>
                  {data.ai_guide.common_mistakes.map((m, idx) => (
                    <Tx key={idx} tone="secondary" style={{ fontSize: 13 }}>
                      • {m}
                    </Tx>
                  ))}
                </View>
              ) : null}
            </Card>

            {data.resource_discovery && data.resource_discovery.candidates.length > 0 ? (
              <View className="gap-2">
                <Tx weight="bold" style={{ fontSize: 15 }}>
                  Linked Resources
                </Tx>
                {data.resource_discovery.candidates.map((cand) => (
                  <Pressable
                    key={cand.url}
                    onPress={() => {
                      setSelectedResource({
                        ...cand,
                        reelUrl: url ?? undefined,
                        reelTitle: data.reel_metadata.title ?? undefined,
                      });
                      router.push("/resource-detail" as any);
                    }}
                  >
                    <Card className="gap-1 p-4">
                      <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
                        {cand.title}
                      </Tx>
                      <Tx tone="blue" numberOfLines={1} style={{ fontSize: 12 }}>
                        {cand.url}
                      </Tx>
                    </Card>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <VsButton title="Back" variant="outline" onPress={() => router.back()} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
