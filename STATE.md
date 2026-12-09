# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke.
- Git: Branch `main`.
- Current Phase: Phase 19 (ES Module Split T19.1–T19.8) DONE; T18.1–T18.2 DONE; T18.3 TODO.
- Next Session Read First: AGENTS.md -> RESUME.txt -> STATE.md -> PLAN.md; then SPEC.md (behavior) & DESIGN.md (before ANY UI/CSS/HTML).
- Completed: Phases 0-25, UI Redesign (P-UI-0..P-UI-5), T24.1–T24.3, Phase 25, T17.1, T17.2, T17.4–T17.7, T18.1, T18.2, T19.1–T19.8.
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/) + ES module frontend (`static/js/*.js`).
- Root Directory: Clean, ONLY main.py exists as Python entry point at root.
- Verification: `node --check static/js/system_status.js` + `node --check static/app.js` + `python -m pytest tests/test_ui_layout.py -q` (16/16 passed, 2026-12-09).
- Config Management: `infrastructure/config.py` uses `ruamel.yaml` + atomic temp-file `os.replace` + mtime cache.
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: Inline Karaoke directly on `#script-editor` backdrop + persisted `last_preview` per project.
- Runtime: Windows, Python 3.13, FastAPI on http://127.0.0.1:8000 via start.bat.
