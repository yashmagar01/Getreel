# VidSave Mobile — Plan v3 (supersedes v2)

> Historical plan; some constraints below are superseded by the current VidSave app. See [README.md](README.md) for implemented screens, demo behavior, and current backend contracts.

> **Mission:** Getreel YouTube downloader — any quality, zero credentials. UI built
> completely per `Dribbble_Case_Study` (VidSave concept by Dipu Paul). Zero AI
> features, zero Instagram. Backend reused as-is; no backend changes in any phase.

## 0. What changed from v2
- NOT a pixel-match of Getreel web. Separate app, separate UI, separate tokens
  (`shared/design-tokens` now = VidSave palette; web keeps its own `globals.css`).
- Branding stays **Getreel** (wordmark "Get" dark + "Reel" blue); all layouts per VidSave case study.
- Scope cut: no analyze/report/SSE/capsule flow, no Instagram. Only the YT endpoints (§2).

## 1. Design source (VidSave_Assets_Clean slides)
| Screen | Slides | Notes |
|---|---|---|
| Splash | 15 | Logo + "VidSave / Video Download App", light-blue tint |
| Onboarding ×3 | 15 | Blue panel + download arrow, headline, Continue (blue pill) + Skip All (outline), dots |
| Home | 14, 16 | Hamburger + crown header, "Welcome / Instagram Video Downloader", link card + Convert (navy active / gray disabled), Quick Links rows, Recent Downloads, pill bottom nav (Home/Downloads) |
| Video Found sheet | 14, 17 | Bottom sheet: thumb + title + desc, Size/Duration/Quality rows, Cancel + Downloads |
| Downloads | 14, 17 | All/Complete/Failed pills (navy active), date groups, rows with progress (blue) / Failed (red) |
| Player | 14, 17 | Back + crown, 16:9 video, title + verified author, action row, Downloaded list |
| Drawer | 16 | Menu rows + Light/Dark toggle, Log In (blue) + Sign In (outline) |
| Premium + Success | 18 | Features card (navy), Weekly $2.99 / Yearly $19.99 / Lifetime $39.99, Continue; Congratulations screen |
| Tokens | 09 | Blue `#1555FF`, navy `#001446`, orange `#F97316`, gray `#C7C7CC`, Inter R/M/B |

## 2. Backend contracts (read-only reuse, YouTube only, no credentials)
- `POST /api/youtube/info` `{url, quality:"best"}` → `{title, duration, thumbnail, uploader}` (pre-flight)
- `POST /api/youtube/download` `{url, quality}` → file stream (yt-dlp anonymous; cookies optional server-side)
- Qualities: `best` / `1080p` / `720p` / `480p` / `audio` (.m4a) + client-side thumbnail JPG save
- `GET /health` → backend reachability check from phone
- App config: `EXPO_PUBLIC_BACKEND_URL` must be LAN/phone-reachable (`localhost` fails on-device).

## 3. Nav structure (expo-router, no new nav deps)
- Root stack: `(onboarding)` → `(tabs)` → `player` → sheets (`premium`, `video-found` as modal routes)
- `(tabs)`: exactly 2 tabs (home, downloads) with custom pill tabBar — template's Tab One/Two deleted.
- Drawer: custom slide-over (no `@react-navigation/drawer` dep — hamburger modal only, no gestures).
- Thumbnails: `https://wsrv.nl/?url=<thumb>&h=300` proxy (same as web `ReelPreviewCard`).

## 4. Constraints (non-negotiable)
- Never buffer video bytes in RN bridge memory — backend stream → disk → gallery URI only.
- Colors/radii/spacing from `shared/design-tokens` only. New hex = blocked PR.
- Haptics: Fetch = Medium, Download Start = Heavy, Success/Error = notification.

## 5. Phases
1. ✅ Foundation (SDK 57, router, NativeWind, zustand, 4 native modules, tokens, download helper, store)
2. Rebrand + nav shell (this plan: app.json, tokens, tabs→Home/Downloads, drawer, onboarding)
3. Home (link card, Convert, Quick Links, Recent)
4. Video Found sheet + quality picker + download pipeline (all qualities + thumbnail)
5. Downloads list (All/Complete/Failed from store)
6. Player (`expo-video` — new dep only here, native `<video>`-equivalent; no custom chrome)
7. Drawer + Premium + Success (UI stubs; Login/Premium = no backend, Continue dismisses)
8. Polish: haptics, share-intent, empty states, offline history to AsyncStorage
