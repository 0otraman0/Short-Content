# Project State (2026-11-27)
- Scope: YouTube Shorts Narration Tool + Multi-Provider Voices (Edge & Kokoro).
- Git: Branch `main`.
- Completed: Phases 0-17 fully finished and verified (T17.1 to T17.4 done).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists at root.
- Verification: 90/90 tests pass in test suite (zero failures, zero regressions).
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI fully selectable & auditionable.
- Topics: 10 pre-verified facts + batch AI generator with non-repeating diverse facts.
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.
