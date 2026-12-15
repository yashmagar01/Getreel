# Resource Discovery & AI Pipeline

## Resource Discovery (`backend/mobile_intelligence.py` + `backend/link_finder.py`)
Inspects publicly accessible evidence in order:
1. Cache (`backend/cache.py`)
2. Public oEmbed metadata (`backend/ig_meta.py`)
3. Reel download + caption + visible comments (`backend/downloader.py`)
4. Speech-to-text transcript (`backend/transcriber.py`) and visual frame analysis (`backend/analyzer.py`)
5. Multi-tier public link resolution (`backend/link_finder.py::find_promised_link`)
6. Lightweight HTTP reachability verification (`_verify_url_reachable`)

Outcomes are strictly typed: `FOUND`, `POSSIBLE_MATCH`, `NOT_FOUND`, `INACCESSIBLE`, `FAILED`. Never fabricates URLs or claims private DM retrieval.

## AI Reel Intelligence
- Uses `backend/providers.py` and `backend/model_registry.py` fallback chains.
- Explicitly separates `extracted_from_reel` (grounded transcript, tools, concepts, claims) from `ai_guide` (`is_ai_supplementary: true`, `attribution_note`).
- Downloading media never triggers AI analysis automatically.
