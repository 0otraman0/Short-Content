# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke + Video Subtitle OCR Filter.
- Git: Branch `main`.
- Current Phase: UI redesign in progress — P-UI-3 done, P-UI-4 next (PLAN.md: P-UI-4; DECISIONS.md: D-001; DESIGN.md).
- Next Session Read First: AGENTS.md -> RESUME.txt -> STATE.md -> PLAN.md; then SPEC.md (behavior) & DESIGN.md (before ANY UI/CSS/HTML).
- Completed: Phases 0-23 (T23.4), Bugfix [suspense] tag, DESIGN.md + docs protocol, P-UI-0, P-UI-1, P-UI-1b, P-UI-2, P-UI-3 (2026-12-03).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists as Python entry point at root.
- Verification: 30/30 UI/topics + 4/4 factcheck + 105/106 full suite (live Gemini flake passed on rerun) + `node --check` on JS.
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: In-Editor Karaoke with Faster-Whisper audio-aligned millisecond synchronization.
- Export Pipeline: 100% untouched and intact (narration.mp3, subtitles.srt, sources.txt).
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.