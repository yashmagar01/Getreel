# Security Review

- **SSRF Guards**: `yt_downloader.assert_youtube_url` restricts to `youtube.com`, `youtu.be`, `m.youtube.com` over `http`/`https`. `mobile_api.InstagramRequest` restricts to `instagram.com` / `www.instagram.com` `/reel|reels|p|tv/<shortcode>` without embedded credentials.
- **No Secrets in APK**: All API keys and cookies stay in `backend/.env` / server secret files. `App/.env` only holds `EXPO_PUBLIC_BACKEND_ENABLED` and `EXPO_PUBLIC_BACKEND_URL`.
- **Public Content Only**: Private/login-gated Instagram and YouTube content returns `403 RESTRICTED_MEDIA` without attempting authentication circumvention.
- **Temp File Hygiene**: Per-request `tempfile.mkdtemp` directories are cleaned up via `BackgroundTask(shutil.rmtree, ...)` on `FileResponse` completion and in `except`/`finally` blocks on timeout, cancellation, or error.
- **Resource Limits**: `_DOWNLOAD_SEMAPHORE` (4 concurrent) and `_AI_SEMAPHORE` (2 concurrent) with explicit timeouts (`35s` info, `180s` download/AI).
