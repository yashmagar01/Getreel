// Mobile API client for Getreel Android.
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

export function detectPlatform(url: string): Platform | null {
  const value = url.trim();
  if (YOUTUBE_RE.test(value)) return "youtube";
  if (/instagram\.com\/(?:reel|reels|p|tv)\//i.test(value)) return "instagram";
  if (/(?:tiktok\.com\/@|vm\.tiktok\.com\/|vt\.tiktok\.com\/)/i.test(value)) return "tiktok";
  return null;
}

export type YtQuality = "best" | "2160p" | "1440p" | "1080p" | "720p" | "480p" | "360p" | "audio";

export interface YtQualityOption {
  id: YtQuality;
  label: string;
  sub: string;
  height?: number | null;
  ext: string;
  filesize_approx?: number | null;
}

export interface YtMeta {
  id?: string | null;
  title: string;
  duration?: number | null;
  thumbnail?: string | null;
  uploader?: string | null;
  view_count?: number | null;
  is_short?: boolean;
  max_available_height?: number | null;
  has_audio?: boolean;
  available_qualities?: YtQualityOption[];
}

export type IgFormat = "original" | "zip" | "pdf" | "audio";

export interface IgCarouselItem {
  index: number;
  media_type: "video" | "image";
  is_video: boolean;
  thumbnail?: string | null;
}

export interface IgMeta {
  id: string;
  title: string;
  uploader?: string | null;
  thumbnail?: string | null;
  duration?: number | null;
  media_type: "video" | "image" | "carousel";
  media_count: number;
  items: IgCarouselItem[];
  available_formats: IgFormat[];
}

export type ResourceOutcomeStatus = "FOUND" | "POSSIBLE_MATCH" | "NOT_FOUND" | "INACCESSIBLE" | "FAILED";

export interface ResourceCandidate {
  url: string;
  title: string;
  source: string;
  confidence: number;
  evidence: string;
  verification_status: "verified_reachable" | "unverified" | "unreachable";
}

export interface ResourceDiscoveryResult {
  status: ResourceOutcomeStatus;
  reel_metadata?: {
    id?: string | null;
    title?: string | null;
    uploader?: string | null;
    thumbnail?: string | null;
    duration?: number | null;
    caption?: string | null;
  } | null;
  identified_topic?: string | null;
  promised_resource_description?: string | null;
  candidates: ResourceCandidate[];
  failure_reason?: string | null;
  from_cache?: boolean;
}

export interface ReelIntelligenceResult {
  reel_metadata: {
    id?: string | null;
    title?: string | null;
    uploader?: string | null;
    thumbnail?: string | null;
    duration?: number | null;
  };
  extracted_from_reel: {
    topic: string;
    what_creator_shows: string;
    what_creator_withholds: string;
    tools_mentioned: string[];
    key_concepts: string[];
    claims: string[];
    evidence_quality: string;
    transcript: string;
  };
  ai_guide: {
    is_ai_supplementary: boolean;
    attribution_note: string;
    content_type: string;
    summary: string;
    required_tools: string[];
    steps: string[];
    common_mistakes: string[];
    code_snippets: string[];
    roadmap_markdown: string;
  };
  resource_discovery?: ResourceDiscoveryResult | null;
  from_cache?: boolean;
}

function friendly(msg: string): string {
  if (!msg) return "Request failed. Please try again.";
  if (msg.includes("cookies.txt") || msg.includes("rate-limit") || msg.includes("expired"))
    return "Platform access is limited right now. Try again in a few minutes.";
  if (msg.includes("Login required")) return "This post requires a login or is private.";
  return msg;
}

async function post<T>(path: string, body: object, signal?: AbortSignal): Promise<T> {
  const base = needBase();
  let r: Response;
  try {
    r = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      throw new Error("Request cancelled.");
    }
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

/** YouTube metadata + available format manifest pre-flight. */
export function ytInfo(url: string, signal?: AbortSignal) {
  return post<YtMeta>("/api/mobile/youtube/info", { url, quality: "best" }, signal);
}

/** Instagram public post/Reel/carousel metadata pre-flight. */
export function igInfo(url: string, signal?: AbortSignal) {
  return post<IgMeta>("/api/mobile/instagram/info", { url }, signal);
}

/** Discover publicly accessible creator resources for an Instagram Reel/post. */
export function discoverResources(url: string, deep = true, signal?: AbortSignal) {
  return post<ResourceDiscoveryResult>("/api/mobile/resource/discover", { url, deep }, signal);
}

/** Run structured AI Reel Intelligence (transcript, concept, guide, optional resources). */
export function analyzeReelIntelligence(url: string, includeResourceDiscovery = true, signal?: AbortSignal) {
  return post<ReelIntelligenceResult>(
    "/api/mobile/intelligence/analyze",
    { url, include_resource_discovery: includeResourceDiscovery },
    signal
  );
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
    const r = await fetch(`${BASE}/api/mobile/health`, { signal: AbortSignal.timeout(8000) });
    if (r.ok) return { ok: true, reason: "" };
    return { ok: false, reason: `Server answered HTTP ${r.status} — it is up but /api/mobile/health failed.` };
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
  if (bytes == null || bytes <= 0) return null;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
