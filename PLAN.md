# PLAN.md - Implementation Tasks

Owner roles: Planner, Builder, Reviewer.
Rules: One task at a time. Builder touches ONLY the files listed for that task. Next task starts only after previous test passes.

---

## Phase 0: Skeleton & Setup (C3, C4, R7) - COMPLETED

### T0.1: Git & Initial Configuration Skeleton
- **Goal**: Initialize git repository, setup `.gitignore`, `.env.example`, and default `config.yaml`.
- **Files**: `.gitignore`, `.env.example`, `config.yaml`
- **Requirements**: C4, R7.2
- **Owner**: Builder
- **Status**: done
- **How to test**: Verify `.gitignore`, `.env.example`, and `config.yaml` parse properly.

### T0.2: Minimal FastAPI Backend & UI Shell
- **Goal**: Setup `requirements.txt` with base dependencies. Create `main.py` serving clean dark-theme HTML single page at `http://127.0.0.1:8000`.
- **Files**: `requirements.txt`, `main.py`, `static/index.html`, `static/style.css`
- **Requirements**: C1, C3, R7
- **Owner**: Builder
- **Status**: done
- **How to test**: Run server, open web UI, verify status API.

### T0.3: Windows Launcher `start.bat` & Setup Guide
- **Goal**: Create `start.bat` to automate venv creation, requirements installation, FFmpeg verification, server launch, and browser opening. Create `README.md`.
- **Files**: `start.bat`, `README.md`
- **Requirements**: C3, R7.1
- **Owner**: Builder
- **Status**: done
- **How to test**: Execute `start.bat` in Windows terminal; verify environment setups and browser opens to app.

---

## Phase 1: Script Editor & Project Management (R1, R6) - COMPLETED

### T1.1: Project Storage Backend (`project.json` CRUD)
- **Goal**: Implement project management logic in `main.py`. Endpoints for list, create, load, duplicate, delete projects inside `projects/<id>/project.json`.
- **Files**: `main.py`
- **Requirements**: R6.1, R6.2
- **Owner**: Builder
- **Status**: done
- **How to test**: Send API requests (GET/POST/DELETE `/api/projects`) to create, read, duplicate, and delete projects.

### T1.2: Script Editor UI, Word Counter, Autosave & Cheatsheet
- **Goal**: Build script editor UI in `static/index.html` and `static/app.js`: big text area, project sidebar, live word counter & estimated duration (~150 WPM), random target length button (60-180s), pacing cheat sheet, and debounced autosave.
- **Files**: `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R1.1, R1.2, R1.3, R1.4, R1.5, R6.1
- **Owner**: Builder
- **Status**: done
- **How to test**: Type in editor, check stats live update, test random target length and autosave.

---

## Phase 2: TTS & Pacing Markup System (R2, tests) - COMPLETED

### T2.1: Pacing Markup Parser & Segment Splitter
- **Goal**: Implement `pacing.py` to parse script markup: `[pause X]`, `[slow]...[/slow]`, `[fast]...[/fast]`, `*emphasis*`, `[whisper]...[/whisper]`. Support presets ("Mystery", "Hype", "Calm").
- **Files**: `pacing.py`, `tests/test_pacing.py`
- **Requirements**: R2.1, R2.2, R2.3, R2.4, R2.5, R2.7, R2.10
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `python -m unittest tests/test_pacing.py`.

### T2.2: TTS Engine with `edge-tts` & Voice Locking
- **Goal**: Create `tts.py` with `TTSProvider` and `EdgeTTSProvider`. Fetch English male voices, lock in `config.yaml`, synthesize segments, insert silence, concatenate via FFmpeg, and normalize loudness (`loudnorm`).
- **Files**: `tts.py`, `config.yaml`, `requirements.txt`
- **Requirements**: C2, Tech stack, R2.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Run test synthesis on marked-up script; inspect audio for pauses and loudness normalization.

### T2.3: TTS Integration & Preview Audio UI Button
- **Goal**: Add API endpoint `/api/tts/preview` and UI button "Preview Audio" to synthesize and play selected paragraph in browser. Add voice selection modal.
- **Files**: `main.py`, `static/index.html`, `static/app.js`
- **Requirements**: R2.6, R2.7, R2.9
- **Owner**: Builder
- **Status**: done
- **How to test**: Highlight text, click "Preview Audio", verify in-browser playback.

---

## Phase 3: SRT Subtitle Generation & Project Export Pipeline (R5)

### T3.1: Subtitle Generation with `faster-whisper` and .srt Formatting
- **Goal**: Update `captions.py` to transcribe narration audio into word timestamps using `faster-whisper` and generate clean standard `.srt` format (full natural phrases of about 5-8 words per line, standard timestamp format `HH:MM:SS,mmm --> HH:MM:SS,mmm`).
- **Files**: `captions.py`, `tests/test_captions.py`
- **Requirements**: R5.3
- **Owner**: Builder
- **Status**: done
- **How to test**: Transcribe test audio with `captions.py`, verify `.srt` output format, timing syntax, and line word-count constraint (5-8 words per block).

### T3.2: Export Pipeline & UI Integration (Audio + SRT + Sources)
- **Goal**: Update `main.py` and UI to replace video rendering with project export: endpoint `POST /api/projects/{id}/export` producing `narration.mp3` (or `.wav`), `subtitles.srt`, and `sources.txt` inside `projects/<id>/`. Update UI: change "Render Video" to "Export Audio & Subtitles", display progress modal, and offer direct download links for the exported files. Remove legacy video render endpoints and `render.py`.
- **Files**: `main.py`, `static/index.html`, `static/app.js`, `static/style.css`, `tests/test_export_pipeline.py`
- **Requirements**: R5.1, R5.2, R5.4, R5.5, R5.6, R5.7
- **Owner**: Builder
- **Status**: done
- **How to test**: Trigger export on a project, check progress modal, verify `narration.mp3`, `subtitles.srt`, and `sources.txt` are created in project folder, and download links work in UI.

---

## Phase 4: Gemini Writing Assistant & Auto-Pace (R3, R2.8)

### T4.1: Gemini Client with `google-genai` SDK
- **Goal**: Create `gemini_client.py` wrapping the official `google-genai` SDK. Load API key from `.env` and model from `config.yaml`. Enforce R3.4 rules (English, no fake stats, [VERIFY] flags, short speakable sentences) and retry/error handling.
- **Files**: `gemini_client.py`, `requirements.txt`
- **Requirements**: C2, C4, R3.4
- **Owner**: Builder
- **Status**: done
- **How to test**: Run standalone test script calling Gemini API to verify response formatting and error handling.

### T4.2: Writing Assistant UI Side Panel
- **Goal**: Add UI panel and endpoints for Gemini assistant: "Suggest Next Paragraphs", "Rewrite Draft" (with before/after diff preview), and "Outline Topic", each with an AI guidance note input box.
- **Files**: `gemini_client.py`, `main.py`, `static/index.html`, `static/app.js`
- **Requirements**: R3.1, R3.2, R3.3, R3.4
- **Owner**: Builder
- **Status**: done
- **How to test**: Test each assistant action in UI, check before/after diff dialog, and accept suggested text into editor.

### T4.3: Auto-Pace Feature
- **Goal**: Implement "Auto-Pace" button and endpoint using Gemini to insert pacing markup (`[fast]`, `[slow]`, `[pause]`, `*emphasis*`, `[whisper]`) based on narrative structure. Provide before/after review dialog.
- **Files**: `gemini_client.py`, `main.py`, `static/index.html`, `static/app.js`
- **Requirements**: R2.8
- **Owner**: Builder
- **Status**: done
- **How to test**: Send raw script to auto-pace; inspect inserted markup; verify user can preview and accept/reject in UI.

---

## Phase 5: Fact Check Panel & Source Export (R4)

### T5.1: Fact Extraction & Grounded Verification
- **Goal**: Create `factcheck.py` to extract checkable atomic claims from script. Verify claims using Gemini with Google Search grounding (or fallback prompt). Classify claims into exactly two labels: "ĐÃ CHỨNG MINH" (PROVEN, with source URLs and evidence) or "CHƯA RÕ" (UNCLEAR, with reason).
- **Files**: `factcheck.py`, `requirements.txt`
- **Requirements**: R4.1, R4.2, R4.3, R4.4
- **Owner**: Builder
- **Status**: done
- **How to test**: Run factcheck on sample script; verify parsed JSON list of claims, labels, source URLs, and summaries.

### T5.2: Fact Check UI Panel & Claim Rewriting
- **Goal**: Implement Fact Check side panel in UI: green/yellow badges, click claim to highlight sentence in script editor, "Safe Rewrite" button next to "CHƯA RÕ" claims, manual label override, and source URL editing.
- **Files**: `static/index.html`, `static/app.js`, `main.py`
- **Requirements**: R4.5, R4.6, R4.7
- **Owner**: Builder
- **Status**: done
- **How to test**: Click "Fact Check" in UI, click claims to verify text highlighting, edit claim label/URL, and test sentence rewriting.

### T5.3: Pre-Export Safety Check & `sources.txt` Export
- **Goal**: In export pipeline, trigger confirmation dialog if any claims remain "CHƯA RÕ". Save claim metadata in `project.json` and export `sources.txt` formatted for YouTube description inside the project folder.
- **Files**: `main.py`, `static/app.js`
- **Requirements**: R4.8, R4.9
- **Owner**: Builder
- **Status**: done
- **How to test**: Attempt export with an unverified claim, verify warning confirmation prompt appears; verify `sources.txt` is created upon export.

---

## Phase 6: Polish, Offline Kokoro Fallback & Error Handling (R7, R5.7)

### T6.1: Offline Kokoro TTS Provider Fallback
- **Goal**: Implement `KokoroTTSProvider` in `tts.py`. Allow automatic fallback or manual toggle if internet is unavailable or `edge-tts` fails.
- **Files**: `tts.py`, `requirements.txt`, `config.yaml`
- **Requirements**: Tech stack (Kokoro fallback), C2
- **Owner**: Builder
- **Status**: done
- **How to test**: Disable network/simulate failure; verify narration falls back to Kokoro TTS and produces valid audio.

### T6.2: Actionable Error Handling & Status Diagnostics
- **Goal**: Add friendly, localized error messages for Gemini API failures (rate limits, key invalid, network errors), FFmpeg missing check on `/api/status`, and clear UI alerts.
- **Files**: `gemini_client.py`, `main.py`, `static/app.js`
- **Requirements**: R5.7
- **Owner**: Builder
- **Status**: done
- **How to test**: Trigger 429 / bad API key; verify friendly banner appears in UI with guidance.

### T6.3: Documentation & Full Workflow Verification
- **Goal**: Review `README.md` and verify end-to-end user workflow: idea -> outline -> script -> pacing -> fact check -> audio + SRT + sources export.
- **Files**: `README.md`, `CHANGELOG.md`
- **Requirements**: R7.1, R7.3, Definition of Done
- **Owner**: Builder
- **Status**: done
- **How to test**: Follow `README.md` from scratch, produce a sample package (`narration.mp3`, `subtitles.srt`, `sources.txt`), and verify all acceptance criteria.

---

## Phase 7: Export History & Multi-Job Audio Storage (R5.8, R5.9)

### T7.1: Backend Job-isolated Export Storage & Endpoints
- **Goal**: Save output assets for every export into `projects/<id>/exports/<job_id>/` (`narration.mp3`, `subtitles.srt`, `sources.txt`, `metadata.json`), and record job details in `project.json`. Provide API endpoints to list exports and download files per job independently.
- **Files**: `main.py`, `tests/test_export_pipeline.py`
- **Requirements**: R5.8
- **Owner**: Builder
- **Status**: done
- **How to test**: Run test creating two consecutive export jobs; verify both independent directories exist and API retrieves each job's audio correctly.

### T7.2: Export History UI & Audio Playback per Job
- **Goal**: Add "Export History" modal in web UI allowing users to replay past audio exports, view export timestamp and duration, and download individual files per job.
- **Files**: `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R5.9
- **Owner**: Builder
- **Status**: done
- **How to test**: Open browser, perform two test exports, verify the modal lists both jobs, and verify audio playback for each job independently.

---

## Phase 8: Narration Expressiveness & Audio Enhancement (R2.6, R2.11, R2.12, R3.4)

### T8.1: Coalesced Segment Parsing & Speakability Gemini Prompts
- **Goal**: Upgrade `pacing.py` to synthesize speech at sentence/paragraph level by default, splitting only upon explicit markup tags or pauses. Update `gemini_client.py` with 4 speakability rules (alternating sentence lengths, punctuation rhythm breaks, punchline/fact placed at the end, spelling ambiguous numbers as words).
- **Files**: `pacing.py`, `gemini_client.py`, `tests/test_pacing.py`, `tests/test_gemini.py`
- **Requirements**: R2.6, R3.4
- **Owner**: Builder
- **Status**: done
- **How to test**: Run test verifying plain text sentences remain single cohesive segments; check Gemini prompt contains all 4 speakability guidelines.

### T8.2: Audio Post-Processing Chain with On/Off Toggles
- **Goal**: Integrate FFmpeg filter chain in `tts.py` including light compression, male EQ, de-esser, acoustic reflection, and EBU R128 loudness normalization with configurable toggles in `config.yaml`.
- **Files**: `tts.py`, `config.yaml`, `tests/test_tts.py`
- **Requirements**: R2.12
- **Owner**: Builder
- **Status**: done
- **How to test**: Run test exporting audio with various filter toggle combinations; verify output audio integrity and loudness compliance.

### T8.3: Paragraph Regeneration, Multi-Take Selector & UI Toggles
- **Goal**: Add "Regenerate" button for individual script paragraphs, storing up to 4 takes to audition and select the best version. Add audio post-processing toggles modal in UI.
- **Files**: `main.py`, `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R2.11, R2.12
- **Owner**: Builder
- **Status**: done
- **How to test**: Click "Regenerate" on a paragraph, generate 3-4 takes, audition and select active take; toggle audio enhancement settings and test audio export.

---

## Phase 9: Pre-Export Narration Audition & Pacing Review (R2.9, R5.10)

### T9.1: In-Editor Paragraph & Full Script Audio Audition Bar
- **Goal**: Upgrade in-editor audio audition bar to allow listening to either the active paragraph or full script with all active pacing tags (pause, slow, fast, emphasis) and Audio FX. Provide timeline and real duration indicator.
- **Files**: `main.py`, `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R2.9
- **Owner**: Builder
- **Status**: done
- **How to test**: Write script with `[slow]`, `[pause]`, `*emphasis*`, click preview buttons, verify player reproduces correct cadence and exact duration.

### T9.2: Pre-Export Audition & Pacing Validation in Export Flow
- **Goal**: Embed pre-export audition review player into the Export modal, allowing creators to validate complete audio pacing before triggering export.
- **Files**: `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R5.10
- **Owner**: Builder
- **Status**: done
- **How to test**: Open export modal, click "Audition Audio", verify playback of the entire narration before committing to export.

---

## Phase 10: Extended Pacing Tags & Quick Pacing Toolbar (R2.13, R1.4)

### T10.1: Extended Pacing Markup Parser & Gemini Auto-Pace Upgrade
- **Goal**: Expand pacing markup with 5 additional emotional styles: `[deep]` (mysterious bass: -6Hz, -8%), `[shock]` (revelation & surprise: +6Hz, +15%), `[urgent]` (ticking clock urgency: +22%), `[solemn]` (reflective closing: -20%, -3Hz), `[loud]` (alarm & warning: +30% vol). Upgrade `auto_pace` prompt in `gemini_client.py` to coordinate all 10 pacing tags dynamically.
- **Files**: `pacing.py`, `gemini_client.py`, `tests/test_pacing.py`
- **Requirements**: R2.8, R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Write unit test in `tests/test_pacing.py` verifying each new tag parses into accurate `SpeechSegment` with corresponding rate, pitch, and volume.

### T10.2: Quick Pacing Toolbar & UI Cheatsheet Upgrade
- **Goal**: Upgrade cheatsheet with all 10 pacing tags and add Quick Pacing Toolbar above the editor: users highlight text and click buttons to instantly wrap markup tags.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `tests/test_ui_layout.py`
- **Requirements**: R1.4, R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Highlight text in editor, click toolbar buttons, verify selected text is wrapped accurately with pacing tags.

---

## Phase 11: Project Management Enhancement (Rename Project - R6.1)

### T11.1: Project Renaming on Top Bar and Sidebar List
- **Goal**: Support flexible project renaming: (1) Interactive rename button `✏️` and Enter/blur instant save on Top Navigation Bar; (2) Rename button `✏️` on each sidebar project item.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `tests/test_ui_layout.py`
- **Requirements**: R6.1
- **Owner**: Builder
- **Status**: done
- **How to test**: Rename project from Top Bar or Sidebar `✏️` button; verify updated title persists in `project.json` and synchronizes across UI.

---

## Phase 12: Refactoring to 3-Layer Architecture

### T12.1: Data Access & Infrastructure Layer
- **Goal**: Build Layer 3 (Data Access & Infrastructure): extract project file I/O into `repositories/project_repository.py`; extract EdgeTTS/Kokoro providers into `infrastructure/tts_providers.py`, FFmpeg filters into `infrastructure/ffmpeg_processor.py`, and faster-whisper engine into `infrastructure/whisper_adapter.py`.
- **Files**: `repositories/__init__.py`, `repositories/project_repository.py`, `infrastructure/__init__.py`, `infrastructure/tts_providers.py`, `infrastructure/ffmpeg_processor.py`, `infrastructure/whisper_adapter.py`
- **Requirements**: R6.1, R6.2, R2.12, R5.3
- **Owner**: Builder
- **Status**: done
- **How to test**: Import infrastructure/repositories; check locked voice, enhancements, project CRUD. All OK.

### T12.2: Business Logic Layer (Services)
- **Goal**: Build Layer 2 (Services): organize independent business logic into `services/` (`project_service.py`, `tts_service.py`, `gemini_service.py`, `factcheck_service.py`, `export_service.py`).
- **Files**: `services/__init__.py`, `services/project_service.py`, `services/tts_service.py`, `services/gemini_service.py`, `services/factcheck_service.py`, `services/export_service.py`
- **Requirements**: R1-R6
- **Owner**: Builder
- **Status**: done
- **How to test**: Import all services; verify enhancement keys and GeminiService methods. All OK.

### T12.3: Presentation Layer & Routers
- **Goal**: Build Layer 1 (Presentation / Routers): extract all endpoints from `main.py` into `routers/` (5 router files), refactoring `main.py` into a lightweight ~120-line bootstrap application loader.
- **Files**: `routers/__init__.py`, `routers/projects_router.py`, `routers/tts_router.py`, `routers/gemini_router.py`, `routers/factcheck_router.py`, `routers/export_router.py`, `main.py`
- **Requirements**: R1-R6
- **Owner**: Builder
- **Status**: done
- **How to test**: Import main app; verify routes list loads correctly. All OK.

### T12.4: Verification & Documentation
- **Goal**: Run complete test suite (55 tests), update CHANGELOG, DECISIONS, PLAN, STATE.
- **Files**: `tests/test_*.py`, `CHANGELOG.md`, `DECISIONS.md`, `PLAN.md`, `STATE.md`
- **Requirements**: R7
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest discover tests` -> 55/55 OK.

### T12.5: Thin Facades Cleanup for Root Modules
- **Goal**: Convert legacy root modules (`gemini_client.py`, `factcheck.py`, `captions.py`, `tts.py`) into pure thin facades (re-exports only); relocate all business logic into `services/` and `infrastructure/`.
- **Files**: `services/gemini_service.py`, `services/factcheck_service.py`, `infrastructure/whisper_adapter.py`, `gemini_client.py`, `factcheck.py`, `captions.py`, `tts.py`
- **Requirements**: R1-R7
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest discover tests` -> 55/55 tests passing, zero regression.

### T12.6: Root Directory Cleanup & Test Suite Modernization
- **Goal**: Relocate `pacing.py` to `services/pacing_service.py`, modernize all imports across `tests/` to target `services/` and `infrastructure/` directly, and permanently delete the 5 root Python files (`captions.py`, `factcheck.py`, `gemini_client.py`, `pacing.py`, `tts.py`). The project root contains `main.py` as the sole Python entry point.
- **Files**: `services/pacing_service.py`, `services/tts_service.py`, `services/__init__.py`, `tests/test_captions.py`, `tests/test_factcheck.py`, `tests/test_gemini.py`, `tests/test_pacing.py`, `tests/test_tts.py`, `tests/test_tts_preview.py`
- **Requirements**: R1-R7
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest discover tests` (55/55 OK) & `python tests/test_tts_preview.py` (OK). Root directory contains ONLY `main.py`.

---

## Phase 13: Topic Suggestion Integration (Offline Verified Bank)

### T13.1: Topic Suggestion Integration Pack Wiring & Verification
- **Goal**: Integrate ready-made topic suggestion pack from `shorts-topic-integration/` into 3-layer architecture (`data/topics.json`, `services/topic_service.py`, `routers/topics_router.py`, `static/topics.js`, `tests/test_topics.py`). Wire router into `main.py` and UI into `static/index.html`.
- **Files**: `data/topics.json`, `services/topic_service.py`, `routers/topics_router.py`, `routers/__init__.py`, `main.py`, `static/index.html`, `static/topics.js`, `tests/test_topics.py`
- **Requirements**: Offline topic suggestion bank (10 verified facts, id 07-16), mark used/unused, zero API key/Gemini dependency.
- **Owner**: Builder
- **Status**: done
- **Where I stopped**:
  - What is done: All 5 pack files copied to correct locations; `topics_router` wired into `routers/__init__.py` and `main.py`; UI button `#btn-suggest-topics`, `#topics-list`, and script tag added to `static/index.html`. Unit test `test_topics.py` (6/6 passed); full test suite (61/61 passed); endpoint `GET /api/topics?only_unused=true` verified returning 10 topics.
  - What is left: User manual review in browser (`start.bat`). User can subsequently delete `shorts-topic-integration/` and `shorts-topic-integration.zip` after reviewing.
  - Exact next step: Run `.\start.bat`, open browser to `http://127.0.0.1:8000`, test clicking "🎲 Gợi ý chủ đề" in the "Trợ lý AI" tab, and verify topics render and inject hook+fact into the script editor.
- **How to test**: `python -m unittest discover -s tests -p "test_topics.py" -v` (6/6 OK) & `python -m unittest discover tests` (61/61 OK).

### T13.2: Batch 10-Topic AI Generation & Management
- **Goal**: Upgrade topic generation to produce 10 distinct topics in a single batch from Gemini, display all 10 topics in the modal with individual "Dùng chủ đề này" / "Lưu vào ngân hàng" buttons, and provide a bulk "Lưu tất cả" action.
- **Files**: `services/topic_service.py`, `routers/topics_router.py`, `static/index.html`, `static/topics.js`, `tests/test_topics.py`
- **Requirements**: Generate 10 AI topics simultaneously without duplicate hooks; maintain 3-layer architecture and backward compatibility.
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest discover -s tests -p "test_topics.py" -v` (14/14 tests pass). Verify endpoint `POST /api/topics/generate?count=10` returns array of 10 topics.

---

## Phase 14: Core Stability & P0 Defect Hardening

### T14.1: Pacing Presets Config Resolution
- **Goal**: Read presets from `config.yaml` by default in `services/pacing_service.py` (`mystery`, `hype`, `calm`) instead of falling back to in-code defaults.
- **Files**: `services/pacing_service.py`, `tests/test_p0_fixes.py`
- **Requirements**: R2.7
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_p0_fixes.py`

### T14.2: Fact-Check Grounding, Pacing Tag Stripping & Exact Labeling
- **Goal**: Strip all 10 pacing tags in `clean_pacing_tags()`, strictly validate label `"ĐÃ CHỨNG MINH"` vs `"CHƯA RÕ"`, and filter credible URLs in `services/factcheck_service.py`.
- **Files**: `services/factcheck_service.py`, `tests/test_p0_fixes.py`
- **Requirements**: R4.1, R4.2, R4.3
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_p0_fixes.py`

### T14.3: Path Traversal & Identifier Sanitization
- **Goal**: Implement shared `_sanitize_id()` across projects, export jobs, and paragraph takes to prevent path traversal vulnerabilities.
- **Files**: `repositories/project_repository.py`, `routers/export_router.py`, `routers/tts_router.py`, `tests/test_p0_fixes.py`
- **Requirements**: R6.2, R5.8
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_p0_fixes.py`

### T14.4: Atomic Project JSON Persistence
- **Goal**: Make `save_project()` atomic using `.tmp` file and `os.replace` under thread locking to avoid corrupted JSON during concurrent autosaves/exports.
- **Files**: `repositories/project_repository.py`, `tests/test_p0_fixes.py`
- **Requirements**: R1.5, R6.2
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_p0_fixes.py`

### T14.5: Whisper Cached Model Reuse
- **Goal**: Cache and reuse the `faster-whisper` model (`base.en`) across `transcribe_to_srt()` and `transcribe_and_build_ass()` instead of reloading twice per export.
- **Files**: `infrastructure/whisper_adapter.py`, `tests/test_p0_fixes.py`
- **Requirements**: R5.3
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_p0_fixes.py`

### T14.6: Strict Network-Only Kokoro Fallback & Provider Attribution
- **Goal**: Restrict Kokoro fallback exclusively to network-level errors via `_is_network_error()`, expose `fallback_used` and `used_provider` in `synthesize_narration_with_info()`.
- **Files**: `services/tts_service.py`, `services/export_service.py`, `tests/test_p0_fixes.py`
- **Requirements**: R5.7, R7.2
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_p0_fixes.py`

---

## Phase 15: UI Simplification, Layout Polish & Topic Modal Rebuild

### T15.1: Top Action & Collapsible Layout Polish
- **Goal**: Make sidebar (`#btn-toggle-sidebar`) and right assistant panel (`#btn-toggle-panel`) collapsible in `static/index.html` and `static/style.css` so editor gets maximum width. Enhance readability and responsive grid stacking.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `tests/test_ui_layout.py`
- **Requirements**: R1.1, R7.1
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_ui_layout.py` (9/9 passed).

### T15.2: Streamlined Pacing Toolbar with "+ Thêm nhịp" Toggle
- **Goal**: Surface the 4 primary pacing tags (fast, slow, pause, emphasis) with a collapsible "+ Thêm nhịp" drawer for extended tags (whisper, deep, shock, urgent, solemn, loud). Fix bug where tag drawer inserted `[undefined]` tags.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `tests/test_ui_layout.py`
- **Requirements**: R2.1-R2.6
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_ui_layout.py`

### T15.3: Topic Selection Modal with "Dùng chủ đề" & Custom Topic Form
- **Goal**: Rebuild topic selection as a dedicated modal `#topics-modal` triggered by "🎲 Chủ đề" on the editor toolbar. Add "Dùng chủ đề này" (injects hook+fact into editor), "✅ Đã dùng" tracking, and "＋ Tạo chủ đề mới" form backed by `POST /api/topics`.
- **Files**: `static/index.html`, `static/topics.js`, `routers/topics_router.py`, `services/topic_service.py`, `tests/test_topics.py`
- **Requirements**: R1.1, R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_topics.py`

### T15.4: AI Topic Regeneration in Modal
- **Goal**: Add "🔄 Tạo lại chủ đề" button in `#topics-modal` calling `POST /api/topics/generate` to request brand new topics with Gemini and preview with "Dùng chủ đề này" / "💾 Lưu vào ngân hàng".
- **Files**: `static/index.html`, `static/topics.js`, `routers/topics_router.py`, `services/topic_service.py`, `tests/test_topics.py`
- **Requirements**: R3.1
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_topics.py`

---

## Phase 16: Chatterbox TTS Provider (Expressive Local Emotion TTS)

### T16.1: Chatterbox TTS Provider Implementation
- **Goal**: Implement `ChatterboxTTSProvider` in `infrastructure/tts_providers.py` utilizing Chatterbox ONNX/PyTorch model with `exaggeration` and `cfg_weight` emotion tuning, and optional voice cloning via `audio_prompt_path`.
- **Files**: `infrastructure/tts_providers.py`, `tests/test_chatterbox_provider.py`
- **Requirements**: R2.6, R2.12
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_chatterbox_provider.py` (8/8 passed).

### T16.2: Chatterbox Configuration & Dependency Setup
- **Goal**: Add `tts.chatterbox` configuration block to `config.yaml` (`exaggeration: 0.7`, `cfg_weight: 0.3`, `device: auto`, `audio_prompt_path: ""`). Keep default provider as `edge-tts` to guarantee zero breakages on pull.
- **Files**: `config.yaml`, `tests/test_chatterbox_provider.py`
- **Requirements**: R7.2
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest tests/test_chatterbox_provider.py`

---

## Phase 17: Multi-Provider Voice Selection (Microsoft Edge & Kokoro Offline)

### T17.1: Kokoro Model Auto-Downloader & Provider-Aware Voice Locking
- **Goal**: Implement automatic downloading of Kokoro ONNX model weights (`kokoro-v0_19.onnx` and `voices.json`) into `assets/kokoro/` if missing when requested. Update `lock_voice(voice_id)` in `infrastructure/tts_providers.py` to auto-detect whether `voice_id` is an Edge-TTS voice or a Kokoro voice (or accept `provider`) and persist both `voice` and `provider` to `config.yaml`.
- **Files**: `infrastructure/tts_providers.py`, `tests/test_tts.py`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Unit test verifying `lock_voice` updates `tts.voice` and `tts.provider` correctly in `config.yaml` for both Edge and Kokoro voice IDs; verify model downloader helper url/path logic. All 11 tests in `tests/test_tts.py` pass.

### T17.2: API Endpoint Upgrade for Multi-Provider Voice Listing
- **Goal**: Update `GET /api/tts/voices` in `routers/tts_router.py` to return voices from both Edge-TTS and Kokoro TTS, tagged with `provider: "edge-tts"` and `provider: "kokoro"`. Update `POST /api/tts/lock-voice` to receive and apply provider.
- **Files**: `routers/tts_router.py`, `tests/test_tts.py`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Unit test calling `GET /api/tts/voices` and asserting both Edge and Kokoro voices are returned in the response (`13/13` tests pass).

### T17.3: Voice Selection Modal UI with Microsoft & Kokoro Tabs
- **Goal**: Update `#voice-modal` in `static/index.html` and `static/app.js` with category tabs or sections ("Microsoft Online" vs "Kokoro Offline AI"), badges, and preview playback for Kokoro voices.
- **Files**: `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Open `#voice-modal` in browser, verify both Microsoft and Kokoro tabs show respective voices with badges and audio audition preview buttons, and locking a Kokoro voice updates `config.yaml`. Layout tests pass (9/9 OK).

### T17.4: Verification, Regression & Documentation
- **Goal**: Run complete test suite, verify end-to-end Kokoro audition and synthesis, update documentation.
- **Files**: `tests/`, `CHANGELOG.md`, `STATE.md`, `PLAN.md`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m unittest discover tests` -> all 90/90 tests pass with zero regression.

### T17.5: Fix Voice Preview Routing for Kokoro Voices
- **Goal**: Fix audition preview for Kokoro voices failing with `Invalid voice 'am_adam'` due to missing provider in preview request and defaulting to EdgeTTS.
- **Files**: `services/tts_service.py`, `routers/tts_router.py`, `static/app.js`, `infrastructure/tts_providers.py`, `tests/test_tts.py`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `test_preview_kokoro_voice_routing` in `tests/test_tts.py` and full test suite (91/91 passing).

### T17.6: Fix Missing get_tts_provider Import in tts_router.py
- **Goal**: Fix 500 Internal Server Error when previewing/auditioning Edge-TTS and Kokoro voices due to missing `get_tts_provider` import in `routers/tts_router.py`.
- **Files**: `routers/tts_router.py`, `tests/test_tts.py`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `test_preview_with_explicit_provider_microsoft_and_kokoro` in `tests/test_tts.py` and full test suite (92/92 passing).

### T17.7: Fix Kokoro Voices Format & DirectML ConvTranspose Incompatibility
- **Goal**: Fix `ValueError: This file contains pickled (object) data` and DirectML runtime errors by switching Kokoro voices to binary archive format (`voices-v1.0.bin`) and forcing CPU execution provider for ONNX inference.
- **Files**: `config.yaml`, `infrastructure/tts_providers.py`, `tests/test_tts.py`
- **Requirements**: R2.13
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `test_kokoro_binary_voices_loading_and_synthesis` in `tests/test_tts.py` and full test suite (93/93 passing).

---

## Phase 18: Strict Scientific Fact-Checking Engine (R4.1, R4.3, R4.4, R4.7)

### T18.1: Strict Scientific Fact-Checking Prompt & Evidence Metadata Upgrade
- **Goal**: Upgrade `services/factcheck_service.py` to enforce strict scientific fact-checking standards: domain-specific authoritative sources (NASA, NOAA, PubMed/NIH, USGS, Nature, etc.), blacklisting unvetted sources (Wikipedia, blogs, Reddit, social media), extracting exact quotes (< 20 words) and `read_this_part` section references, and rigorously verifying numerical facts/statistics. Update UI in `static/app.js` to render quotes and reading guidance.
- **Files**: `services/factcheck_service.py`, `static/app.js`, `tests/test_factcheck.py`
- **Requirements**: R4.1, R4.3, R4.4
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `python -m unittest tests/test_factcheck.py tests/test_factcheck_api.py` and full test suite (93+ tests passing).

### T18.2: Dual-Mode Fact-Checking Engine (Proven Facts vs Hypotheses & Mysteries)
- **Goal**: Implement dual-mode fact-checking separating proven facts with exact metrics from scientific hypotheses / unsolved mysteries. Add `extract_and_verify_hypotheses` in `services/factcheck_service.py` that separates established facts from competing hypotheses, calculates support levels (`LEADING`/`COMPETING`/`MINORITY`/`FRINGE`), consensus (`SOLVED`/`LEADING_THEORY_EXISTS`/`OPEN_DEBATE`/`UNKNOWN`), and provides safe wording suggestions for Shorts scripts. Update `routers/factcheck_router.py` to support `mode` parameter (`fact` | `hypothesis`), and update `static/index.html` & `static/app.js` with mode selector tabs and hypothesis rendering.
- **Files**: `services/factcheck_service.py`, `routers/factcheck_router.py`, `static/index.html`, `static/app.js`, `tests/test_factcheck.py`
- **Requirements**: R4.1, R4.3, R4.4, R4.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `python -m unittest tests/test_factcheck.py tests/test_factcheck_api.py` and full test suite. Verify both fact mode and hypothesis mode in unit tests (94/94 passing).

### T18.3: Add Hypothesis & Mystery Topic Generation to Topic Modal
- **Goal**: Add hypothesis and unsolved mystery topic generation alongside proven factual topics in the Topic Suggestion modal. Extend `services/topic_service.py` with `MYSTERY_DOMAINS` and `topic_type="hypothesis"` generation, update `routers/topics_router.py` to support `topic_type`, add dual generator buttons in `static/index.html` ("🔬 10 Sự thật khoa học" & "🌌 10 Giả thuyết & Bí ẩn"), and auto-sync Fact-Check mode when a topic is selected in `static/topics.js`.
- **Files**: `services/topic_service.py`, `routers/topics_router.py`, `static/index.html`, `static/topics.js`, `tests/test_topics.py`
- **Requirements**: R4.1, R4.4
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `python -m unittest tests/test_topics.py` and full test suite (95/95 passing). Verify hypothesis topic generation works in unit tests.

---

## Phase 19: Real-time Script Read-Along Karaoke Highlighting (R1.6)

### T19.1: Thuật toán Word Timings cho Kịch bản Đọc thử
- **Goal**: Bổ sung hàm `calculate_preview_word_timings(script, total_duration)` trong `services/pacing_service.py` để phân bổ mốc thời gian bắt đầu/kết thúc cho từng từ dựa trên độ dài từ và các khoảng ngắt `[pause X]`. Cập nhật `POST /api/tts/preview` trong `routers/tts_router.py` trả về mảng `words_timing`.
- **Files**: `services/pacing_service.py`, `routers/tts_router.py`, `tests/test_pacing.py`
- **Requirements**: R1.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Chạy unit test kiểm tra mảng word timings có đúng số từ và khớp tổng thời lượng audio (17/17 OK).

### T19.2: Giao diện Tô chữ Karaoke theo giọng đọc trên Web UI
- **Goal**: Thêm khung hiển thị Karaoke trong `#audio-preview-bar` tại `static/index.html`. Viết CSS cho chữ nhạt và chữ tô nổi bật trong `static/style.css`. Trong `static/app.js`, đồng bộ sự kiện `timeupdate` của trình phát để tô sáng từ đang đọc theo thời gian thực.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`
- **Requirements**: R1.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Mở trình duyệt, nhập kịch bản, bấm "Đọc thử kịch bản": kiểm tra các chữ mờ nhạt và lần lượt được tô đậm nổi bật khớp theo giọng đọc audio. Toàn bộ 96/96 bài kiểm thử chạy qua thành công.

---

## Phase 20: In-Editor Karaoke Read-Along & Background Highlight (R1.6 Bugfix)

### T20.1: Tích hợp Karaoke Read-Along trực tiếp trên khung kịch bản và tô nổi bật nền chữ
- **Goal**: Chuyển chế độ xem Karaoke Read-Along chạy trực tiếp ngay trên khung soạn thảo kịch bản (`#script-editor`), loại bỏ khung riêng biệt thừa `#audio-karaoke-box`. Tô màu nền nổi bật rực rỡ (vibrant background highlight) cho từ đang đọc theo thời gian thực; tự động cuộn chữ; bấm vào từ để tua thời gian; tự động khôi phục khung gõ kịch bản khi tắt hoặc hoàn tất nghe thử.
- **Files**: `SPEC.md`, `PLAN.md`, `static/index.html`, `static/style.css`, `static/app.js`
- **Requirements**: R1.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Chạy toàn bộ test suite đảm bảo không hồi quy (96/96 pass). Mở Web UI, bấm đọc thử: khung kịch bản hiển thị chữ trực tiếp với nền chữ chạy nổi bật theo giọng đọc, bấm từ tua audio, dừng đọc khung trở lại trạng thái soạn thảo bình thường.

---

## Phase 21: Pacing Markup & Dash Sanitization in Speech Synthesis (R2.4, R2.6, R2.14)

### T21.1: Khử hoàn toàn phát âm ký tự nhịp điệu (*) và dấu gạch ngang (—) trong giọng đọc TTS
- **Goal**: Làm sạch triệt để ký tự `*` (kể cả khi lồng trong thẻ tốc độ/nhịp điệu) và chuyển dấu gạch ngang phân cách `—`/`–`/`--` thành khoảng ngắt tự nhiên (dấu phẩy/khoảng lặng) trước khi nạp vào TTS engine; đảm bảo TTS không bao giờ phát âm thành từ ngữ ("dash", "asterisk", "star"). Bổ sung hàm `clean_speech_text` trong `services/tts_service.py` và tối ưu bóc tách trong `services/pacing_service.py`.
- **Files**: `SPEC.md`, `PLAN.md`, `services/pacing_service.py`, `services/tts_service.py`, `tests/test_pacing.py`
- **Requirements**: R2.4, R2.6, R2.14
- **Owner**: Builder
- **Status**: done
- **How to test**: Viết unit test trong `tests/test_pacing.py` cho `remains—*unidentified*` và lồng `*emphasis*` trong `[slow]`/`[fast]`. Chạy toàn bộ test suite (98/98 pass).

---

## Phase 22: Exact Audio-Aligned Karaoke Timings via Faster-Whisper (R1.6 Bugfix)

### T22.1: Đồng bộ chuẩn xác 100% Karaoke từ mốc thời gian âm thanh thực tế của Whisper
- **Goal**: Thay thế ước lượng chiều dài ký tự bằng `get_word_timings(output_file)` từ `infrastructure/whisper_adapter.py` trong `routers/tts_router.py` để lấy mốc thời gian thực tế chính xác từng mili-giây của file âm thanh; loại bỏ hoàn toàn hiện tượng lệch nhịp luân phiên (chữ chạy trước giọng / giọng chạy trước chữ). Làm sạch ký tự ngoặc đơn lẻ `[` và `]` trong `pacing_service.py` và `static/app.js` để không bị ngắt dòng bất thường như `[` rồi `Julia].`.
- **Files**: `SPEC.md`, `PLAN.md`, `routers/tts_router.py`, `services/pacing_service.py`, `static/app.js`, `tests/test_pacing.py`
- **Requirements**: R1.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Nghe thử kịch bản có đoạn nhanh `[fast]`, đoạn chậm `[slow]`, và nghỉ `[pause]`: kiểm tra từng từ sáng lên đồng thời 100% khi giọng đọc phát âm, không còn chạy trước hoặc sau. Chạy toàn bộ test suite (99/99 pass).

---

## UI Redesign (DESIGN.md, D-001)

### P-UI-0: Functional Bug Fixes
- **Goal**: Fix existing UI/JS functional bugs before refactoring layout and styling so baseline behavior is solid.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `static/topics.js`, `tests/test_ui_layout.py`
- **Requirements**: R1-R6, DESIGN.md
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js && node --check static/topics.js` and `.\venv\Scripts\python.exe -m unittest discover tests` (103/103 OK).

### P-UI-1: Foundation (Tokens, Fonts, SVG Icons)
- **Goal**: Introduce dark-only CSS color/spacing/radius tokens, self-hosted `woff2` fonts (`IBM Plex Sans`, `Source Serif 4`, `JetBrains Mono`/`IBM Plex Mono` with Vietnamese subset) in `static/fonts/`, and Lucide-style SVG icon sprite `static/icons.svg`, removing gradients, glows, blur, indigo/purple, emoji icons, and inline visual `style=""`.
- **Files**: `static/style.css`, `static/index.html`, `static/app.js`, `static/topics.js`, `static/fonts/`, `static/icons.svg`, `tests/test_ui_layout.py`
- **Requirements**: DESIGN.md, D-001
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js; node --check static/topics.js` and `.\venv\Scripts\python.exe -m unittest discover tests` (104/104 OK).

### P-UI-1b: Post-Foundation Visual Polish
- **Goal**: Fix AI action button height/overlap in right panel, style dark scrollbars globally, give sidebar project rows full-width titles + single-line `--text-faint` meta + hover/focus-only actions + 2px left accent bar on active row, and make `#btn-auto-pace` secondary so only `#btn-export-project` is accent-filled.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`
- **Requirements**: DESIGN.md, D-001
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js; node --check static/topics.js`, `.\venv\Scripts\python.exe -m unittest discover tests` (104/104 OK), and inspect screenshots at 1920px and 1280px.

### P-UI-2: Modals, Toasts, and Dialogs
- **Goal**: Standardize modals on one shared native `<dialog>` shell (Esc + backdrop close, 1px bordered header/body/footer), replace `alert()` with bottom-right toast notifications, and replace `window.confirm`/`window.prompt` with small `<dialog>` prompts.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `static/topics.js`, `tests/test_ui_layout.py`
- **Requirements**: DESIGN.md, D-001, R4.8, R6.1
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js; node --check static/topics.js` and `.\venv\Scripts\python.exe -m unittest discover tests` (105/105 OK).

### P-UI-3: Main Workspace Layout
- **Goal**: Rebuild top bar (always-visible voice, pacing preset, audio status), project sidebar, script editor + karaoke active-word style (`--accent` at 20% + underline), assistant/fact-check panels, and divider-separated lists with empty/loading/error+retry states while preserving ~90 JS-bound IDs and 7 textarea selection flows.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `tests/test_ui_layout.py`
- **Requirements**: DESIGN.md, D-001, R1-R6
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js; node --check static/topics.js`, `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics tests.test_factcheck`, and inspect rendered app at `1200px` and `1024px`.

### P-UI-4: Cleanup and Verification
- **Goal**: Remove obsolete CSS/HTML rules, audit compliance against every ban and token in `DESIGN.md`, bump cache-busting query versions if needed, and verify full app + automated test suite end-to-end.
- **Files**: `static/index.html`, `static/style.css`, `tests/test_ui_layout.py`
- **Requirements**: DESIGN.md, D-001, Definition of Done
- **Owner**: Reviewer
- **Status**: done
- **How to test**: Run `.\venv\Scripts\python.exe -m unittest discover tests` (106/106 OK) and verify core API flows on `http://127.0.0.1:8000`.

### P-UI-5: In-Editor Inline Karaoke Highlight & Pause Marker
- **Goal**: Run karaoke word highlighting directly on the `#script-editor` writing surface (mirror backdrop, no separate overlay page), prioritize full-script playback on "Đọc thử" (unless text is selected), pause & preserve a `.paused` word marker when the user pauses or edits mid-playback, and update `#audio-preview-tag` when text becomes stale.
- **Files**: `static/index.html`, `static/style.css`, `static/app.js`, `tests/test_ui_layout.py`, `SPEC.md`
- **Requirements**: R1.6, R2.9, DESIGN.md
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js` and `.\venv\Scripts\python.exe -m unittest discover tests` (107/107 OK).

### T24.1: Persistent Project Audition Preview (`last_preview`)
- **Goal**: Persist the latest TTS preview audio (`preview_latest.mp3`) and karaoke metadata (`last_preview` in `project.json`) inside `projects/<id>/` so switching projects/tabs or restarting the server preserves playable preview audio and karaoke word timings.
- **Files**: `routers/tts_router.py`, `routers/projects_router.py`, `repositories/project_repository.py`, `static/app.js`, `static/index.html`, `tests/test_project_preview.py`, `SPEC.md`
- **Requirements**: R2.9, R1.6
- **Owner**: Builder
- **Status**: done
- **How to test**: Call `POST /api/tts/preview` with `project_id`, reload `GET /api/projects/{id}` and `GET /api/projects/{id}/preview-audio`, and run `.\venv\Scripts\python.exe -m unittest tests.test_project_preview tests.test_ui_layout tests.test_topics -v` (33/33 OK).

### T24.2: Topic Finder Funnel (Niche + Angle + More Like This) & Persistent Search State
- **Goal**: Add domain-agnostic niche/keyword input, angle selector, quick/recent search chips, and "More like this" (`seed_hook`) to the Topic modal, and persist search state + last AI-generated batch atomically in `topic_search_state.json` across server restarts.
- **Files**: `services/topic_service.py`, `routers/topics_router.py`, `static/index.html`, `static/topics.js`, `static/style.css`, `tests/test_topics.py`, `tests/test_ui_layout.py`, `SPEC.md`
- **Requirements**: R3.5, DESIGN.md
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/topics.js` and `.\venv\Scripts\python.exe -m unittest tests.test_topics tests.test_ui_layout tests.test_project_preview -v` (36/36 OK).

### T24.3: Topic Modal 2-Tab Layout & Single Scrollbar
- **Goal**: Split `#topics-modal` into two clear tabs ("AI Gợi ý" and "Ngân hàng đã lưu") using `.tabs`/`.tab-btn` and remove the nested scrollbar (`max-height`/`overflow-y: auto`) on `.ai-topics-list` so `.modal-body` is the single scroll container.
- **Files**: `static/index.html`, `static/style.css`, `static/topics.js`, `tests/test_ui_layout.py`
- **Requirements**: R3.5, DESIGN.md
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/topics.js` and `.\venv\Scripts\python.exe -m unittest tests.test_topics tests.test_ui_layout tests.test_project_preview -v`.

---

## Phase 25: Content Impact Score (R3.6)

### T25.1: Backend Impact Evaluation Service & Endpoint
- **Goal**: Create `services/impact_service.py` (`evaluate_impact(text)`) reusing `services/gemini_service.py` (no second client, no hardcoded key/model), local Flesch-Kincaid `readability_grade`, rubric prompt, strict JSON validation, verdict bands, and `logging` for request/prompt/response/errors. Expose `POST /api/scripts/impact` in `routers/scripts_router.py` and mount in `main.py`.
- **Files**: `services/impact_service.py`, `routers/scripts_router.py`, `routers/__init__.py`, `main.py`
- **Requirements**: R3.6, C2, C4
- **Owner**: Builder
- **Status**: done
- **How to test**: Call `POST /api/scripts/impact` or `evaluate_impact()` with mocked Gemini JSON and failure cases; verify response schema, verdict bands, error flag, and logs.

### T25.2: Editor Toolbar Button & Read-Only Impact Results Modal
- **Goal**: Add "Đánh giá impact" button to `.editor-toolbar-right` in `static/index.html` and a read-only `<dialog id="impact-modal" class="app-dialog">` showing overall score, verdict band, 5 criterion bars (name, score, 1-line note), readability grade, strengths, risks (with quoted line), and fixes (with quoted line + suggestion), with zero script mutation.
- **Files**: `static/index.html`, `static/app.js`, `static/style.css`
- **Requirements**: R3.6, DESIGN.md
- **Owner**: Builder
- **Status**: done
- **How to test**: Run `node --check static/app.js`, open UI, click "Đánh giá impact", verify modal displays all sections and `#script-editor` text is unchanged.

### T25.3: Automated Tests & Docs (`tests/test_impact.py`, `CHANGELOG.md`)
- **Goal**: Add `tests/test_impact.py` covering score bounds & average, verdict bands, risk/fix line existence in input script, Gemini failure/bad JSON error flag, and hook-removal Hook score comparison (with stubbed Gemini). Run `python -m pytest` and update `CHANGELOG.md` in the repo's existing style.
- **Files**: `tests/test_impact.py`, `CHANGELOG.md`, `PLAN.md`, `STATE.md`
- **Requirements**: R3.6, R7.3
- **Owner**: Builder / Reviewer
- **Status**: done
- **How to test**: Run `python -m pytest` and verify all tests pass.

### T17.1: Atomic Comment-Preserving Config (`infrastructure/config.py`)
- **Goal**: Replace `yaml.dump` writes in `routers/tts_router.py` and `infrastructure/tts_providers.py` with `ruamel.yaml` round-trip atomic updates via `infrastructure/config.py` (`get_config`, `update_config`) to preserve comments and key order.
- **Files**: `infrastructure/config.py`, `routers/tts_router.py`, `infrastructure/tts_providers.py`, `requirements.txt`, `tests/test_config_write.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_config_write.py tests/test_tts.py -q` (21/21 passed).

### T17.2: Fast-Fail Non-Retryable Gemini Errors (`services/gemini_service.py`)
- **Goal**: Add `is_retryable(err)` and stop retrying/falling back on non-retryable errors (`400`, `401`, `403`, `PERMISSION_DENIED`, invalid API key) in `generate_text()`, raising `format_gemini_error(e)` immediately while preserving retry + fallback for `429`/`503`/timeout/network errors.
- **Files**: `services/gemini_service.py`, `tests/test_gemini.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_gemini.py tests/test_gemini_api.py -q` (16/16 passed).

### T17.4: Consolidate Config Readers & Single `load_dotenv` (`infrastructure/config.py`)
- **Goal**: Replace all scattered `yaml.safe_load(config.yaml)` readers (`main.py`, `services/gemini_service.py`, `services/pacing_service.py`, `infrastructure/ffmpeg_processor.py`, `infrastructure/tts_providers.py`, `routers/tts_router.py`) with `get_config()` / `get_config_path()` from `infrastructure/config.py`. Call `load_dotenv` at startup in `main.py` only (with lazy fallback in `get_gemini_client()` for standalone tests).
- **Files**: `main.py`, `services/gemini_service.py`, `services/pacing_service.py`, `routers/tts_router.py`, `infrastructure/ffmpeg_processor.py`, `infrastructure/tts_providers.py`, `infrastructure/config.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: Full suite `python -m pytest -q` (134 passed, 4 failed: 3 pre-existing `test_topics.py` + 1 live-API `429` in `test_factcheck_api.py`).

### T17.5: Trim Duplicate Prompt Rules & Deterministic Temperature
- **Goal**: Add `temperature: float = 0.7` to `generate_text()`, use `temperature=0.2` for `auto_pace` and fact-check extraction, add `SYSTEM_INSTRUCTION_PACING` for `auto_pace`, and remove duplicated speakability rules from `rewrite_draft()`.
- **Files**: `services/gemini_service.py`, `services/factcheck_service.py`, `tests/test_gemini.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_gemini.py tests/test_gemini_api.py tests/test_factcheck.py -q` (26/26 passed).

### T17.6: Optional Chatterbox Requirements & Pinned Core Dependencies
- **Goal**: Move optional `chatterbox-tts` into `requirements-chatterbox.txt`, pin verified core package versions from `venv` in `requirements.txt`, update `README.md` and `config.yaml` comment, and verify app/tests pass without `chatterbox-tts`.
- **Files**: `requirements.txt`, `requirements-chatterbox.txt`, `README.md`, `config.yaml`
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_chatterbox_provider.py -q` (8/8 passed) + app import without `chatterbox`.

### T17.7: Eliminate Silent `except Exception` Blocks & Configure Logging
- **Goal**: Audit all silent `except Exception:` blocks, configure `logging.basicConfig` once in `main.py`, add `logger.warning(..., exc_info=True)` or narrower exception types for (b)/(c), and document safe (a) probes.
- **Files**: `main.py`, `infrastructure/config.py`, `infrastructure/ffmpeg_processor.py`, `infrastructure/tts_providers.py`, `infrastructure/whisper_adapter.py`, `repositories/project_repository.py`, `routers/tts_router.py`, `services/factcheck_service.py`, `services/pacing_service.py`, `services/topic_service.py`, `services/tts_service.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: Full suite `python -m pytest -q` (136 passed, 4 failed: 3 pre-existing `test_topics.py` + 1 live `429` in `test_factcheck_api.py`).

### T17.8: Safe Dead Code Removal
- **Goal**: Scan Python (`vulture`), JS (`static/app.js`, `static/js/*.js`, `static/topics.js`), and CSS (`static/style.css`) for unused code, verify dynamic usages, and safely remove confirmed dead code (Group A).
- **Files**: `services/gemini_service.py`, `services/factcheck_service.py`, `services/pacing_service.py`, `services/tts_service.py`, `infrastructure/whisper_adapter.py`, `PLAN.md`, `CHANGELOG.md`, `STATE.md`
- **Owner**: Builder
- **Status**: done
- **How to test**: Per-batch tests (`test_gemini.py`, `test_factcheck.py`, `test_pacing.py`, `test_tts.py`, `test_captions.py`) + full `python -m pytest -q` (136 passed, 4 failed: 3 pre-existing `test_topics.py` + 1 live `429` in `test_factcheck_api.py`).

### T18.1: Grounded Generation Helper (`services/gemini_service.py`)
- **Goal**: Add `generate_grounded_text()` using `types.Tool(google_search=types.GoogleSearch())` and extract `grounding_chunks`, `grounding_supports`, and `web_search_queries` from `grounding_metadata`, reusing `is_retryable` and `format_gemini_error`.
- **Files**: `services/gemini_service.py`, `tests/test_gemini.py`
- **Requirements**: R4.2
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_gemini.py -q` (13/13 passed).

### T18.2: Grounded Fact-Checking & Strict Proven Gate (`services/factcheck_service.py`)
- **Goal**: Use `generate_grounded_text()` in `extract_and_verify_claims` (and `extract_and_verify_hypotheses`), attach real-search URLs from `grounding_chunks`, set `grounded=True` only when grounding metadata exists, force any claim with 0 real-search sources (or ungrounded fallback) to `"CHƯA RÕ"`, never crash on lookup failure, and show the `notice` in `static/app.js`.
- **Files**: `services/factcheck_service.py`, `static/app.js`, `tests/test_factcheck.py`
- **Requirements**: R4.2, R4.3, R4.4
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/app.js` and `python -m pytest tests/test_factcheck.py tests/test_p0_fixes.py -q` (14/14 passed).

### T18.3: UI Grounded Notice & Source Display Verification
- **Goal**: Ensure the fact-check UI clearly displays the `grounded` / ungrounded warning notice and renders real-search source `title`/`domain` links cleanly.
- **Files**: `routers/factcheck_router.py`, `static/js/factcheck.js`, `tests/test_factcheck_api.py`, `tests/test_ui_layout.py`
- **Requirements**: R4.2, R4.3, R4.4, R4.7
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/factcheck.js static/app.js` and `python -m pytest tests/test_ui_layout.py tests/test_factcheck_api.py::TestFactCheckAPI::test_factcheck_response_includes_grounding_notice_and_sources -q` (18 passed).

### T19.1: ES Module Bootstrap & `static/js/core.js`
- **Goal**: Switch `static/app.js` to `<script type="module">`, extract shared `state`, `DOM`, and UI/modal/toast/HTML helpers into `static/js/core.js`, and keep `window.*` bridges for `static/topics.js`.
- **Files**: `static/index.html`, `static/js/core.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/core.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.2: Extract `static/js/projects.js`
- **Goal**: Move stats, project CRUD, autosave, and preview restore into `static/js/projects.js`.
- **Files**: `static/js/projects.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/projects.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.3: Extract `static/js/pacing_karaoke.js`
- **Goal**: Move pacing toolbar, cheatsheet, inline karaoke backdrop, and `handleAudioPreview` into `static/js/pacing_karaoke.js`.
- **Files**: `static/js/pacing_karaoke.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/pacing_karaoke.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.4: Extract `static/js/voices_audio.js`
- **Goal**: Move voice selection modal, audio FX modal, and paragraph takes modal into `static/js/voices_audio.js`.
- **Files**: `static/js/voices_audio.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/voices_audio.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.5: Extract `static/js/export.js`
- **Goal**: Move export modal, progress polling, and export history modal into `static/js/export.js`.
- **Files**: `static/js/export.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/export.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.6: Extract `static/js/gemini_assistant.js`
- **Goal**: Move suggest-next, rewrite, outline, auto-pace, and impact evaluation into `static/js/gemini_assistant.js`.
- **Files**: `static/js/gemini_assistant.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/gemini_assistant.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.7: Extract `static/js/factcheck.js`
- **Goal**: Move claims list, hypothesis view, safe rewrite, and `handleCheckFacts` into `static/js/factcheck.js`, leaving `static/app.js` as a thin entrypoint.
- **Files**: `static/js/factcheck.js`, `static/app.js`, `tests/test_ui_layout.py`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/factcheck.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

### T19.8: Extract `static/js/system_status.js`
- **Goal**: Move `updateSystemBanner` and `checkSystemStatus` into `static/js/system_status.js` and bump `app.js?v=34` in `static/index.html`.
- **Files**: `static/js/system_status.js`, `static/app.js`, `static/index.html`
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/js/system_status.js`, `node --check static/app.js`, `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

---

## Phase 26: Proofread & Fact-check (Soát lỗi)

### T26.1: Proofread Script and SRT Corrections
- **Goal**: Add a read-only proofread workflow for scripts and SRT captions, with severity-grouped issues, explicit Accept/Reject decisions, and user-controlled application of accepted corrections.
- **Files**: `services/proofread_service.py`, `routers/scripts_router.py`, `static/index.html`, `static/js/core.js`, `static/js/proofread.js`, `static/app.js`, `static/style.css`, `tests/test_proofread.py`
- **Requirements**: R4.1-R4.7, R7.3
- **Owner**: Builder / Reviewer
- **Status**: done
- **How to test**: `python -m pytest tests/test_proofread.py tests/test_ui_layout.py -q` (23/23 passed), `node --check static/js/proofread.js static/js/core.js static/app.js`, and full `python -m pytest -q` (144 passed, 4 unrelated failures: 3 topic-bank assertions and 1 live Gemini 429).

---

## Phase 27: Retention Mode (Style Bank + Structured Generation)

### T27.1: Style Bank Data, Repository, Service, and API
- **Goal**: Add `data/style_bank.json` and a 3-layer Style Bank workflow that creates the file if missing, validates/persists reference scripts verbatim, asks Gemini once to extract structure-only analysis with exact quote text, computes re-hook `position_pct` from word position, lists references, deletes references, and toggles active status.
- **Files**: `data/style_bank.json`, `repositories/style_bank_repository.py`, `services/style_bank_service.py`, `routers/style_bank_router.py`, `routers/__init__.py`, `main.py`, `tests/test_retention.py`
- **Requirements**: R3.7.1, R7.3
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_retention.py -q` covering mocked Gemini add, delete, toggle, empty/invalid transcript, bad JSON, Gemini failure, exact quote preservation, and code-computed position_pct.
- **Seed policy**: Start with an empty `data/style_bank.json`; the user adds real references later. No placeholder or fabricated transcripts are allowed.

### T27.2: Retention Script Generation and Pure Validation
- **Goal**: Reuse `services/gemini_service.py` to generate a retention-structured draft from verified user facts and active Style Bank analysis only. Validate duration, word count, hook, re-hook scaling/placement, question ending, pacing tags, fact safety, and transcript similarity with a pure function; retry validation once and return clear warnings if it still fails.
- **Files**: `services/retention_service.py`, `tests/test_retention.py`
- **Requirements**: R3.7.2, R3.7.3, R3.7.5
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_retention.py -q` for durations 15/30/60/180, re-hook scaling, wrong length, missing re-hooks, invented numbers, `[VERIFY]`, bad JSON, Gemini failure, style-reference privacy, and transcript similarity warnings.

### T27.3: Retention Generation Endpoint
- **Goal**: Expose `POST /api/scripts/generate-retention` with strict request validation for topic, required verified facts, language, duration 15-180 seconds, and active reference IDs; return the validated draft or an explicit error without a fallback script.
- **Files**: `routers/scripts_router.py`, `tests/test_retention.py`
- **Requirements**: R3.7.2, R3.7.3, R3.7.5
- **Owner**: Builder
- **Status**: done
- **How to test**: `python -m pytest tests/test_retention.py -q` covering valid endpoint response, invalid duration/facts/IDs, bad JSON, and Gemini failure (23/23 passed).

### T27.4: Retention Mode Frontend
- **Goal**: Add a Style Bank tab to the existing Topics modal and Retention mode controls/structure preview to the existing outline panel, while preserving the existing flow when disabled.
- **Files**: `static/index.html`, `static/style.css`, `static/topics.js`, `static/js/core.js`, `static/js/gemini_assistant.js`, `static/app.js`, `tests/test_retention.py`, `tests/test_ui_layout.py`
- **Requirements**: R3.7.1, R3.7.3, R3.7.4
- **Owner**: Builder
- **Status**: done
- **How to test**: `node --check static/topics.js static/js/core.js static/js/gemini_assistant.js static/app.js` and `python -m pytest tests/test_retention.py tests/test_ui_layout.py -q` (41/41 passed).

### T27.5: Phase 2 Documentation and Full Regression
- **Goal**: Update CHANGELOG, state hand-off, and verify the complete project without changing dependency manifests or configuration.
- **Files**: `CHANGELOG.md`, `PLAN.md`, `STATE.md`, `RESUME.txt`
- **Requirements**: R7.3
- **Owner**: Builder / Reviewer
- **Status**: done
- **How to test**: `python -m pytest`; do not run `pip install -r requirements.txt` (170 passed, 4 unrelated failures: 1 live Gemini 429 and 3 existing topic-bank assertions).

---

## Where I stopped (Session Hand-off State)
- **Current Status**: T27.5 documentation/full regression completed; Retention mode implementation is done.
- **Exact next step**: Sẵn sàng nhận yêu cầu tiếp theo.

### T28.1: One-click retention outline
- **Goal**: Topic + one click produces a retention script; empty facts use a matching topic-bank entry, otherwise stop with `Hãy nhập facts`; one-fact drafts never invent re-hooks.
- **Status**: done
- **How to test**: `python -m pytest tests/test_retention.py -q` (26 passed); full pytest: 173 passed, 4 unrelated failures (3 topic-bank assertions, 1 live Gemini 429).

### T28.2: Grounded-only fact-check links
- **Goal**: Render hypothesis sources only from Google Search-grounded claim URLs; show `Chưa có nguồn` when unavailable; keep `sources.txt` free of model-authored URLs.
- **Files**: `static/js/factcheck.js`, `tests/test_factcheck.py`, `tests/test_ui_layout.py`, `tests/test_export_pipeline.py`
- **Requirements**: R4.2, R4.3, R4.4, R4.9, R5.4
- **Owner**: Builder / Reviewer
- **Status**: done
- **How to test**: `node --check static/js/factcheck.js`; `python -m pytest tests/test_factcheck.py tests/test_ui_layout.py -q` (24 passed); `python -m pytest tests/test_export_pipeline.py -q` (1 passed); full pytest: 173 passed, 4 unrelated failures (3 topic-bank assertions, 1 live Gemini 429).

### T29.1: Trusted-source research for empty facts
- **Goal**: If no topic-bank match exists, search trusted web pages with ddgs/trafilatura and accept only Gemini-extracted facts whose exact quote and numbers are verified on the fetched page.
- **Files**: `AGENTS.md`, `requirements.txt`, `infrastructure/web_research.py`, `services/research_service.py`, `services/retention_service.py`, `static/app.js`, `static/index.html`, `static/js/gemini_assistant.js`, `tests/test_research.py`, `tests/test_retention.py`, `tests/test_ui_layout.py`
- **Requirements**: R3.7.2, R3.7.3, R3.7.5
- **Owner**: Builder / Reviewer
- **Status**: done
- **How to test**: `node --check static/js/gemini_assistant.js static/app.js`; `python -m pytest tests/test_research.py tests/test_retention.py tests/test_ui_layout.py -q` (54 passed); live milky-seas query returned a trusted National Geographic URL; full pytest: 183 passed, 4 unrelated failures (3 topic-bank assertions, 1 live Gemini 429).

### T29.2: Preserve karaoke after playback ends
- **Goal**: Keep the in-editor read-along visible at the end of playback and preserve the final word as a paused marker instead of clearing the overlay.
- **Files**: `static/app.js`, `tests/test_ui_layout.py`
- **Requirements**: R1.6
- **Owner**: Builder / Reviewer
- **Status**: done
- **How to test**: `node --check static/app.js static/js/pacing_karaoke.js`; `python -m pytest tests/test_ui_layout.py -q` (18 passed); full pytest: 183 passed, 4 unrelated failures (3 topic-bank assertions, 1 live Gemini 429).
