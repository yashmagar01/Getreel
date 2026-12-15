# Android Integration

## Flow
1. **Home (`App/app/(tabs)/home.tsx`)**: Validates YouTube, Instagram, and TikTok URLs. Calls `ytInfo` (`/api/mobile/youtube/info`) or `igInfo` (`/api/mobile/instagram/info`) when `EXPO_PUBLIC_BACKEND_ENABLED=true`.
2. **Metadata & Format Preview (`App/app/video-found.tsx`)**: Displays manifest-driven YouTube qualities or Instagram formats (`original`, `zip`, `pdf`, `audio`, `thumb`), duplicate download detection, direct-to-disk streaming with cancellation (`AbortController`), and an optional "Discover Resources & AI Guide" action for Instagram posts/Reels.
3. **Downloads (`App/app/(tabs)/downloads.tsx`)**: Persistent history in Zustand + AsyncStorage (metadata + `localUri` only, never media bytes). Supports retry, local file deletion on remove, partial carousel notes, and Resource Discovery launch.
4. **Player (`App/app/player.tsx`)**: Plays local video/audio via `expo-video`, previews local images, and shows archive/PDF cards for ZIP/PDF downloads.
5. **Resource Discovery (`App/app/resource-discovery.tsx`)**, **Reel Intelligence (`App/app/reel-intelligence.tsx`)**, **Resource Detail (`App/app/resource-detail.tsx`)**: Reuses `Screen`, `Card`, `Tx`, `VsButton`, `IconBtn`, `Thumb`.
