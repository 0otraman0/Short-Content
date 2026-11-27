# Project State (2026-11-27)
- Scope: YouTube Shorts Narration Tool + Multi-Provider Voices (Edge & Kokoro).
- Git: Branch `main`.
- Completed: Phases 0-16, T17.1 done (Kokoro auto-downloader & provider-aware voice locking).
- In progress: Phase 17 (T17.2 next: API endpoint for multi-provider voice listing).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists at root.
- Verification: 11/11 tests in test_tts.py passed, 16/16 in test_topics.py passed.
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.
