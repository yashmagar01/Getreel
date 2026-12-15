import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { IgMeta, Platform, ResourceCandidate, YtQualityOption } from "../lib/api";
import { deleteLocalFile, localFileExists, migrateCacheFileToDocument } from "../lib/download";

export type DownloadStatus = "queued" | "downloading" | "complete" | "failed";
export type MediaKind = "video" | "audio" | "image" | "zip" | "pdf";

export type DownloadItem = {
  id: string;
  url: string;
  platform: Platform;
  status: DownloadStatus;
  progress: number;
  title?: string;
  desc?: string;
  thumb?: string;
  author?: string;
  localUri?: string;
  size?: number;
  bytes?: number;
  inGallery?: boolean;
  mediaKind?: MediaKind;
  partial?: boolean;
  partialNote?: string;
  duration?: number | null;
  at: number;
};

export type SavedResource = ResourceCandidate & {
  reelUrl: string;
  reelTitle?: string;
  savedAt: number;
};

/** Metadata resolved by Convert — Video Found sheet consumes it, then it clears. */
export type Pending = {
  url: string;
  platform: Platform;
  title: string;
  desc: string;
  thumb?: string;
  author?: string;
  duration?: number | null;
  availableQualities?: YtQualityOption[];
  igMeta?: IgMeta;
};

const KNOWN_PREVIEW_IDS = new Set([
  "preview-travel",
  "preview-food",
  "preview-city",
  "preview-failed",
]);

/** Strip legacy demo/preview records while preserving all genuine downloads. */
export function stripLegacyDemoHistory(items: unknown): DownloadItem[] {
  if (!Array.isArray(items)) return [];
  return items.filter((raw): raw is DownloadItem => {
    if (!raw || typeof raw !== "object") return false;
    const item = raw as Record<string, unknown>;
    if (item.demo === true) return false;
    if (typeof item.id === "string" && KNOWN_PREVIEW_IDS.has(item.id)) return false;
    if (item.platform !== "youtube" && item.platform !== "instagram") return false;
    return true;
  });
}

type AppState = {
  recentUrls: string[];
  history: DownloadItem[];
  savedResources: SavedResource[];
  pushRecent: (url: string) => void;
  upsertHistory: (item: DownloadItem) => void;
  clearHistory: () => void;
  removeDownload: (id: string) => void;
  findExistingDownload: (url: string) => DownloadItem | undefined;
  saveResource: (res: SavedResource) => void;
  removeSavedResource: (url: string) => void;
  pending: Pending | null;
  setPending: (p: Pending) => void;
  clearPending: () => void;
  activeResourceUrl: string | null;
  setActiveResourceUrl: (url: string | null) => void;
  selectedResource: (ResourceCandidate & { reelUrl?: string; reelTitle?: string }) | null;
  setSelectedResource: (res: (ResourceCandidate & { reelUrl?: string; reelTitle?: string }) | null) => void;
  currentPlayerId: string | null;
  setCurrentPlayerId: (id: string | null) => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  dark: boolean;
  setDark: (dark: boolean) => void;
  hasSeenOnboarding: boolean;
  setHasSeenOnboarding: (seen: boolean) => void;
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  isPremium: boolean;
  upgrade: () => void;
};

type Persisted = Pick<
  AppState,
  "recentUrls" | "history" | "savedResources" | "dark" | "hasSeenOnboarding" | "isPremium"
>;

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      recentUrls: [],
      history: [],
      savedResources: [],
      pushRecent: (url) =>
        set((s) => ({ recentUrls: [url, ...s.recentUrls.filter((u) => u !== url)].slice(0, 20) })),
      upsertHistory: (item) =>
        set((s) => ({ history: [item, ...s.history.filter((h) => h.id !== item.id)] })),
      clearHistory: () => {
        get().history.forEach((item) => deleteLocalFile(item.localUri));
        set({ history: [] });
      },
      removeDownload: (id) => {
        const target = get().history.find((item) => item.id === id);
        if (target?.localUri) deleteLocalFile(target.localUri);
        set((s) => ({ history: s.history.filter((item) => item.id !== id) }));
      },
      findExistingDownload: (url) => {
        const normalized = url.trim();
        return get().history.find(
          (item) =>
            item.status === "complete" &&
            item.url.trim() === normalized &&
            localFileExists(item.localUri)
        );
      },
      saveResource: (res) =>
        set((s) => ({
          savedResources: [res, ...s.savedResources.filter((r) => r.url !== res.url)].slice(0, 100),
        })),
      removeSavedResource: (url) =>
        set((s) => ({ savedResources: s.savedResources.filter((r) => r.url !== url) })),
      pending: null,
      setPending: (pending) => set({ pending }),
      clearPending: () => set({ pending: null }),
      activeResourceUrl: null,
      setActiveResourceUrl: (activeResourceUrl) => set({ activeResourceUrl }),
      selectedResource: null,
      setSelectedResource: (selectedResource) => set({ selectedResource }),
      currentPlayerId: null,
      setCurrentPlayerId: (currentPlayerId) => set({ currentPlayerId }),
      drawerOpen: false,
      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
      dark: false,
      setDark: (dark) => set({ dark }),
      hasSeenOnboarding: false,
      setHasSeenOnboarding: (hasSeenOnboarding) => set({ hasSeenOnboarding }),
      hasHydrated: false,
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      isPremium: false,
      upgrade: () => set({ isPremium: true }),
    }),
    {
      name: "getreel",
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: (persistedState: unknown) => {
        if (!persistedState || typeof persistedState !== "object") return persistedState as Persisted;
        const state = persistedState as Record<string, unknown>;
        return {
          ...state,
          history: stripLegacyDemoHistory(state.history),
        };
      },
      onRehydrateStorage: () => (state, error) => {
        try {
          if (error || !state) return;
          const cleaned = stripLegacyDemoHistory(state.history).map((item) => {
            if (item.status === "downloading" || item.status === "queued") {
              return { ...item, status: "failed" as const, progress: 0 };
            }
            if (item.localUri) {
              const migrated = migrateCacheFileToDocument(item.localUri);
              return { ...item, localUri: migrated };
            }
            return item;
          });
          useApp.setState({ history: cleaned });
        } catch {
        } finally {
          useApp.setState({ hasHydrated: true });
        }
      },
      partialize: (s): Persisted => ({
        recentUrls: s.recentUrls,
        history: s.history,
        savedResources: s.savedResources,
        dark: s.dark,
        hasSeenOnboarding: s.hasSeenOnboarding,
        isPremium: s.isPremium,
      }),
    }
  )
);
