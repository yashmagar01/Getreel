# Testing Strategy

- **Backend Unit & API Tests (`backend/test_mobile_api.py` + existing `test_*.py`)**: Deterministic mocks and `FastAPI TestClient` fixtures; CI does not depend on live YouTube or Instagram availability.
- **Android TypeScript Check**: `cd App; npx tsc --noEmit`.
- **Android Release Build**: `gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64` (using `subst S:` if needed for Windows 260-char Ninja path limit).
- **Device/Emulator Validation**: Install APK via `adb` and verify live YouTube, Instagram, Resource Discovery, local playback, gallery export, and temp cleanup separately from CI.
