import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { fetch } from "expo/fetch";
import { apiBase, type YtQuality } from "./api";

// ponytail: legacy API binds the OLD native module (present in older Expo Go),
// the new index requires ExpoMediaLibraryNext (SDK 57 Go only). Lazy so a missing
// module fails only at save time, never at screen render.
function getMediaLibrary(): typeof import("expo-media-library/legacy") {
  try {
    return require("expo-media-library/legacy");
  } catch {
    throw new Error("Gallery export needs Expo Go with Media Library — update Expo Go and retry.");
  }
}

// ponytail: ARCHITECTURAL CONSTRAINT — never buffer video bytes in JS/RN bridge
// memory (no base64/readAsString on media files; 4K = OOM crash). Stream
// direct-to-disk, then hand the OS gallery a file URI. Touching this pattern
// needs explicit sign-off. (ROADMAP_v2 §4)

export type DownloadProgress = { bytesWritten: number; totalBytes: number };

/** Gallery save shared by video + thumbnail paths (permission + success haptic in one place). */
export async function saveToGallery(uri: string) {
  const MediaLibrary = getMediaLibrary();
  // ponytail: write-only — Expo Go can't grant full (read) library access on modern
  // Android, but contributing new files needs no read permission. Full read stays a
  // dev-build feature; we never list the library, so nothing is lost.
  const { status } = await MediaLibrary.requestPermissionsAsync(true);
  if (status !== "granted") throw new Error("Gallery permission denied");
  const asset = await MediaLibrary.createAssetAsync(uri);
  try {
    // ponytail: one album answers "where did it land" — Gallery › Getreel.
    await MediaLibrary.createAlbumAsync("Getreel", asset, false);
  } catch {}
  await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  return asset;
}

/** Filenames from video titles — strip illegal chars, cap length. */
export function safeName(title: string, ext: string) {
  const base = title
    .replace(/[\\/:*?"<>|#%&{}$!'@+=`~]/g, "")
    .trim()
    .slice(0, 80);
  return `${base || "video"}${ext}`;
}

// ponytail: progress fires per chunk — throttle store writes to ~256KB steps.
function throttleProgress(on?: (p: DownloadProgress) => void) {
  let last = -1;
  return (bytesWritten: number, totalBytes: number) => {
    if (!on) return;
    if (bytesWritten - last > 256 * 1024 || bytesWritten === totalBytes) {
      last = bytesWritten;
      on({ bytesWritten, totalBytes });
    }
  };
}

/**
 * YT endpoint streams the file from a POST (no token) — native download tasks are
 * GET-only, so pump response chunks straight to disk via FileHandle. One chunk in
 * memory at a time: same OOM profile as the native path, zero backend changes.
 */
export async function downloadYoutubeStream(
  url: string,
  quality: YtQuality,
  filename: string,
  onProgress?: (p: DownloadProgress) => void
) {
  const base = apiBase();
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); // Download Start = Heavy (§5)
  let res: Response;
  try {
    res = await fetch(`${base}/api/youtube/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, quality }),
    });
  } catch {
    throw new Error("Can't reach backend — is it running and on the same Wi-Fi?");
  }
  if (!res.ok) {
    let detail = "YouTube download failed";
    try {
      detail = (await res.json()).detail || detail;
    } catch {}
    throw new Error(detail);
  }
  const disp = res.headers.get("Content-Disposition");
  const name = disp?.match(/filename="?([^";]+)"?/)?.[1] ?? filename;
  const total = Number(res.headers.get("Content-Length") ?? -1);
  if (!res.body) throw new Error("Streaming unsupported on this device — try again.");
  const dest = new File(Paths.cache, "getreel", name);
  dest.parentDirectory.create({ intermediates: true, idempotent: true });
  if (dest.exists) dest.delete();
  const emit = throttleProgress(onProgress);
  const reader = res.body.getReader();
  const handle = dest.open();
  let written = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        handle.writeBytes(value);
        written += value.length;
        emit(written, total);
      }
    }
  } finally {
    handle.close();
    try {
      reader.releaseLock();
    } catch {}
  }
  emit(written, written);
  return dest;
}

/** Thumbnail JPG: plain GET, so the native download task handles it. Caller saves to gallery. */
export async function downloadThumbnail(
  imageUrl: string,
  filename: string,
  onProgress?: (p: DownloadProgress) => void
) {
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  const dest = new File(Paths.cache, "getreel", filename);
  dest.parentDirectory.create({ intermediates: true, idempotent: true });
  if (dest.exists) dest.delete();
  const emit = throttleProgress(onProgress);
  const out = await File.downloadFileAsync(imageUrl, dest, {
    onProgress: (e) => emit(e.bytesWritten, e.totalBytes),
  });
  return out;
}

// Haptic map (§5): Fetch = Medium, Download Start = Heavy (above), Success/Error = notification.
export const haptics = {
  fetch: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

// Clipboard fast-paste for the Home URL input (§3) — one-liner kept here so every
// caller shares null-safe behavior instead of re-implementing it.
export { getStringAsync as pasteUrl } from "expo-clipboard";
