# DECISIONS.md - Technical Choices and Rationale
(Append only)

## D1. Architectural Pattern: Local FastAPI + Vanilla HTML/JS
- **Choice**: FastAPI backend serving static HTML/JS/CSS without any frontend build step (no React, no Node.js/npm).
- **Reason**: The user is on Windows, building via vibe coding, and needs a zero-friction setup. Running Python and serving vanilla web files ensures everything starts from a single `start.bat`.

## D2. Storage: Folder & JSON Based (No SQL Database)
- **Choice**: Store each project in `projects/<id>/` containing `project.json`, audio, subtitles, and exported files.
- **Reason**: Avoids database setup, schema migrations, and external dependencies. The user can easily back up, inspect, or delete project folders directly in Windows File Explorer.

## D3. TTS & Narration Pacing Architecture
- **Choice**: Abstract `TTSProvider` base interface with `EdgeTTSProvider` (primary, free online) and `KokoroTTSProvider` (secondary, offline fallback).
- **Reason**: `edge-tts` provides high-quality speech without cost. Splitting narration into segments by markup (`[slow]`, `[fast]`, `[pause]`, `*emphasis*`, `[whisper]`), synthesizing individually, generating precise silence intervals, and concatenating with FFmpeg `loudnorm` normalization produces dynamic pacing without complex SSML vendor lock-in. Voice is locked once in `config.yaml`.

## D4. Word-Level Captions via faster-whisper and .ass
- **Choice**: Use `faster-whisper` on narration audio to obtain word-level timestamps, then generate `.ass` (Advanced SubStation Alpha) subtitle files.
- **Reason**: `faster-whisper` runs fast locally on CPU/NVIDIA GPU. Burning `.ass` subtitles with FFmpeg allows vertical 9:16 safe area positioning, custom fonts, chunking into 2-4 words, and karaoke active-word color highlights.

## D5. Video Rendering Pipeline via FFmpeg Subprocess
- **Choice**: Direct FFmpeg commands managed through Python's `subprocess` and `pathlib.Path`. Auto-detect NVIDIA GPU (`h264_nvenc`), falling back to `libx264`.
- **Reason**: Heavy Python video libraries (like MoviePy) are often slow, memory-intensive, and prone to Windows binary issues. Direct FFmpeg CLI gives precise control over filters (crop/pad 1080x1920, audio ducking, subtitle burning, concatenation).

## D6. Gemini Client & Search Grounding
- **Choice**: Official `google-genai` Python SDK. Read API key from `.env` and model name from `config.yaml`.
- **Reason**: Compliance with latest Google AI Studio standards; keeping the model configurable avoids hardcoding models that may deprecate. Search grounding is used for fact-checking when available in the user's free tier.

## D7. Windows Compatibility & Startup
- **Choice**: Use Python `pathlib.Path` exclusively (no hardcoded `/` or `\\`), with `start.bat` automating venv creation, dependency installation, FFmpeg check via winget, and browser launch.
- **Reason**: Strict Windows 10/11 environment requirement (C1, C3).

## D8. Gemini AI Model Selection: Gemini 3.1 Flash Lite
- **Choice**: Set `gemini.model: "gemini-3.1-flash-lite"` in `config.yaml`.
- **Reason**: Configured per user request for rapid script generation, lower latency, and optimal resource consumption on the free tier quota. Model identifier is dynamic and resolved from `config.yaml` as per SPEC constraint.

## D9. Removal of Video Rendering & Adoption of Audio + SRT Export
- **Choice**: Removed FFmpeg video encoding pipeline (and Minecraft footage requirements). The application now focuses purely on: script writing with Gemini, fact-checking, pacing markup, and exporting `narration.mp3` (or `.wav`) + standard `subtitles.srt` (5-8 words per line) + `sources.txt` into the project folder.
- **Reason**: Requested by user to streamline the workflow and decouple video editing. Users import the exported narration audio and SRT subtitles directly into their preferred video editor (CapCut, Premiere, DaVinci, etc.). Eliminates heavy video rendering load, GPU dependencies, and Minecraft footage management.

## D10. Audition Bar Interactive State, Repeat-Click Prevention & AbortController Cancellation
- **Choice**: Added generation loading indicator to the in-editor audition bar (`#audio-preview-bar`), disabled audition buttons (`disabled = true`) during generation to prevent repeated/spam clicks, and implemented `AbortController` cancellation linked to an active `⏹ Hủy` button (`#btn-cancel-preview`) and the close button (`#btn-close-audio`).
- **Reason**: Provides immediate visual feedback of which scope (`Đoạn này` or `Toàn bài`) is generating, protects TTS endpoints against duplicate/wasted API requests, and gives users the freedom to abort in-flight TTS generation and audio playback at any moment.

## D11. Extended Pacing Tags Architecture (10 Distinct Styles)
- **Choice**: Expand pacing tags beyond the initial 5 (`[pause]`, `[slow]`, `[fast]`, `*emphasis*`, `[whisper]`) to include 5 additional expressive narration styles: `[deep]` (mysterious bass: -6Hz pitch, -8% rate, +10% volume), `[shock]` (climax revelation: +6Hz pitch, +15% rate, +15% volume), `[urgent]` (ticking clock: +22% rate, +10% volume), `[solemn]` (reflective closing: -20% rate, -3Hz pitch), and `[loud]` (wake-up warning: +30% volume, +2Hz pitch).
- **Reason**: Enhances storytelling dynamics for YouTube Shorts and science fact narrations, giving users full creative control and richer automatic AI pacing.

## D12. 3-Layer Architecture (Presentation / Services / Infrastructure+Repositories)
- **Choice**: Reorganize codebase into 3 distinct layers: (1) **Presentation** — `main.py` (bootstrap) + `routers/` (HTTP endpoints, Pydantic request/response models); (2) **Business Logic** — `services/` (project orchestration, TTS pipeline, Gemini assistant, factcheck, export); (3) **Data Access & Infrastructure** — `repositories/` (project.json CRUD) + `infrastructure/` (FFmpeg processing, TTS provider implementations, faster-whisper adapter).
- **Reason**: The original `main.py` had grown to 943 lines mixing HTTP routing, business logic, file I/O, and FFmpeg calls. 3-Layer separation improves testability, makes each concern independently modifiable, and mirrors industry-standard FastAPI project structures. Root modules (`pacing.py`, `tts.py`, `gemini_client.py`, `factcheck.py`, `captions.py`) are kept intact as facades so existing tests continue to pass with zero changes.

## D13. Topic Suggestion Feature via Local Pre-Verified JSON Bank
- **Choice**: Implement topic suggestions using a local JSON bank (`data/topics.json`) containing 10 pre-verified scientific facts (ids 07–16) with hook, fact, and source citations, tracking usage state (`unused`/`used`), without calling Gemini or Reddit RSS.
- **Reason**: Reddit disabled RSS on 2026-11-13 making external feeds unreliable. A local JSON bank operates 100% offline with zero latency, zero API costs, zero hallucination of fake facts, and persists used status locally so creators never get duplicate suggestions.

## D14. Batch 10-Topic AI Generation with Non-Repeating Randomization
- **Choice**: Generate 10 distinct topics in a single Gemini API call via structured JSON arrays across diverse domains (deep sea, astrophysics, ancient history, quantum mechanics, extreme geology, biology) with a dynamic randomization seed and tracking recently generated hooks (`_RECENT_AI_HOOKS` + client `exclude_hooks`).
- **Reason**: Provides high variety, eliminates repetitive clichés (bananas, Cleopatra, etc.), and saves user time by presenting a curated batch of 10 ready-to-use hooks and facts without duplicates across consecutive clicks.

## D15. Multi-Provider Voice Architecture (Edge-TTS & Kokoro Offline)
- **Choice**: Upgrade voice selection architecture so both online Microsoft Edge-TTS and offline Kokoro ONNX voices can be directly selected and locked as the primary channel voice. Enhanced `lock_voice()` to automatically infer and persist `tts.provider` alongside `tts.voice` in `config.yaml`, and added `ensure_kokoro_models()` to automatically fetch missing ONNX weights if needed.
- **Reason**: Enables creators to use Kokoro's expressive offline AI voices directly as their primary voice, fulfilling user requests for natural local narration alongside Microsoft online voices.

## D16. Strict Domain-Whitelisted Scientific Fact-Checking & Rich Evidence Metadata (Phase 18)
- **Choice**: Enforce category-specific authoritative domain whitelisting (NASA, ESA, CERN, PubMed, NIH, NOAA, USGS, Nature, Science, Britannica), blacklist non-credible aggregators (Wikipedia, blogs, Reddit, social media, content farms), extract exact quotes (< 20 words), section guidance (`read_this_part`), and strictly audit numerical metrics.
- **Reason**: Guarantees factual reliability for scientific Shorts, prevents AI hallucinations, and provides clickable source links with exact section guidance for instant human verification.

## D17. Dual-Mode Fact-Checking & Topic Generation (Facts vs Hypotheses/Mysteries)
- **Choice**: Partition fact-checking and topic generation into two distinct modes: (1) `FACT_MODE` (auditing hard metrics, proven facts, and source citations) and (2) `HYPOTHESIS_MODE` (separating observed phenomena from proposed hypotheses, ranking support levels LEADING/COMPETING/MINORITY/FRINGE, assessing scientific consensus, and providing safe video wording chips).
- **Reason**: Distinguishes between proven empirical facts and open scientific mysteries, preventing creators from mistakenly presenting unproven hypotheses as verified facts.

## D18. Real-time Script Read-Along Karaoke Word Highlighting in UI Preview (Phase 19)
- **Choice**: Implemented instant, zero-latency word-level timing estimation in `services/pacing_service.py` based on character counts, punctuation pauses, rate modifiers, and explicit `[pause X]` tags, coupled with a synchronized Read-Along Karaoke box in `#audio-preview-bar` on the Web UI. Text is dimmed by default and words are actively highlighted as audio plays. Kept the video/audio export pipeline (R5) completely separate and untouched.
- **Reason**: Delivers an engaging, interactive reading experience for script creators to assess pacing and voice delivery in real time, without incurring heavy Whisper transcription overhead during in-browser preview.

## D19. In-Editor Karaoke Read-Along with Vibrant Background Highlighting (Phase 20)
- **Choice**: Relocated the Karaoke Read-Along display directly onto the script editor frame (`#script-editor` / `#script-karaoke-overlay`), eliminating the redundant separate `#audio-karaoke-box` under the audio bar. Applied high-contrast background highlighting (`background: #38bdf8`, dark text `#0b1120`, glowing shadow) to active words ("chạy nền chữ"), preserved multi-paragraph layouts, and provided seamless click-to-seek and one-click return to textarea editing.
- **Reason**: Fulfills the user's requirement to track read-along narration directly within the creator's central workspace (the script creation frame) without cognitive fragmentation across multiple detached boxes, providing unmistakable visual feedback on the spoken word.

## D20. TTS Input Sanitization for Pacing Markup and Em-Dashes (Phase 21)
- **Choice**: Implemented `clean_speech_text()` in `services/pacing_service.py` and connected it to `services/tts_service.py`. It converts em-dashes (`—`), en-dashes (`–`), and isolated dashes (`--`) into commas/natural pauses, strips asterisks (`*`) used for emphasis, strips stray brackets, and preserves intra-word hyphens in compound words (`twenty-five`, `deep-sea`).
- **Reason**: Cloud and offline TTS engines (Edge-TTS, Kokoro) literally speak aloud characters like `—` ("dash") and `*` ("asterisk", "star") if left raw. Transforming punctuation into standard natural pause markers ensures professional voiceover delivery without pronunciation defects.

## D21. Faster-Whisper Extraction for Audio-Aligned Karaoke Timings (Phase 22)
- **Choice**: Use `get_word_timings()` powered by the in-memory Faster-Whisper base model to extract exact millisecond timestamps directly from the synthesized preview MP3 file in `POST /api/tts/preview`, with graceful fallback to heuristic length estimation. Pair this with pause-gap paragraph detection (`gap >= 0.5s`) and stray bracket sanitization.
- **Reason**: Linear character-length estimation fundamentally fails when speech tempo varies across tags (`[fast]` vs `[slow]`) and natural sentence pauses, causing alternating audio/text drift. Whisper derives ground-truth word boundaries from the actual waveform within ~1s, producing 100% synchronized, glitch-free read-along highlighting.

## D-001. UI Redesign Architecture: Vanilla HTML/CSS/JS, Dark-Only, Textarea Preserved
- **Choice**: UI redesign stays vanilla HTML/CSS/JS, dark-only, textarea editor kept, one amber accent (`#e0a458`), no build step (per `DESIGN.md`).
- **Reason**: Zero build step keeps single-click Windows startup (`start.bat`), preserves ~90 existing JS-bound DOM IDs across `static/app.js` and `static/topics.js`, and preserves 7 textarea selection/caret flows (quick pacing insertion, cheatsheet click-to-insert, highlight-to-preview, claim sentence highlighting, etc.).

## D-002. Retention structure is the only outline flow; facts may be researched
- **Choice**: The outline panel always calls `/api/scripts/generate-retention`. Empty facts are filled by Google Search grounding; ungrounded answers are refused.
- **Reason**: The user wants to pick a topic and click once. This differs from SPEC R3.7.2 (facts required); SPEC.md was not edited.

## D-003. Trusted web research for empty retention facts
- **Choice**: If an empty-facts topic does not match `data/topics.json`, search with `ddgs`, read trusted domains with `trafilatura`, and ask Gemini to extract facts only from supplied page text. Keep a fact only when its exact quote and numbers are present on the source page.
- **Reason**: Google Search grounding can hit free-tier quota limits and model-authored URLs can be dead. This keeps source links tied to pages actually fetched and verifies model output against their text.
