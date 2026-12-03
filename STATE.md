# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke + Video Subtitle OCR Filter.
- Git: Branch `main`.
- Current Phase: UI redesign + P-UI-5 inline karaoke COMPLETED (P-UI-0..P-UI-5 done; DESIGN.md; D-001).
- Next Session Read First: AGENTS.md -> RESUME.txt -> STATE.md -> PLAN.md; then SPEC.md (behavior) & DESIGN.md (before ANY UI/CSS/HTML).
- Completed: Phases 0-23 (T23.4), Bugfix [suspense] tag, UI Redesign (P-UI-0..P-UI-4), and Inline Karaoke P-UI-5 (2026-12-03).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists as Python entry point at root.
- Verification: 107/107 unittest tests pass (`.\venv\Scripts\python.exe -m unittest discover tests`) + `node --check` on JS.
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: Inline Karaoke directly on `#script-editor` backdrop with pause/edit marker & Faster-Whisper sync.
- Export Pipeline: 100% untouched and intact (narration.mp3, subtitles.srt, sources.txt).
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.