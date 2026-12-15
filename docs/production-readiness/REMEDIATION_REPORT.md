# Getreel — Production Hardening Remediation Report

**Date:** 2026-12-15  
**Baseline Commit:** `b5fa499160fed9fee8b25be4cd24aa5e029a8880`

---

## 1. Fixes Implemented

| ID | Fix Summary | Files Changed |
|---|---|---|
| **AUD-01 (P0)** | Replaced `follow_redirects=True` and unbounded `.text` in `_verify_url_reachable` with DNS-pinned public-IP resolution (`_resolve_safe_pinned_target` using `sni_hostname` + `Host` header + IP-literal URL to eliminate DNS rebinding/TOCTOU), manual hop-by-hop redirect re-validation (max 3), and 64 KB response cap (`_read_bounded_title`). | `backend/mobile_intelligence.py` |
| **AUD-02 (P0/P1)** | Moved Android download storage from `Paths.cache` to persistent `Paths.document/getreel`. Added `migrateCacheFileToDocument` to safely move valid legacy cached downloads without deleting user media. | `App/lib/download.ts`, `App/store/useApp.ts` |
| **AUD-03 (P1)** | Added rehydration recovery in `useApp.ts` so interrupted `"downloading"`/`"queued"` items transition to `"failed"`, and added `localFileExists` check in `downloads.tsx` before opening Player. | `App/store/useApp.ts`, `App/app/(tabs)/downloads.tsx` |
| **AUD-04 (P1)** | Updated `build_format_manifest` to classify video resolution using `min(width, height)` so vertical YouTube Shorts (`1080x1920`) report `1080p` instead of `2160p 4K`. | `backend/yt_downloader.py` |
| **AUD-05 (P2)** | Explicitly rejected YouTube `/playlist` URLs in `assert_youtube_url` and removed `playlist` from `YOUTUBE_RE`. | `backend/yt_downloader.py`, `App/lib/api.ts` |
| **AUD-06 (P2)** | Replaced misleading `pause-circle` alert button on `"downloading"` rows with an honest `ActivityIndicator`. | `App/app/(tabs)/downloads.tsx` |
| **AUD-07 (P2)** | Restricted `deleteLocalFile` to URIs inside Getreel's `getreel/` directory. | `App/lib/download.ts` |

## 2. Verification Results

- **Backend Test Suite (`backend/venv/Scripts/python.exe -m pytest -v`)**: `85 passed, 2 skipped` (including 3 new tests in `backend/test_mobile_api.py`: `test_youtube_playlist_url_rejected`, `test_build_format_manifest_vertical_shorts_not_4k`, `test_verify_url_reachable_blocks_ssrf_and_internal_ips`). The 2 skipped tests are pre-existing live-target tests (`test_bio_layer.py`, `test_replay_harness.py`).
- **Android TypeScript (`cd App; npx tsc --noEmit`)**: Passed with `0` errors.
- **Android Release APK (`assembleRelease`)**: `BUILD SUCCESSFUL` in `1m 55s`.
  - Path: `App/android/app/build/outputs/apk/release/app-release.apk`
  - Size: `78,955,002` bytes
  - SHA-256: `6335A942BFC3A4A814C7FC839A4D85A5565178B81F1AD49DCD77FB3BB02EDE19`

## 3. Distinction: Automated vs. Manual Testing
- **Automated (Verified)**: Backend API contracts, SSRF IP/redirect blocking, YouTube Shorts resolution manifest, playlist rejection, Instagram carousel/ZIP/PDF/audio mocking, TypeScript compilation, and Gradle release APK packaging.
- **Manual On-Device (Not Yet Executed)**: No Android device or emulator was connected via `adb devices` in this environment. Live on-device verification (YouTube/Instagram real downloads, Resource Discovery, Reel Intelligence, offline playback across app/device restart, and gallery export) remains required on hardware.

## 4. Remaining Risks & Blockers
1. **Release Signing**: `App/android/app/build.gradle` still uses `signingConfigs.debug` for `release` builds — replace with a production keystore before Play Store distribution.
2. **Cleartext LAN HTTP**: `AndroidManifest.xml` does not enable global `usesCleartextTraffic`; testing against a local `http://<LAN-IP>:8000` backend in a release APK requires either HTTPS/tunneling or a debug build/network-security-config.
