# Getreel — Deep Implementation Audit

**Audit Date:** 2026-12-15  
**Audited Commit:** `b5fa499160fed9fee8b25be4cd24aa5e029a8880` (`main` == `origin/main`)  
**Release APK Verified:** `App/android/app/build/outputs/apk/release/app-release.apk` (`78,954,190` bytes, SHA-256 `1C5AE78046469B9CE11D844B7AE0C05A6B39E8134D9BA1DDC54CCD1FC8576D5F`)

---

## 1. Executive Summary
The codebase has a clean separation between the existing web routes (`backend/main.py`) and the additive Android mobile API (`backend/mobile_api.py`, `backend/mobile_intelligence.py`), and runtime demo data/simulation was removed in `b5fa499`. However, the deep read-only audit identified **1 P0 security defect** (unbounded SSRF/redirect risk in Resource Discovery URL verification), **1 P0/P1 data-loss defect** (Android downloads saved to `Paths.cache` instead of persistent `Paths.document`), and several **P1/P2 reliability and product-honesty defects** (missing file-existence checks on persisted history, stale `"downloading"` state after app restart, misleading pause button, YouTube vertical Shorts resolution classification, and playlist URL handling).

## 2. Actual Git and Build State
- `HEAD` and `origin/main` are identical at `b5fa499160fed9fee8b25be4cd24aa5e029a8880`.
- Working tree has no modified tracked files (only untracked `context.txt`).
- Release APK exists at `App/android/app/build/outputs/apk/release/app-release.apk` (`78,954,190` bytes, SHA-256 `1C5AE78046469B9CE11D844B7AE0C05A6B39E8134D9BA1DDC54CCD1FC8576D5F`).

## 3. Architecture Overview
- **Android (`App/`)**: Expo SDK 57 / React Native 0.86.3, Expo Router, NativeWind, Zustand + AsyncStorage (`getreel`, `version: 2`), `expo/fetch` + `expo-file-system`, `expo-video`, `expo-media-library`.
- **Backend (`backend/`)**: FastAPI with web routes in `main.py` (untouched) and mobile routes under `/api/mobile/*` in `mobile_api.py` + `mobile_intelligence.py`.

## 4. YouTube Implementation Assessment
- Metadata + format manifest (`POST /api/mobile/youtube/info`) and strict quality download (`POST /api/mobile/youtube/download`) work cleanly for standard watch and `youtu.be` URLs.
- **Confirmed gap**: `build_format_manifest` in `backend/yt_downloader.py` uses `fmt.get("height")` alone. For vertical YouTube Shorts (e.g., `1080x1920`), `height` is `1920`, which is misclassified as `2160p 4K` (`1441 <= 1920 <= 2160`) instead of `1080p` (`min(width, height)`).
- **Confirmed gap**: `YOUTUBE_RE` in `App/lib/api.ts` accepts `/playlist` URLs, but `yt_downloader.py` sets `noplaylist: True` and does not explicitly reject pure playlist URLs with a clear user message.

## 5. Instagram Implementation Assessment
- `mobile_api.py` handles Reels, video posts, single photos, carousels (ordered ZIP, individual `item_index`, PDF via Pillow, `.m4a` audio via ffmpeg), partial-carousel headers (`X-Getreel-Partial`), and 403/404/429 error mapping.
- Temp directories (`getreel-ig-*`) are cleaned up via `BackgroundTask` and `except` blocks.

## 6. Resource Discovery Assessment
- `mobile_intelligence.py` reuses `ig_meta`, `downloader`, `transcriber`, `frame_extractor`, `analyzer`, `link_finder`, and `cache` with typed outcomes (`FOUND`, `POSSIBLE_MATCH`, `NOT_FOUND`, `INACCESSIBLE`, `FAILED`).
- **Confirmed P0 SSRF Defect**: `_verify_url_reachable(url)` in `backend/mobile_intelligence.py` uses `httpx.AsyncClient(follow_redirects=True, timeout=6.0)` without blocking localhost, loopback (`127.0.0.1`, `::1`), private IPv4/IPv6 ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), link-local / cloud metadata (`169.254.169.254`, `169.254.0.0/16`), or redirects to internal targets, and does not bound response body bytes.

## 7. AI Intelligence Assessment
- `analyze_reel_intelligence` cleanly separates `extracted_from_reel` from `ai_guide` (`is_ai_supplementary: true`, `attribution_note`) and checks `cache.get_cached_result` before calling LLM/Whisper providers.
- `_AI_SEMAPHORE = asyncio.Semaphore(2)` and `_AI_TIMEOUT_S = 180` bound concurrent AI work, with `shutil.rmtree(temp_dir, ignore_errors=True)` in `finally`.

## 8. Android Storage and Lifecycle Assessment
- **Confirmed P0/P1 Data-Loss Defect**: `App/lib/download.ts` (`streamPostToDisk` and `downloadThumbnail`) writes downloaded media to `new File(Paths.cache, "getreel", ...)`. Android can evict `Paths.cache` at any time, destroying audio/ZIP/PDF files and videos when gallery export is denied. Must use `Paths.document`.
- **Confirmed P1 Lifecycle Defect**: `App/store/useApp.ts` does not transition interrupted `"downloading"` / `"queued"` items to `"failed"` on app restart, and `App/app/(tabs)/downloads.tsx` does not verify whether `localUri` still exists on disk before opening Player.
- **Confirmed P2 Storage Hygiene**: `deleteLocalFile` in `App/lib/download.ts` deletes `localUri` without verifying it resides inside Getreel's app-owned directory.

## 9. Backend Security Assessment
- YouTube/Instagram URL validators prevent SSRF on media download routes.
- No secrets in `App/.env.example` or `EXPO_PUBLIC_*`.
- `App/android/app/src/main/AndroidManifest.xml` does not enable global `usesCleartextTraffic` (secure for production; note that LAN `http://` testing requires either HTTPS/tunnel or a debug-only network security config).

## 10. UI and Product-Honesty Assessment
- Approved UI layout, navigation, and design tokens are preserved.
- `App/app/premium.tsx` honestly states billing is not connected.
- **Confirmed P2 Honesty Defect**: `App/app/(tabs)/downloads.tsx` renders a `pause-circle` button on `"downloading"` rows that pops an alert `"Pause and resume will be available with the connected download service."` instead of an honest status/cancel control.

## 11. Test Coverage Assessment
- Backend `pytest`: `82 passed, 2 skipped` (deterministic mocks in `test_mobile_api.py`, `test_link_resolver.py`, `test_content_*.py`, `test_model_fallback.py`).
- Android: `npx tsc --noEmit` passes (`0` errors); no automated Jest unit tests for Zustand migration/storage helpers yet.

## 12. Confirmed Defects & Remediation Roadmap

| ID | Severity | File & Function | Observed Behavior | Fix & Acceptance Criteria |
|---|---|---|---|---|
| **AUD-01** | **P0** | `backend/mobile_intelligence.py::_verify_url_reachable` | Follows arbitrary redirects and does not block localhost/private/metadata IPs or bound body size. | Validate resolved IP addresses (reject loopback/private/link-local/multicast/reserved), disable automatic redirects or re-validate every hop, stream max 64 KB. Add SSRF unit tests. |
| **AUD-02** | **P0/P1** | `App/lib/download.ts::streamPostToDisk`, `downloadThumbnail` | Saves real downloads under `Paths.cache`, risking OS cache eviction. | Save under `Paths.document/getreel`. Migrate/preserve valid existing `Paths.cache` files without deleting user media. |
| **AUD-03** | **P1** | `App/store/useApp.ts`, `App/app/(tabs)/downloads.tsx` | Interrupted `"downloading"` items stay stuck after app restart; missing `localUri` files are not detected. | On rehydration, mark stale `"downloading"`/`"queued"` items as `"failed"` (`"Interrupted — tap retry"`). Verify file existence before playback. |
| **AUD-04** | **P1** | `backend/yt_downloader.py::build_format_manifest` | Vertical Shorts (`1080x1920`) use `height=1920` and are misclassified as `2160p 4K`. | Classify video resolution by `min(width, height)` when `width` is present; keep `height` fallback otherwise. Add unit test. |
| **AUD-05** | **P2** | `App/lib/api.ts::detectPlatform`, `backend/yt_downloader.py::assert_youtube_url` | Accepts `/playlist` URLs despite single-video-only support. | Reject `/playlist` URLs cleanly with an explicit message. Add unit test. |
| **AUD-06** | **P2** | `App/app/(tabs)/downloads.tsx::Row` | Shows misleading pause-circle alert for `"downloading"` rows. | Replace with honest `"Downloading…"` indicator (no fake pause button). |
| **AUD-07** | **P2** | `App/lib/download.ts::deleteLocalFile` | Deletes any `localUri` without checking Getreel ownership. | Restrict deletion to URIs inside Getreel's `getreel/` directory. |

## 13. Production Blockers (External / Release Signing)
- `App/android/app/build.gradle` uses `signingConfigs.debug` for `release` builds — must be replaced with a production release keystore before Play Store distribution.
- Live on-device testing against a reachable backend (`adb` device/emulator) has not been executed in this environment.
