# Getreel — Local Backend & Android Setup

## Architecture
The Android app (`App/`, Expo SDK 57 / React Native) communicates over HTTP JSON and streamed file responses with the FastAPI backend (`backend/`) running on your laptop over the same Wi-Fi LAN.

- **YouTube**: `POST /api/mobile/youtube/info`, `POST /api/mobile/youtube/download`
- **Instagram**: `POST /api/mobile/instagram/info`, `POST /api/mobile/instagram/download`
- **Resource Discovery & AI**: `POST /api/mobile/resource/discover`, `POST /api/mobile/intelligence/analyze`
- **Health**: `GET /health`, `GET /api/mobile/health`

## 1. Python Environment & Backend Startup
```powershell
cd C:\Users\Yash\OneDrive\Desktop\Getreel\backend
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```
`--host 0.0.0.0` binds all interfaces so your phone can reach the server. Never put `0.0.0.0` in `App/.env`.

## 2. LAN IP, Firewall & Health Check
Run `ipconfig` for your Wi-Fi IPv4 address (e.g., `192.168.1.25`). Allow inbound TCP port `8000` on your private network in Windows Defender Firewall. From your phone's browser (same Wi-Fi), verify:
`http://<YOUR-LAN-IP>:8000/health` -> `{"status":"ok"}`

## 3. Configure `App/.env` & Build (Debug LAN vs Production HTTPS)
Create `App/.env` from `App/.env.example`:
```dotenv
EXPO_PUBLIC_BACKEND_ENABLED=true
EXPO_PUBLIC_BACKEND_URL=http://<YOUR-LAN-IP>:8000
```
`EXPO_PUBLIC_*` variables are inlined at bundle time—rebuild and reinstall after any `.env` change.
- **Debug APK (LAN HTTP)**: `App/android/app/src/debug/res/xml/network_security_config.xml` permits cleartext HTTP **only** in debug builds (`.\gradlew.bat assembleDebug`).
- **Release APK (HTTPS)**: Production release builds (`.\gradlew.bat assembleRelease`) enforce HTTPS.

## 4. Production Release Signing
Generate a keystore (never commit `*.jks`/`*.keystore`):
```powershell
keytool -genkeypair -v -storetype PKCS12 -keystore getreel-release.keystore -alias getreel -keyalg RSA -keysize 2048 -validity 10000
```
Set `GETREEL_UPLOAD_STORE_FILE`, `GETREEL_UPLOAD_STORE_PASSWORD`, `GETREEL_UPLOAD_KEY_ALIAS`, and `GETREEL_UPLOAD_KEY_PASSWORD` before running `assembleRelease`, then verify with `apksigner verify --print-certs app-release.apk`.

## Limitations
Phone and laptop must share the same Wi-Fi; mobile data or laptop sleep breaks connectivity. Reserve your laptop's LAN IP in your router DHCP settings.
