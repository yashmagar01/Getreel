# Getreel — Local Backend & Android Setup

## Architecture
The Android app (`App/`, Expo SDK 57 / React Native) communicates over HTTP JSON and streamed file responses with the FastAPI backend (`backend/`) running on your laptop over the same Wi-Fi LAN.

- **YouTube**: Metadata and format manifest via `POST /api/mobile/youtube/info`; direct-to-disk streaming via `POST /api/mobile/youtube/download` (strict quality validation, no silent fallback).
- **Instagram**: Public Reels, video posts, photo posts, and carousels via `POST /api/mobile/instagram/info`; single media, ordered ZIP, PDF, or `.m4a` audio via `POST /api/mobile/instagram/download`.
- **Resource Discovery & AI**: `POST /api/mobile/resource/discover` and `POST /api/mobile/intelligence/analyze`.
- **Health**: `GET /health` and `GET /api/mobile/health`.

## 1. Start FastAPI on Your Laptop
```powershell
cd C:\Users\Yash\OneDrive\Desktop\Getreel\backend
.\venv\Scripts\Activate.ps1
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```
`--host 0.0.0.0` binds all network interfaces so your phone can reach the server. Never put `0.0.0.0` in `App/.env`.

## 2. Find Your Laptop's LAN IP & Open Firewall
Run `ipconfig` and note your Wi-Fi adapter's IPv4 address (e.g., `192.168.1.25`). Allow inbound TCP port `8000` on your private network in Windows Defender Firewall.

Verify from your phone's browser:
`http://<YOUR-LAN-IP>:8000/health` -> `{"status":"ok"}`

## 3. Configure `App/.env` & Rebuild APK
Create `App/.env` from `App/.env.example`:
```dotenv
EXPO_PUBLIC_BACKEND_ENABLED=true
EXPO_PUBLIC_BACKEND_URL=http://<YOUR-LAN-IP>:8000
```
`EXPO_PUBLIC_*` variables are inlined into the JavaScript bundle at build time. Any change to `App/.env` requires restarting Metro / rebuilding and reinstalling the APK:
```powershell
subst S: C:\Users\Yash\OneDrive\Desktop\Getreel
Set-Location S:\App\android
.\gradlew.bat assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
Set-Location C:\Users\Yash\OneDrive\Desktop\Getreel
subst S: /D
```

## Local-Network Limitations
- Phone and laptop must share the same Wi-Fi network; mobile data will not reach a private LAN IP.
- If the laptop sleeps, shuts down, or changes IP (reserve it in your router DHCP settings), requests fail until restored/rebuilt.
- Production deployments should use HTTPS rather than cleartext HTTP.
