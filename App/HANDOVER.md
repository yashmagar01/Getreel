# Getreel Android App — Coding Agent Handover

> **Integration & Release Readiness Update (2026-12-15):**
> - **Implemented & Automated-Tested:** Runtime demo removal, Zustand v2 migration, `Paths.document/getreel` persistent storage, interrupted-download recovery, YouTube format manifest + vertical Shorts resolution fix, Instagram Reel/video/photo/carousel/ZIP/PDF/audio, Resource Discovery with DNS-pinning SSRF protection, and AI Reel Intelligence.
> - **Build & Signing:** `debug` builds allow cleartext LAN HTTP via `src/debug/res/xml/network_security_config.xml`; `release` builds enforce HTTPS and support `GETREEL_UPLOAD_STORE_*` env vars (falling back to debug keystore locally when unset).
> - **Pending Manual/External:** Physical-device verification ([DEVICE_INTEGRATION_TEST_PLAN.md](../docs/production-readiness/DEVICE_INTEGRATION_TEST_PLAN.md)), production release keystore provisioning, and external HTTPS backend deployment.

This document is the working handover for the Android app in `App/`. It covers the current implementation, how to run and maintain it, the existing backend surface, and the next backend work. The web app and its user-facing flows are a separate product surface: keep their current contracts stable while adding Android support.

## 1. Product intent

VidSave is an Android app based on the supplied VidSave Behance case study. Its UI is implemented in Expo/React Native, with the backend intentionally separated so the app can run in demo mode. The case-study design is the visual authority for color, spacing, typography, layout, and page structure.

The app's eventual media scope is:

- YouTube videos and Shorts: download the best available video-and-audio combination, muxed into a broadly compatible format when needed.
- Instagram Reels: download the best available source media.
- Instagram video posts: download the original video when present.
- Instagram photo posts: save original image files. For multi-image/carousel posts, provide original images and a convenient bundle; offer PDF only as an additional user-facing format if/when the UI exposes a clear choice.
- Promised creator resources: inspect the public Reel/Post context and return likely resource links where evidence supports them. Keep this separate from media download and treat resolution as best-effort, with evidence and confidence. Never promise that every creator automation link can be recovered.

“Highest quality” means the best source representation the platform makes available to the configured extractor/account at request time. It cannot restore quality absent from the source or guarantee access to private, deleted, age-restricted, login-gated, region-blocked, or rate-limited posts.

## 2. Current implementation map

| Area | Source | Responsibility |
|---|---|---|
| App entry/splash | `app/index.tsx` | Waits for persisted state, then opens onboarding or Home. |
| Root navigation | `app/_layout.tsx` | Expo Router stack, Inter font loading, status bar, modal sheets. |
| Main tabs | `app/(tabs)/_layout.tsx`, `components/pillnav.tsx` | Home/Downloads tabs and floating pill navigation. |
| Home | `app/(tabs)/home.tsx` | Paste/clipboard input, link validation, demo or YouTube metadata, Quick Links, recent item. |
| Video Found | `app/video-found.tsx` | Metadata preview, quality picker, simulated demo or live YouTube download. |
| Downloads | `app/(tabs)/downloads.tsx` | Persistent list, All/Complete/Failed filters, grouped dates, retry/remove, progress display. |
| Player | `app/player.tsx` | Native playback for a real local file; interactive visual preview for seeded/demo records. |
| Download confirmation | `app/download-success.tsx` | Honest success summary and gallery location messaging. |
| Onboarding/Premium | `app/onboarding.tsx`, `app/premium.tsx`, `app/success.tsx` | Case-study flows. Premium is a UI simulation; it does not charge or create an account. |
| Help/settings/about | `app/help.tsx` | FAQ, usage guide, settings and history clearing. |
| Shared UI | `components/ui.tsx`, `components/drawer.tsx` | Inter typography, tokens, cards, buttons, header, demo thumbnails, drawer. |
| State | `store/useApp.ts` | Zustand + AsyncStorage persistence for history, settings, onboarding and premium-preview state. |
| API client | `lib/api.ts` | Backend URL, health check, link detection, YouTube metadata and shared formatting. |
| File and gallery code | `lib/download.ts` | Expo file streaming to disk, progress throttling, gallery export and haptics. |
| Design tokens | `../shared/design-tokens/index.ts` | VidSave brand palette and NativeWind token export shared by the app. |

### Screen and route map

- `index` → splash; persisted onboarding state chooses `onboarding` or `(tabs)/home`.
- `(tabs)/home` → URL entry and Quick Links.
- `video-found` → transparent bottom sheet over Home.
- `(tabs)/downloads` → persisted download history.
- `player` → real local file if `localUri` is set; otherwise a labeled demo preview/empty state.
- `download-success` → real-vs-demo receipt.
- `help` → How to Use, FAQ, Settings and About tabs.
- `premium` → UI-only subscription preview; `success` → UI-only premium confirmation.

### State/data model

`DownloadItem` is the durable history record. Relevant fields are `platform`, `status`, `progress`, `url`, `title`, `thumb`, `author`, `duration`, `localUri`, `size`, `inGallery`, and `demo`. Keep demo fixtures explicitly marked `demo: true`; they must never appear as actual saved media or trigger the live downloader. Store only metadata and local file URIs, never media bytes, in Zustand/AsyncStorage.

## 3. Current behavior and known limits

- Backend disabled or unset: Convert opens a local sample preview and a timed simulated completion. No media is downloaded or saved.
- Backend enabled: YouTube uses `POST /api/youtube/info` and streams `POST /api/youtube/download` directly to a file on the phone, then attempts to export it to the VidSave gallery album.
- Instagram and TikTok are accepted by the UI validator but remain demo-only. No Android Instagram metadata/download integration exists yet; TikTok is outside the planned scope unless explicitly added later.
- Fresh-install history is seeded with four labeled demo rows to make case-study list/player layouts visible. Clearing history removes them.
- Premium, login, and payment are placeholders. Do not present them as real billing or authentication.
- The current Android build is not a proof of UI parity. Compare every route/state to the supplied case-study board on the same emulator size before claiming fidelity.
- The current YouTube endpoint has no structured quality manifest. `best` means yt-dlp's best video+audio selector, not an independently user-verifiable promise of 4K. Quality labels must reflect formats actually offered by the source.
- Instagram resource links use the existing web backend's analyzer path. It can miss creator automation links, particularly when they are in private DMs, ephemeral stories, gated comments, or inaccessible accounts. Show confidence/evidence and a useful empty/error state; do not claim certainty.

## 4. Design and quality rules for future UI work

1. Treat the supplied Behance case study (downloaded reference board in the task assets) as the visual source of truth. `App/ROADMAP_v2.md` is a useful screen inventory, but its route/backend sections are historical and are not more authoritative than the current code or case-study board.
2. Use Inter and `shared/design-tokens`. Existing palette: brand blue `#1555FF`, navy `#001446`, orange `#F97316`, light blue/white surfaces. Avoid one-off colors when a token or a close existing style is available.
3. Reuse `Screen`, `Card`, `Tx`, `VsButton`, `IconBtn`, `TopBar`, `Thumb`, and the established tab/drawer components. Keep hit targets comfortable and expose labels on icon-only controls.
4. Keep the established hierarchy and navigation. A backend feature should not silently add or remove UI stages. If a new media type needs UI affordances (for example carousel ZIP/PDF choice), first design the smallest case-study-consistent control and keep platform-specific labels accurate.
5. Demo and live states must be visually distinguishable. Never show fake metadata, progress, success, gallery-save status, or playable media as if it came from a real download.
6. For every UI change, run TypeScript, install/build on Android, and inspect screenshots of all changed states at the target emulator resolution. Validate onboarding, Home, empty/populated Downloads, filters, Video Found/quality expanded, demo and real success, Player, drawer, help/settings, Premium and success as applicable. A green build alone is not visual QA.
7. Test narrow and large Android devices, safe areas/status/navigation bars, keyboard visibility, rotation policy (portrait is configured), slow/no network, and app relaunch after persistence changes.
8. Leave the web UI untouched during Android work. Do not rename or alter existing web API routes/response semantics to fit Android; additive routes or versioned request/response models are preferred.

## 5. Running, configuration and build

From PowerShell:

```powershell
cd C:\Users\Yash\OneDrive\Desktop\Getreel\App
npm install
npx expo start
npx tsc --noEmit
```

Android release build from the repository's long Windows path may hit Ninja's 260-character object-path limit. If that occurs, build through a short drive mapping (do not relocate or rename the workspace):

```powershell
subst S: C:\Users\Yash\OneDrive\Desktop\Getreel
Set-Location S:\App\android
.\gradlew.bat assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

The APK is still in `App/android/app/build/outputs/apk/release/app-release.apk`. Remove only the temporary `S:` mapping after the build exits (`subst S: /D`). A build interrupted before `BUILD SUCCESSFUL` does not produce a verified new APK.

Create `App/.env` from `App/.env.example` for local Android API testing. Set:

```dotenv
EXPO_PUBLIC_BACKEND_ENABLED=true
EXPO_PUBLIC_BACKEND_URL=http://<LAN-IP>:8000
```

The URL is compiled into the JS bundle; restart Expo and rebuild after changing it. Android cannot reach the host machine via `localhost`; use a reachable LAN IP or deployed HTTPS URL and allow the port through the host firewall. Keep all credentials in backend environment/secrets, never in `App/.env` or `EXPO_PUBLIC_*` variables.

The Android project uses Expo SDK 57 / React Native 0.86 and the checked-in lockfile. Avoid dependency upgrades as a side effect of feature work; use Expo-compatible versions and rebuild native code when adding native modules.

## 6. Existing backend audit (before Android integration)

The repository has one Python/FastAPI backend under `backend/`, currently serving the web app and containing some downloader utilities:

| Existing route | Current role | Android readiness |
|---|---|---|
| `GET /health` | Basic server health (`{"status":"ok"}`). | Usable. |
| `POST /api/youtube/info` | yt-dlp metadata preflight; returns title/duration/thumbnail/uploader. | Used by Android. |
| `POST /api/youtube/download` | Downloads via yt-dlp, streams chunks, deletes temp directory after response. Quality names: `best`, `1080p`, `720p`, `480p`, `audio`. | Used by Android. Request is `{url, quality}`; response is raw media with Content-Disposition. |
| `POST /api/mobile/youtube/info` | Additive Android metadata route. | Implemented in `backend/mobile_api.py`; mirrors existing metadata preflight. |
| `POST /api/mobile/youtube/download` | Additive Android file response; request quality is validated, file is streamed from disk, request temp directory is removed after transfer. | Implemented; not yet wired to the app. |
| `POST /api/mobile/instagram/info` | Public Reel/post metadata, media type, and item count. | Implemented; public access only, not yet wired to the app. |
| `POST /api/mobile/instagram/download` | Direct media response: one source item as its original downloaded image/video, multi-item carousel as a lossless ZIP. | Implemented via Instaloader; not yet wired to the app. |
| `POST /api/instagram/download` | Existing web-oriented fast path; accepts `{instagram_url}`, downloads Reel or `/p/` via `download_reel`, returns a temporary download token + metadata. | Not called by Android; not a direct stream. Current validator is described as Reel/Post but media extraction and output assume a video path. |
| `GET /download/{token}` | Streams an Instagram fast-download file by token. | Could be used but token is in-memory, expires after 15 minutes, and stores are process-local. A mobile stream path should not rely on this unless the lifecycle is made explicit. |
| `POST /reel-info` | Instagram oEmbed preflight for `/reel/` and `/p/`. | Not called by Android. Public oEmbed availability is not guaranteed for every post. |
| `POST /api/resource` | Existing web pipeline: analyze Instagram content and search for likely promised resource links. | Do not change its request/SSE contract for Android. Add a separate, mobile-friendly contract if needed. |
| `/stream-progress/{job_id}`, `/capsule*` | Existing web analysis progress and saved result endpoints. | Keep stable for web. |

Relevant code: `backend/main.py`, additive `backend/mobile_api.py`, `backend/yt_downloader.py`, `backend/downloader.py`, `backend/ig_meta.py`, `backend/link_finder.py`, `backend/job_store.py`. Android's current YT client is in `App/lib/api.ts` and `App/lib/download.ts`.

### New Android endpoint contract (current code)

All mobile requests are `POST` with JSON and are mounted under `/api/mobile`:

| Route | Request | Successful response |
|---|---|---|
| `/youtube/info` | `{ "url": "https://…", "quality": "best" }` | JSON metadata: title, duration, thumbnail, uploader and source id. |
| `/youtube/download` | `{ "url": "https://…", "quality": "best" }` (`best`, `1080p`, `720p`, `480p`, `audio`) | Media bytes with a safe `Content-Disposition`, MIME type and automatic temp cleanup after transfer. |
| `/instagram/info` | `{ "url": "https://www.instagram.com/reel/<shortcode>/" }` or `/p/…` | JSON with `id`, `title`, `uploader`, `thumbnail`, `duration`, `media_type` (`video`, `image`, `carousel`) and `media_count`. |
| `/instagram/download` | `{ "url": "…" }` | One video/image as a media file; multiple post assets as a ZIP of source files in carousel order. Response includes `X-VidSave-Media-Count`. |

Validation rejects non-HTTP(S) YouTube hosts and Instagram links whose host/path does not match Instagram Reel/post patterns. Instagram routes currently target public posts and use Instaloader without login. Account-gated media may fail; Instagram errors are mapped to actionable HTTP statuses/messages. ZIP is the current lossless format for multi-asset posts; PDF generation is not implemented.

### Promised resource links

The existing backend already has the expensive resource-resolution pipeline used by the web app: `POST /api/resource` starts a job, then `GET /stream-progress/{job_id}` streams SSE updates. `backend/main.py` downloads/analyzes public Reel context, and `backend/link_finder.py::find_promised_link` searches visible comments, metadata/caption, and further public sources, returning an optional candidate with confidence and `winner_layer`. This is best-effort: comments may be unavailable, external searches may not find the creator's actual gated asset, and bot/DM interception is off by default. The Android app should reuse this analyzer contract (or add a thin adapter) rather than copying its logic or changing the web flow. A React Native SSE reader may need to parse `fetch().body` chunks because browser `EventSource` is not guaranteed in the Expo native runtime.

For local backend development, create `backend/.env` from `backend/.env.example` (store secrets only there), install `backend/requirements.txt`, then run from `backend/`:

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
```

Use the same LAN address configured in `App/.env` to reach the backend from the Android device.

### Backend concerns to resolve during implementation

- “No errors” cannot be guaranteed for third-party platforms. Build explicit, typed errors and retries for transient failures, and distinguish unsupported/private/deleted/login-gated/rate-limited/region-blocked content from server defects.
- Choose a stable Android payload contract. Prefer new `POST /api/mobile/...` routes or compatible additive routes; do not repurpose `/api/instagram/download`, `/api/resource`, or existing web response schemas.
- Validate URL schemes and exact hostnames before invoking yt-dlp. Validate media type and quality; never silently map an unknown quality to “best.” Put request size/time/concurrency limits in place.
- Use per-request temporary directories and guaranteed cleanup on extractor failure, client disconnect, and stream completion. Avoid global in-memory tokens for mobile file delivery if a direct streamed response is practical.
- Do not buffer complete media in Python response memory or in the React Native bridge. Stream backend file chunks to the phone's filesystem and then export the finished file to Android MediaStore/gallery.
- Probe output format and streams with ffprobe/ffmpeg; do not label an `.mkv` or audio-only file as MP4. Mux best video+audio to a compatible output where needed. Keep source quality; do not transcode down unless required and clearly explained.
- Instagram auth/cookies can expire and platform access changes. Use dedicated server-side secrets, avoid logging cookies/authorization headers, and provide a cookieless public-content path only where it works. Never ship account credentials in the APK.
- Photo posts/carousels need a defined format policy: original JPEG/PNG/WebP when available; for multiple assets, a ZIP is the lossless default. PDF is a derived convenience export, not the original, and should preserve image quality/page order. Do not claim a carousel was completely saved if only some assets succeeded.
- Promised links must be resolved only from available public evidence (caption, pinned/visible comments, creator's public profile, reachable public landing pages, and analyzer output). Expose source/evidence and confidence; do not bypass private DMs, login gates, access controls, or creator platform restrictions.
- Additive backend changes still need regression verification of existing web routes. The web code itself should remain unchanged.

## 7. Backend implementation sequence

1. Freeze and baseline the existing API contract: capture current `/health`, YouTube info/download, Instagram download, and `/api/resource` behavior; run relevant existing backend tests before edits.
2. Add the Android API OpenAPI/contract description and strict tests for YouTube watch/Shorts/share URLs and Instagram Reel/video/photo/carousel URLs, malformed hosts, private/deleted posts, and unsupported formats.
3. Improve YouTube metadata with an available-format manifest (`max_available_height`, available qualities, extension/container and audio/video flags). Ensure `best` selects the best available combined source, muxes correctly, preserves safe filenames and reports accurate MIME type/length. Keep the legacy routes stable.
4. Exercise the new Instagram endpoints against public Reel, video post, single-photo post, mixed carousel and photo carousel fixtures. Confirm that Instaloader's returned source files preserve carousel order, filenames and MIME type. Add a partial-result response if extractors can omit inaccessible carousel items; never silently call a partial bundle complete.
5. Add a separate best-effort resource endpoint/adapter for Android. Return likely links with evidence, confidence and clear `not_found`/`inaccessible` outcomes. Reuse the current analyzer/link-finder safely without changing web route semantics.
6. Update `App/lib/api.ts`, `App/lib/download.ts`, and `app/video-found.tsx` only after the contracts are verified. Point the app at `/api/mobile/...`, preserve direct-to-disk streaming, and add real Instagram metadata/download states plus a visible carousel ZIP action where appropriate. Add cancel/timeout handling and make retry safe.
7. Verify backend tests, endpoint integration with representative public assets, Android release build, and emulator UI. Use deterministic fixtures/mocked extractor responses for CI; do not make CI depend on real social platform availability.
8. Deploy/enable the API only after real-device network, secret storage, file cleanup, concurrency, error telemetry and regression checks pass. No backend URL, cookie, key or login data belongs in the APK.

## 8. Suggested acceptance checklist

- YouTube video and Short return accurate preview metadata; best quality includes both video and audio; output is playable, correctly named, and not mislabeled.
- Each explicit quality either returns a valid matching output or a clear “not available” response. “Best” selects the highest available source combination.
- Instagram Reel and video `/p/` return a playable original-quality video where publicly accessible.
- Instagram photo `/p/` returns original photo data, not a fake MP4. Multi-photo carousel preserves order and includes every successfully accessible item, with a clear partial-failure report if not all are accessible.
- Android downloads persist to disk, survive reasonable app backgrounding, report progress, save to the VidSave album when permission is granted, and remain playable in-app when gallery export is denied.
- Error messages are actionable and do not expose credentials or raw cookies. Client disconnects, invalid links, oversized jobs and extractor failures clean temporary files.
- Android additions do not change the web app's existing endpoint contract or UI. Existing backend regression tests pass.
- The resource-finder result is framed as best-effort and shows where each candidate came from; no unsupported promise of guaranteed DM delivery.
- Demo mode remains a complete offline UI preview and never makes network calls or marks a simulated record as a real download.

## 9. Known task-state note

The UI work described above is implemented and previously exercised on the Android emulator. A later visual pass adjusted the Premium feature panel to a navy-to-blue gradient and to open collapsed as shown in the reference. TypeScript passed after that edit. The release build was interrupted during native compilation, so that last visual adjustment has not been verified in a newly installed APK yet. The existing workspace may contain other in-progress app changes; inspect `git status` before changing or committing anything. Do not overwrite or discard them.

The first additive Android backend routes are now in `backend/mobile_api.py` and are included from `backend/main.py`; the existing web route paths and `frontend/` files were not changed. Android still calls the legacy YouTube routes and still simulates Instagram until client integration is completed. The backend route implementation has not yet been exercised against live social links; do not describe it as production verified.
