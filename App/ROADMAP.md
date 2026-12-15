# Getreel Mobile App — Development Roadmap

> Historical planning notes. The current implementation follows the VidSave Behance case study; use [README.md](README.md) for current scope and backend setup.

**Objective:** Build a native client for Getreel that achieves 1:1 parity with the VidSave design system (Coral-Red, Electric Cyan, Warm Gold) while keeping the same "insane speed" YouTube/Instagram download engine from the Next.js/FastAPI web version.

*(Ponytail tied back, sleeves rolled up. Here is the pragmatic, expert roadmap to get this shipped without pulling your hair out.)*

## 0. The Architecture (The Pragmatic Choice)
- **Framework:** React Native (Expo). We are porting a Next.js web UI, so moving to Expo + NativeWind (Tailwind for React Native) allows us to reuse the exact CSS values and mental model from the web.
- **State & Data:** Zustand for state, raw `fetch` for SSE (Server-Sent Events) to keep the metadata preview feeling instant.
- **Native Bridges:** `expo-file-system` for direct-to-disk chunked downloads (prevents memory OOMs on 4k videos) and `expo-media-library` to save directly to the user's Camera Roll.

## Phase 1: Foundation & Asset Ingestion
1. **Initialize the Core:**
   - Scaffold the app: `npx create-expo-app@latest GetreelApp -t tabs`
   - Install NativeWind and map the VidSave Dribbble palette: Coral-Red, Electric Cyan, Warm Gold.
2. **Asset Pipeline:**
   - Symlink or copy the assets from `C:\Users\Yash\OneDrive\Desktop\Dribbble_Case_Study\VidSave_Assets_Clean`.
   - Setup custom fonts to perfectly match the Dribbble case study typography.
   - Configure global Splash screens and app icons.

## Phase 2: UI/UX Replication (Pixel Perfect)
1. **Input & Hero Layer:** 
   - Replicate the exact padding, border-radii, and drop-shadows of the VidSave input bar. 
   - Ensure the clipboard auto-paste mechanism works on focus for frictionless UX.
2. **Instant Meta Card:**
   - Replicate the web's instant metadata preview card.
   - Use the `wsrv.nl` image caching proxy for rendering Instagram thumbnails without hotlinking blocks.
3. **Download Indicators:**
   - Build the kinetic loader ring/bar matching the case study. Add micro-interactions (e.g., scale "pop" on completion).

## Phase 3: The "Insane Speed" Download Pipeline
*(This is where consumer apps live or die. We do not download to RAM.)*
1. **Event Streaming (SSE):** 
   - Wire the React Native client to your existing FastAPI backend server-sent events for real-time progress.
2. **Direct-to-Disk I/O:** 
   - Route the backend's video stream directly into `expo-file-system.downloadAsync`.
   - Never hold video blobs in React Native bridge memory.
3. **Gallery Persist:** 
   - Request system storage permissions.
   - Use `expo-media-library` to push the downloaded `file://` URI straight into the iOS/Android gallery.

## Phase 4: Polish & Native Feel
1. **Haptic Feedback:** Bind `expo-haptics` to the "Fetch", "Download Started", and "Success" states. 
2. **Error Boundaries:** Graceful toasts for rate-limits, private reels, or network drops (because users will switch off Wi-Fi mid-download).
3. **Share Intent (Stretch Goal):** Register the app as a share target so users can click "Share" on Instagram and send the reel directly to the Getreel app.

---
**Next Step for Execution:** Tell me when you are ready, and we will scaffold the Expo project right in this `/App` folder and map the styles.
