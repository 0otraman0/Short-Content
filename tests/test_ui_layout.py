import unittest
from pathlib import Path
import re

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
HTML_FILE = STATIC_DIR / "index.html"
CSS_FILE = STATIC_DIR / "style.css"


def _read_app_bundle() -> str:
    parts = [(STATIC_DIR / "app.js").read_text(encoding="utf-8")]
    js_dir = STATIC_DIR / "js"
    if js_dir.is_dir():
        for mod in sorted(js_dir.glob("*.js")):
            parts.append(mod.read_text(encoding="utf-8"))
    return "\n".join(parts)

class TestUILayout(unittest.TestCase):
    def test_top_actions_nowrap_and_compact_height(self):
        """Test that top-actions buttons do not wrap text vertically and have compact height."""
        css_text = CSS_FILE.read_text(encoding="utf-8")

        # Must ensure white-space: nowrap on top-actions buttons/selects
        has_nowrap = bool(re.search(r"\.top-actions\s+(?:button|select|\*)[^{]*\{[^}]*white-space\s*:\s*nowrap", css_text))
        self.assertTrue(has_nowrap, "CSS must enforce white-space: nowrap on .top-actions buttons to prevent text wrapping into vertical stacks.")

        # Must ensure height or max-height on top-actions buttons
        has_height = bool(re.search(r"\.top-actions\s+(?:button|select|\*)[^{]*\{[^}]*height\s*:\s*(?:3[0-8]px)", css_text))
        self.assertTrue(has_height, "CSS must enforce a compact height (30-38px) on .top-actions buttons to avoid vertical layout bloating.")

    def test_random_length_button_location(self):
        """Test that btn-random-length is in the editor toolbar with stats/target duration, not overcrowding top-actions."""
        html_text = HTML_FILE.read_text(encoding="utf-8")

        # Find top-actions section
        top_actions_match = re.search(r'<div class="top-actions">(.*?)</div>\s*</header>', html_text, re.DOTALL)
        self.assertIsNotNone(top_actions_match, "Could not find .top-actions container in HTML")
        top_actions_html = top_actions_match.group(1)

        self.assertNotIn('id="btn-random-length"', top_actions_html, 
                         "#btn-random-length should not be in .top-actions; it belongs in .editor-toolbar next to target duration display.")

        # Find editor-toolbar section
        toolbar_match = re.search(r'<div class="editor-toolbar">(.*?)</div>\s*<textarea', html_text, re.DOTALL)
        self.assertIsNotNone(toolbar_match, "Could not find .editor-toolbar container in HTML")
        toolbar_html = toolbar_match.group(1)

        self.assertIn('id="btn-random-length"', toolbar_html,
                      "#btn-random-length must be located in .editor-toolbar next to target duration.")

    def test_assistant_panel_grid_containment(self):
        """Test that app-layout and main-content allow flex/grid shrinking with min-width: 0 so right panel isn't pushed offscreen."""
        css_text = CSS_FILE.read_text(encoding="utf-8")

        # Must have minmax(0, 1fr) in grid-template-columns or min-width: 0 in .main-content
        has_minmax = "minmax(0, 1fr)" in css_text or "minmax(0,1fr)" in css_text
        has_main_content_min_width = bool(re.search(r"\.main-content\s*\{[^}]*min-width\s*:\s*0", css_text))

        self.assertTrue(has_minmax and has_main_content_min_width,
                        "CSS Grid item .main-content and .app-layout must use minmax(0, 1fr) and min-width: 0 to prevent pushing .assistant-panel off-screen on typical laptop displays.")

    def test_pre_export_audition_and_editor_controls(self):
        """Test R2.9 and R5.10 audition controls exist in index.html."""
        html_text = HTML_FILE.read_text(encoding="utf-8")

        # In-editor audition controls (R2.9)
        self.assertIn('id="btn-preview-paragraph"', html_text)
        self.assertIn('id="btn-preview-all"', html_text)
        self.assertIn('id="audio-preview-tag"', html_text)

        # Pre-export review controls (R5.10)
        self.assertIn('id="export-precheck-section"', html_text)
        self.assertIn('id="btn-modal-preview-audio"', html_text)
        self.assertIn('id="export-audition-player"', html_text)
        self.assertIn('id="btn-confirm-start-export"', html_text)

    def test_grouped_audio_menu_and_standalone_export_and_autopace(self):
        """Test P-UI-3 top bar: always-visible voice/preset/status chips, primary Preview & Export, secondary Audio Settings menu."""
        html_text = HTML_FILE.read_text(encoding="utf-8")

        self.assertIn('id="btn-audio-menu-toggle"', html_text)
        self.assertIn('id="audio-menu-dropdown"', html_text)

        top_actions_match = re.search(r'<div class="top-actions">(.*?)</div>\s*</header>', html_text, re.DOTALL)
        self.assertIsNotNone(top_actions_match)
        top_actions_html = top_actions_match.group(1)

        # Always-visible chips & primary buttons in top-actions
        for ctl_id in ["btn-select-voice", "preset-selector", "top-audio-status", "btn-preview-audio", "btn-export-project"]:
            self.assertIn(f'id="{ctl_id}"', top_actions_html)

        wrapper_match = re.search(r'<div class="audio-menu-dropdown-wrapper">(.*?)<!-- Primary Actions', html_text, re.DOTALL)
        self.assertIsNotNone(wrapper_match, "Could not find .audio-menu-dropdown-wrapper container in HTML")
        menu_html = wrapper_match.group(1)

        # Secondary items inside dropdown
        for sec_id in ["btn-auto-pace", "btn-audio-fx", "btn-paragraph-takes", "btn-export-history"]:
            self.assertIn(f'id="{sec_id}"', menu_html)

        # Primary Preview & Export remain standalone outside dropdown
        self.assertNotIn('id="btn-preview-audio"', menu_html)
        self.assertNotIn('id="btn-export-project"', menu_html)

    def test_audio_menu_overflow_and_visibility(self):
        """Test that .top-actions and .top-nav do not clip the audio menu dropdown with overflow auto/hidden."""
        css_text = CSS_FILE.read_text(encoding="utf-8")
        js_text = _read_app_bundle()

        # .top-actions must have overflow: visible
        top_actions_block = re.search(r'\.top-actions\s*\{([^}]*)\}', css_text)
        self.assertIsNotNone(top_actions_block, "Could not find .top-actions block in CSS")
        top_actions_css = top_actions_block.group(1)
        self.assertIn("overflow: visible", top_actions_css,
                      ".top-actions must have 'overflow: visible' so the audio menu dropdown is not clipped vertically.")
        self.assertNotIn("overflow-x: auto", top_actions_css,
                         ".top-actions cannot have 'overflow-x: auto' as it forces vertical clipping of popover dropdowns.")

        # .top-nav must have z-index to stay above the editor
        top_nav_block = re.search(r'\.top-nav\s*\{([^}]*)\}', css_text)
        self.assertIsNotNone(top_nav_block, "Could not find .top-nav block in CSS")
        top_nav_css = top_nav_block.group(1)
        self.assertIn("z-index", top_nav_css,
                      ".top-nav must have a z-index to ensure popover dropdowns float above the editor.")

        # In app.js, outside-click logic must use .contains()
        self.assertIn("!audioMenuToggle.contains(e.target)", js_text,
                      "app.js must use !audioMenuToggle.contains(e.target) to properly handle clicks on toggle children")

    def test_audition_bar_loading_disable_and_cancel(self):
        """Test that audition bar features loading indicator, disables buttons during generation, and supports cancellation."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        js_text = _read_app_bundle()

        # HTML must have cancel button in audio preview bar
        self.assertIn('id="btn-cancel-preview"', html_text,
                      "Audition bar must have a cancel button (#btn-cancel-preview)")

        # CSS must define disabled state for .btn-subtle:disabled and cancel button styles
        self.assertIn(".btn-subtle:disabled", css_text,
                      "CSS must define disabled state (.btn-subtle:disabled) to prevent repeat clicks")
        self.assertIn(".btn-cancel-preview", css_text,
                      "CSS must define styles for .btn-cancel-preview")

        # JS must disable buttons, indicate loading status, and support AbortController cancellation
        self.assertIn("btnPreviewParagraph.disabled = true", js_text,
                      "app.js must disable btnPreviewParagraph during audio generation")
        self.assertIn("btnPreviewAll.disabled = true", js_text,
                      "app.js must disable btnPreviewAll during audio generation")
        self.assertIn("AbortController", js_text,
                      "app.js must use AbortController to support cancelling the in-flight TTS generation")
        self.assertIn("cancelAudioPreview", js_text,
                      "app.js must implement cancelAudioPreview to cancel in-flight audio synthesis")

    def test_quick_pacing_toolbar_and_extended_cheatsheet(self):
        """Test that editor includes quick pacing toolbar with all 10 tags and extended cheatsheet."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        js_text = _read_app_bundle()

        # HTML must contain the quick pacing toolbar
        self.assertIn('id="pacing-quick-toolbar"', html_text,
                      "HTML must contain #pacing-quick-toolbar for quick markup insertion")

        # Must have buttons for all tags
        for tag in ["fast", "slow", "pause", "emphasis", "whisper", "deep", "shock", "urgent", "solemn", "loud"]:
            self.assertIn(f'data-pacing-tag="{tag}"', html_text,
                          f"Quick pacing toolbar must have a button with data-pacing-tag='{tag}'")

        # Cheatsheet must document extended tags
        for tag_doc in ["[deep]", "[shock]", "[urgent]", "[solemn]", "[loud]"]:
            self.assertIn(tag_doc, html_text, f"Cheatsheet must document {tag_doc}")

        # CSS must define styles for .pacing-toolbar
        self.assertIn(".pacing-toolbar", css_text)

        # JS must implement quick insertion handler
        self.assertIn("setupQuickPacingToolbar", js_text,
                      "app.js must implement setupQuickPacingToolbar for quick pacing tag insertion")

    def test_project_rename_functionality(self):
        """Test that project renaming is supported via top bar and sidebar button (R6.1)."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        js_text = _read_app_bundle()

        # Top bar project title input must have title/tooltip or edit button indicating it's editable
        self.assertIn('id="btn-edit-title"', html_text,
                      "Top bar must have a title edit button or icon (#btn-edit-title)")

        # JS must support sidebar rename button
        self.assertIn("btn-rename", js_text,
                      "Sidebar project items must have a rename button (.btn-rename)")
        self.assertIn("renameProject", js_text,
                      "app.js must implement renameProject function")

        # JS must handle blur or Enter key on title input for immediate save
        self.assertIn("keydown", js_text,
                      "app.js should handle keydown (Enter) on project title input to save")

    def test_p_ui_0_functional_bug_fixes(self):
        """Regression checks for P-UI-0 functional bug fixes across JS/CSS/HTML."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        app_js = _read_app_bundle()
        topics_js = (STATIC_DIR / "topics.js").read_text(encoding="utf-8")

        # 1. <=1024px must not force collapsed sidebar/assistant-panel back to display:flex
        media_1024 = css_text.split("@media (max-width: 1024px)")[1]
        self.assertNotIn(".app-layout.sidebar-collapsed .sidebar", media_1024)
        self.assertNotIn(".app-layout.panel-collapsed .assistant-panel", media_1024)

        # 2. Inline karaoke keeps #script-editor visible and supports pause/stale handling
        self.assertIn("buildKaraokeRanges", app_js)
        self.assertIn("karaokePausedRange", app_js)
        self.assertIn("shiftPausedMarkerOnEdit", app_js)
        self.assertNotIn("DOM.scriptEditor.classList.add('hidden')", app_js)

        # 3. topics.js updates stats and autosaves when applying a topic
        self.assertIn("updateStatsDisplay()", topics_js)
        self.assertIn("scheduleAutosave()", topics_js)

        # 4. calculateStats strips all pacing tags and cheatsheet documents [suspense]
        for tag in ["pause", "slow", "fast", "whisper", "deep", "shock", "urgent", "solemn", "loud", "suspense"]:
            self.assertIn(tag, app_js.split("function calculateStats")[1].split("function updateStatsDisplay")[0])
        self.assertIn("[suspense]", html_text)

        # 5. highlightSentenceInEditor computes lineHeight via getComputedStyle
        hl_fn = app_js.split("function highlightSentenceInEditor")[1].split("async function saveProjectClaims")[0]
        self.assertIn("getComputedStyle", hl_fn)
        self.assertNotIn("lineHeight = 20", hl_fn)

        # 6. History playback calls hideInEditorKaraoke() and updates #audio-preview-tag
        hist_fn = app_js.split("async function openExportHistoryModal")[1].split("function closeExportHistoryModal")[0]
        self.assertIn("hideInEditorKaraoke()", hist_fn)
        self.assertIn("audioPreviewTag", hist_fn)

        # 7. No conflicting #38bdf8 fallbacks remain
        for txt in (html_text, css_text, app_js):
            self.assertNotIn("var(--accent, #38bdf8)", txt)
            self.assertNotIn("var(--accent-light, #38bdf8)", txt)

        # 8. Error surfacing & retry button on failed export
        self.assertIn("showExportFailure", app_js)
        self.assertIn("btn-retry-export", app_js)

    def test_p_ui_1_design_foundation(self):
        """Regression checks for P-UI-1 design foundation (tokens, fonts, icons, hard bans)."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        app_js = _read_app_bundle()
        topics_js = (STATIC_DIR / "topics.js").read_text(encoding="utf-8")
        icons_svg = STATIC_DIR / "icons.svg"
        fonts_dir = STATIC_DIR / "fonts"

        # 1. DESIGN.md :root tokens and legacy aliases
        for token in [
            "--bg-base: #121211",
            "--bg-surface: #191918",
            "--bg-raised: #222221",
            "--border: #2e2e2c",
            "--border-strong: #3d3d3a",
            "--text: #ecebe7",
            "--text-muted: #a8a69f",
            "--text-faint: #77756e",
            "--accent: #e0a458",
            "--accent-hover: #ebb46c",
            "--accent-ink: #1a1409",
            "--success: #6fbf8b",
            "--danger: #e5766b",
            "--s1: 4px",
            "--s6: 32px",
            "--radius-control: 6px",
            "--radius-modal: 10px",
        ]:
            self.assertIn(token, css_text)

        # Dead CSS & unused legacy aliases removed (P-UI-4)
        for dead in [
            ".video-preview-wrapper",
            "#rendered-video-player",
            "--bg-surface-elevated",
            "--border-color",
            "--text-primary",
            "--text-secondary",
            "--primary:",
            "--primary-hover:",
            "--accent-light:",
            "--radius:",
            "--font-family:",
        ]:
            self.assertNotIn(dead, css_text)

        # 2. Self-hosted fonts with Vietnamese subset and Source Serif 4 on editor/karaoke
        self.assertTrue(fonts_dir.is_dir(), "static/fonts directory must exist")
        woff2_files = list(fonts_dir.glob("*.woff2"))
        self.assertGreaterEqual(len(woff2_files), 6, "Expected self-hosted woff2 font files")
        for prefix in ["ibm-plex-sans", "source-serif-4", "jetbrains-mono"]:
            self.assertTrue(
                any(f.name.startswith(prefix) and "vietnamese" in f.name for f in woff2_files),
                f"Missing Vietnamese woff2 subset for {prefix}",
            )
        self.assertIn("@font-face", css_text)
        self.assertIn("var(--font-serif)", css_text)

        # 3. Hard bans: no gradients, backdrop-filter, @keyframes pulse, or transform scale
        self.assertNotIn("linear-gradient", css_text)
        self.assertNotIn("backdrop-filter", css_text)
        self.assertNotIn("@keyframes", css_text)
        self.assertNotIn("scale(", css_text)

        # 4. SVG icon sprite & no inline style="" attributes in HTML or JS templates
        self.assertTrue(icons_svg.exists(), "static/icons.svg must exist")
        svg_text = icons_svg.read_text(encoding="utf-8")
        self.assertIn("<symbol", svg_text)
        for src in (html_text, app_js, topics_js):
            self.assertIn("/static/icons.svg#", src)
            self.assertNotRegex(src, r'\bstyle="[^"]*"')

        # 5. Icon-only buttons must have aria-label
        for btn_id in [
            "btn-toggle-sidebar",
            "btn-toggle-panel",
            "btn-edit-title",
            "btn-close-audio",
            "btn-close-voice-modal",
            "btn-close-topics-modal",
            "btn-close-export-modal",
            "btn-close-history-modal",
            "btn-close-suggestions-modal",
            "btn-close-rewrite-modal",
            "btn-close-outline-modal",
            "btn-close-auto-pace-modal",
            "btn-close-safe-rewrite",
            "btn-close-audio-fx-modal",
            "btn-close-takes-modal",
        ]:
            m = re.search(rf'<button[^>]*id="{btn_id}"[^>]*>', html_text)
            self.assertIsNotNone(m, f"Missing button #{btn_id}")
            self.assertIn("aria-label=", m.group(0), f"Button #{btn_id} missing aria-label")

    def test_p_ui_2_modals_toasts_dialogs(self):
        """Regression checks for P-UI-2 native <dialog> modals, toasts, confirm/prompt, banner, and list states."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        app_js = _read_app_bundle()
        topics_js = (STATIC_DIR / "topics.js").read_text(encoding="utf-8")

        # 1. All 11 modals + shared #app-dialog use native <dialog class="app-dialog ...">
        for modal_id in [
            "voice-modal",
            "topics-modal",
            "export-modal",
            "export-history-modal",
            "suggestions-modal",
            "rewrite-modal",
            "outline-modal",
            "auto-pace-modal",
            "safe-rewrite-modal",
            "audio-fx-modal",
            "paragraph-takes-modal",
            "app-dialog",
        ]:
            self.assertRegex(html_text, rf'<dialog[^>]*id="{modal_id}"[^>]*class="app-dialog\b')

        # 2. No window.alert / window.confirm / window.prompt calls left in app.js or topics.js
        for js in (app_js, topics_js):
            self.assertNotRegex(js, r'\b(?:alert|confirm|prompt)\(')

        # 3. Toast, confirmDialog, promptDialog, and persistent dismissible system banner exist
        self.assertIn('id="toast-container"', html_text)
        self.assertIn('id="system-banner"', html_text)
        self.assertIn('id="btn-dismiss-banner"', html_text)
        self.assertIn("function showToast(", app_js)
        self.assertIn("function confirmDialog(", app_js)
        self.assertIn("function promptDialog(", app_js)
        self.assertIn("await confirmDialog(", app_js)
        self.assertIn("await promptDialog(", app_js)
        self.assertIn("dialog.app-dialog::backdrop", css_text)

        # 4. List states (loading, empty, error with retry) exist across lists
        self.assertIn("list-loading", app_js)
        self.assertIn("list-error", app_js)
        self.assertIn("btn-retry-list", app_js)
        self.assertIn("list-loading", topics_js)
        self.assertIn("list-error", topics_js)
        self.assertIn("btn-retry-list", topics_js)

    def test_p_ui_3_main_workspace_layout(self):
        """Regression checks for P-UI-3 workspace layout, sticky footer, docked audio bar, popover, and mode persistence."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        app_js = _read_app_bundle()

        # 1. Sticky editor footer with word-count & est-duration
        self.assertIn('class="editor-footer"', html_text)
        footer_match = re.search(r'<div class="editor-footer">(.*?)</div>', html_text, re.DOTALL)
        self.assertIsNotNone(footer_match)
        self.assertIn('id="word-count"', footer_match.group(1))
        self.assertIn('id="est-duration"', footer_match.group(1))
        self.assertIn("72ch", css_text)

        # 2. Shared studio-audio-player class & docked audio-preview-bar
        self.assertIn('id="audio-player" class="studio-audio-player"', html_text)
        self.assertIn('id="export-audition-player" class="studio-audio-player', html_text)
        self.assertIn(".studio-audio-player", css_text)

        # 3. Factcheck mode toggle switches claims-list & persists per project
        self.assertIn("function setFactcheckMode(", app_js)
        self.assertIn("fc_mode_", app_js)

        # 4. Sidebar status shows visible voice/model metadata
        self.assertIn("status-meta", app_js)
        self.assertIn("status-meta", css_text)

    def test_t18_3_grounded_notice_and_source_metadata_rendering(self):
        """T18.3: Fact-check UI exposes grounding warnings and source title/domain."""
        app_js = _read_app_bundle()

        self.assertIn("grounding_sources", app_js)
        self.assertIn("renderSourceLink", app_js)
        self.assertIn("source.title", app_js)
        self.assertIn("source.page_title", app_js)
        self.assertIn("source.domain", app_js)
        self.assertIn("new URL(url).hostname", app_js)
        self.assertIn("noticeText", app_js)
        self.assertIn("source.quotes", app_js)
        self.assertIn("claimUrlsAt", app_js)
        self.assertIn("Chưa có nguồn", app_js)
        self.assertNotIn("${s.url}", app_js)

    def test_p_ui_5_inline_karaoke_and_full_preview_default(self):
        """Regression checks for P-UI-5 inline mirror karaoke backdrop, pause marker, and full-script preview priority."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        app_js = _read_app_bundle()

        self.assertIn('class="editor-stage"', html_text)
        self.assertIn('class="script-karaoke-backdrop hidden"', html_text)
        self.assertNotIn('id="btn-exit-karaoke"', html_text)
        self.assertIn(".karaoke-word.paused", css_text)
        self.assertIn("Bản cũ (đã sửa chữ)", app_js)
        self.assertIn("state.karaokePausedRange = { start: lastRange.start, end: lastRange.end }", app_js)
        self.assertIn("DOM.audioPlayer.addEventListener('ended'", app_js)

    def test_t27_4_retention_mode_ui_and_style_bank_tab(self):
        html_text = HTML_FILE.read_text(encoding="utf-8")
        app_js = _read_app_bundle()
        topics_js = (STATIC_DIR / "topics.js").read_text(encoding="utf-8")

        self.assertIn('id="topics-tab-btn-style"', html_text)
        self.assertIn('id="topics-panel-style"', html_text)
        self.assertIn('id="style-reference-form"', html_text)
        self.assertNotIn('id="retention-mode"', html_text)
        self.assertIn('id="retention-duration"', html_text)
        self.assertIn('id="retention-facts"', html_text)
        self.assertIn('id="retention-hooks-list"', html_text)
        self.assertIn("generate-retention", app_js)
        self.assertIn("loadStyleReferences", topics_js)
        self.assertIn("renderRetentionResult", app_js)
        self.assertIn("core.js?v=2", app_js)
        self.assertIn("gemini_assistant.js?v=4", app_js)
        # Default auto preview prioritizes full script unless selection exists
        preview_fn = app_js.split("async function handleAudioPreview")[1].split("if (!targetText)")[0]
        self.assertIn('scopeTag = "Toàn bài"', preview_fn)

    def test_t24_2_topic_finder_funnel(self):
        """Regression checks for T24.2 topic finder funnel and persistent search state UI."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        topics_js = (STATIC_DIR / "topics.js").read_text(encoding="utf-8")

        for el_id in ["topic-niche-input", "topic-angle-select", "topic-quick-chips", "topic-recent-chips"]:
            self.assertIn(f'id="{el_id}"', html_text)
        self.assertIn("/api/topics/search-state", topics_js)
        self.assertIn("Tương tự ý này", topics_js)
        self.assertIn("seed_hook", topics_js)

    def test_t24_3_topics_modal_two_tabs_and_single_scroll(self):
        """Regression checks for T24.3 2-tab topics modal and removal of nested .ai-topics-list scrollbar."""
        html_text = HTML_FILE.read_text(encoding="utf-8")
        css_text = CSS_FILE.read_text(encoding="utf-8")
        topics_js = (STATIC_DIR / "topics.js").read_text(encoding="utf-8")

        for el_id in [
            "topics-tab-btn-ai",
            "topics-tab-btn-bank",
            "topics-panel-ai",
            "topics-panel-bank",
            "topics-ai-count",
            "topics-bank-count",
        ]:
            self.assertIn(f'id="{el_id}"', html_text)

        panel_ai = html_text.split('id="topics-panel-ai"')[1].split('id="topics-panel-bank"')[0]
        panel_bank = html_text.split('id="topics-panel-bank"')[1].split('id="btn-cancel-topics"')[0]
        self.assertIn('id="ai-topic-slot"', panel_ai)
        self.assertNotIn('id="topics-modal-list"', panel_ai)
        self.assertIn('id="topics-modal-list"', panel_bank)
        self.assertNotIn('id="ai-topic-slot"', panel_bank)

        ai_list_css = re.search(r"\.ai-topics-list\s*\{([^}]*)\}", css_text)
        self.assertIsNotNone(ai_list_css)
        self.assertNotIn("max-height:", ai_list_css.group(1))
        self.assertNotIn("overflow-y:", ai_list_css.group(1))

        self.assertIn("function switchTopicsTab(", topics_js)
        self.assertIn('switchTopicsTab("ai")', topics_js)

if __name__ == "__main__":
    unittest.main()
