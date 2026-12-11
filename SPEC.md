# SPEC.md - Source of truth. Do NOT edit unless the user explicitly asks.

## 1. Goal
Build a LOCAL web tool (runs on the user's Windows PC, opens in the browser) that assists in producing YouTube Shorts narration: an English narrator reading a script over mind-blowing facts with custom pacing markup, fact-checking claims with sources, and exporting the narration audio (`narration.mp3` or `.wav`), standard subtitles (`subtitles.srt`, natural phrases of about 5-8 words per line), and verified sources (`sources.txt`), all organized inside the project folder.

Channel concept: "proven mind-blowing facts" told as short stories (example: "Greenland sharks live longer than most trees"). Audience: English-speaking viewers abroad. Video length: random between 60 and 180 seconds.

The user is a beginner who builds by "vibe coding". UI labels are in Vietnamese. Script, voice and captions are in English. The tool does NOT render video; the user imports the exported audio and .srt into their own editing workflow.

## 2. Constraints
- C1. Windows 10/11, 16 GB RAM.
- C2. Everything FREE. No paid APIs. The only external API allowed is Google Gemini (free tier, the user's own key from Google AI Studio).
- C3. Must work on Windows: use pathlib, no bash-only commands. Provide `start.bat` that creates the venv, installs requirements and launches the app. Explain how to install FFmpeg on Windows (winget) and check it.
- C4. No secrets in code. API key is read from `.env` (provide `.env.example`).

## 3. Tech stack (keep it simple, do not over-engineer)
- Backend: Python 3.11+, FastAPI.
- Frontend: one simple HTML page with vanilla JS (no build step, no React). Clean modern dark theme.
- Audio processing: FFmpeg for concatenating segmented TTS audio and EBU R128 loudness normalization (`loudnorm`).
- TTS: Multi-provider architecture with `edge-tts` (Microsoft online) and `kokoro` (Kokoro ONNX offline AI). Use ONE fixed male English voice, locked in `config.yaml`, never changed per video. The user can select and lock either an Edge-TTS voice or a Kokoro TTS voice in the UI, and Kokoro also acts as offline fallback if Edge-TTS fails.
- Subtitles: `faster-whisper` for word-level timestamps from the final narration audio, exported as clean standard `.srt` format (full phrases of about 5-8 words per line).
- Gemini: official `google-genai` Python SDK. Model name lives in `config.yaml` (never hardcoded; the user fills in a currently available free model).
- Storage: each project is a folder `projects/<id>/` with `project.json` (script, claims, settings), audio, subtitles (`subtitles.srt`), sources (`sources.txt`). No database.
- Modules: tts.py, pacing.py, captions.py, gemini_client.py, factcheck.py, main.py. Short comments in simple English, type hints.

## 4. Requirements

### R1. Script editor (main page)
- R1.1 Big text area for the script.
- R1.2 Live counter: word count and ESTIMATED duration (about 150 words per minute at the current pace settings).
- R1.3 "Random target length" button: picks a random duration between 60 and 180 seconds and shows the matching word-count range.
- R1.4 Collapsible cheat sheet explaining the pacing markup.
- R1.5 Autosave the script every few seconds.
- R1.6 Highlight Karaoke trực tiếp trên nền khung soạn thảo & Đánh dấu vị trí dừng: Khi người dùng bấm đọc thử ("Đọc thử", "Đoạn này" hoặc "Toàn bài"), hệ thống KHÔNG ẩn `#script-editor` và KHÔNG chuyển sang khung/trang đọc riêng; thay vào đó tô sáng từ đang đọc (`.karaoke-word.active` với nền `--accent` 20% + gạch chân) trực tiếp trên nền văn bản đang soạn thảo trong `#script-editor`, đồng bộ cuộn theo `#script-editor` và tự cuộn tới từ đang đọc. Mốc thời gian từng từ được trích xuất từ Faster-Whisper (với fallback tính toán). Khi người dùng tạm dừng (`pause`) hoặc gõ sửa/thêm từ trong lúc đang đọc (tự tạm dừng audio), từ tại vị trí vừa dừng được giữ màu đánh dấu (`.karaoke-word.paused`) và thanh nghe thử báo trạng thái bản cũ đã sửa chữ cho tới khi bấm tạo lại hoặc đóng trình phát. Quy trình xuất bản tệp (Export pipeline R5) hoàn toàn không bị ảnh hưởng.

### R2. Pacing markup (how narration becomes engaging)
- R2.1 `[pause 0.5]` = silence of that many seconds (any number).
- R2.2 `[slow]...[/slow]` = slower reading (rate about -15%).
- R2.3 `[fast]...[/fast]` = faster reading (rate about +12%).
- R2.4 `*word or phrase*` = emphasis (slightly louder, slightly higher pitch, tiny pause before it).
- R2.5 `[whisper]...[/whisper]` = lower pitch, lower volume, a bit slower, for mysterious moments.
- R2.6 Implementation: synthesize at sentence or paragraph level by default (not tiny fragments); only split where the markup requires a different rate/pitch or an explicit pause. Insert real silence for pause tags, concatenate and apply audio post-processing chain.
- R2.7 Global presets in the UI: "Mystery" (default: slower baseline, longer pauses after sentences, longer pause before a reveal), "Hype", "Calm". A preset only changes baseline values and default pause lengths.
- R2.8 Button "Tự thêm nhịp (auto-pace)": Gemini inserts the markup into the plain script (fast hook at the start, slow buildup, pause before the key fact, strong ending). Show a before/after preview; the user accepts or rejects.
- R2.9 Button "Đọc thử / Nghe thử" (Audio Audition) & Lưu theo dự án: Tổng hợp và phát thử kịch bản với đầy đủ nhịp điệu và nhấn nhá markup, hỗ trợ thanh nghe thử có timeline trực quan. Khi gắn với một dự án, bản đọc thử mới nhất (`preview_latest.mp3` + `last_preview` gồm `duration`, `scope`, `words`, `text_snapshot`, `created_at`) được lưu bền vững trong thư mục `projects/<id>/` và `project.json`; khi chuyển dự án, chuyển tab hoặc khởi động lại server và mở lại dự án đó, thanh nghe thử tự khôi phục bản đọc thử đã lưu để người dùng nghe lại ngay (không tự autoplay).
- R2.10 The markup parser must have simple automated tests.
- R2.11 Paragraph multi-take regeneration: button "Tạo lại" on paragraphs, generating and keeping up to 4 takes to preview and pick from.
- R2.12 Audio post-processing chain with on/off toggles: light compression, EQ for a male voice, de-esser, very light reverb, loudness normalization.
- R2.13 Multi-provider Voice Selection: Modal chọn giọng đọc nam hiển thị cả giọng Microsoft Edge-TTS và giọng Kokoro TTS (11 giọng nam US/UK). Người dùng có thể nghe thử và chọn khóa bất kỳ giọng nào; hệ thống tự động lưu voice và đặt `provider: edge-tts` hoặc `provider: kokoro` trong `config.yaml`, tự động nạp/tải model Kokoro nếu chưa có.
- R2.14 Chuẩn hóa phát âm Pacing Markup: Toàn bộ các ký hiệu nhịp điệu (*, [pause], [slow], v.v.) chỉ dùng để điều khiển nhịp và sắc thái giọng đọc, tuyệt đối không được đọc thành tiếng (không đọc "asterisk", "star"). Các dấu gạch ngang phân tách ngữ cảnh (—, –, --) phải được chuyển thành ngắt nghỉ tự nhiên, không để engine TTS đọc thành từ ngữ ("dash", "hyphen").

### R3. Gemini writing assistant (side panel)
Each button has a free-text "ghi chú cho AI" box.
- R3.1 "Gợi ý đoạn tiếp theo": from the script so far, suggest 3 alternative next paragraphs; click one to append it.
- R3.2 "Viết lại bài đang dở": rewrite and polish the unfinished draft, keeping the user's facts and voice, optimized for spoken narration (short sentences, strong hook in the first 2 sentences, curiosity gaps, satisfying ending). Show before/after; the user accepts.
- R3.3 "Dựng khung từ đầu": the user enters a topic or a single fact; Gemini returns an outline (hook, 3-5 beats, reveal, outro) and optionally a full first draft for a chosen target length.
- R3.4 Rules for ALL Gemini writing calls: write in English; NEVER invent statistics, dates, names or sources; if a number is not certain, write the sentence without it and flag it with `[VERIFY]`; no clickbait lies. Speakability rules: alternate short and long sentences, use commas/dashes/ellipses for natural rhythm, put the key fact or number at the end of the sentence, write numbers as words when ambiguous.
- R3.5 Topic Finder (Phễu lọc chủ đề & Lưu bền vững): Trong modal Chọn chủ đề, người dùng có thể lọc gợi ý AI theo từ khóa/lĩnh vực tự nhập (kèm chip gợi ý nhanh, không gắn cứng lĩnh vực) và góc độ khai thác (Phản trực giác, Cực đoan/Kỷ lục, Bí ẩn chưa giải, Cơ chế kỳ lạ) cho cả chế độ Sự thật và Giả thuyết, kèm nút "Tương tự ý này" trên mỗi thẻ gợi ý để đào sâu. Toàn bộ bộ lọc gần nhất, lịch sử từ khóa tìm gần đây, đợt gợi ý AI gần nhất và `recent_hooks` chống trùng được lưu an toàn bằng atomic write xuống `topic_search_state.json` trên server để tự khôi phục sau khi reload hoặc khởi động lại server.
- R3.6 Content Impact Score (Đánh giá impact): Nút "Đánh giá impact" trên thanh công cụ trình soạn thảo gửi nội dung kịch bản hiện tại (bao gồm các thẻ pacing) tới `POST /api/scripts/impact` để Gemini chấm điểm khả năng giữ chân người xem Shorts theo 5 tiêu chí (Hook, Clarity, Curiosity gap, Emotional impact, Pacing & structure, thang 0–10) và tính `overall` (trung bình 5 tiêu chí, làm tròn 1 chữ số thập phân), mức độ dễ đọc (`readability_grade` theo Flesch-Kincaid), tối đa 3 điểm mạnh (`strengths`), tối đa 3 rủi ro (`risks` trích đúng dòng trong kịch bản) và tối đa 3 gợi ý sửa cụ thể (`fixes` gắn với đúng dòng đó), kèm nhãn kết luận (`verdict`: >= 8.0 "Strong — ready to record"; 6.0–7.9 "Good — fix the top risks first"; < 6.0 "Needs rework — fix hook or structure first"). Chỉ đánh giá (read-only), tuyệt đối không tự sửa nội dung trong trình soạn thảo; nếu Gemini trả JSON không hợp lệ hoặc lỗi gọi API thì trả cờ lỗi và không trả điểm giả.
- R3.7 Retention mode (Style Bank + retention-structured generation):
  - R3.7.1 Style Bank (Phase 1): store reference scripts in `data/style_bank.json`, creating the file if missing, with `id`, `channel`, `video_title`, `url`, `transcript`, `active`, and `analysis` (`hook_type`, `hook_text`, `rehook_points` with exact `text` and code-computed `position_pct`, `open_loops`, `pacing_notes`, `ending_type`). The user adds references manually without YouTube scraping. On add, call the existing Gemini service exactly once to extract structure-only analysis; `hook_text` and every re-hook `text` must be an exact quote from the transcript. Compute `position_pct` from the quote's word position in the transcript, never ask Gemini to estimate timestamps. List, add, delete, and toggle active endpoints follow the existing router/service architecture. Reject empty or invalid transcripts. Gemini failures or invalid JSON return an error and save nothing. Transcripts remain verbatim and are never copied into future generated scripts.
  - R3.7.2 Retention generation (Phase 2): `POST /api/scripts/generate-retention` accepts `topic`, required `facts` (verified strings typed by the user), `duration_seconds` (15-180, default 60), `active_reference_ids`, and `language` (`en`). The response contains `script`, `hooks` (`type`, `at`, `text`), `word_count`, `estimated_seconds`, `verify_flags`, `warnings`, and validation status. The script uses only supplied facts, writes simple English, uses digits for numbers, and never invents numbers, names, dates, quotes, or studies. The first sentence is the hook within approximately 3 seconds; for D >= 30, payoff begins at 0.8 x D and the re-hook count is `ceil(0.8 x D / 20) - 1`, with re-hooks placed at `k x payoff / (N + 1)` within 4 seconds. D < 30 has no re-hook; the final approximately 5 seconds ends with a question.
  - R3.7.3 Retention safety and style references: uncertain claims use `[VERIFY]`; code adds a verify flag for every marker and every number absent from supplied facts. The UI must remind the user to check the draft. Gemini receives only active references' structure analysis with quote text removed. A warning is added when the script shares 8 or more consecutive words with a stored transcript. Too few facts for the duration produce a warning instead of invented content.
  - R3.7.4 Retention validation: code validates without Gemini that the script is 15-180 seconds, word count and estimated duration are within ±10%, hook/re-hook sentences exist and meet placement rules, the ending is a question, and pacing tags are valid. The existing parser supports `[fast]`, `[slow]`, `[whisper]`, `[deep]`, `[shock]`, `[urgent]`, `[solemn]`, `[loud]`, `[suspense]`, `[pause N]`, and emphasis `*text*`; Retention mode uses this existing set. `[VERIFY]` is allowed as a warning marker, not a pacing tag.
  - R3.7.5 Failure behavior: if Gemini fails or returns bad JSON, return an error and no script. If pure validation fails, retry once with the problem list; if the retry still fails, return the draft with clear warnings and validation problems. Never hide a validation failure.

### R4. Fact check panel (exactly two labels)
Button "Kiểm chứng":
- R4.1 Gemini splits the script into atomic factual claims (one checkable fact each, with the exact source sentence).
- R4.2 For each claim, verify using Gemini with Google Search grounding (`types.Tool(google_search=types.GoogleSearch())`) and extract source URLs from `grounding_metadata` rather than LLM memory. If Google Search grounding is unavailable or fails, set `grounded=False`, warn the user clearly, and do NOT label any claim "ĐÃ CHỨNG MINH".
- R4.3 Label "ĐÃ CHỨNG MINH" (Proven): supported by at least one credible source URL returned by a real search (peer-reviewed paper, university, government or scientific institution, major reference). Must include the real-search source URL(s) and a one-line evidence summary.
- R4.4 Label "CHƯA RÕ" (Unclear): everything else (disputed, only popular-media claims, wide-uncertainty estimates, 0 real-search sources, or ungrounded fallback). Say briefly why.
- R4.5 Show a list with colored badges (green / yellow). Clicking a claim highlights its sentence in the script.
- R4.6 Next to each "CHƯA RÕ" claim, button "Sửa câu này cho an toàn": Gemini rewrites the sentence to be accurate (e.g., "estimated to be", "according to one study").
- R4.7 Never auto-decide for the user: show a warning that labels are AI suggestions and the source links must be opened and checked. The user can manually override any label and add their own source URL.
- R4.8 Before exporting project, if any claim is "CHƯA RÕ", show a confirmation dialog; the user may still proceed.
- R4.9 Save claims and sources in project.json and export `sources.txt` (ready to paste into the YouTube description) next to the audio and subtitle files.

### R5. Export pipeline (Audio, SRT, Sources)
Button "Xuất Audio & Phụ đề" (Export Project):
- R5.1 Generate narration audio (with pacing markup) and measure real duration.
- R5.2 If duration is outside 60-180 s, warn (do not block).
- R5.3 Transcribe narration with faster-whisper and export clean `.srt` subtitle file with full phrases of about 5-8 words per line.
- R5.4 Export `sources.txt` containing verified citations and descriptions ready for YouTube.
- R5.5 Show progress modal with step names (TTS synthesis -> Whisper SRT -> Packaging).
- R5.6 Provide direct download links for `narration.mp3`, `subtitles.srt`, and `sources.txt`, or open the project folder in Windows Explorer.
- R5.7 Clear, human error messages in Vietnamese (FFmpeg missing, no API key, no internet, Gemini rate limit with friendly retry).
- R5.8 Mỗi lần xuất (export job), dữ liệu thành phẩm (`narration.mp3`, `subtitles.srt`, `sources.txt` và `metadata.json`) được lưu trữ độc lập tại thư mục `projects/<id>/exports/<job_id>/`. Không ghi đè các lần xuất trước. Danh sách lịch sử xuất được ghi nhận trong `project.json`.
- R5.9 Giao diện cung cấp danh sách "Lịch sử xuất audio" cho dự án. Người dùng có thể nghe lại trực tiếp bất kỳ audio nào đã xuất trước đó, tải file của đúng job đó. Mỗi job hoàn toàn độc lập, tạo job mới không làm mất hoặc lẫn audio của job cũ.
- R5.10 Pre-export Audition: Trong hộp thoại chuẩn bị xuất, cung cấp tính năng "Đọc thử trước khi xuất" để người dùng nghe duyệt lại toàn bộ bài đọc cùng các hiệu ứng âm thanh và nhịp điệu thực tế trước khi kích hoạt quy trình Whisper SRT và đóng gói Job.

### R6. Projects
- R6.1 Sidebar listing past projects (title, date, status) with open / duplicate / delete.
- R6.2 Each project stored in its own folder (see Tech stack).

### R7. Setup and docs
- R7.1 README in Vietnamese: install Python, FFmpeg, get the Gemini API key, run `start.bat`, troubleshooting section.
- R7.2 `config.yaml` (voice, Gemini model name, defaults) and `.env.example`.
- R7.3 CHANGELOG.md updated after every task.

## 5. Revised Phases (Phases 0 to 6)
- Phase 0: skeleton, start.bat, config.yaml, .env.example, README. (Done)
- Phase 1: script editor, word/duration estimate, projects save/load. (Done)
- Phase 2: TTS with pacing markup, "Nghe thử", voice selection and locking. (Done)
- Phase 3: SRT subtitle generation (5-8 words/line) and project export pipeline (Audio + SRT + Sources).
- Phase 4: Gemini writing assistant and auto-pace. (R3, R2.8)
- Phase 5: fact check panel, sources.txt, confirmation before export. (R4)
- Phase 6: polish, error messages, offline Kokoro fallback, README troubleshooting. (R7, R5.7)

## 6. Definition of done
Every R item works as described, the user can go from a topic to an exported package (`narration.mp3`, `subtitles.srt`, `sources.txt`) using only the web page, and nothing requires a paid service.
