# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke + Video Subtitle OCR Filter.
- Git: Branch `main`.
- Current Phase: T24.1 persistent project audition preview DONE (UI redesign P-UI-0..P-UI-5 + T24.1 complete).
- Next Session Read First: AGENTS.md -> RESUME.txt -> STATE.md -> PLAN.md; then SPEC.md (behavior) & DESIGN.md (before ANY UI/CSS/HTML).
- Completed: Phases 0-23 (T23.4), UI Redesign (P-UI-0..P-UI-4), Inline Karaoke (P-UI-5 + word-sync fixes), Persistent Preview T24.1 (2026-12-04).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists as Python entry point at root.
- Verification: 33/33 project-preview + UI + topics tests pass (`tests.test_project_preview tests.test_ui_layout tests.test_topics`) + `node --check`.
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: Inline Karaoke directly on `#script-editor` backdrop + persisted `last_preview` per project (`preview_latest.mp3`).
- Export Pipeline: 100% untouched and intact (narration.mp3, subtitles.srt, sources.txt).
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.