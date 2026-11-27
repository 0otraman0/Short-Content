# Project State (2026-11-27)
- Scope: YouTube Shorts Narration Tool + Multi-Provider Voices (Edge & Kokoro).
- Git: Branch `main`.
- Completed: Phases 0-16, T17.1 done, T17.2 done, T17.3 done (UI tabs & voice preview).
- In progress: Phase 17 (T17.4 next: full test suite verification & regression check).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists at root.
- Verification: 9/9 in test_ui_layout.py, 13/13 in test_tts.py, 16/16 in test_topics.py.
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.
