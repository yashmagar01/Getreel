# VidSave Android app

This Expo React Native app implements the VidSave case study screens and navigation. It is demo-first: the UI, link validation, local history, quality picker, player preview, drawer, FAQ, settings, and premium screens work without a backend.

For the next coding agent, the detailed architecture, visual quality rules, backend audit, API contracts, limitations, and implementation roadmap are in [HANDOVER.md](./HANDOVER.md).

## Run and build

```powershell
npm install
npx expo start
npx tsc --noEmit
```

Build a release APK from `App/android`:

```powershell
.\gradlew.bat assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

The APK is written to `App/android/app/build/outputs/apk/release/app-release.apk`.

## Current demo behavior

- Instagram Reel, TikTok, and YouTube links open the Video Found preview. When demo mode is enabled, metadata and thumbnails are sample content and the download is simulated locally; it does not save a video file.
- A fresh install starts with four clearly marked preview records so Downloads and Player show the case-study list layouts before a link is converted. Clearing history leaves the lists empty.
- Demo history, appearance, and first-run onboarding state persist on the device.
- Premium selection is a UI preview. No account or payment is created.
- First launch shows the splash and three onboarding slides. Later launches go directly to Home.

## Backend integration

`EXPO_PUBLIC_BACKEND_ENABLED=false` keeps the app in demo mode. To enable the current live YouTube path, set `EXPO_PUBLIC_BACKEND_ENABLED=true` and `EXPO_PUBLIC_BACKEND_URL` in `.env`, then restart Expo and rebuild the native app. The URL must be reachable from the Android device, not `localhost`.

The current client expects:

- `POST /api/youtube/info` with `{ "url": "...", "quality": "best" }`, returning title, uploader, thumbnail, and duration.
- `POST /api/youtube/download` with `{ "url": "...", "quality": "best|1080p|720p|480p|audio" }`, returning a streamed media file.

Instagram and TikTok currently stay in preview mode; their metadata and download endpoints still need to be connected before they can save media.

## Main routes

Home and Downloads tabs; Video Found sheet; download confirmation; Player; navigation drawer; How to Use, FAQ, Settings, About; Premium and success; onboarding and splash.
