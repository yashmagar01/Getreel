// Mobile API client — mirrors frontend/lib/api.ts contracts. Backend reused as-is.
const BASE = (process.env.EXPO_PUBLIC_BACKEND_URL ?? "").replace(/\/+$/, "");

export function backendHost() {
  return BASE || "(unset — add EXPO_PUBLIC_BACKEND_URL to App/.env)";
}

/** True when the app can use live metadata and downloads instead of the local demo flow. */
export function backendConfigured() {
  return process.env.EXPO_PUBLIC_BACKEND_ENABLED === "true" && Boolean(BASE);
}

function needBase() {
  if (!BASE)
    throw new Error("Backend URL not set — add EXPO_PUBLIC_BACKEND_URL to App/.env and restart the server.");
  return BASE;
}

export type Platform = "youtube" | "instagram" | "tiktok";

const YOUTUBE_RE = /(?:youtube\.com\/(?:watch|shorts|playlist)|youtu\.be)/i;

// YouTube-only: every other link is rejected at Convert.
export function detectPlatform(url: string): Platform | null {
  const value = url.trim();
  if (YOUTUBE_RE.test(value)) return "youtube";
  if (/instagram\.com\/(?:reel|reels|p|stories)\//i.test(value)) return "instagram";
  if (/(?:tiktok\.com\/@|vm\.tiktok\.com\/|vt\.tiktok\.com\/)/i.test(value)) return "tiktok";
  return null;
}

export interface YtMeta {
  title: string;
  duration?: number | null;
  thumbnail?: string | null;
  uploader?: string | null;
}

/** Qualities the backend serves (yt-dlp formats; audio = .m4a). */
export type YtQuality = "best" | "1080p" | "720p" | "480p" | "audio";

function friendly(msg: string): string {
  if (!msg) return "Request failed. Please try again.";
  if (msg.includes("cookies.txt") || msg.includes("rate-limit") || msg.includes("expired"))
    return "Instagram access is limited right now. Try again in a few minutes.";
  if (msg.includes("Login required")) return "System maintenance in progress. Try again later.";
  return msg;
}

async function post<T>(path: string, body: object): Promise<T> {
  const base = needBase();
  let r: Response;
  try {
    r = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach backend — is it running and on the same Wi-Fi?");
  }
  if (!r.ok) {
    let detail = "Request failed";
    try {
      detail = (await r.json()).detail || detail;
    } catch {}
    throw new Error(friendly(detail));
  }
  return r.json();
}

/** YT metadata pre-flight — title/duration/thumbnail/uploader, no download. */
export function ytInfo(url: string) {
  return post<YtMeta>("/api/youtube/info", { url, quality: "best" });
}

export function apiBase() {
  return needBase();
}

/** Backend reachability probe — never throws (Home banner uses it). */
export async function health(): Promise<boolean> {
  return (await healthDetailed()).ok;
}

export type HealthState = { ok: boolean; reason: string };

/** Reachability probe with the why — timeout vs refused vs HTTP error. */
export async function healthDetailed(): Promise<HealthState> {
  if (!BASE)
    return { ok: false, reason: "EXPO_PUBLIC_BACKEND_URL is empty — set it in App/.env and restart the server." };
  try {
    const r = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(8000) });
    if (r.ok) return { ok: true, reason: "" };
    return { ok: false, reason: `Server answered HTTP ${r.status} — it is up but /health failed.` };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "AbortError" || name === "TimeoutError")
      return {
        ok: false,
        reason: `Timed out reaching ${BASE} — wrong IP/port, Windows Firewall, or phone not on the same Wi-Fi.`,
      };
    return {
      ok: false,
      reason: `No route to ${BASE} — server down, wrong IP/port, Windows Firewall, or phone not on the same Wi-Fi.`,
    };
  }
}

/** Instant thumbnail via image proxy (same as web ReelPreviewCard). */
export function wsrv(url: string, h = 300) {
  return `https://wsrv.nl/?url=${encodeURIComponent(url)}&h=${h}`;
}

export function formatDuration(sec?: number | null): string | null {
  if (sec == null) return null;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatMB(bytes?: number | null): string | null {
  if (bytes == null) return null;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
