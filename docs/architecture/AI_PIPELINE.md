# AI Pipeline (`backend/mobile_intelligence.py`)

See [RESOURCE_DISCOVERY.md](./RESOURCE_DISCOVERY.md) for the end-to-end discovery + AI flow.

- **Transcription**: `transcriber.transcribe_audio` (Groq Whisper `whisper-large-v3` with caption vocabulary hint).
- **Vision & Concept**: `analyzer.analyze_concept` (Gemini / Nvidia vision -> Groq / Gemini / Nvidia text fallback).
- **Classification & Strategy**: `content_classifier.classify` -> `content_strategies.generate_composite` / `roadmap_generator.generate_roadmap` + `apply_gate_honesty_filter`.
- **Controls**: `_AI_SEMAPHORE = asyncio.Semaphore(2)`, `_AI_TIMEOUT_S = 180`, cache lookup before model calls, guaranteed `temp_dir` cleanup.
