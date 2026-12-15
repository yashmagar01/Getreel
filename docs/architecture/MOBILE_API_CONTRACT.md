# Mobile API Contract (`/api/mobile`)

All mobile endpoints are mounted under `/api/mobile` in `backend/mobile_api.py`. Web endpoints in `backend/main.py` remain unchanged.

## Endpoints

### `GET /api/mobile/health`
Returns server readiness, `ffmpeg` availability, and capability flags (`youtube`, `instagram`, `resource_discovery`, `ai_intelligence`).

### `POST /api/mobile/youtube/info`
- Request: `{ "url": "<youtube_url>", "quality": "best" }`
- Response: `{ id, title, duration, thumbnail, uploader, view_count, is_short, max_available_height, has_audio, available_qualities: [{ id, label, sub, height, ext, filesize_approx }] }`

### `POST /api/mobile/youtube/download`
- Request: `{ "url": "<youtube_url>", "quality": "best|2160p|1440p|1080p|720p|480p|360p|audio" }`
- Response: Streamed `FileResponse` (`video/mp4` or `audio/mp4`) with `Content-Disposition` and automatic temp-dir cleanup.
- Strict quality: returns `422` (`X-Getreel-Error-Code: FORMAT_UNAVAILABLE`) if the requested resolution is not available.

### `POST /api/mobile/instagram/info`
- Request: `{ "url": "<instagram_reel_or_post_url>" }`
- Response: `{ id, title, uploader, thumbnail, duration, media_type, media_count, items, available_formats }`

### `POST /api/mobile/instagram/download`
- Request: `{ "url": "<instagram_url>", "format": "original|zip|pdf|audio", "item_index": <optional int> }`
- Response: Streamed `FileResponse` with `X-Getreel-Media-Count`, `X-Getreel-Expected-Count`, and `X-Getreel-Partial` headers.

### `POST /api/mobile/resource/discover`
- Request: `{ "url": "<instagram_url>", "deep": true }`
- Response: `{ status: "FOUND|POSSIBLE_MATCH|NOT_FOUND|INACCESSIBLE|FAILED", reel_metadata, identified_topic, promised_resource_description, candidates, failure_reason, from_cache }`

### `POST /api/mobile/intelligence/analyze`
- Request: `{ "url": "<instagram_url>", "include_resource_discovery": true }`
- Response: `{ reel_metadata, extracted_from_reel, ai_guide: { is_ai_supplementary: true, attribution_note, ... }, resource_discovery, from_cache }`
