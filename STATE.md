# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke + Video Subtitle OCR Filter.
- Git: Branch `main`.
- Current Phase: Phase 25 (Content Impact Score R3.6: T25.1–T25.3) DONE.
- Next Session Read First: AGENTS.md -> RESUME.txt -> STATE.md -> PLAN.md; then SPEC.md (behavior) & DESIGN.md (before ANY UI/CSS/HTML).
- Completed: Phases 0-23, UI Redesign (P-UI-0..P-UI-5), Persistent Preview T24.1, Outline Fix, Topic Finder T24.2, Topics 2-Tab T24.3, Content Impact Score Phase 25 (2026-12-08).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists as Python entry point at root.
- Verification: `python -m pytest tests/test_impact.py tests/test_ui_layout.py -v` (23/23 passed) + `node --check static/app.js`; full `python -m pytest` 122/125 passed (3 pre-existing `test_topics.py` failures from modified `data/topics.json`).
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: Inline Karaoke directly on `#script-editor` backdrop + persisted `last_preview` per project (`preview_latest.mp3`).
- Export Pipeline: 100% untouched and intact (narration.mp3, subtitles.srt, sources.txt).
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.