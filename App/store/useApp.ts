import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Platform } from "../lib/api";

export type DownloadStatus = "queued" | "downloading" | "complete" | "failed";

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
  bytes?: number; // downloaded so far — live progress (YT sends no total upfront)
  inGallery?: boolean; // false = file plays in-app, gallery export failed (old Expo Go)
  demo?: boolean; // local preview record; no media file is written
  demoThumbKey?: "travel" | "food" | "city";
  duration?: number | null;
  at: number;
};

/** Metadata resolved by Convert — Video Found sheet consumes it, then it clears. */
export type Pending = {
  url: string;
  platform: Platform;
  title: string;
  desc: string;
  demo?: boolean;
  thumb?: string;
  author?: string;
  duration?: number | null;
  demoThumbKey?: "travel" | "food" | "city";
};

// Local preview items fill the list-heavy case-study screens on a fresh install.
// They are clearly marked as demos and never represent saved media files.
const seededAt = Date.now();
const previewHistory: DownloadItem[] = [
  {
    id: "preview-travel",
    url: "https://www.youtube.com/watch?v=preview-travel",
    platform: "youtube",
    status: "complete",
    progress: 100,
    title: "Mountain sunset travel vlog",
    desc: "Wander with Mia · Best quality",
    author: "Wander with Mia",
    demoThumbKey: "travel",
    duration: 46,
    demo: true,
    at: seededAt,
  },
  {
    id: "preview-food",
    url: "https://www.tiktok.com/@kitchen/video/preview-food",
    platform: "tiktok",
    status: "complete",
    progress: 100,
    title: "Quick street food recipe",
    desc: "Kitchen Stories · 720p HD",
    author: "Kitchen Stories",
    demoThumbKey: "food",
    duration: 31,
    demo: true,
    at: seededAt - 1000 * 60 * 60 * 3,
  },
  {
    id: "preview-city",
    url: "https://www.instagram.com/reel/preview-city/",
    platform: "instagram",
    status: "complete",
    progress: 100,
    title: "City lights after dark",
    desc: "Urban Frames · 1080p Full HD",
    author: "Urban Frames",
    demoThumbKey: "city",
    duration: 22,
    demo: true,
    at: seededAt - 1000 * 60 * 60 * 24,
  },
  {
    id: "preview-failed",
    url: "https://www.instagram.com/reel/preview-failed/",
    platform: "instagram",
    status: "failed",
    progress: 36,
    title: "Evening city reel",
    desc: "Urban Frames · Demo",
    author: "Urban Frames",
    demoThumbKey: "city",
    duration: 19,
    demo: true,
    at: seededAt - 1000 * 60 * 60 * 24 * 3,
  },
];

type AppState = {
  recentUrls: string[];
  history: DownloadItem[];
  pushRecent: (url: string) => void;
  upsertHistory: (item: DownloadItem) => void;
  clearHistory: () => void;
  removeDownload: (id: string) => void;
  pending: Pending | null;
  setPending: (p: Pending) => void;
  clearPending: () => void;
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

type Persisted = Pick<AppState, "recentUrls" | "history" | "dark" | "hasSeenOnboarding" | "isPremium">;

// ponytail: one store for UI + history (history/dark/premium survive restart).
export const useApp = create<AppState>()(
  persist(
    (set) => ({
      recentUrls: [],
      history: previewHistory,
      pushRecent: (url) =>
        set((s) => ({ recentUrls: [url, ...s.recentUrls.filter((u) => u !== url)].slice(0, 20) })),
      upsertHistory: (item) =>
        set((s) => ({ history: [item, ...s.history.filter((h) => h.id !== item.id)] })),
      clearHistory: () => set({ history: [] }),
      removeDownload: (id) => set((s) => ({ history: s.history.filter((item) => item.id !== id) })),
      pending: null,
      setPending: (pending) => set({ pending }),
      clearPending: () => set({ pending: null }),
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
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
      partialize: (s): Persisted => ({
        recentUrls: s.recentUrls,
        history: s.history,
        dark: s.dark,
        hasSeenOnboarding: s.hasSeenOnboarding,
        isPremium: s.isPremium,
      }),
    }
  )
);
