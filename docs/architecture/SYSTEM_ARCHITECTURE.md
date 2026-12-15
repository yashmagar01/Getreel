# Getreel System Architecture

## Overview
Getreel consists of three main surfaces sharing one FastAPI backend (`backend/`):
1. **Android App (`App/`)**: Expo SDK 57 / React Native 0.86.3 with Expo Router, NativeWind, Zustand + AsyncStorage persistence, direct-to-disk streaming (`expo/fetch` + `expo-file-system`), `expo-video` playback, and `expo-media-library` gallery export.
2. **Web App (`frontend/`)**: Next.js web client using the existing `/api/resource`, `/stream-progress/{job_id}`, `/reel-info`, `/api/instagram/download`, `/download/{token}`, `/api/youtube/*`, and `/capsule*` routes.
3. **Backend (`backend/`)**: FastAPI server with additive mobile routes mounted under `/api/mobile/*` (`backend/mobile_api.py`, `backend/mobile_intelligence.py`) alongside existing web routes (`backend/main.py`).

## Design Tokens
Shared palette and radii live in `shared/design-tokens/index.ts` (`#1555FF` brand blue, `#001446` navy, `#F97316` accent orange, `#F8FAFF` primary background).
