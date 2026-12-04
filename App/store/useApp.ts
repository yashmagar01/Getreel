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
  duration?: number | null;
  at: number;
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
};

type AppState = {
  recentUrls: string[];
  history: DownloadItem[];
  pushRecent: (url: string) => void;
  upsertHistory: (item: DownloadItem) => void;
  pending: Pending | null;
  setPending: (p: Pending) => void;
  clearPending: () => void;
  currentPlayerId: string | null;
  setCurrentPlayerId: (id: string | null) => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  dark: boolean;
  setDark: (dark: boolean) => void;
  isPremium: boolean;
  upgrade: () => void;
};

type Persisted = Pick<AppState, "recentUrls" | "history" | "dark" | "isPremium">;

// ponytail: one store for UI + history (history/dark/premium survive restart).
export const useApp = create<AppState>()(
  persist(
    (set) => ({
      recentUrls: [],
      history: [],
      pushRecent: (url) =>
        set((s) => ({ recentUrls: [url, ...s.recentUrls.filter((u) => u !== url)].slice(0, 20) })),
      upsertHistory: (item) =>
        set((s) => ({ history: [item, ...s.history.filter((h) => h.id !== item.id)] })),
      pending: null,
      setPending: (pending) => set({ pending }),
      clearPending: () => set({ pending: null }),
      currentPlayerId: null,
      setCurrentPlayerId: (currentPlayerId) => set({ currentPlayerId }),
      drawerOpen: false,
      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
      dark: false,
      setDark: (dark) => set({ dark }),
      isPremium: false,
      upgrade: () => set({ isPremium: true }),
    }),
    {
      name: "getreel",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s): Persisted => ({
        recentUrls: s.recentUrls,
        history: s.history,
        dark: s.dark,
        isPremium: s.isPremium,
      }),
    }
  )
);
