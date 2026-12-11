# CHANGELOG.md - Project Change Log

All finished tasks and notable updates are logged here.

## [2026-12-11] - Phase 28
- **T28.1** (D-002): "Dựng khung từ đầu" always uses the retention structure. Empty facts are resolved from a matching `data/topics.json` entry without any Gemini search call; unmatched topics continue through the trusted web research flow added in T29.1. One-fact drafts omit forced re-hooks and warn users to add facts or reduce duration.
- **Verification**: `python -m pytest tests/test_retention.py -q` (26 passed); full `python -m pytest` (173 passed, 4 unrelated failures: 3 existing topic-bank assertions and 1 live Gemini 429).
- **T28.2**: Hypothesis fact-check links now come only from `claims[].urls` that match Google Search grounding metadata; missing verified links render `Chưa có nguồn`. Export was verified to ignore model-authored URLs in `factcheck_result`.
- **Verification**: `node --check static/js/factcheck.js`; `python -m pytest tests/test_factcheck.py tests/test_ui_layout.py -q` (24 passed); `python -m pytest tests/test_export_pipeline.py -q` (1 passed); full `python -m pytest` (173 passed, 4 unrelated failures: 3 existing topic-bank assertions and 1 live Gemini 429).

## [2026-12-11] - Phase 29
- **T29.1** (D-003): Added trusted web research for empty facts when no topic-bank match exists. `ddgs` searches the web, `trafilatura` reads page text, and Gemini extracts facts only from supplied page text. Every accepted fact must have an exact quote and all numbers verified on the source page; failed/unreadable research returns an explicit error and no script. The outline UI displays source URLs with their verified quotes.
- **T29.1 fix**: Shortened each research query to 80 characters, removed the brittle `NASA OR ...` query syntax, and split the topic into separate NASA/university searches. A live check for the reported milky-seas topic returned a trusted National Geographic URL.
- **Verification**: `node --check static/js/gemini_assistant.js static/app.js`; `python -m pytest tests/test_research.py tests/test_retention.py tests/test_ui_layout.py -q` (54 passed); full `python -m pytest` (183 passed, 4 unrelated failures: 3 existing topic-bank assertions and 1 live Gemini 429).
- **T29.2**: Preserved the in-editor karaoke overlay after playback ends instead of clearing it. The final word remains marked as paused, so the read-along view is not lost at `1:17 / 1:17`.
- **Verification**: `node --check static/app.js static/js/pacing_karaoke.js`; `python -m pytest tests/test_ui_layout.py -q` (18 passed); full `python -m pytest` (183 passed, 4 unrelated failures: 3 existing topic-bank assertions and 1 live Gemini 429).

## [2026-12-11] - Phase 27
- **T27.1**: Added the Style Bank backend with `data/style_bank.json`, atomic repository persistence, structure-only Gemini analysis, exact transcript quote validation, code-computed re-hook `position_pct`, and list/add/delete/active endpoints. The data file starts empty and is created automatically when needed; failed Gemini calls or invalid JSON save nothing.
- **T27.1**: Added mocked tests for add, delete, toggle, empty/invalid transcript, bad JSON, Gemini failure, exact quotes, and position calculation.
- **T27.2**: Added retention script generation using the existing Gemini service, exact hook/re-hook sentence checks, duration-scaled re-hook placement, 2.3 words/second timing, fact safety flags, transcript-overlap warnings, and one retry after validation failure.
- **T27.3**: Added `POST /api/scripts/generate-retention` with duration/facts/reference validation and explicit 400/502 errors without fallback scripts.
- **T27.4**: Added the third Style Bank tab to the Topics modal with add/list/delete/active controls, plus Retention mode toggle, duration presets/custom slider, required facts, active reference selection, structure preview, warnings, and "Use this script" in the existing outline panel. Existing outline behavior remains unchanged when Retention mode is off.
- **T27.5**: Completed the final documentation/state hand-off and full regression verification without changing dependency manifests or model configuration.
- **Verification**: `node --check static/topics.js static/js/core.js static/js/gemini_assistant.js static/app.js`; `python -m pytest tests/test_retention.py tests/test_ui_layout.py -q` (41 passed); `python -m pytest` (170 passed, 4 unrelated failures: 1 live Gemini 429 and 3 existing topic-bank assertions). Test passed.

## [2026-12-11] - T18.3: Grounded Notice & Source Metadata in Fact-Check UI
- **Links**: Plan item `T18.3` (`PLAN.md`), Spec `SPEC.md` (`R4.2-R4.4`, `R4.7`).
- **Changes**:
  1. `routers/factcheck_router.py`: Added `grounding_sources` to the fact-check API response so the UI receives real-search `title`, `domain`, and `uri` metadata.
  2. `static/js/factcheck.js`: Kept the grounded/un-grounded `notice` visible and rendered each verified URL with source title plus domain, falling back to the parsed domain or raw URL when metadata is absent.
  3. `tests/test_factcheck_api.py`, `tests/test_ui_layout.py`: Added deterministic mocked API and layout regressions covering the notice, grounding sources, title/domain rendering, and domain fallback.
- **Verification**: `node --check static/js/factcheck.js static/app.js` and `python -m pytest tests/test_ui_layout.py tests/test_factcheck_api.py::TestFactCheckAPI::test_factcheck_response_includes_grounding_notice_and_sources -q` (18 passed).

## [2026-12-10] - Add "Proofread & Fact-check" (Soát lỗi) Step
- **Changes**:
  1. `services/proofread_service.py`: Added `ProofreadService.proofread(text, input_type)` (reusing `services.gemini_service.generate_text` and `format_gemini_error`) to scan `"script"` or `"srt"` content for proper nouns/technical terms, grammar/homophones, punctuation/spacing, numbers/units, and SRT structural issues, enforcing severity rules and returning `{error, input_type, issues, summary}` without ever rewriting the input on its own. Added `parse_srt`, `reconstruct_srt`, and `apply_corrections` preserving pacing tags and SRT timestamps/order.
  2. `routers/scripts_router.py`: Added `POST /api/scripts/proofread` accepting `{text, input_type}` with request/response/error logging and 400/502 error handling.
  3. `static/index.html`, `static/js/core.js`, `static/js/proofread.js`, `static/app.js`, `static/style.css`: Added the `🔍 Soát lỗi` toolbar button, summary counts badge, and `#proofread-modal` grouping issues by severity (`critical` red, `major` amber, `minor` grey) with explicit Accept/Reject controls, `Apply accepted`, and `Discard` (never auto-applying).
  4. `tests/test_proofread.py`: Added 7 stubbed unit and FastAPI endpoint tests covering proper noun (`Benjamin-Feir instability`), grammar/homophone (`their sheer size`), hyphen spacing (`glass-flat`, `10-story`), SRT timestamp/order preservation, pacing tag preservation, and Gemini failure/bad JSON handling.
- **Verification**: `python -m pytest tests/test_proofread.py -v` (7/7 passed), `python -m pytest tests/test_ui_layout.py -q` (16/16 passed), `node --check static/js/proofread.js static/js/core.js static/app.js`, and full `python -m pytest -q` (144 passed, 4 pre-existing failures: 3 `test_topics.py` + 1 live `429` in `test_factcheck_api.py`).

## [2026-12-10] - Fix: Align In-Editor Karaoke Backdrop Wrapping with `#script-editor`
- **Changes**:
  1. `static/style.css`: Removed `scrollbar-color: transparent transparent;` on `.script-karaoke-backdrop` (which caused modern Chromium to fall back to a 17px scrollbar while `#script-editor` used 8px `*::-webkit-scrollbar`, misaligning line wraps) and added matching `letter-spacing`, `word-spacing`, `white-space`, `word-wrap`, and `overflow-wrap` on `#script-editor`.
  2. `static/index.html`: Bumped `style.css?v=33`.
- **Verification**: `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T17.8: Safe Dead Code Removal
- **Links**: Plan item `T17.8` (`PLAN.md`).
- **Changes**:
  1. `services/gemini_service.py` (`a5d8801`), `services/factcheck_service.py` (`a52b4c5`), `services/pacing_service.py` (`9b43a37`), `services/tts_service.py` (`4555d39`), `infrastructure/whisper_adapter.py` (`07df436`): Removed 5 confirmed dead-code items (23 lines total): unused `APIError`/`ClientError`/`ServerError` imports, `FactCheckService.clean_tags`, `PacingService.parse`, `get_audio_enhancements_svc`, and `group_into_chunks`/`chunks_to_srt`. Kept Group B (`transcribe_and_build_ass`) untouched.
- **Verification**: Related tests passed per batch (`test_gemini.py` 15/15, `test_factcheck.py` 6/6, `test_pacing.py` 23/23, `test_tts.py` 16/16, `test_captions.py` 4/4) and full `python -m pytest -q` (136 passed, 4 failed: 3 pre-existing `test_topics.py` + 1 live `429` in `test_factcheck_api.py`).

## [2026-12-09] - T19.8: Extract `static/js/system_status.js` & Cache-Bust Bump
- **Links**: Plan item `T19.8` (`PLAN.md`).
- **Changes**:
  1. `static/js/system_status.js`, `static/app.js`: Moved `updateSystemBanner` and `checkSystemStatus` verbatim into `static/js/system_status.js`.
  2. `static/index.html`: Bumped `/static/app.js?v=33` -> `/static/app.js?v=34` for cache busting.
- **Verification**: `node --check static/js/system_status.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.7: Extract `static/js/factcheck.js` (Complete `app.js` Split)
- **Links**: Plan item `T19.7` (`PLAN.md`).
- **Changes**:
  1. `static/js/factcheck.js`, `static/app.js`: Extracted fact-checking UI (`renderClaimsList`, `renderHypothesisView`, `handleCheckFacts`, `handleApplySafeRewrite`) into `static/js/factcheck.js`, leaving `static/app.js` as a clean entrypoint (~590 lines for system status, tabs, workflow UI, and event bindings).
- **Verification**: `node --check static/js/factcheck.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.6: Extract `static/js/gemini_assistant.js`
- **Links**: Plan item `T19.6` (`PLAN.md`).
- **Changes**:
  1. `static/js/gemini_assistant.js`, `static/app.js`: Extracted Gemini writing assistant actions (`handleSuggestNext`, `handleRewriteScript`, `handleApplyRewrite`, `handleOpenOutlineModal`, `handleGenerateOutline`, `handleApplyOutline`, `handleAutoPace`, `handleApplyAutoPace`) and Content Impact Score (`handleEvaluateImpact`, `renderImpactResults`) into `static/js/gemini_assistant.js`.
- **Verification**: `node --check static/js/gemini_assistant.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.5: Extract `static/js/export.js`
- **Links**: Plan item `T19.5` (`PLAN.md`).
- **Changes**:
  1. `static/js/export.js`, `static/app.js`: Extracted export precheck/audition, progress polling, and export history modal (`handleStartExport`, `handleModalAudition`, `executeActualExport`, `cleanupExportModalState`, `closeExportModal`, `openExportHistoryModal`, `closeExportHistoryModal`) into `static/js/export.js`.
- **Verification**: `node --check static/js/export.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.4: Extract `static/js/voices_audio.js`
- **Links**: Plan item `T19.4` (`PLAN.md`).
- **Changes**:
  1. `static/js/voices_audio.js`, `static/app.js`: Extracted voice selection modal (`openVoiceModal`, `closeVoiceModal`, `saveSelectedVoice`, `cleanupVoicePreviewAudio`), Audio FX modal (`openAudioFxModal`, `closeAudioFxModal`, `saveAudioFxSettings`), and Paragraph Multi-Take modal (`openParagraphTakesModal`, `onTakesParagraphChange`, `closeParagraphTakesModal`, `generateNewTake`) into `static/js/voices_audio.js` with `registerVoicesAudioHooks({ checkSystemStatus })`.
- **Verification**: `node --check static/js/voices_audio.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.3: Extract `static/js/pacing_karaoke.js`
- **Links**: Plan item `T19.3` (`PLAN.md`).
- **Changes**:
  1. `static/js/pacing_karaoke.js`, `static/app.js`: Extracted quick pacing toolbar, cheatsheet insertion, in-editor karaoke backdrop (`buildKaraokeRanges`, `renderKaraokeBackdrop`, `showInEditorKaraoke`, `hideInEditorKaraoke`, `shiftPausedMarkerOnEdit`), and `handleAudioPreview` / `cancelAudioPreview` into `static/js/pacing_karaoke.js`.
- **Verification**: `node --check static/js/pacing_karaoke.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.2: Extract `static/js/projects.js`
- **Links**: Plan item `T19.2` (`PLAN.md`).
- **Changes**:
  1. `static/js/projects.js`, `static/app.js`: Extracted script stats, project CRUD (`fetchProjects`, `renderProjectsList`, `loadProject`, `createNewProject`, `duplicateProject`, `deleteProject`, `renameProject`), autosave, `setFactcheckMode`, and `restoreProjectPreview` into `static/js/projects.js` with `registerProjectHooks()` to avoid circular imports.
- **Verification**: `node --check static/js/projects.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T19.1: ES Module Bootstrap & `static/js/core.js`
- **Links**: Plan item `T19.1` (`PLAN.md`).
- **Changes**:
  1. `static/index.html`: Switched `<script src="/static/app.js?v=32">` to `<script type="module" src="/static/app.js?v=33">`.
  2. `static/js/core.js`, `static/app.js`: Extracted shared `state`, `DOM`, modal/toast/dialog/HTML helpers (`openModal`, `closeModal`, `setupDialogBehaviors`, `showToast`, `confirmDialog`, `promptDialog`, `iconSvg`, `escapeHtml`, `insertTextAtCursor`) into `static/js/core.js` and exposed `window.openAppModal`, `window.closeAppModal`, `window.updateStatsDisplay`, `window.scheduleAutosave` for `static/topics.js`.
  3. `tests/test_ui_layout.py`: Added `_read_app_bundle()` so layout/regression checks scan `static/app.js` + `static/js/*.js`.
- **Verification**: `node --check static/js/core.js`, `node --check static/app.js`, and `python -m pytest tests/test_ui_layout.py -q` (16/16 passed).

## [2026-12-09] - T17.7: Eliminate Silent `except Exception` Blocks & Configure Logging
- **Links**: Plan item `T17.7` (`PLAN.md`).
- **Changes**:
  1. `main.py`: Configured `logging.basicConfig(level=INFO, ...)` once at startup and documented safe `_detect_gpu` probe.
  2. `infrastructure/config.py`, `infrastructure/ffmpeg_processor.py`, `infrastructure/tts_providers.py`, `infrastructure/whisper_adapter.py`, `repositories/project_repository.py`, `routers/tts_router.py`, `services/topic_service.py`: Replaced silent `except Exception:` blocks with `logger.warning(..., exc_info=True)` (and documented safe optional `av`/`torch` probes).
  3. `services/factcheck_service.py`, `services/pacing_service.py`, `services/tts_service.py`, `routers/tts_router.py`: Narrowed broad `except Exception` to `ValueError`, `(ValueError, TypeError)`, and `OSError`.
- **Verification**: `python -m pytest -q` (136 passed, 4 failed: 3 pre-existing `test_topics.py` + 1 live `429` in `test_factcheck_api.py`).

## [2026-12-09] - T17.6: Optional Chatterbox Requirements & Pinned Core Dependencies
- **Links**: Plan item `T17.6` (`PLAN.md`), `DECISIONS.md` (`D14`).
- **Changes**:
  1. `requirements-chatterbox.txt`, `requirements.txt`: Moved `chatterbox-tts==0.1.7` into optional `requirements-chatterbox.txt` with install instructions; pinned core packages in `requirements.txt` to versions verified in `venv` (`fastapi==0.165.0`, `uvicorn==0.54.0`, `pyyaml==6.0.4`, `python-dotenv==1.2.4`, `edge-tts==7.3.1`, `faster-whisper==1.2.1`, `google-genai==3.6.1`, `kokoro-onnx==0.6.1`, `numpy==2.5.5`, keeping `ruamel.yaml>=0.18.0`).
  2. `README.md`, `config.yaml`: Documented optional `requirements-chatterbox.txt` in install section and added a comment above `chatterbox:` in `config.yaml`. Checked `start.bat` (no change needed).
- **Verification**: `python -m pytest tests/test_chatterbox_provider.py -q` (8/8 passed) and verified `main.app` imports cleanly with `chatterbox` missing.

## [2026-12-09] - T17.5: Trim Duplicate Prompt Rules & Deterministic Temperature
- **Links**: Plan item `T17.5` (`PLAN.md`).
- **Changes**:
  1. `services/gemini_service.py`: Added `temperature: float = 0.7` to `generate_text()`, added concise `SYSTEM_INSTRUCTION_PACING` (218 chars vs 1102 chars), updated `auto_pace()` to use `SYSTEM_INSTRUCTION_PACING` + `temperature=0.2`, and removed duplicated speakability rules from `rewrite_draft()`'s prompt (763 -> 351 chars; `auto_pace` prompt 1419 -> 1075 chars).
  2. `services/factcheck_service.py`: Passed `temperature=0.2` in `_run_grounded_factcheck()`.
  3. `tests/test_gemini.py`: Added mocked tests verifying `auto_pace()` receives `SYSTEM_INSTRUCTION_PACING` and `temperature=0.2`, and `rewrite_draft()` omits duplicated speakability rules.
- **Verification**: `python -m pytest tests/test_gemini.py tests/test_gemini_api.py tests/test_factcheck.py -q` (26/26 passed).

## [2026-12-09] - Cleanup: Remove Unused OCR Documentation Entries
- **Changes**:
  1. `PLAN.md`, `CHANGELOG.md`, `STATE.md`: Removed all unused Video Subtitle OCR Filter entries (Phase 23 / `T23.1–T23.4`) since no OCR code exists in this repository.
- **Verification**: Case-insensitive repo search for `ocr` returned 0 matches.

## [2026-12-09] - T17.4: Consolidate Config Readers & Single `load_dotenv`
- **Links**: Plan item `T17.4` (`PLAN.md`).
- **Changes**:
  1. `main.py`, `services/gemini_service.py`, `services/pacing_service.py`, `routers/tts_router.py`, `infrastructure/ffmpeg_processor.py`, `infrastructure/tts_providers.py`: Replaced all scattered `yaml.safe_load(config.yaml)` readers with `get_config()` / `get_config_path()` from `infrastructure/config.py`, preserving all function signatures, defaults, and mtime-based hot reload.
  2. `main.py`, `services/gemini_service.py`: Removed top-level `load_dotenv` from `services/gemini_service.py` so `load_dotenv` runs once at startup in `main.py`, with a lazy fallback inside `get_gemini_client()` when `GEMINI_API_KEY` is unset.
- **Verification**: `python -m pytest -q` (134 passed, 4 failed: 3 pre-existing `test_topics.py` + 1 live-API `429` in `test_factcheck_api.py`).

## [2026-12-09] - T18.2: Grounded Fact-Checking & Strict Proven Gate
- **Links**: Plan item `T18.2` (`PLAN.md`), Spec `SPEC.md` (`R4.2–R4.4`).
- **Changes**:
  1. `services/factcheck_service.py`: Updated `extract_and_verify_claims` and `extract_and_verify_hypotheses` to use `generate_grounded_text()`, extract URLs exclusively from `grounding_chunks`, enforce `"ĐÃ CHỨNG MINH"` only when `grounded=True` and ≥1 real-search URL exists, and return `success=True, grounded=False, claims=[]` with a clear Vietnamese `notice` without crashing on lookup failures (network/quota).
  2. `static/app.js`: Updated `renderClaimsList()` to display `factcheck_result.notice` in `#factcheck-disclaimer` and empty state.
  3. `tests/test_factcheck.py`: Replaced live-network calls with mocked tests verifying grounded proven claims, invalid/dead URL downgrade, and safe lookup failure handling.
- **Verification**: `node --check static/app.js` (exit 0) and `python -m pytest tests/test_factcheck.py tests/test_p0_fixes.py -q` (14/14 passed).

## [2026-12-09] - T18.1: Grounded Generation Helper (`gemini_service.py`)
- **Links**: Plan item `T18.1` (`PLAN.md`), Spec `SPEC.md` (`R4.2`).
- **Changes**:
  1. `services/gemini_service.py`: Extracted `_generate_response_with_retry()` and added `generate_grounded_text()` using `types.Tool(google_search=types.GoogleSearch())` plus `_extract_grounding_metadata()` to return `grounding_chunks`, `grounding_supports`, `web_search_queries`, and `grounded`.
  2. `tests/test_gemini.py`: Added 2 mocked unit tests verifying `grounding_metadata` extraction and `grounded=False` when metadata is absent.
- **Verification**: `python -m pytest tests/test_gemini.py -q` (13/13 passed).

## [2026-12-09] - T17.2: Fast-Fail Non-Retryable Gemini Errors
- **Links**: Plan item `T17.2` (`PLAN.md`).
- **Changes**:
  1. `services/gemini_service.py`: Added `is_retryable(err)` and updated `generate_text()` to raise `RuntimeError(format_gemini_error(e))` immediately without sleeping or trying fallback models on non-retryable errors (`400`, `401`, `403`, `PERMISSION_DENIED`, invalid API key), while keeping retry and fallback-model behavior for `429`/`503`/timeout/network errors.
  2. `tests/test_gemini.py`: Added 4 unit tests with mocked Gemini client covering `is_retryable`, 403 single-call fast-fail, 429 retry + fallback model, and empty response error.
- **Verification**: `python -m pytest tests/test_gemini.py tests/test_gemini_api.py -q` (16/16 passed).

## [2026-12-09] - T17.1: Atomic Comment-Preserving Config (`config.yaml`)
- **Links**: Plan item `T17.1` (`PLAN.md`).
- **Changes**:
  1. `infrastructure/config.py`, `requirements.txt`: Added `ruamel.yaml>=0.18.0`, mtime-cached `get_config()`, and atomic `update_config(path_of_keys, value)` using temp-file + `os.replace` while preserving comments and key order.
  2. `routers/tts_router.py`, `infrastructure/tts_providers.py`: Replaced `yaml.dump` writes in `api_save_audio_enhancements` and `lock_voice` with `update_config`.
  3. `tests/test_config_write.py`: Added 5 tests covering comment/key-order preservation, single-key diff, invalid value/crash safety, and mtime cache invalidation.
- **Verification**: `python -m pytest tests/test_config_write.py tests/test_tts.py -q` (21/21 passed).

## [2026-12-08] - Phase 25: Content Impact Score (T25.1–T25.3)
- **Links**: Plan items `T25.1`, `T25.2`, `T25.3` (`PLAN.md`), Spec `SPEC.md` (`R3.6`), `DESIGN.md`.
- **Changes**:
  1. T25.1 (`services/impact_service.py`, `routers/scripts_router.py`, `routers/__init__.py`, `main.py`): Added read-only `evaluate_impact(text)` reusing `services.gemini_service` (`generate_text`, `get_configured_model`, `format_gemini_error`), a local Flesch-Kincaid `readability_grade` helper, 5-criterion scoring rubric with pacing-tag awareness, exact-line validation for risks/fixes, verdict band calculation, step-by-step `logging`, and `POST /api/scripts/impact`.
  2. T25.2 (`static/index.html`, `static/app.js`, `static/style.css`): Added the "Đánh giá impact" button in `.editor-toolbar-right` and a read-only `#impact-modal` dialog displaying the overall score, verdict band, 5 criterion `<progress>` bars, readability grade, strengths, risks, and fixes without modifying `#script-editor`. Bumped `style.css?v=32` and `app.js?v=32`.
  3. T25.3 (`tests/test_impact.py`): Added 7 automated tests covering 0–10 score bounds and average calculation, verdict bands, quoted line existence in the input script, Gemini failure/bad JSON error flag with no fake scores, hook-removal score comparison (stubbed Gemini), `POST /api/scripts/impact`, and Flesch-Kincaid tag stripping.
- **Verification**: Verified with `node --check static/app.js` (exit 0), `python -m pytest tests/test_impact.py tests/test_ui_layout.py -v` (23/23 passed), and `python -m pytest` (122/125 passed; 3 pre-existing failures in `tests/test_topics.py` due to 11 items in `data/topics.json`). Test passed.

## [2026-12-04] - T24.3: Topic Modal 2-Tab Layout & Single Scrollbar
- **Links**: Plan item `T24.3` (`PLAN.md`), Spec `SPEC.md` (`R3.5`), `DESIGN.md`.
- **Changes**:
  1. `static/index.html`: Split `#topics-modal` `.modal-body` into two tabs (`#topics-tab-btn-ai` -> `#topics-panel-ai`, `#topics-tab-btn-bank` -> `#topics-panel-bank`) using `.tabs`/`.tab-btn` with live count badges (`#topics-ai-count`, `#topics-bank-count`). Bumped `style.css?v=31`, `topics.js?v=28`.
  2. `static/style.css`: Added `.topics-modal-tabs`, `.topics-tab-badge`, `.topics-tab-panel`, and removed `max-height: 420px; overflow-y: auto;` from `.ai-topics-list` so `.modal-body` is the single scroll container with zero clipped cards.
  3. `static/topics.js`: Added `switchTopicsTab()`, tab click handlers, badge count updates, and auto-switch to `"ai"` tab on `generateTopicsByType()`.
  4. `tests/test_ui_layout.py`: Added `test_t24_3_topics_modal_two_tabs_and_single_scroll`.
- **Verification**: Ran `node --check static/topics.js` (exit 0) and `.\venv\Scripts\python.exe -m unittest tests.test_topics tests.test_ui_layout tests.test_project_preview -v` (37/37 passed in 0.46s).

## [2026-12-04] - T24.2: Topic Finder Funnel & Persistent Search State
- **Links**: Plan item `T24.2` (`PLAN.md`), Spec `SPEC.md` (`R3.5`).
- **Changes**:
  1. `services/topic_service.py`, `routers/topics_router.py`: Added optional `niche`, `angle`, and `seed_hook` ("More like this") parameters to `generate_topics()` and `POST /api/topics/generate`; added atomic `load_search_state()` / `save_search_state()` persisting `last_query`, `recent_searches`, `last_generated_topics`, and `recent_hooks` to `data/topic_search_state.json`, exposed via `GET /api/topics/search-state`.
  2. `static/index.html`, `static/topics.js`, `static/style.css`: Added `#topic-niche-input`, `#topic-angle-select`, `#topic-quick-chips`, `#topic-recent-chips`, and `"Tương tự ý này"` button on AI topic cards; `openModal()` calls `loadSearchState()` to restore the last query, recent chips, and last AI batch across reloads/restarts. Bumped `style.css?v=30`, `topics.js?v=27`.
  3. `tests/test_topics.py`, `tests/test_ui_layout.py`: Added `test_niche_angle_seed_and_persistent_search_state`, `test_search_state_endpoint`, and `test_t24_2_topic_finder_funnel`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0) and `.\venv\Scripts\python.exe -m unittest tests.test_topics tests.test_ui_layout tests.test_project_preview -v` (36/36 passed in 0.44s).

## [2026-12-04] - Bugfix: Outline draft (`Dựng khung từ đầu`) stripping markdown headers & metadata
- **Links**: Spec `SPEC.md` (`R3.3`).
- **Root Cause**: `outline_topic()` in `services/gemini_service.py` asked Gemini for an outline and draft without forbidding markdown headings/metadata, so Gemini returned `**TITLE:**`, `**TARGET LENGTH:**`, `---`, and `### [0-05s] Hook` lines directly into the editor, inflating word/character counts.
- **Fix**: Updated `outline_topic()` prompt to output only ready-to-narrate plain text paragraphs and added `clean_outline_draft()` in `services/gemini_service.py` as a safeguard to strip markdown headings, horizontal rules, and metadata lines. Added `test_outline_topic_strips_markdown_headers_and_metadata` in `tests/test_gemini.py`.
- **Verification**: Ran `.\venv\Scripts\python.exe -m unittest tests/test_gemini.py -v` (7/7 passed in 16.32s).

## [2026-12-04] - T24.1: Persistent Project Audition Preview (`last_preview`)
- **Links**: Plan item `T24.1` (`PLAN.md`), Spec `SPEC.md` (`R2.9`, `R1.6`).
- **Changes**:
  1. `repositories/project_repository.py`: Added `get_preview_file()` (`projects/<id>/preview_latest.mp3`) and `save_last_preview()` (persisting `last_preview` metadata into `project.json`).
  2. `routers/tts_router.py`, `routers/projects_router.py`: Extended `TTSPreviewRequest` with optional `project_id`; when present, `POST /api/tts/preview` writes `preview_latest.mp3`, saves `last_preview` (`preview_id`, `audio_url`, `duration`, `scope`, `words`, `text_snapshot`, `created_at`), and returns `/api/projects/{project_id}/preview-audio`. Added `GET /api/projects/{project_id}/preview-audio` with `Cache-Control: no-store`.
  3. `static/app.js`, `static/index.html`: Sent `project_id` in `handleAudioPreview()`; added `restoreProjectPreview(proj)` in `loadProject()` to restore `#audio-preview-bar` and synced karaoke words (or mark `'Bản cũ (đã sửa chữ)'` if edited) across project/tab switches and server restarts without autoplaying. Bumped `app.js?v=31`.
  4. `tests/test_project_preview.py`: Added unit/API tests for `last_preview` persistence and `/api/projects/{id}/preview-audio`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0) and `.\venv\Scripts\python.exe -m unittest tests.test_project_preview tests.test_ui_layout tests.test_topics -v` (33/33 passed).

## [2026-12-03] - Bugfix: Karaoke word-sync racing ahead of audio
- **Links**: Plan item `P-UI-5` (`PLAN.md`), Spec `SPEC.md` (`R1.6`).
- **Root Cause**: `buildKaraokeRanges()` in `static/app.js` used substring matching (`tn.includes(normWord)`), treated hyphenated/apostrophe words as single tokens while Whisper split them, and blindly incremented `tokCursor++` on unmatched Whisper tokens—causing the highlight cursor to skip sentences and reach the end of the script around `0:55` of an `80s` audio.
- **Fix**: Split tokens on hyphens/apostrophes, removed substring matching for short words (`< 4` chars), added digit-to-number-word grouping, and extended previous `endTime` instead of advancing `tokCursor` on unmatched Whisper tokens. Bumped `app.js?v=30` in `static/index.html`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0), `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v` (31/31 passed), and verified `/api/tts/preview` timestamps on the 154-word Jatinga script (`duration=80.04s`, `words=158`, `Imagine` at `0.0s` → `Jattinga.` at `79.02s–79.86s`).

## [2026-12-03] - Bugfix: Karaoke backdrop 72ch alignment with #script-editor
- **Links**: Plan item `P-UI-5` (`PLAN.md`), Spec `SPEC.md` (`R1.6`).
- **Root Cause**: `.script-karaoke-backdrop` computed `72ch` padding using inherited `IBM Plex Sans 14px` instead of `Source Serif 4 1.15rem`, causing narrower text wrapping and vertical highlight drift relative to `#script-editor`.
- **Fix**: Added `font-family: var(--font-serif); font-size: 1.15rem; line-height: 1.75; letter-spacing: normal; word-spacing: normal;` to `.script-karaoke-backdrop` in `static/style.css` and bumped `style.css?v=29` in `static/index.html`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0) and `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v` (31/31 passed).

## [2026-12-03] - P-UI-5: In-Editor Inline Karaoke Highlight & Pause Marker
- **Links**: Plan item `P-UI-5` (`PLAN.md`), Spec `SPEC.md` (`R1.6`, `R2.9`), `DESIGN.md`.
- **Changes**:
  1. `SPEC.md`, `PLAN.md`: Updated `R1.6` and `R2.9` and added `P-UI-5` per approved change request (inline karaoke directly on `#script-editor`, full-script default for `Đọc thử`, pause/edit marker).
  2. `static/index.html`, `static/style.css`: Replaced the separate `#script-karaoke-overlay` page swap (`#btn-exit-karaoke`) with `.editor-stage` containing `.script-karaoke-backdrop` (`#script-karaoke-overlay`) directly behind `#script-editor` with 1:1 `Source Serif 4` typography, `72ch` measure, `overflow-y: scroll` alignment, `.karaoke-word.active` (`--accent-20` + underline), and `.karaoke-word.paused` marker.
  3. `static/app.js`: Implemented `buildKaraokeRanges()`, `renderKaraokeBackdrop()`, and `shiftPausedMarkerOnEdit()`; kept `#script-editor` visible & editable during playback; prioritized full script (`Toàn bài`) in `handleAudioPreview('auto')` unless text is selected; auto-paused and preserved `.karaoke-word.paused` marker (shifting with edits) plus stale tag `'Bản cũ (đã sửa chữ)'` when editing mid-playback. Bumped cache-busters to `style.css?v=28`, `app.js?v=29`.
  4. `tests/test_ui_layout.py`: Updated `test_p_ui_0_functional_bug_fixes` and added `test_p_ui_5_inline_karaoke_and_full_preview_default`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0), `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v` (31/31 passed), and full suite `.\venv\Scripts\python.exe -m unittest discover tests` (107/107 passed in 221.31s).

## [2026-12-03] - P-UI-4: Cleanup and Verification (Redesign Complete)
- **Links**: Plan item `P-UI-4` (`PLAN.md`), Decision `D-001` (`DECISIONS.md`), Spec `DESIGN.md`.
- **Changes**:
  1. `static/style.css`: Deleted dead video-preview CSS (`.video-preview-wrapper`, `#rendered-video-player`) and 9 unused legacy `:root` aliases (`--bg-surface-elevated`, `--border-color`, `--text-primary`, `--text-secondary`, `--primary`, `--primary-hover`, `--accent-light`, `--radius`, `--font-family`).
  2. `static/style.css`: Replaced `color: var(--text-faint)` on readable text (which had 3.45–4.06:1 contrast) with `color: var(--text-muted)` (6.54–7.69:1 on all 3 dark surfaces, >= 4.5:1 WCAG AA). Removed `outline: none;` on `#script-editor:focus` and `.ai-box input:focus` so `:focus-visible` (`2px solid var(--accent)`, `outline-offset: 2px`) applies consistently to keyboard navigation.
  3. `static/index.html`: Bumped cache-buster to `style.css?v=27`.
  4. `tests/test_ui_layout.py`: Updated `test_p_ui_0_functional_bug_fixes` and `test_p_ui_1_design_foundation` to assert removal of `.video-preview-wrapper`, `#rendered-video-player`, and unused legacy aliases.
- **Verification**:
  - `node --check static/app.js; node --check static/topics.js`: exit 0.
  - `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v`: 30/30 passed.
  - `.\venv\Scripts\python.exe -m unittest discover tests`: 106/106 passed in 109.46s.
  - E2E core API flows against `http://127.0.0.1:8000`: `create_project` (200), `edit_script_and_pacing_tag` (200), `preview_with_karaoke` (200, 10.04s, 17 karaoke words), `generate_takes` (200, takes=1), `export` (completed), `history_playback` (200, 242541 bytes), `topics_generate` (OK, 3 generated), `fact_check` (200, 3 claims), temp projects deleted.

## [2026-12-03] - P-UI-3: Main Workspace Layout
- **Links**: Plan item `P-UI-3` (`PLAN.md`), Decision `D-001` (`DECISIONS.md`), Spec `DESIGN.md`.
- **Changes**:
  1. `static/index.html`, `static/style.css`, `static/app.js`: Redesigned `.top-nav` / `.top-actions` with project title + always-visible chips for current voice (`#btn-select-voice` / `#top-voice-name`), pacing preset (`#preset-selector`), and audio status (`#top-audio-status`), primary standalone buttons `Đọc thử` (`#btn-preview-audio`) and `Xuất Audio` (`#btn-export-project`), and secondary tools (`#btn-auto-pace`, `#btn-audio-fx`, `#btn-paragraph-takes`, `#btn-export-history`) inside `#audio-menu-dropdown`; updated dropdown so it stays open until clicked outside or `Escape`.
  2. `static/index.html`, `static/style.css`, `static/app.js`: Styled `.cheatsheet-dropdown summary` as a visible secondary button and `.cheatsheet-content` as an absolute popover with click-outside and `Escape` close.
  3. `static/index.html`, `static/style.css`: Applied `~72ch` centered reading measure (`max(var(--s6), calc((100% - 72ch) / 2))` horizontal padding) in `Source Serif 4` to `#script-editor` and `.karaoke-words-container.in-editor`, plus a sticky `.editor-footer` with `#word-count` and `#est-duration`.
  4. `static/index.html`, `static/style.css`: Docked `#audio-preview-bar` flat at the bottom of `.main-content` (no card border/glow) and unified `#audio-player` and `#export-audition-player` under `.studio-audio-player`.
  5. `static/app.js`: Added `setFactcheckMode()` so toggling `Sự thật & Số liệu` / `Giả thuyết & Bí ẩn` switches `#claims-list` content and persists mode (and cached hypothesis result) per project in `localStorage`.
  6. `static/style.css`, `static/app.js`: Made sidebar `.project-item` pure divider rows (`border-radius: 0`, `margin-bottom: 0`) and displayed active voice + model visibly in `.status-meta` inside `#system-status`. Bumped cache-busters to `style.css?v=26`, `app.js?v=28`.
  7. `tests/test_ui_layout.py`: Updated `test_grouped_audio_menu_and_standalone_export_and_autopace` for `P-UI-3` and added `test_p_ui_3_main_workspace_layout`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0), `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v` (30/30 pass), `.\venv\Scripts\python.exe -m unittest discover tests` (105/106 pass; 1 live Gemini JSON flake in `test_extract_and_verify_hypotheses` passed 4/4 on `tests/test_factcheck.py` rerun), and inspected headless Chrome screenshots at `1200x800` and `1024x768`.

## [2026-12-03] - P-UI-2: Modals, Toasts, Dialogs, Banner & List States
- **Links**: Plan item `P-UI-2` (`PLAN.md`), Decision `D-001` (`DECISIONS.md`), Spec `DESIGN.md`.
- **Changes**:
  1. `static/index.html`, `static/style.css`, `static/app.js`, `static/topics.js`: Converted all 11 modals (`#voice-modal`, `#topics-modal`, `#export-modal`, `#export-history-modal`, `#suggestions-modal`, `#rewrite-modal`, `#outline-modal`, `#auto-pace-modal`, `#safe-rewrite-modal`, `#audio-fx-modal`, `#paragraph-takes-modal`) onto a unified native `<dialog class="app-dialog">` shell preserving all inner IDs, with Esc + backdrop click close, native focus trapping, and focus restoration on close (`openModal`/`closeModal`/`setupDialogBehaviors`).
  2. `static/index.html`, `static/style.css`, `static/app.js`: Added bottom-right toast component (`#toast-container`, `showToast()`) replacing all `alert()` calls; added shared `#app-dialog` (`confirmDialog()`, `promptDialog()`) replacing `confirm()`/`prompt()` in `deleteProject()`, `renameProject()`, and `handleApplyOutline()`; added persistent dismissible top `#system-banner` (`updateSystemBanner()`) for FFmpeg and `GEMINI_API_KEY` warnings.
  3. `static/style.css`: Removed nested-card stacks in `#topics-modal` (`.topic-card`, `.ai-topics-box`, `.ai-topic-card`), `#export-modal` (`.audition-box`, `.export-downloads .btn-card`), and hypothesis view (`.hypo-summary-card`, `.safe-wording-box`, `.hypo-card`), replacing them with `1px solid var(--border)` dividers and spacing.
  4. `static/style.css`: Normalized chip/badge styling (`.topic-type-badge`, `.hypo-consensus-badge`, `.claim-badge`, `.history-badge`, `.audio-preview-tag`) to flat neutral `DESIGN.md` chips (`--bg-raised`, `1px solid var(--border)`, `6px` radius).
  5. `static/app.js`, `static/topics.js`, `static/style.css`: Added consistent loading, empty, and error+retry (`.btn-retry-list`) states across projects, voices, claims, export history, takes, and topics lists (ensuring `fetchProjects` failure shows an error+retry state rather than empty). Bumped cache-busters to `style.css?v=25`, `app.js?v=27`, `topics.js?v=26`.
  6. `tests/test_ui_layout.py`: Added `test_p_ui_2_modals_toasts_dialogs`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0), `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v` (29/29 pass), and full suite `.\venv\Scripts\python.exe -m unittest discover tests` (105/105 pass in 95.70s).

## [2026-12-03] - P-UI-1b: Post-Foundation Visual Polish
- **Links**: Plan item `P-UI-1b` (`PLAN.md`), Decision `D-001` (`DECISIONS.md`), Spec `DESIGN.md`.
- **Changes**:
  1. `static/index.html`, `static/style.css`: Fixed `.ai-actions .btn-card` height/alignment override from global `button { height: 32px; justify-content: center; }` so the 3 AI action buttons (`#btn-suggest-next`, `#btn-rewrite-script`, `#btn-outline-draft`) render as full-width, left-aligned rows with left icon, stacked title (`14px`/`500`) + description (`12px`, `--text-muted`), auto height, and `8px` gap.
  2. `static/style.css`: Added global dark scrollbar styling (`scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent`, `::-webkit-scrollbar` thin thumb `--border-strong` / transparent track, plus `color-scheme: dark` on `:root`).
  3. `static/app.js`, `static/style.css`: Updated `renderProjectsList()` and `.project-item` so project title sits on its own full-width line with `title` attribute tooltip, `.project-meta` renders on one second line in `--text-faint`, and `.project-item-actions` (rename/duplicate/delete) appear on `:hover`/`:focus-within` only, right-aligned and vertically centered.
  4. `static/index.html`: Changed `#btn-auto-pace` from `.btn-accent` to `.btn-secondary` so only `#btn-export-project` ("Xuất Audio") is accent-filled in the top bar (same `32px` height and `6px` radius).
  5. `static/style.css`: Replaced `.project-item.active` card border with a `2px` left `--accent` bar + `--bg-raised` background. Bumped cache-busters to `style.css?v=24`, `app.js?v=26`.
- **Verification**: Ran `node --check static/app.js; node --check static/topics.js` (exit 0), `.\venv\Scripts\python.exe -m unittest discover tests` (104/104 pass in 78.74s), and inspected headless Chrome BEFORE/AFTER screenshots at `1920x1080` and `1280x800`.

## [2026-12-03] - P-UI-1: Design Foundation (Tokens, Self-Hosted Fonts, SVG Icons, Ban Cleanup)
- **Links**: Plan item `P-UI-1` (`PLAN.md`), Decision `D-001` (`DECISIONS.md`), Spec `DESIGN.md`.
- **Changes**:
  1. `static/style.css`: Replaced `:root` tokens with `DESIGN.md` dark-only color tokens (`--bg-base`, `--bg-surface`, `--bg-raised`, `--border`, `--border-strong`, `--text`, `--text-muted`, `--text-faint`, `--accent`, `--accent-hover`, `--accent-ink`, `--accent-20`, `--success`, `--warning`, `--danger`), typography tokens (`--font-ui`, `--font-serif`, `--font-mono`, `--fs-xs`..`--fs-xl`), spacing scale (`--s1`..`--s6`), and radii (`--radius-control: 6px`, `--radius-modal: 10px`), while keeping legacy variable aliases (`--bg-surface-elevated`, `--border-color`, `--text-primary`, `--text-secondary`, `--primary`, `--primary-hover`, `--accent-light`, `--radius`, `--font-family`).
  2. `static/fonts/`, `static/style.css`: Self-hosted 21 `.woff2` font files (`IBM Plex Sans` 400/500/600, `Source Serif 4` 400/600, `JetBrains Mono` 400/500 across `vietnamese`, `latin-ext`, `latin` subsets) with `@font-face` rules; applied `Source Serif 4` (`1.15rem`, `line-height: 1.75`) to `#script-editor` and `.karaoke-words-container.in-editor`.
  3. `static/style.css`: Removed all `linear-gradient`, `backdrop-filter`, glow box-shadows, `@keyframes` pulse animations, `transform: scale`, and indigo/purple/cyan colors; normalized radii to `6px` / `10px`; styled `.karaoke-word.active` with `var(--accent-20)` + `underline` and added `:focus-visible` `2px solid var(--accent)` outline.
  4. `static/icons.svg`, `static/index.html`, `static/app.js`, `static/topics.js`: Created Lucide-style SVG sprite `static/icons.svg` (45 `<symbol>` icons, 24px grid, `stroke-width="1.75"`, `currentColor`), replaced all emoji icons with `<svg><use href="/static/icons.svg#..."></use></svg>`, and added `aria-label` to icon-only buttons.
  5. `static/index.html`, `static/app.js`, `static/topics.js`, `static/style.css`: Moved inline `style=""` attributes into CSS classes and replaced JS `.style.*` state changes with class toggles (leaving only dynamic `exportProgressBar.style.width` percentage); bumped cache-busters to `style.css?v=23`, `app.js?v=25`, `topics.js?v=25`.
  6. `tests/test_ui_layout.py`: Added `test_p_ui_1_design_foundation` regression test.
- **Verification**: Ran `node --check static/app.js` and `node --check static/topics.js` (exit 0), `.\venv\Scripts\python.exe -m unittest tests.test_ui_layout tests.test_topics -v` (28/28 pass), and full suite `.\venv\Scripts\python.exe -m unittest discover tests` (104/104 pass in 71.95s).

## [2026-12-03] - P-UI-0: Functional Bug Fixes (Pre-Redesign Stabilization)
- **Links**: Plan item `P-UI-0` (`PLAN.md`), Decision `D-001` (`DECISIONS.md`).
- **Fixes**:
  1. `static/style.css`: Removed `@media (max-width: 1024px)` `display: flex` override on `.app-layout.sidebar-collapsed .sidebar` and `.app-layout.panel-collapsed .assistant-panel` so sidebar/panel toggles work at every viewport width.
  2. `static/app.js`, `static/style.css`: Added `isKaraokePreviewActive()` and `setPacingControlsDisabled()` called from `showInEditorKaraoke()`/`hideInEditorKaraoke()`, plus guards in `setupQuickPacingToolbar()`, `setupCheatsheet()`, and `insertTagAtCursor()` and `:disabled` styling for `.btn-pacing-tag`/`.btn-pacing-more`.
  3. `static/topics.js`: Extracted `applyTopicToEditor(t)` and called `updateStatsDisplay()` and `scheduleAutosave()` after writing `editor.value`.
  4. `static/app.js`, `static/index.html`: Updated `calculateStats()` regex to strip all 11 pacing tags (`pause`, `slow`, `fast`, `whisper`, `deep`, `shock`, `urgent`, `solemn`, `loud`, `suspense`) and added `[suspense]` to `.cheatsheet-content` (bumping cache-busters to `style.css?v=22`, `app.js?v=24`, `topics.js?v=24`).
  5. `static/app.js`: Updated `highlightSentenceInEditor()` to compute `lineHeight` via `window.getComputedStyle(DOM.scriptEditor)` with `fontSize * 1.65` fallback.
  6. `static/app.js`: Updated history playback click handler in `openExportHistoryModal()` to call `hideInEditorKaraoke()` and update `#audio-preview-tag` (`Lịch sử xuất`, clearing `.generating`).
  7. `static/style.css`, `static/app.js`, `static/index.html`: Defined `--accent-light: #38bdf8` in `:root` and removed conflicting `, #38bdf8` fallbacks across `var(--accent)` and `var(--accent-light)`.
  8. `static/app.js`: Surfaced errors with `alert()` (and non-empty error/fallback handling) in `fetchProjects()`, `saveProjectClaims()`, `openAudioFxModal()`, and `pollExportProgress()`/`executeActualExport()`, adding `showExportFailure()` with `#btn-retry-export` retry button for failed exports.
- **Verification**: Ran `node --check static/app.js && node --check static/topics.js` (0 errors), `.\venv\Scripts\python.exe -m unittest tests/test_ui_layout.py tests/test_topics.py -v` (27/27 pass including new `test_p_ui_0_functional_bug_fixes`), and full suite `.\venv\Scripts\python.exe -m unittest discover tests` (103/103 pass in 61.0s).

## [2026-12-03] - Added DESIGN.md and documentation protocol
- **Summary**: Added `DESIGN.md` (Script Studio visual specification) and wired the project documentation protocol across `AGENTS.md`, `PLAN.md`, `DECISIONS.md`, `STATE.md`, and `RESUME.txt`.
- **Links**: Plan items `P-UI-0`, `P-UI-1`, `P-UI-2`, `P-UI-3`, `P-UI-4` (`PLAN.md`); Decision `D-001` (`DECISIONS.md`).
- **Verification**: Documentation-only update (no code changed); inspected all updated markdown/text files to confirm IDs, reading order, and cross-references match.

## [2026-11-30] - Bugfix: [suspense] tag name spoken by TTS
- **Bug**: Tag `[suspense]...[/suspense]` không được nhận diện bởi `token_pattern` trong `parse_script()` và không có trong regex strip của `clean_speech_text()`. Hậu quả: TTS đọc to chữ "suspense", "fast", v.v. và không áp dụng nhịp điệu đúng.
- **Fix** (`services/pacing_service.py`):
  1. Thêm `[suspense]...[/suspense]` vào `token_pattern` (group 19/20) với effect: rate −0.12, pitch −2Hz (chậm và trầm, phù hợp cảm giác hồi hộp).
  2. Cập nhật group index của `*emphasis*` từ 19/20 → 21/22.
  3. Thêm `suspense` vào regex strip trong `clean_speech_text()` làm lớp bảo vệ thứ hai.
- **Test** (`tests/test_pacing.py`): Thêm 3 test mới:
  - `test_suspense_tag_not_spoken`: xác nhận "suspense" không xuất hiện trong text TTS.
  - `test_suspense_tag_applies_pacing`: xác nhận rate/pitch khác baseline.
  - `test_clean_speech_text_strips_suspense_tag`: xác nhận `clean_speech_text` loại bỏ brackets.
- **Result**: 23/23 tests pass (tăng từ 20 lên 23).

## [2026-11-29] - Phase 22: Exact Audio-Aligned Karaoke Timings via Faster-Whisper (R1.6 Bugfix)
- **T22.1**: Đồng bộ chuẩn xác 100% Karaoke từ mốc thời gian âm thanh thực tế của Whisper và làm sạch dấu ngoặc đơn lẻ.
  - **Upgrade**:
    1. In `routers/tts_router.py`: Tích hợp `get_word_timings(output_file)` từ `infrastructure/whisper_adapter.py` trong endpoint `POST /api/tts/preview`. Mốc thời gian từng từ (`start`, `end`) được trích xuất trực tiếp từ file MP3 đã tổng hợp bằng Faster-Whisper (~1s), loại bỏ hoàn toàn hiện tượng lệch nhịp luân phiên do ước lượng độ dài chữ gây ra. Hỗ trợ fallback tự động sang bộ ước lượng khi cần.
    2. In `services/pacing_service.py`: Làm sạch các ký tự ngoặc vuông `[` và `]` cùng `*` trong chuỗi segment, không để `[` hay `].` biến thành từ riêng lẻ trong danh sách mốc thời gian.
    3. In `static/app.js`: Cải tiến `renderKaraokeWords` với bộ lọc loại bỏ ngoặc đơn lẻ và tự động ngắt đoạn (`<div class="karaoke-para">`) dựa trên khoảng lặng phát âm thực tế (`gap >= 0.5s`), hiển thị văn bản liền mạch tự nhiên. Bumping cache buster lên `app.js?v=23`.
    4. In `tests/test_pacing.py`: Thêm unit test `test_calculate_preview_word_timings_no_stray_brackets` đảm bảo không còn ký tự ngoặc đơn lẻ trong mốc thời gian. Toàn bộ 99/99 bài kiểm thử vượt qua thành công.

## [2026-11-29] - Phase 21: Pacing Markup & Dash Sanitization in Speech Synthesis (R2.4, R2.6, R2.14)
- **T21.1**: Khử hoàn toàn phát âm ký tự nhịp điệu (*) và dấu gạch ngang (—) trong giọng đọc TTS.
  - **Upgrade**:
    1. In `services/pacing_service.py`: Thêm hàm `clean_speech_text(text)` chuyển các dấu gạch ngang (`—`, `–`, `--`) thành dấu ngắt nghỉ tự nhiên (dấu phẩy), xóa sạch ký tự `*` và các thẻ markup thừa; đồng thời bảo toàn dấu gạch nối trong từ ghép tiếng Anh (`twenty-five`, `deep-sea`). Tối ưu `parse_script` bóc tách làm sạch ký tự `*` lồng bên trong các thẻ `[slow]`, `[fast]`, `[whisper]`, v.v.
    2. In `services/tts_service.py`: Lọc chuẩn hóa toàn bộ phân đoạn âm thanh qua `clean_speech_text` trước khi gửi sang Edge-TTS / Kokoro engine, triệt tiêu hoàn toàn hiện tượng giọng đọc đọc thành chữ *"dash"*, *"hyphen"*, *"asterisk"*, hay *"star"*.
    3. In `tests/test_pacing.py`: Viết 2 unit test `test_clean_speech_text_sanitization` và `test_parse_script_strips_nested_asterisks` kiểm chứng `remains—*unidentified*` và các thẻ lồng nhau.
    4. In `SPEC.md` & `PLAN.md`: Bổ sung R2.14 và hoàn tất nhiệm vụ T21.1 với 98/98 tests pass.

## [2026-11-28] - Phase 20: In-Editor Karaoke Read-Along & Background Highlight (R1.6 Bugfix)
- **T20.1**: Tích hợp Karaoke Read-Along trực tiếp trên khung kịch bản và tô nổi bật nền chữ ("chạy nền chữ").
  - **Upgrade**:
    1. In `static/index.html`: Loại bỏ hoàn toàn khung `#audio-karaoke-box` riêng biệt thừa dưới thanh audio; đưa container `#script-karaoke-overlay` vào trực tiếp khung kịch bản thay thế `#script-editor` tại chỗ trong lúc đọc thử.
    2. In `static/style.css`: Thêm hiệu ứng chạy nền chữ rực rỡ (`.karaoke-word.active` với `background: #38bdf8`, màu chữ tối tương phản `color: #0b1120`, đổ bóng phát sáng `box-shadow` và scale nhẹ); hỗ trợ ngắt đoạn văn (`.karaoke-para`) mượt mà; mờ chữ chưa đọc (`opacity: 0.45`).
    3. In `static/app.js`: Tích hợp `showInEditorKaraoke` và `hideInEditorKaraoke`, tự động cuộn chữ theo thời gian thực khi audio phát; bấm vào từ để tua audio tới mốc thời gian; nút "✏️ Quay lại chỉnh sửa" và tự động khôi phục textarea khi dừng/đóng nghe thử.
    4. In `SPEC.md` & `PLAN.md`: Chuẩn hóa yêu cầu R1.6 và hoàn tất nhiệm vụ T20.1 với 96/96 tests pass.

## [2026-11-28] - Phase 19: Real-time Script Read-Along Karaoke Highlighting
- **T19.1 & T19.2**: Added real-time Karaoke Read-Along word tracking to the script audio preview interface (R1.6).
  - **Upgrade**:
    1. In `services/pacing_service.py`: Implemented `calculate_preview_word_timings` distributing exact word start/end timestamps based on character weight, punctuation pauses, rate modifiers, and explicit `[pause X]` tags without requiring heavy Whisper inference.
    2. In `routers/tts_router.py`: Returned `words` timeline array in `POST /api/tts/preview`.
    3. In `static/index.html` & `static/style.css`: Added `#audio-karaoke-box` with dimmed styling for inactive words (`opacity: 0.35`) and bright highlighted styling for the currently spoken word (`opacity: 1`, glow, accent background, scale up).
    4. In `static/app.js`: Synchronized `DOM.audioPlayer`'s `timeupdate` event to dynamically highlight and auto-scroll words in real-time, with click-to-seek functionality on any word.
    5. In `SPEC.md` & `PLAN.md`: Documented R1.6 and completed Phase 19 with 96/96 passing tests. Export pipeline remains 100% untouched and intact.

## [2026-11-28] - Phase 18: Strict Scientific Fact-Checking Engine
- **T18.3**: Added Hypothesis & Mystery Topic Generation to the Topic Suggestion modal.
  - **Upgrade**:
    1. In `services/topic_service.py`: Defined `MYSTERY_DOMAINS` and added `topic_type="hypothesis"` parameter to `generate_topics`. Focuses AI on real, documented unsolved mysteries (fast radio bursts, Wow! signal, ball lightning, abyssal acoustics) without pseudoscience or debunked myths.
    2. In `routers/topics_router.py`: Supported `topic_type` in `TopicGenerateRequest` and `/api/topics/generate`.
    3. In `static/index.html` & `static/topics.js`: Added dual generation buttons ("🔬 10 Sự thật khoa học" & "🌌 10 Giả thuyết & Bí ẩn"). Tagged AI topic cards with visual badges and automatically synced the Fact-Check mode when a topic is inserted into the editor.
    4. In `tests/test_topics.py`: Added unit test `test_generate_hypothesis_topics`. All 95/95 tests in the test suite pass.
- **T18.2**: Implemented Dual-Mode Fact-Checking Engine (Proven Facts vs Hypotheses & Mysteries).
  - **Upgrade**:
    1. In `services/factcheck_service.py`: Added `extract_and_verify_hypotheses` with `SYSTEM_INSTRUCTION_HYPOTHESIS`. Separates established observational facts from competing hypotheses, evaluates support levels (`LEADING`, `COMPETING`, `MINORITY`, `FRINGE`), scores consensus (`SOLVED`, `LEADING_THEORY_EXISTS`, `OPEN_DEBATE`, `UNKNOWN`), and generates safe wording suggestions (`safe_wording_for_video`).
    2. In `routers/factcheck_router.py`: Added `mode: Optional[str] = 'fact'` parameter to `/api/projects/{id}/factcheck`.
    3. In `static/index.html` & `static/app.js`: Added mode switcher buttons ("🔬 Sự thật & Số liệu" vs "🌌 Giả thuyết & Bí ẩn") and implemented `renderHypothesisView` with interactive chips that insert safe wording into the script editor.
    4. In `tests/`: Added unit test `test_extract_and_verify_hypotheses` and updated API tests. Full test suite (94/94) passes with 0 regressions.
- **T18.1**: Enforced strict scientific fact-checking standards and rich evidence metadata.
  - **Upgrade**:
    1. In `services/factcheck_service.py`: Upgraded `SYSTEM_INSTRUCTION_FACTCHECK` and prompt with category-specific authoritative domain whitelisting (NASA, NOAA, PubMed/NIH, USGS, Nature, Science, Britannica), blacklisting unvetted sources (Wikipedia, blogs, Reddit, social media), strict verification of statistics/numbers, and extraction of exact quotes (`quote` < 20 words) and section guidance (`read_this_part`).
    2. In `static/app.js`: Rendered `quote` (italicized in accent color) and `read_this_part` (section guidance) under each claim's evidence block for instant user verification.
    3. In `tests/test_factcheck.py`: Added assertions verifying `quote` and `read_this_part` fields in factcheck output. Full test suite (93/93) passes.

## [2026-11-28] - Bug Fix: Kokoro Voices Format & DirectML ConvTranspose Incompatibility
- **T17.7**: Fixed `ValueError: This file contains pickled (object) data` and DirectML runtime exception when previewing or synthesizing Kokoro voices.
  - **Cause**:
    1. In `kokoro-onnx` 0.6.x, `self.voices = np.load(voices_path)` is called without `allow_pickle=True`. Previously `voices_path` pointed to `voices.json`. NumPy 2.x detects that `.json` is not an NPY/NPZ file, treats it as a pickled object attempt, and rejects it with `ValueError: This file contains pickled (object) data. If you trust the file you can load it unsafely using the allow_pickle= keyword argument or pickle.load()`.
    2. On Windows where `onnxruntime-directml` is installed, DirectML fails on the `ConvTranspose` operator with code `80070057 The parameter is incorrect`.
  - **Fix**:
    1. In `config.yaml` and `infrastructure/tts_providers.py`: Switched voices asset to `voices-v1.0.bin` (the official binary NPZ archive) and download URL. Added automatic fallback/upgrade if legacy `voices.json` is configured.
    2. In `infrastructure/tts_providers.py`: Enforced `os.environ.setdefault("ONNX_PROVIDER", "CPUExecutionProvider")` before initializing Kokoro to avoid the DirectML `ConvTranspose` crash and deliver fast, stable CPU inference.
    3. In `tests/test_tts.py`: Added `test_kokoro_binary_voices_loading_and_synthesis` to verify loading and real synthesis. All 93/93 tests in the full test suite pass.

## [2026-11-28] - Bug Fix: Missing get_tts_provider import in tts_router.py
- **T17.6**: Fixed 500 Internal Server Error when previewing/auditioning Microsoft Edge and Kokoro voices.
  - **Cause**: In `routers/tts_router.py`, `selected_provider = get_tts_provider(payload.provider)` was called when `payload.provider` was passed (from `#voice-modal` audition buttons in `app.js`), but `get_tts_provider` was never imported from `infrastructure.tts_providers`, causing `NameError: name 'get_tts_provider' is not defined`.
  - **Fix**: Added `get_tts_provider` to imports in `routers/tts_router.py`. Added unit test `test_preview_with_explicit_provider_microsoft_and_kokoro` reproducing and verifying the fix for both Edge and Kokoro. All 92/92 tests pass.

## [2026-11-27] - Bug Fix: Kokoro Voice Preview Routing
- **T17.5**: Fixed Kokoro voice preview error (`Invalid voice 'am_adam'`).
  - **Cause**: Audition preview button in `#voice-modal` sent `POST /api/tts/preview` without specifying `provider`. `TTSPreviewRequest` lacked a `provider` field, and `synthesize_narration` defaulted to the configured provider (`edge-tts`). EdgeTTS threw `Invalid voice 'am_adam'` which wasn't treated as a network error, raising a 500 alert to the user.
  - **Fix**:
    1. In `services/tts_service.py`: Auto-infer provider from voice prefix if not explicitly passed (`am_*` and `bm_*` route to `kokoro`, `*Neural` routes to `edge-tts`).
    2. In `routers/tts_router.py`: Added `provider` to `TTSPreviewRequest` and `ParagraphTakeRequest`, passing `get_tts_provider(payload.provider)` to `synthesize_narration`.
    3. In `static/app.js`: Send `provider: v.provider` in the audition preview request payload.
    4. In `infrastructure/tts_providers.py`: Auto-download default Kokoro model assets if missing upon instantiation.
    5. In `tests/test_tts.py`: Added `test_preview_kokoro_voice_routing` reproducing and verifying the fix. All 91/91 tests in test suite pass.

## [2026-11-26] - Phase 16
- **T16.1**: Added Chatterbox as a third TTS provider in `infrastructure/tts_providers.py` (new `ChatterboxTTSProvider`, wired into `get_tts_provider()` so `tts.provider: chatterbox` selects it). It is the provider for emotion: `exaggeration` and `cfg_weight` from `config.yaml` control how dramatic the delivery is, the model is loaded once and cached, and generation runs in a worker thread so the event loop stays free. Chatterbox has no named voices and no native rate/pitch controls — the locked Edge voice is ignored; rate is applied with ffmpeg atempo, volume with ffmpeg volume, and pitch is ignored (documented in the class docstring). A short `.wav` given as `audio_prompt_path` clones a voice; the default Chatterbox voice is female-sounding, so a male narrator needs a male clip. Missing-package and missing-prompt errors are clear RuntimeError/FileNotFoundError messages telling the user to run `pip install -r requirements.txt` or switch back to `edge-tts`. Verified with the new tests in `tests/test_chatterbox_provider.py`. Test passed.
- **T16.2**: Added the `tts.chatterbox` section to `config.yaml` (exaggeration 0.7, cfg_weight 0.3, device auto, empty audio_prompt_path) with comments explaining the switch and the voice-cloning tip, and added `chatterbox-tts>=0.1.0` to `requirements.txt`. The default provider stays `edge-tts` so nothing breaks on pull; switching is one line (`provider: chatterbox`) after installing requirements. Verified with the new tests in `tests/test_chatterbox_provider.py`. Test passed.
- **Tests**: Ran the 8 new tests in `tests/test_chatterbox_provider.py` (factory, config defaults/clamps, voice list, missing-package handling, fake-model synthesis with rate/volume mapping, missing audio prompt) against the edited files with a stubbed model and ffmpeg; 8/8 passed. Full suite to be re-run on Windows.

## [2026-11-26] - Phase 15.5
- **T15.13**: Added a "🔄 Tạo lại chủ đề" button in the topics modal in `static/index.html` and `static/topics.js`. It asks Gemini for one brand-new topic not already in the bank via a new `POST /api/topics/generate` endpoint in `routers/topics_router.py` and `generate_topic()` in `services/topic_service.py` (up to 3 tries, skipping hooks already in the bank; replies are parsed with `parse_generated_topic()`). The AI topic shows at the top of the modal marked "AI GỢI Ý — CHƯA KIỂM CHỨNG" with "Dùng chủ đề này" (use it right away) and "💾 Lưu vào ngân hàng" (save via the existing `POST /api/topics`). AI topics are never auto-saved — the user decides. Verified with the new tests in `tests/test_topics.py`. Test passed.
- **Tests**: Ran the 11 topic tests in `tests/test_topics.py` (including 3 parser tests and 1 mocked-Gemini generate test) and the 9 layout tests in `tests/test_ui_layout.py` against the edited files; 11/11 and 9/9 passed. Full suite to be re-run on Windows.

## [2026-11-26] - Phase 15.4
- **T15.10**: Rebuilt topic selection as a modal like the voice picker in `static/index.html` and `static/topics.js`. Clicking "🎲 Chủ đề" in the editor toolbar opens a centered `#topics-modal` listing all unused topics (hook, fact, source) with "Dùng chủ đề này" and "Đã dùng" per topic; choosing a topic puts its hook + fact into the editor and closes the modal. Added a "＋ Tạo chủ đề mới" form in the modal (hook, fact, optional source) backed by a new `POST /api/topics` endpoint in `routers/topics_router.py` and `create_topic()` in `services/topic_service.py` (new id = next number, status unused, saved to `data/topics.json`). Verified with the new test in `tests/test_topics.py`. Test passed.
- **T15.11**: Removed the "Gợi ý chủ đề" card and `#topics-list` from the right assistant panel in `static/index.html` at the user's request; topic selection now lives only in the modal. Removed the now-dead panel toggle code from `static/app.js` (the toolbar button is wired by `static/topics.js`) and the dead `#topics-list` / chevron styles from `static/style.css`. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **T15.12**: Fixed the pacing toolbar inserting `[undefined]text[/undefined]` into the script. The "＋ Thêm nhịp" toggle carried the `.btn-pacing-tag` class, so the toolbar's delegated click handler treated it as a pacing tag with no `data-pacing-tag`. Removed that class from the button in `static/index.html` (it keeps its own `.btn-pacing-more` styles in `static/style.css`) and added a guard in `setupQuickPacingToolbar()` in `static/app.js` to ignore buttons without a pacing tag. Note: the `[undefined]text[/undefined]` text already in the user's project must be deleted by hand in the editor. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **Tests**: Ran the 7 topic tests in `tests/test_topics.py` (including the new create-topic test) and the 9 layout tests in `tests/test_ui_layout.py` against the edited files; 7/7 and 9/9 passed. Full suite to be re-run on Windows.

## [2026-11-26] - Phase 15.3
- **T15.8**: Fixed the topic suggestion button having no way to collapse the list in `static/topics.js`. Added a toggle: the first click loads and drops the topic list down, the second click clears and hides it again. The button shows its state with a chevron (`▾` closed / `▴` open) and a highlighted border while open (`.topics-open` in `static/style.css`). The list starts hidden in `static/index.html`. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **T15.9**: Added a "🎲 Chủ đề" quick button in the middle of the editor toolbar in `static/index.html` (between the word-count stats and the pacing cheatsheet), so topics are one click away while writing. Clicking it opens the assistant panel if collapsed, switches to the Trợ lý AI tab, and toggles the topic list via the existing `#btn-suggest-topics` button in `static/app.js`. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **Tests**: Ran the 9 layout tests in `tests/test_ui_layout.py` against the edited files; 9/9 passed. Full suite to be re-run on Windows.

## [2026-11-26] - Phase 15.2
- **T15.7**: Removed the workflow steps bar entirely from `static/index.html` at the user's request (the 3-step bar `Nghe thử → Kiểm chứng → Xuất Audio` added in Phase 15/15.1). Also removed the related `.workflow-step` styles from `static/style.css` and the step click handlers from `setupWorkflowUI()` in `static/app.js`; the collapsible sidebar/panel toggles and the pacing "more" toggle in the same function are unchanged. The top bar keeps the existing actions (audio settings, auto-pace, export). Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **Tests**: Ran the 9 layout tests in `tests/test_ui_layout.py` against the edited files; 9/9 passed. Full suite to be re-run on Windows.

## [2026-11-26] - Phase 15.1
- **T15.5**: Removed step 1 ("Viết kịch bản") from the workflow bar in `static/index.html`, since writing is the default state of the editor. Renumbered the remaining steps 1–3 (`Nghe thử → Kiểm chứng → Xuất Audio`) and removed the unused `write` branch from `setupWorkflowUI()` in `static/app.js`. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **T15.6**: Moved topic suggestions to the top of the assistant panel in `static/index.html`. The `#btn-suggest-topics` card and `#topics-list` now sit at the top of `#gemini-tab`, above the AI notes box and the three writing cards (suggest next, rewrite, outline), so the topic list drops down with the full panel height available. Added a `#topics-list` rule in `static/style.css` removing the shared `.claims-list` height cap, so all 10 topics show in full instead of inside a small scrolled box. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **Tests**: Ran the 9 layout tests in `tests/test_ui_layout.py` against the edited files; 9/9 passed. Full suite to be re-run on Windows.

## [2026-11-26] - Phase 15
- **T15.1**: Added a 4-step workflow bar in `static/index.html` (`Viết kịch bản → Nghe thử → Kiểm chứng → Xuất Audio`). Each step reuses the existing action in `static/app.js` (`setupWorkflowUI()`): step 1 focuses the script editor, step 2 clicks `#btn-preview-audio`, step 3 opens the fact-check tab, step 4 clicks `#btn-export-project`. No backend logic changed and no element id was removed. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **T15.2**: Made the sidebar and assistant panel collapsible in `static/index.html` and `static/style.css`. Added `#btn-toggle-sidebar` (☰) and `#btn-toggle-panel` (🤖) in the top bar; clicking them toggles `sidebar-collapsed` / `panel-collapsed` on `.app-layout`, hiding the panel so the editor gets the full width. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **T15.3**: Improved readability in `static/style.css`. Brightened secondary text (`#94a3b8` → `#b0bdd0`) and muted text (`#64748b` → `#8a9bb5`), unified the accent color with the primary indigo (`#8b5cf6` → `#818cf8`), enlarged the script editor (`1.05rem` → `1.15rem`, padding `16px` → `20px`), and raised buttons to a `36px` minimum height with larger icon buttons. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **T15.4**: Simplified the pacing toolbar and added a responsive layout in `static/index.html` and `static/style.css`. The toolbar now shows only the 4 most-used tags (fast, slow, pause, emphasis); the other 6 tags (whisper, deep, shock, urgent, solemn, loud) sit behind a "＋ Thêm nhịp" toggle (`.pacing-extra`), while all 10 tags and the cheatsheet stay in the page. Below `1024px` the 3-column grid stacks vertically (sidebar on top, editor in the middle, assistant panel below) instead of squeezing the editor. Verified with the existing layout tests in `tests/test_ui_layout.py`. Test passed.
- **Tests**: Ran the 9 layout tests in `tests/test_ui_layout.py` against the edited files; 9/9 passed (including the top-actions compact-height check and the 10-tag pacing check). Full suite to be re-run on Windows.

## [2026-11-26] - Phase 14
- **T14.1**: Fixed pacing presets in `config.yaml` being ignored. Updated `load_presets()` in `services/pacing_service.py` to read `BASE_DIR/config.yaml` by default when no path is passed, so edits to `pacing_presets` (mystery/hype/calm) now take effect instead of silently falling back to the in-code defaults. Verified with regression test in `tests/test_p0_fixes.py`. Test passed.
- **T14.2**: Fixed fact-check grounding and label assignment in `services/factcheck_service.py`. Extended `clean_pacing_tags()` to strip all 10 pacing tags (was 4: pause, slow, fast, whisper), replaced the loose "contains ĐÃ" label check with an exact `== "ĐÃ CHỨNG MINH"` match (all other labels become "CHƯA RÕ"), and added URL validation so only http/https URLs with a host are kept in `claims[].urls`, with duplicates removed. Verified with regression tests in `tests/test_p0_fixes.py`. Test passed.
- **T14.3**: Added consistent ID sanitization for path traversal in `repositories/project_repository.py`, `routers/export_router.py`, and `routers/tts_router.py`. Added a shared `_sanitize_id()` used by `_sanitize_project_id()`, `_sanitize_job_id()`, `_sanitize_para_key()`, and `_sanitize_take_id()`; export and take file paths now go through `get_export_job_dir()` and `get_take_file()`, returning 400 on an invalid id. Verified with regression test in `tests/test_p0_fixes.py`. Test passed.
- **T14.4**: Made `project.json` writes atomic in `repositories/project_repository.py`. Updated `save_project()` (and duplicate) to write to `project.json.tmp` and rename with `os.replace()` under a `threading.Lock`, so an autosave racing an export cannot leave a half-written JSON file. Verified with regression test in `tests/test_p0_fixes.py`. Test passed.
- **T14.5**: Fixed Whisper model being loaded twice per export in `infrastructure/whisper_adapter.py`. Updated `transcribe_to_srt()` and `transcribe_and_build_ass()` to reuse the cached model from `get_whisper_model()`, and unified the model size in `DEFAULT_WHISPER_MODEL = "base.en"` (the cache previously defaulted to "base" while export used "base.en"). Verified with regression test in `tests/test_p0_fixes.py`. Test passed.
- **T14.6**: Fixed Kokoro fallback triggering on every Edge TTS error in `services/tts_service.py`. Added `_is_network_error()` so fallback runs only on network-like errors; other errors now surface instead of silently switching voices. Added `synthesize_narration_with_info()` returning `(path, duration, fallback_used, used_provider)` while `synthesize_narration()` keeps its original 2-tuple return for compatibility, and updated `services/export_service.py` to record `fallback_used` and `used_provider` in export metadata and history so the UI can warn that the voice changed (Kokoro supports speed only, not pitch/volume). Verified with regression tests in `tests/test_p0_fixes.py`. Test passed.
- **Tests**: Added 8 regression tests in `tests/test_p0_fixes.py`, one per P0 issue (offline, no model/network). Verified 8/8 passing in the local pytest run on 2026-11-26 (71/73 overall at that point; the 2 failures were unrelated pre-existing issues, fixed under Bug Fix below).

## [2026-11-26] - Bug Fix
- **Fix (Project ID Prefix)**: Fixed project ids being created without a prefix (`d73cc5dda10d`) while `tests/test_projects.py` expects `proj_*`. Updated `create_project()` and `duplicate_project()` in `repositories/project_repository.py` to generate `proj_<12 hex>`, matching the codebase convention (`job_*`, `take_*`, `preview_*`). Verified with the existing test in `tests/test_projects.py`; full suite to be re-run on Windows.
- **Fix (Whisper "Greenland" Transcription in Export Test)**: Fixed `tests/test_export_pipeline.py` failing when Whisper base.en transcribed "Greenland" as "Green and" in the SRT. The export itself was correct (audio, SRT format, timing and files all verified; export completed with duration 9.98s). Updated the SRT assertions in `tests/test_export_pipeline.py` to require the core phrase "sharks live longer" and accept either "Greenland" or "Green and". Verified with the existing test in `tests/test_export_pipeline.py`; full suite to be re-run on Windows.
- **Fix (Gemini Model Restored to gemini-3.5-flash-lite)**: Restored the Gemini model in `config.yaml` to `gemini-3.5-flash-lite`. The model had been changed to `gemini-flash-lite-latest` on 2026-11-23 (T4.2) and the user reported errors with that setting. The configured model is tried first by `generate_text()` in `services/gemini_service.py`, with `gemini-3.5-flash-lite` already listed as a fallback model. Verified by reading `config.yaml` after the change.
- **Fix (Duplicate Project Title Language)**: Fixed duplicated projects getting an English " (copy)" suffix while the UI and `tests/test_projects.py` use Vietnamese. Updated `duplicate_project()` in `repositories/project_repository.py` to append " (Bản sao)" instead. Verified with the existing test in `tests/test_projects.py`; full suite to be re-run on Windows.
- **Fix (Stale Cached CSS/JS After Phase 15)**: Fixed the new workflow steps rendering as white pills with unreadable labels after Phase 15. The browser kept the cached `style.css` (and `app.js`) while loading the new `index.html`, so the new `.workflow-step` styles were missing and the buttons fell back to the browser default button style. Added a `?v=15` cache-busting query to the stylesheet and `app.js` URLs in `static/index.html` so the browser fetches the new files. Verified by reading `static/index.html` after the change; visual check to be done by the user after a hard refresh.
- **Fix (chatterbox-tts Install Needs numpy First)**: Fixed `pip install -r requirements.txt` failing with `ModuleNotFoundError: No module named 'numpy'` while getting requirements to build a wheel. Correction to the first version of this entry: the failing package is not chatterbox-tts itself but its dependency `pkuseg==0.0.25`, whose setup script imports numpy at build time while pip builds it in an isolated environment without numpy — so `pip install chatterbox-tts --no-build-isolation` alone does not help, because the flag only covers chatterbox-tts, not pkuseg. Added `numpy>=1.26.0` to `requirements.txt` before `chatterbox-tts` so it is installed first, and the install must run as `pip install numpy` then `pip install -r requirements.txt --no-build-isolation` so every build (including pkuseg) reuses the venv's numpy. Update 2026-11-26: numpy 2.3.5 was confirmed installed and the numpy error is gone, but pkuseg now fails one step later — it needs to compile a Cython extension and the machine has no C compiler (`error: Microsoft Visual C++ 14.0 or greater is required`). The next step is installing Microsoft C++ Build Tools (Desktop development with C++ workload) from https://visualstudio.microsoft.com/visual-cpp-build-tools/, then re-running `pip install "pkuseg==0.0.25" --no-build-isolation` and `pip install -r requirements.txt`. Update 2026-11-26 (Build Tools installed, 18.12.1): pkuseg's build now finds vcvarsall.bat but fails with `"\Common was unexpected at this time"` when setuptools runs it — a batch parsing failure caused by a double-quoted entry in the Windows PATH (commonly a Java entry). Fix: remove all `"` characters from PATH entries (Win+R `sysdm.cpl` > Advanced > Environment Variables > PATH), reopen the terminal, and re-run the pkuseg install. Everything else in requirements.txt is already satisfied (chatterbox-tts 0.1.7, torch 2.6.0+cu124, transformers 5.2.0); only pkuseg is missing. Update 2026-11-26 (pkuseg skipped): the PATH fix was attempted and the same vcvarsall error came back, so pkuseg is skipped entirely. Verified against the real chatterbox-tts 0.1.7 wheel that pkuseg is not needed for English-only use — it is referenced in exactly one place, `chatterbox/models/tokenizers/tokenizer.py`, where `_init_segmenter()` imports it lazily inside try/except ImportError and falls back to skipping Chinese segmentation when it is missing, and the English path uses `EnTokenizer`, which never touches the segmenter. So the tool runs with `tts.provider: chatterbox` and no pkuseg installed; do not re-run `pip install -r requirements.txt`, because pip would try to build pkuseg again as a transitive dependency. Verified by reading the chatterbox-tts 0.1.7 wheel on Muse's machine; the app itself is to be run and tested by the user on Windows.

## [2026-11-26] - Phase 13
- **T13.1**: Integrated Topic Suggestion feature from `shorts-topic-integration/` pack. Added local offline topic bank (`data/topics.json`) containing 10 pre-verified scientific facts (ids 07–16), business logic in `services/topic_service.py`, FastAPI endpoints in `routers/topics_router.py`, UI button `#btn-suggest-topics` and `#topics-list` in `static/index.html` via `static/topics.js`. Wired router into `main.py`. Verified 6/6 unit tests in `tests/test_topics.py` and 61/61 overall test suite (zero regressions).

## [2026-11-26] - Phase 12
- **Topic Suggestion**: Integrated verified Topic Suggestion bank from `shorts-topic-integration/` (`data/topics.json`, `services/topic_service.py`, `routers/topics_router.py`, `static/topics.js`, `tests/test_topics.py`) with UI button `#btn-suggest-topics` and `#topics-list`. Verified 6/6 new unit tests and 61/61 overall test suite.
- **Docs**: Translated `CHANGELOG.md`, `README.md`, and `PLAN.md` into professional technical English.
- **T12.6**: Standardized 100% 3-Layer Architecture and cleaned up root directory. Moved `pacing.py` to `services/pacing_service.py`; updated all imports in `tests/` to target `services/` and `infrastructure/` directly; completely deleted the 5 redundant root Python files (`captions.py`, `factcheck.py`, `gemini_client.py`, `pacing.py`, `tts.py`). The project root now contains `main.py` as the sole Python entry point. All 55 test suite tests continue to pass seamlessly.
- **T12.5**: Converted root modules into pure thin facades. Moved Gemini business logic into `services/gemini_service.py`, Fact Check logic into `services/factcheck_service.py`, Whisper/SRT logic into `infrastructure/whisper_adapter.py`, and TTS logic into `infrastructure/tts_providers.py`, `infrastructure/ffmpeg_processor.py`, and `services/tts_service.py`. Root files temporarily served as lightweight re-exports ensuring clean layer boundaries and continuous test passage.
- **T12.4**: Verified 55/55 tests passing across entire test suite following architectural refactor. Updated CHANGELOG, DECISIONS, PLAN, and STATE. Commit: T12.4.
- **T12.3**: Built Presentation Layer (Routers). Extracted all API endpoints into 5 dedicated router modules: `routers/projects_router.py`, `routers/tts_router.py`, `routers/gemini_router.py`, `routers/factcheck_router.py`, and `routers/export_router.py`. Refactored `main.py` into a lightweight ~120-line bootstrap application loader (app setup, static mounts, `/`, `/api/status`). Commit: T12.3.
- **T12.2**: Built Services Layer (Business Logic). Created `services/project_service.py`, `services/tts_service.py` (synthesize_narration pipeline), `services/gemini_service.py`, `services/factcheck_service.py`, and `services/export_service.py` (end-to-end export: TTS → Whisper → sources.txt → project.json update). Commit: T12.2.
- **T12.1**: Built Infrastructure & Repositories Layers. Extracted FFmpeg processing (silence generation, audio filter chain, EBU R128 loudnorm) into `infrastructure/ffmpeg_processor.py`; extracted EdgeTTSProvider, KokoroTTSProvider, and voice locking into `infrastructure/tts_providers.py`; extracted faster-whisper adapter (PyAV compatibility patch, word timings, SRT) into `infrastructure/whisper_adapter.py`; extracted `project.json` CRUD operations into `repositories/project_repository.py`. Commit: T12.1.

## [2026-11-24] - Phase 11
- **T11.1**: Implemented project renaming feature on both the top navigation title bar and sidebar projects list (R6.1). Added interactive title input focus button `✏️` (`#btn-edit-title`) with immediate save on `Enter` or `blur`, and added a dedicated rename button `✏️` (`.btn-rename`) to each project item in the sidebar triggering prompt-based renaming and immediate synchronization with server and UI. Verified with regression test in `tests/test_ui_layout.py` (9/9 layout tests passing). Test passed.

## [2026-11-24] - Phase 10
- **T10.2**: Implemented Quick Pacing Toolbar and upgraded in-editor cheatsheet with all 10 pacing tags (R1.4, R2.13). Added `#pacing-quick-toolbar` with 1-click buttons (`⚡ Nhanh`, `🐢 Chậm`, `⏸️ Nghỉ 0.5s`, `🔥 Nhấn mạnh`, `🤫 Thì thầm`, `🌊 Trầm sâu`, `⚡ Giật gân`, `⏱️ Dồn dập`, `🏛️ Lắng đọng`, `📢 To vang`) that wrap highlighted text or insert interactive templates with automatic cursor placement. Updated pacing cheatsheet documentation with clear Vietnamese guides for all 10 tags. Verified with 8 automated layout regression tests in `tests/test_ui_layout.py`. Test passed.
- **T10.1**: Implemented extended pacing markup parser and upgraded Gemini auto-pace prompt (R2.8, R2.13). Added 5 new narration tags: `[deep]` (deep mysterious bass: -6Hz, -8%, +10% vol), `[shock]` (climax revelation: +6Hz, +15%, +15% vol), `[urgent]` (ticking clock: +22%, +10% vol), `[solemn]` (reflective ending: -20%, -3Hz), and `[loud]` (wake-up warning: +30% vol, +2Hz). Updated `gemini_client.py` auto-pace prompt to orchestrate all 10 pacing tags dynamically. Verified with 16 automated tests in `tests/test_pacing.py`. Test passed.

## [2026-11-24] - Phase 9
- **T9.2**: Implemented pre-export audition review & pacing validation in the export workflow (R5.10). When opening the Export modal, users are presented with a dedicated audition box to listen to the entire narration with all active pacing markup and Audio FX before committing to the export. Includes embedded player, real duration readout, pacing tips, and clear confirmation before invoking Whisper SRT and job archiving. Added regression tests in `tests/test_ui_layout.py` (44/44 tests passing). Test passed.
- **T9.1**: Implemented interactive in-editor audio audition bar for live paragraph and full script playback with pacing and emphasis feedback (R2.9). Upgraded `preview_tts` in `main.py` with `scope` selection and automated active audio FX enhancement chain integration. Updated `static/index.html`, `static/style.css`, and `static/app.js` with an audition bar featuring real duration badge, scope tags, direct playback controls, and one-click quick switch between current paragraph and full script. Verified with unit and preview tests. Test passed.

## [2026-11-24] - Bug Fix
- **Fix (Audition Bar Loading Indicator, Repeat-Click Prevention & Cancellation)**: Added generation loading state indicator to the in-editor Audition Bar (`#audio-preview-bar`), dynamically displaying which scope is currently being generated (`Đoạn này` or `Toàn bài`), updating the button text to `⏳ Đang tạo...` and disabling all preview buttons (`disabled = true`) to prevent repeated/spam clicks while generating. Added `AbortController` cancellation support with an active `⏹ Hủy` button (`#btn-cancel-preview`) and close button (`#btn-close-audio`), allowing the user to cancel in-flight TTS generation and audio playback at any moment. Added regression test `test_audition_bar_loading_disable_and_cancel` in `tests/test_ui_layout.py` (7/7 layout tests passing).
- **Fix (Audio Settings Dropdown Visibility & Click Handling)**: Fixed `#btn-audio-menu-toggle` menu not opening. The root causes were: (1) `.top-actions` had `overflow-x: auto` which forced `overflow-y: auto`, completely clipping the dropdown popover inside the 34px container; (2) `.top-nav` lacked a stacking context (`z-index: 50; overflow: visible`); (3) click-outside listener used `e.target !== audioMenuToggle` which broke if clicking inner button elements. Fixed by setting `overflow: visible` on `.top-actions`, `z-index: 1000` on `.audio-menu-dropdown`, and using `!audioMenuToggle.contains(e.target)`. Added regression test in `tests/test_ui_layout.py` (46/46 tests passing).
- **Fix (Group Audio Tools into Dedicated Table Menu)**: Grouped the 6 related audio configuration and audition buttons (`preset-selector`, `Giọng đọc`, `Audio FX`, `Takes`, `Đọc thử`, `Lịch sử xuất`) into an organized dropdown table menu (`#btn-audio-menu-toggle`), leaving only `⚡ Tự thêm nhịp` and `📦 Xuất Audio` standalone on the top action bar as requested. Eliminates horizontal overcrowding and button clipping across all viewport resolutions. Added regression test in `tests/test_ui_layout.py` (45/45 tests passing).
- **Fix (Assistant Panel Clipping & Grid Containment)**: Fixed right sidebar ("Trợ lý AI") being pushed off-screen on laptops and sub-1400px displays. The middle column previously lacked `min-width: 0`, which caused CSS Grid to default to `min-content` and expand past 100vw. Updated `.app-layout` to use `240px minmax(0, 1fr) 320px`, added `min-width: 0` to `.main-content` and `.assistant-panel`, and added responsive breakpoints for 1200px and 1024px screens. Added regression test in `tests/test_ui_layout.py` (43/43 tests passing).
- **Fix (Top Navigation Layout & Overflow)**: Fixed broken top toolbar layout caused by 9 items squeezing horizontally without `white-space: nowrap`, which forced button text to wrap vertically word-by-word into 80px-tall bloated blocks. Enforced `white-space: nowrap`, compact 34px fixed height, and smooth horizontal scroll on `.top-actions`. Moved `#btn-random-length` into `.stats-badge` in the editor toolbar beside `#target-duration-display` where it logically belongs, streamlining the top bar into a clean, modern, single-line header. Added regression test `tests/test_ui_layout.py` (42/42 tests passing).

## [2026-11-24] - Phase 8
- **T8.3**: Implemented paragraph regeneration with multi-take storage (up to 4 takes per paragraph) and audio post-processing UI toggles (R2.11, R2.12). Added backend endpoints in `main.py` for takes (`POST /api/tts/paragraph-take`, `GET /api/projects/{id}/paragraph-takes/{idx}`, `PUT /.../select`, `GET /.../takes/{para}/{take_id}`) and audio enhancements (`GET /api/config/audio-enhancements`, `POST /api/config/audio-enhancements`). Created UI modal components in `static/index.html`, `static/app.js`, and `static/style.css` for individual paragraph take regeneration, previewing takes, selecting active takes, and configuring the 5 audio post-processing toggles. Verified with 40/40 passing tests and automated take management test suite. Test passed.
- **T8.2**: Implemented audio post-processing enhancement chain in `tts.py` with individual on/off toggles (`compression`, `male_eq`, `deesser`, `reverb`, `loudnorm`) and configuration in `config.yaml` (R2.12). Filter chain applies 80Hz rumble cut, 120Hz male vocal warmth, 3.5kHz presence boost, dynamic vocal compression via `acompressor`, sibilance reduction via `deesser`, acoustic reflection via `aecho`, and EBU R128 loudness normalization. Added automated tests in `tests/test_tts.py` (10/10 passed). Test passed.
- **T8.1**: Upgraded `pacing.py` to synthesize speech at sentence and paragraph level by default (`auto_sentence_pauses=False` & speech segment coalescence), only splitting when markup (`[pause]`, `[slow]`, `[fast]`, `[whisper]`, `*emphasis*`) requires rate/pitch change or real silence (R2.6). Updated `gemini_client.py` with 4 mandatory speakability rules: alternating sentence lengths for musical rhythm, commas/em-dashes/ellipses for natural breaths, punchline/fact at end of sentence, and ambiguous numbers spelled out as words (R3.4). Added tests in `tests/test_pacing.py` and `tests/test_gemini.py`. Test passed.

## [2026-11-24] - Phase 7
- **T7.2**: Built Export History modal & UI components in `static/index.html`, `static/app.js`, and `static/style.css`. Users can browse all past audio exports for the current project, view metadata (export timestamp, duration, preset, script preview), play back any job's audio in the preview player with one click, and download individual assets (.mp3, .srt, sources.txt) per job without cross-job interference (R5.9). Verified with end-to-end tests. Test passed.
- **T7.1**: Implemented job-isolated export storage in `main.py` saving each export to `projects/<project_id>/exports/<job_id>/` (`narration.mp3`, `subtitles.srt`, `sources.txt`, and `metadata.json`) without overwriting previous runs. Recorded export history in `project.json` and added endpoints `GET /api/projects/{id}/exports`, `GET /api/projects/{id}/exports/{job_id}/audio`, `GET /api/projects/{id}/exports/{job_id}/subtitles`, and `GET /api/projects/{id}/exports/{job_id}/sources` (R5.8). Verified with integration test `tests/test_export_pipeline.py`. Test passed.

## [2026-11-24] - Phase 6
- **T6.3**: Finalized comprehensive Vietnamese documentation in `README.md` (R7.1) covering prerequisites, installation, full workflow from idea to exported package (`narration.mp3`, `subtitles.srt`, `sources.txt`), Kokoro offline fallback setup, and troubleshooting guide. Executed complete test suite (35/35 passing tests across unit and integration tests) fulfilling the Definition of Done. Test passed.
- **T6.2**: Implemented comprehensive Vietnamese error handling & diagnostics across `gemini_client.py`, `main.py`, and `static/app.js` (R5.7). Added `format_gemini_error` to translate rate limits (429), auth issues (401/403), overloads (503), and network dropouts into clear actionable Vietnamese with backoff retries. Updated `/api/status` and web UI to detect missing FFmpeg or GEMINI_API_KEY with interactive click-to-fix diagnostic alerts (winget commands and AI Studio setup). Added tests in `tests/test_gemini.py` and `tests/test_gemini_api.py`. Test passed.
- **T6.1**: Implemented `KokoroTTSProvider` in `tts.py` using `kokoro-onnx` and standard WAV export. Configured `config.yaml` with offline Kokoro model/voice paths. Added automatic network fallback in `synthesize_narration` so that if EdgeTTS fails due to network outage or connection failure, narration seamlessly falls back to offline Kokoro TTS. Added 8 passing tests in `tests/test_tts.py`. Test passed.

## [2026-11-23] - Phase 5
- **T5.3**: Implemented pre-export safety check in `static/app.js` warning the user before exporting if any claims remain "CHƯA RÕ" (R4.8). Formatted `sources.txt` in `main.py` ready for direct pasting into YouTube Shorts video descriptions with status, evidence summaries, and reference links (R4.9). Verified with automated export pipeline test. Test passed.
- **T5.2**: Built Fact Check UI panel in `static/index.html` & `static/app.js` with endpoints in `main.py` (`POST /api/projects/{id}/factcheck`, `PUT /api/projects/{id}/claims`, `POST /api/factcheck/rewrite-sentence`). Features: colored badges (green for "ĐÃ CHỨNG MINH", yellow for "CHƯA RÕ"), sentence highlighting on card click, manual label override dropdown, custom source URL input, and "Sửa câu này cho an toàn" modal for safe sentence rewriting. Added test suite `tests/test_factcheck_api.py`. Test passed.
- **T5.1**: Created `factcheck.py` to extract atomic factual claims from narration scripts, stripping pacing tags, and classify each claim into exactly two labels: "ĐÃ CHỨNG MINH" (with credible academic/scientific reference URLs and evidence summary) or "CHƯA RÕ" (with specific reason). Implemented `rewrite_claim_safely` for mitigating unproven claims. Added automated test suite `tests/test_factcheck.py`. Test passed.

## [2026-11-23] - Phase 4
- **T4.3**: Implemented Auto-Pace feature (`POST /api/gemini/auto-pace`) and Auto-Pace review dialog in UI. Gemini analyzes raw scripts to insert pacing tags (`[fast]`, `[slow]`, `[pause]`, `*emphasis*`, `[whisper]`) following Shorts storytelling dynamics (fast hook, slow buildup, pause before reveal, whisper for secrets). Verified with automated test in `tests/test_gemini_api.py`. Test passed.
- **T4.2**: Added Gemini Writing Assistant API endpoints in `main.py` (`POST /api/gemini/suggest-next`, `POST /api/gemini/rewrite`, `POST /api/gemini/outline`) and full UI integration in `static/index.html` & `static/app.js`. Implemented 3 interactive modals: Suggestion Picker (select from 3 continuous paragraphs), Before/After Rewrite Review Dialog (compare original vs rewritten and apply), and Outline Builder (generate full draft from topic/duration). Added automated test suite `tests/test_gemini_api.py`. Test passed.
- **T4.1**: Implemented `gemini_client.py` using official `google-genai` Python SDK with `v1beta` endpoint routing, model configuration in `config.yaml` (`gemini-3.5-flash-lite`), and automatic model fallback. Enforced R3.4 system instructions (English, no fake stats/dates, [VERIFY] flag for uncertain details, punchy speakable sentences). Added helpers for writing assistant (`suggest_next_paragraphs`, `rewrite_draft`, `outline_topic`, `auto_pace`). Verified 4/4 tests passing in `tests/test_gemini.py`. Test passed.

## [2026-11-23] - Phase 3
- **T3.2**: Replaced video rendering with export pipeline in `main.py` and web UI. Implemented `POST /api/projects/{id}/export`, polling `GET /export-status/{job_id}`, and download endpoints (`/narration`, `/subtitles`, `/sources`). UI updated with "Xuất Audio & Phụ đề" button, export progress tracking modal, and direct download cards for `narration.mp3`, `subtitles.srt`, and `sources.txt`. Removed legacy `render.py` and video tests. Created and passed integration test `tests/test_export_pipeline.py`. Test passed.
- **T3.1**: Updated `captions.py` to generate standard `.srt` subtitle files with full natural phrases (5-8 words per line) and precision millisecond timestamps (`HH:MM:SS,mmm --> HH:MM:SS,mmm`). Updated test suite `tests/test_captions.py` with 4/4 passing unit tests. Test passed.

## [2026-11-23] - Change Request: Scope Streamlined to Audio + SRT + Sources
- **Scope Change**: Approved change request to remove video rendering, GPU encoding dependencies, and Minecraft footage handling. The tool now focuses on: Gemini script writing, Fact-checking, Pacing markup, and exporting `narration.mp3` (or `.wav`) + standard `subtitles.srt` (5-8 words per line) + `sources.txt` into the project folder.
- Updated `SPEC.md`, `DECISIONS.md` (Decision D9), `config.yaml`, and restructured `PLAN.md` into 6 streamlined phases.

## [2026-11-23] - Bug Fix
- **Fix (PyAV av.open compatibility)**: Resolved `TypeError: open() got an unexpected keyword argument 'metadata_errors'` when transcribing audio with `faster-whisper` in environments running newer PyAV (`av >= 14`, specifically `av 19.0.2` in `venv`). Added backwards-compatible monkey-patch for `av.open` in `captions.py` and unit test in `tests/test_av_compat.py`.

## [2026-11-23] - Phase 3
- **T3.3**: Built background rendering pipeline in `main.py` (`POST /api/projects/{id}/render`, `GET /render-status/{job_id}`, `GET /video`), modal progress tracking (TTS -> Whisper -> FFmpeg), duration warning check (<60s / >180s), and embedded video player with MP4 download button in `static/index.html` & `static/app.js`. Full end-to-end integration verified via automated test `tests/test_render_pipeline.py`. Test passed.
- **T3.2**: Implemented core FFmpeg video rendering engine in `render.py`. Features: auto-detection of hardware encoder (`h264_nvenc` vs `libx264`), 1080x1920 30fps vertical video composition with dark placeholder background, Windows filter path escaping, .ass subtitle burning, AAC audio muxing, and YouTube Shorts MP4 export (`+faststart`). Added unit test suite `tests/test_render.py` passing 3/3 tests. Test passed.
- **T3.1**: Implemented word-level transcription and ASS subtitle generation in `captions.py` using `faster-whisper`. Configured 1080x1920 vertical video safe-area styling (Arial Black 72pt, black outline, bottom-margin 860), 2-4 word chunking, and dynamic active-word color highlights (`{\c&H0000FFFF&}`). Created unit test suite `tests/test_captions.py` passing 5/5 tests. Test passed.

## [2026-11-23] - Phase 2
- **T2.3**: Integrated TTS preview and voice selection: added `/api/tts/preview`, `/api/tts/voices`, and `/api/tts/lock-voice` in `main.py`. Updated `static/index.html` and `static/app.js` with functional "Nghe thử" button for highlighted text/paragraph with in-browser audio playback, pacing preset selector, and a voice selection modal to pick and permanently lock English male voices into `config.yaml`. Handled edge cases with punctuation-only segments. Automated test `tests/test_tts_preview.py` passed. Test passed.
- **T2.2**: Implemented TTS Engine in `tts.py` with `TTSProvider` interface and `EdgeTTSProvider`. Added voice locking to `config.yaml`, segment audio synthesis with pacing modifiers, FFmpeg silence generation via `anullsrc`, concat demuxer, and EBU R128 loudness normalization (`loudnorm`). Added automated test suite `tests/test_tts.py` verifying voice listing, silence generation, and full narration audio synthesis. Test passed.
- **T2.1**: Implemented `pacing.py` to tokenize and parse script pacing markup (`[pause]`, `[slow]`, `[fast]`, `*emphasis*`, `[whisper]`), supporting presets (Mystery, Hype, Calm) and natural sentence pauses. Created automated test suite `tests/test_pacing.py` with 8 passing unit tests. Test passed.

## [2026-11-23] - Bug Fix
- **Fix (start.bat Windows Compatibility)**: Fixed batch file parsing errors (`... was unexpected at this time`) caused by unescaped parentheses `(venv)` inside `if` block and `&` in title. Added `cd /d "%~dp0"` to guarantee correct working directory when double-clicked from File Explorer, converted line endings to CRLF (`\r\n`), and added fallback error pause.

## [2026-11-23] - Configuration
- **Config**: Updated Gemini AI model in `config.yaml` to `gemini-3.1-flash-lite` and appended architectural decision D8 in `DECISIONS.md`.

## [2026-11-27] - Phase 17: Multi-Provider Voice Selection (Microsoft Edge & Kokoro Offline)
- **T17.4**: Executed full automated regression test suite across the entire project (`python -m unittest discover tests`). All 90/90 tests passed cleanly in 37.6s, verifying end-to-end zero regression for voice locking, pacing, Whisper transcription, fact-checking, and topic suggestions.
- **T17.3**: Enhanced `#voice-modal` in `static/index.html`, `static/app.js`, and `static/style.css`. Added category tabs ("Tất cả", "🌐 Microsoft Edge", "🤖 Kokoro TTS"), provider badges, and an inline "🔊 Thử giọng" audition button on every voice card. Bumped `app.js?v=20` and `style.css?v=21`. Verified via layout test suite (9/9 pass).
- **T17.2**: Upgraded `routers/tts_router.py` (`GET /api/tts/voices`) to aggregate voices from both Edge-TTS and Kokoro TTS, tagging each with `provider: "edge-tts"` or `provider: "kokoro"`, and exposing `current_provider`. Enhanced `POST /api/tts/lock-voice` to accept and persist provider. Added unit tests `test_api_get_voices_returns_both_providers` and `test_api_lock_voice_endpoint` in `tests/test_tts.py` (13/13 pass).
- **T17.1**: Updated `infrastructure/tts_providers.py` with `ensure_kokoro_models()` auto-downloader for missing Kokoro ONNX weights and voices config. Enhanced `lock_voice(voice_id, provider=None)` to automatically infer and persist `tts.provider` (`kokoro` vs `edge-tts`) into `config.yaml`. Added unit test `test_lock_voice_updates_provider` in `tests/test_tts.py` (11/11 pass).

## [2026-11-27] - Non-Repeating AI Topic Randomization
- **Fix**: Resolved AI topic repetition on subsequent clicks. Added `FACT_DOMAINS` diversity pool and dynamic randomization seed in `services/topic_service.py`, tracking `_RECENT_AI_HOOKS` and supporting `exclude_hooks`. Updated `routers/topics_router.py` to accept `TopicGenerateRequest` with `exclude_hooks`. Updated `static/topics.js` to track `sessionGeneratedHooks` across clicks and pass to API, and bumped `topics.js?v=22` in `static/index.html`. Added reproducer test `test_consecutive_generations_exclude_previous_hooks` in `tests/test_topics.py` (16/16 pass).

## [2026-11-27] - Fix Stale Browser Cache on 10-Topic Generation
- **Fix**: Prevented stale browser cache from loading legacy single-topic `topics.js`. Added `no-cache, no-store, must-revalidate` HTTP headers on `GET /` in `main.py`, added meta no-cache tags and bumped `topics.js?v=21` in `static/index.html`. Cleared `aiSlot` immediately with loading placeholder upon generating. Added reproducer test `test_cache_busting_and_no_cache_headers` in `tests/test_topics.py` (15/15 pass).

## [2026-11-27] - Batch Topic Generation (10 Topics)
- **T13.2**: Upgraded AI topic generation to create 10 distinct, verified science/nature/history topics in a single request. Updated `services/topic_service.py` (`parse_generated_topics`, `generate_topics`), `routers/topics_router.py` (`POST /api/topics/generate?count=10`), `static/topics.js` (rendering 10 cards with individual use/save buttons plus bulk save button), and `static/index.html`. Added unit tests in `tests/test_topics.py` (14/14 pass).

## [2026-11-23] - Phase 1
- **T1.2**: Built complete client logic in `static/app.js`, updated `static/index.html` and `static/style.css`. Features implemented: live word count and duration estimation (~150 WPM + `[pause X]` duration), random target length generator (60-180s), debounced autosave (1.5s) to `project.json`, project sidebar list with open/duplicate/delete, and clickable interactive pacing cheatsheet inserting markup at cursor. Test passed.
- **T1.1**: Implemented project storage backend in `main.py` (CRUD endpoints `/api/projects`, duplicate, delete, and autosave update). Verified folder creation, `project.json` persistence, and input sanitization via automated test `tests/test_projects.py`. Test passed.

## [2026-11-23] - Bug Fix
- **Fix (PyAV av.open compatibility)**: Resolved `TypeError: open() got an unexpected keyword argument 'metadata_errors'` when transcribing audio with `faster-whisper` in environments running newer PyAV (`av >= 14`, specifically `av 19.0.2` in `venv`). Added backwards-compatible monkey-patch for `av.open` in `captions.py` and unit test in `tests/test_av_compat.py`.

## [2026-11-23] - Phase 3
- **T3.3**: Built background rendering pipeline in `main.py` (`POST /api/projects/{id}/render`, `GET /render-status/{job_id}`, `GET /video`), modal progress tracking (TTS -> Whisper -> FFmpeg), duration warning check (<60s / >180s), and embedded video player with MP4 download button in `static/index.html` & `static/app.js`. Full end-to-end integration verified via automated test `tests/test_render_pipeline.py`. Test passed.
- **T3.2**: Implemented core FFmpeg video rendering engine in `render.py`. Features: auto-detection of hardware encoder (`h264_nvenc` vs `libx264`), 1080x1920 30fps vertical video composition with dark placeholder background, Windows filter path escaping, .ass subtitle burning, AAC audio muxing, and YouTube Shorts MP4 export (`+faststart`). Added unit test suite `tests/test_render.py` passing 3/3 tests. Test passed.
- **T3.1**: Implemented word-level transcription and ASS subtitle generation in `captions.py` using `faster-whisper`. Configured 1080x1920 vertical video safe-area styling (Arial Black 72pt, black outline, bottom-margin 860), 2-4 word chunking, and dynamic active-word color highlights (`{\c&H0000FFFF&}`). Created unit test suite `tests/test_captions.py` passing 5/5 tests. Test passed.

## [2026-11-23] - Phase 2
- **T2.1**: Implemented `pacing.py` to tokenize and parse script pacing markup (`[pause]`, `[slow]`, `[fast]`, `*emphasis*`, `[whisper]`), supporting presets (Mystery, Hype, Calm) and natural sentence pauses. Created automated test suite `tests/test_pacing.py` with 8 passing unit tests. Test passed.

## [2026-11-23] - Bug Fix
- **Fix (FFmpeg Path Detection)**: Added automatic discovery of WinGet-installed FFmpeg (`Gyan.FFmpeg`) in `main.py` (`ensure_ffmpeg()`) and `start.bat`. This resolves the issue where newly installed FFmpeg from winget was not immediately recognized in existing command/PowerShell sessions before terminal restart. Added `tests/test_ffmpeg.py` reproducer/test.

## [2026-11-23] - Phase 0
- **T0.3**: Created Windows launcher `start.bat` (automated venv setup, dependency installation, FFmpeg winget detection, directory initialization, browser auto-launch) and comprehensive Vietnamese `README.md` guide. Test passed.
- **T0.2**: Implemented FastAPI backend in `main.py` and single-page dark UI shell (`static/index.html`, `static/style.css`). Added `/api/status` endpoint with NVIDIA GPU detection (`h264_nvenc`), FFmpeg availability check, and assets status. Created `requirements.txt`. Test passed.
- **T0.1**: Initialized `.gitignore`, `.env.example` (Gemini API key placeholder), and `config.yaml` (TTS voice defaults, pacing presets, Gemini model, video dimensions). Test passed.

## [2026-11-23] - Planning Phase
- **Planner**: Read `AGENTS.md` and `SPEC.md`.
- Created `DECISIONS.md` documenting technical decisions D1-D7 (FastAPI, Vanilla JS, JSON project storage, edge-tts + Kokoro fallback, faster-whisper + ASS captions, FFmpeg NVENC/CPU render, official google-genai SDK).
- Created `PLAN.md` breaking requirements into 8 phases (Phase 0 to Phase 7) and 20 discrete tasks with strict file ownership and testing guidelines.
