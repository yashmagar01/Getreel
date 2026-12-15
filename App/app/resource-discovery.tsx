import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { Card, IconBtn, Screen, Thumb, Tx, VsButton } from "../components/ui";
import {
  discoverResources,
  wsrv,
  type ResourceCandidate,
  type ResourceDiscoveryResult,
  type ResourceOutcomeStatus,
} from "../lib/api";
import { useApp } from "../store/useApp";
import { colors } from "../../shared/design-tokens";

function statusMeta(status: ResourceOutcomeStatus): { label: string; color: string } {
  switch (status) {
    case "FOUND":
      return { label: "Verified Resource Found", color: colors.accent.green };
    case "POSSIBLE_MATCH":
      return { label: "Possible Match", color: colors.accent.orange };
    case "INACCESSIBLE":
      return { label: "Inaccessible Post", color: colors.accent.red };
    case "FAILED":
      return { label: "Discovery Failed", color: colors.accent.red };
    default:
      return { label: "No Public Resource Found", color: colors.text.secondary };
  }
}

export default function ResourceDiscovery() {
  const url = useApp((s) => s.activeResourceUrl);
  const dark = useApp((s) => s.dark);
  const savedResources = useApp((s) => s.savedResources);
  const saveResource = useApp((s) => s.saveResource);
  const removeSavedResource = useApp((s) => s.removeSavedResource);
  const setSelectedResource = useApp((s) => s.setSelectedResource);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<ResourceDiscoveryResult | null>(null);

  const run = async () => {
    if (!url) {
      setLoading(false);
      setError("No Reel URL selected.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await discoverResources(url, true);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not discover resources.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    run();
  }, [url]);

  const openDetail = (cand: ResourceCandidate) => {
    setSelectedResource({
      ...cand,
      reelUrl: url ?? undefined,
      reelTitle: data?.reel_metadata?.title ?? undefined,
    });
    router.push("/resource-detail" as any);
  };

  const toggleSave = (cand: ResourceCandidate) => {
    const isSaved = savedResources.some((r) => r.url === cand.url);
    if (isSaved) {
      removeSavedResource(cand.url);
    } else {
      saveResource({
        ...cand,
        reelUrl: url ?? "",
        reelTitle: data?.reel_metadata?.title ?? undefined,
        savedAt: Date.now(),
      });
    }
  };

  const badge = data ? statusMeta(data.status) : null;

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
        <IconBtn onPress={() => router.back()}>
          <Feather name="chevron-left" size={22} color={dark ? "#FFF" : colors.text.primary} />
        </IconBtn>
        <Tx weight="xbold" style={{ fontSize: 17 }}>
          Resource Discovery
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
              Inspecting public Reel evidence…
            </Tx>
            <Tx tone="secondary" style={{ fontSize: 13, textAlign: "center" }}>
              Checking caption, visible comments, creator bio links, and transcript.
            </Tx>
          </Card>
        ) : error ? (
          <Card className="mt-4 gap-3 p-5">
            <Tx tone="red" weight="bold" style={{ fontSize: 15 }}>
              Could not complete discovery
            </Tx>
            <Tx tone="secondary" style={{ fontSize: 13 }}>
              {error}
            </Tx>
            <VsButton title="Retry" onPress={run} />
          </Card>
        ) : data ? (
          <View className="mt-2 gap-3">
            {data.reel_metadata ? (
              <Card className="flex-row items-center gap-3 p-4">
                <Thumb
                  tint={colors.brand.solid}
                  uri={data.reel_metadata.thumbnail ? wsrv(data.reel_metadata.thumbnail) : undefined}
                  size={56}
                />
                <View className="flex-1">
                  <Tx weight="bold" numberOfLines={2} style={{ fontSize: 14 }}>
                    {data.reel_metadata.title || "Instagram Reel"}
                  </Tx>
                  {data.reel_metadata.uploader ? (
                    <Tx tone="secondary" style={{ fontSize: 12 }}>
                      @{data.reel_metadata.uploader}
                    </Tx>
                  ) : null}
                </View>
              </Card>
            ) : null}

            <Card className="gap-2 p-4">
              <View className="flex-row items-center gap-2">
                <View
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: badge?.color ?? colors.brand.solid }}
                />
                <Tx weight="bold" style={{ fontSize: 14 }}>
                  {badge?.label}
                </Tx>
              </View>
              {data.identified_topic ? (
                <Tx tone="secondary" style={{ fontSize: 13 }}>
                  Topic: {data.identified_topic}
                </Tx>
              ) : null}
              {data.promised_resource_description ? (
                <Tx tone="secondary" style={{ fontSize: 13 }}>
                  Promised resource: {data.promised_resource_description}
                </Tx>
              ) : null}
              {data.failure_reason ? (
                <Tx tone="secondary" style={{ fontSize: 13, lineHeight: 19 }}>
                  {data.failure_reason}
                </Tx>
              ) : null}
            </Card>

            {data.candidates.length > 0 ? (
              <View className="gap-2.5">
                <Tx weight="bold" style={{ fontSize: 15 }}>
                  Candidate Resources ({data.candidates.length})
                </Tx>
                {data.candidates.map((cand) => {
                  const saved = savedResources.some((r) => r.url === cand.url);
                  return (
                    <Pressable key={cand.url} onPress={() => openDetail(cand)}>
                      <Card className="gap-2 p-4">
                        <View className="flex-row items-start justify-between gap-2">
                          <View className="flex-1">
                            <Tx weight="bold" numberOfLines={1} style={{ fontSize: 14 }}>
                              {cand.title}
                            </Tx>
                            <Tx tone="blue" numberOfLines={1} style={{ fontSize: 12 }}>
                              {cand.url}
                            </Tx>
                          </View>
                          <Pressable onPress={() => toggleSave(cand)} hitSlop={8}>
                            <Feather
                              name="bookmark"
                              size={18}
                              color={saved ? colors.brand.solid : colors.text.muted}
                            />
                          </Pressable>
                        </View>
                        <Tx tone="secondary" style={{ fontSize: 12 }}>
                          {cand.evidence}
                        </Tx>
                        <View className="flex-row items-center justify-between pt-1">
                          <Tx tone="secondary" style={{ fontSize: 11 }}>
                            Source: {cand.source} · {cand.verification_status.replace("_", " ")}
                          </Tx>
                          <Tx weight="bold" tone="blue" style={{ fontSize: 12 }}>
                            {Math.round(cand.confidence * 100)}% match
                          </Tx>
                        </View>
                      </Card>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View className="mt-2 gap-2.5">
              <VsButton
                title="Analyze Reel with AI Guide"
                onPress={() => router.push("/reel-intelligence" as any)}
              />
              <VsButton title="Back" variant="outline" onPress={() => router.back()} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
