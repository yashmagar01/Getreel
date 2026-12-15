# Getreel — Physical Device Integration Test Plan

**Target Build:** `com.getreel.app` (Debug APK for LAN HTTP testing, or Release APK over HTTPS)  
**Note:** No manual test may be marked `PASS` without physical-device/emulator execution evidence.

---

## 1. YouTube Tests

| ID | Preconditions | Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **YT-01** | Backend running, `App/.env` configured, same Wi-Fi. | Paste standard `youtube.com/watch?v=...` URL on Home, tap Convert. | Opens Video Found with accurate title, thumbnail, duration, and available quality manifest. | _Pending_ | `PENDING` |
| **YT-02** | Same as YT-01. | Paste `youtube.com/shorts/...` URL, tap Convert. | Opens Video Found; 1080x1920 Short lists `1080p` (never fake `4K`). | _Pending_ | `PENDING` |
| **YT-03** | YT-01 open. | Select `Best quality`, tap Downloads. | Streams to `Paths.document/getreel`, saves to Gallery `Getreel` album, plays with audio in Player. | _Pending_ | `PENDING` |
| **YT-04** | Video has 1080p/720p/480p. | Select `720p HD` (or `480p`), tap Downloads. | Downloads matching resolution MP4 and plays cleanly. | _Pending_ | `PENDING` |
| **YT-05** | YT-01 open. | Select `Audio only`, tap Downloads. | Downloads `.m4a` file and plays audio in Player. | _Pending_ | `PENDING` |
| **YT-06** | Video max height is 720p. | Attempt `1080p` request against `/api/mobile/youtube/download` (or verify UI omits `1080p`). | UI omits unavailable resolutions; backend returns `422 FORMAT_UNAVAILABLE` if forced. | _Pending_ | `PENDING` |
| **YT-07** | Private/deleted video URL. | Paste private or deleted YouTube URL, tap Convert. | Stays on Home with clear `403`/`404` error message; no fake preview. | _Pending_ | `PENDING` |
| **YT-08** | Playlist or non-YouTube URL. | Paste `youtube.com/playlist?list=...` or `https://example.com`. | Rejected on Home with explicit validation message. | _Pending_ | `PENDING` |

## 2. Instagram Tests

| ID | Preconditions | Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **IG-01** | Backend running, public Reel URL. | Paste `/reel/...` URL, tap Convert, select Original quality, tap Downloads. | Downloads playable `.mp4`, exports to `Getreel` album. | _Pending_ | `PENDING` |
| **IG-02** | Public video `/p/...` URL. | Paste video post URL, convert & download. | Downloads original `.mp4` video. | _Pending_ | `PENDING` |
| **IG-03** | Public single-photo `/p/...` URL. | Paste photo post URL, convert & download. | Downloads original `.jpg`/`.png`/`.webp` and previews in Player. | _Pending_ | `PENDING` |
| **IG-04** | Public multi-item carousel URL. | Paste carousel URL, select `Carousel ZIP`, tap Downloads. | Downloads ordered `.zip` (`01_...`, `02_...`); shows archive card in Player. | _Pending_ | `PENDING` |
| **IG-05** | Public photo carousel URL. | Select `PDF document`, tap Downloads. | Downloads multi-page `.pdf` in carousel order. | _Pending_ | `PENDING` |
| **IG-06** | Public Reel with speech/music. | Select `Audio only`, tap Downloads. | Downloads extracted `.m4a` audio track. | _Pending_ | `PENDING` |
| **IG-07** | Private / removed IG post. | Paste private or deleted post URL, tap Convert. | Displays explicit `403`/`404` error; never circumvents login. | _Pending_ | `PENDING` |
| **IG-08** | Backend receives HTTP 429 from IG. | Trigger IG metadata during rate limit. | Displays actionable rate-limit message; no crash. | _Pending_ | `PENDING` |

## 3. Resource Discovery Tests

| ID | Preconditions | Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **RD-01** | Public Reel with resource link in caption/comments/bio. | Paste Reel URL -> Video Found -> `Discover Resources & AI Guide`. | Returns `FOUND` or `POSSIBLE_MATCH` with candidate URL, source, confidence %, and evidence. | _Pending_ | `PENDING` |
| **RD-02** | Reel with "Comment X for DM" and no public link. | Run Resource Discovery. | Returns `NOT_FOUND` with honest message that private DMs cannot be accessed. | _Pending_ | `PENDING` |
| **RD-03** | Reel with no resource signal. | Run Resource Discovery. | Returns `NOT_FOUND` with zero fabricated URLs. | _Pending_ | `PENDING` |
| **RD-04** | Backend unit/integration test. | Pass `http://127.0.0.1:8000` or redirect to `169.254.169.254`. | Marked `unreachable` and blocked before outbound connection. | _Pending_ | `PENDING` |
| **RD-05** | Disconnect backend / Wi-Fi. | Tap Retry on Resource Discovery. | Shows network error with working Retry button. | _Pending_ | `PENDING` |

## 4. AI Reel Intelligence Tests

| ID | Preconditions | Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **AI-01** | Public Reel + valid `GROQ_API_KEY`/`GOOGLE_API_KEY`. | From Resource Discovery, tap `Analyze Reel with AI Guide`. | Displays `EXTRACTED FROM REEL` separately from `SUPPLEMENTARY AI GUIDE` with attribution note. | _Pending_ | `PENDING` |
| **AI-02** | Music-only / silent Reel. | Run Reel Intelligence. | Returns clear error explaining spoken audio is required; no fabricated transcript. | _Pending_ | `PENDING` |
| **AI-03** | Invalid/missing AI provider keys in `backend/.env`. | Run Reel Intelligence. | Returns explicit provider configuration error; app remains stable. | _Pending_ | `PENDING` |
| **AI-04** | Toggle `include_resource_discovery` (API) & retry. | Run analysis, then tap refresh icon. | Completes or hits cache cleanly without duplicate temp files left on disk. | _Pending_ | `PENDING` |

## 5. Android Lifecycle & Storage Tests

| ID | Preconditions | Steps | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **LC-01** | Fresh install. | Complete onboarding, open Downloads tab. | Downloads list is completely empty (no demo items). | _Pending_ | `PENDING` |
| **LC-02** | Completed download in `Paths.document/getreel`. | Force-close app, reopen, open Player. | History persists and local video/audio plays offline. | _Pending_ | `PENDING` |
| **LC-03** | Completed download on device. | Reboot phone, open Getreel -> Downloads -> Player. | File survives reboot and plays offline. | _Pending_ | `PENDING` |
| **LC-04** | Deny Android Gallery/Media permission. | Download a YouTube video. | Video still saves in `Paths.document/getreel` and plays in-app (`inGallery: false`). | _Pending_ | `PENDING` |
| **LC-05** | Start large download, tap `Stop` mid-stream. | Cancel download during progress. | Stream aborts, partial file deleted, row marked `failed` with working Retry. | _Pending_ | `PENDING` |
| **LC-06** | Kill app mid-download, relaunch. | Force-stop app while downloading, reopen Downloads. | Row recovers to `failed` (not stuck in `downloading`). | _Pending_ | `PENDING` |
| **LC-07** | Delete local file externally or clear app data. | Tap missing item in Downloads. | Shows `"File missing"` alert with Retry option instead of broken player. | _Pending_ | `PENDING` |
