# STATE.md - Current Project State

- Scope: YouTube Shorts Narration Tool + In-Editor Karaoke + Video Subtitle OCR Filter.
- Git: Branch `main`.
- Completed: Phases 0-23 fully finished (T23.4 done) + Bugfix [suspense] tag (2026-11-30).
- Architecture: 100% 3-Layer (routers/ | services/ | infrastructure/, repositories/).
- Root Directory: Clean, ONLY main.py exists at root.
- Verification: 23/23 pacing tests pass (3 new tests added for [suspense] bugfix).
- Multi-Provider TTS: Microsoft Edge-TTS + Kokoro Offline AI selectable & auditionable.
- Speech Sanitization: Eliminates spoken "dash" (—) and "asterisk" (*), keeping compound hyphens.
- Script Preview: In-Editor Karaoke with Faster-Whisper audio-aligned millisecond synchronization.
- OCR Subtitle Filter: UI placeholder, edge buttons, center-alignment & flexible crop active (Phase 23 done).
- Export Pipeline: 100% untouched and intact (narration.mp3, subtitles.srt, sources.txt).
- Runtime: Windows, Python 3.13 venv, FastAPI on http://127.0.0.1:8000 via start.bat.
- Last bugfix: [suspense] tag added to parser + clean_speech_text regex; pacing effects now applied correctly.
