import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { fetch } from "expo/fetch";
import { apiBase, type IgFormat, type YtQuality } from "./api";

// Lazy so a missing native module fails only at save time, never at screen render.
function getMediaLibrary(): typeof import("expo-media-library/legacy") {
  try {
    return require("expo-media-library/legacy");
  } catch {
    throw new Error("Gallery export needs Expo Go with Media Library — update Expo Go and retry.");
  }
}

export type DownloadProgress = { bytesWritten: number; totalBytes: number };

export type StreamResult = {
  file: File;
  mediaType: string;
  mediaCount: number;
  expectedCount: number;
  partial: boolean;
};

/** Gallery save shared by video + photo + thumbnail paths, organized under Getreel/yt or Getreel/insta. */
export async function saveToGallery(uri: string, platform?: "youtube" | "instagram") {
  const MediaLibrary = getMediaLibrary();
  const { status } = await MediaLibrary.requestPermissionsAsync(true);
  if (status !== "granted") throw new Error("Gallery permission denied");
  const albumName = platform === "instagram" ? "Getreel/insta" : "Getreel/yt";
  try {
    const album = await (MediaLibrary as any).createAlbumAsync(albumName, undefined, false, uri);
    if (album) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return album;
    }
  } catch {}
  const asset = await MediaLibrary.createAssetAsync(uri);
  try {
    await MediaLibrary.createAlbumAsync(albumName, asset, false);
  } catch {}
  await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  return asset;
}

/** Return true if a Getreel-managed local file exists on disk. */
export function localFileExists(uri?: string): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

/** Migrate a valid legacy file from Paths.cache/getreel to persistent Paths.document/getreel. */
export function migrateCacheFileToDocument(uri?: string): string | undefined {
  if (!uri) return undefined;
  try {
    const src = new File(uri);
    if (!src.exists) return undefined;
    if (!uri.includes("/cache/") && !uri.includes("\\cache\\")) {
      return uri;
    }
    const name = uri.split(/[\\/]/).pop() || `media_${Date.now()}`;
    const dest = new File(Paths.document, "getreel", name);
    dest.parentDirectory.create({ intermediates: true, idempotent: true });
    if (!dest.exists) {
      src.move(dest);
    }
    return dest.uri;
  } catch {
    return uri;
  }
}

/** Delete a locally stored Getreel-owned media file when removing a download record. */
export function deleteLocalFile(uri?: string) {
  if (!uri) return;
  if (!uri.includes("/getreel/") && !uri.includes("\\getreel\\")) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {}
}

/** Filenames from media titles or Content-Disposition — strip illegal/URI-unsafe chars, cap length. */
export function safeName(title: string, ext: string) {
  const base = title
    .replace(/[\\/:*?"<>|#%&{}$!'@+=`~\[\]\s]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  return `${base || "media"}${ext}`;
}

function sanitizeHeaderFilename(raw: string): string {
  const dot = raw.lastIndexOf(".");
  const stem = dot > 0 ? raw.slice(0, dot) : raw;
  const ext = dot > 0 ? raw.slice(dot).replace(/[^A-Za-z0-9.]/g, "") : "";
  return safeName(stem, ext || ".bin");
}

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
 * Stream a POST media response straight to disk via FileHandle.
 * Never buffers full media bytes in React Native memory.
 */
async function streamPostToDisk(
  endpoint: string,
  payload: object,
  fallbackFilename: string,
  subfolder: "yt" | "insta",
  onProgress?: (p: DownloadProgress) => void,
  signal?: AbortSignal
): Promise<StreamResult> {
  const base = apiBase();
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  let res: Response;
  try {
    res = await fetch(`${base}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      throw new Error("Download cancelled.");
    }
    throw new Error("Can't reach backend — is it running and on the same Wi-Fi?");
  }
  if (!res.ok) {
    let detail = "Download failed";
    try {
      detail = (await res.json()).detail || detail;
    } catch {}
    throw new Error(detail);
  }

  const disp = res.headers.get("Content-Disposition");
  const rawName = disp?.match(/filename="?([^";]+)"?/)?.[1];
  const name = rawName ? sanitizeHeaderFilename(rawName) : fallbackFilename;
  const total = Number(res.headers.get("Content-Length") ?? -1);
  const mediaType = res.headers.get("Content-Type") || "application/octet-stream";
  const mediaCount = Number(res.headers.get("X-Getreel-Media-Count") ?? "1") || 1;
  const expectedCount = Number(res.headers.get("X-Getreel-Expected-Count") ?? String(mediaCount)) || mediaCount;
  const partial = res.headers.get("X-Getreel-Partial") === "true";

  if (!res.body) throw new Error("Streaming unsupported on this device — try again.");

  const dest = new File(Paths.document, "getreel", subfolder, `${Date.now()}_${name}`);
  dest.parentDirectory.create({ intermediates: true, idempotent: true });
  if (dest.exists) dest.delete();

  const emit = throttleProgress(onProgress);
  const reader = res.body.getReader();
  const handle = dest.open();
  let written = 0;
  let failed = false;

  try {
    for (;;) {
      if (signal?.aborted) {
        failed = true;
        throw new Error("Download cancelled.");
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        try {
          handle.writeBytes(value);
        } catch {
          failed = true;
          throw new Error("Insufficient storage space or write error on device.");
        }
        written += value.length;
        emit(written, total);
      }
    }
  } catch (err) {
    failed = true;
    throw err;
  } finally {
    handle.close();
    try {
      reader.releaseLock();
    } catch {}
    if (failed && dest.exists) {
      try {
        dest.delete();
      } catch {}
    }
  }
  emit(written, written);
  return { file: dest, mediaType, mediaCount, expectedCount, partial };
}

export async function downloadYoutubeStream(
  url: string,
  quality: YtQuality,
  filename: string,
  onProgress?: (p: DownloadProgress) => void,
  signal?: AbortSignal
): Promise<File> {
  const result = await streamPostToDisk(
    "/api/mobile/youtube/download",
    { url, quality },
    filename,
    "yt",
    onProgress,
    signal
  );
  return result.file;
}

export async function downloadInstagramStream(
  url: string,
  format: IgFormat,
  filename: string,
  itemIndex?: number,
  onProgress?: (p: DownloadProgress) => void,
  signal?: AbortSignal
): Promise<StreamResult> {
  return streamPostToDisk(
    "/api/mobile/instagram/download",
    { url, format, ...(itemIndex ? { item_index: itemIndex } : {}) },
    filename,
    "insta",
    onProgress,
    signal
  );
}

/** Thumbnail JPG: plain GET, so the native download task handles it. Caller saves to gallery. */
export async function downloadThumbnail(
  imageUrl: string,
  filename: string,
  onProgress?: (p: DownloadProgress) => void,
  subfolder: "yt" | "insta" = "yt"
) {
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  const dest = new File(Paths.document, "getreel", subfolder, `${Date.now()}_${filename}`);
  dest.parentDirectory.create({ intermediates: true, idempotent: true });
  if (dest.exists) dest.delete();
  const emit = throttleProgress(onProgress);
  const out = await File.downloadFileAsync(imageUrl, dest, {
    onProgress: (e) => emit(e.bytesWritten, e.totalBytes),
  });
  return out;
}

// Haptic map: Fetch = Medium, Download Start = Heavy (above), Success/Error = notification.
export const haptics = {
  fetch: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

export { getStringAsync as pasteUrl } from "expo-clipboard";
