# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke + Video Subtitle OCR Filter.
- Git: Branch `main`.
- Current Phase: T17.1 (Atomic Comment-Preserving Config) DONE; Phase 25 (Content Impact Score) DONE.
- Next Session Read First: AGENTS.md -> RESUME.txt -> STATE.md -> PLAN.md; then SPEC.md (behavior) & DESIGN.md (before ANY UI/CSS/HTML).
- Completed: Phases 0-25, UI Redesign (P-UI-0..P-UI-5), T24.1–T24.3, Phase 25, T17.1 (`infrastructure/config.py`).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists as Python entry point at root.
- Verification: `python -m pytest tests/test_config_write.py tests/test_tts.py -q` (21/21 passed, 2026-12-09).
- Config Management: `infrastructure/config.py` uses `ruamel.yaml` + atomic temp-file `os.replace` + mtime cache.
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: Inline Karaoke directly on `#script-editor` backdrop + persisted `last_preview` per project.
- Runtime: Windows, Python 3.13, FastAPI on http://127.0.0.1:8000 via start.bat.
