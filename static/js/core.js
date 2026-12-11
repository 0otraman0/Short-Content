/**
 * core.js - Shared application state, DOM registry, and UI dialog/toast/HTML helpers.
 */

export const state = {
    currentProject: null,
    autosaveTimer: null,
    isSaving: false,
    factcheckMode: 'fact',
    currentPreviewWords: [],
    karaokeRanges: [],
    karaokeActiveIndex: -1,
    karaokePausedRange: null,
    karaokeSnapshot: '',
    karaokeStale: false
};

export function iconSvg(name, extraClass = '') {
    const cls = extraClass ? `icon ${extraClass}` : 'icon';
    return `<svg class="${cls}" aria-hidden="true"><use href="/static/icons.svg#${name}"></use></svg>`;
}

const modalReturnFocus = new WeakMap();

export function openModal(dialogEl) {
    if (!dialogEl) return;
    modalReturnFocus.set(dialogEl, document.activeElement);
    if (typeof dialogEl.showModal === 'function') {
        if (!dialogEl.open) dialogEl.showModal();
    } else {
        dialogEl.setAttribute('open', '');
    }
}

export function closeModal(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.close === 'function') {
        if (dialogEl.open) dialogEl.close();
    } else {
        dialogEl.removeAttribute('open');
    }
}

export function setupDialogBehaviors() {
    document.querySelectorAll('dialog.app-dialog').forEach((dialogEl) => {
        dialogEl.addEventListener('click', (e) => {
            if (e.target === dialogEl) {
                closeModal(dialogEl);
            }
        });
        dialogEl.addEventListener('close', () => {
            const prev = modalReturnFocus.get(dialogEl);
            if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
                prev.focus();
            }
        });
    });
}

export function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

export function showToast(message, type = 'info', durationMs = 4500) {
    const container = DOM.toastContainer || document.getElementById('toast-container');
    if (!container) return;

    const iconMap = {
        success: 'check',
        warning: 'alert-triangle',
        error: 'alert-triangle',
        info: 'lightbulb'
    };
    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.innerHTML = `
        <span class="toast-icon">${iconSvg(iconMap[type] || 'lightbulb', 'icon-sm')}</span>
        <span class="toast-message">${escapeHtml(String(message || ''))}</span>
        <button type="button" class="btn-icon toast-close" aria-label="Đóng thông báo">${iconSvg('x', 'icon-sm')}</button>
    `;

    const dismiss = () => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
    };
    toast.querySelector('.toast-close').addEventListener('click', dismiss);
    container.appendChild(toast);

    if (durationMs > 0) {
        setTimeout(dismiss, durationMs);
    }
}

export function confirmDialog(message, options = {}) {
    return new Promise((resolve) => {
        const dlg = DOM.appDialog;
        if (!dlg) {
            resolve(false);
            return;
        }
        DOM.appDialogTitle.textContent = options.title || 'Xác nhận';
        DOM.appDialogMessage.textContent = message || '';
        DOM.appDialogInputWrap.classList.add('hidden');
        DOM.appDialogConfirm.textContent = options.confirmText || 'Xác nhận';
        DOM.appDialogCancel.textContent = options.cancelText || 'Hủy';

        let settled = false;
        const finish = (val) => {
            if (settled) return;
            settled = true;
            cleanup();
            closeModal(dlg);
            resolve(val);
        };
        const onConfirm = () => finish(true);
        const onCancel = () => finish(false);
        const onClose = () => finish(false);

        function cleanup() {
            DOM.appDialogConfirm.removeEventListener('click', onConfirm);
            DOM.appDialogCancel.removeEventListener('click', onCancel);
            DOM.appDialogClose.removeEventListener('click', onCancel);
            dlg.removeEventListener('close', onClose);
        }

        DOM.appDialogConfirm.addEventListener('click', onConfirm);
        DOM.appDialogCancel.addEventListener('click', onCancel);
        DOM.appDialogClose.addEventListener('click', onCancel);
        dlg.addEventListener('close', onClose);

        openModal(dlg);
        DOM.appDialogConfirm.focus();
    });
}

export function promptDialog(message, defaultValue = '', options = {}) {
    return new Promise((resolve) => {
        const dlg = DOM.appDialog;
        if (!dlg) {
            resolve(null);
            return;
        }
        DOM.appDialogTitle.textContent = options.title || 'Nhập thông tin';
        DOM.appDialogMessage.textContent = message || '';
        DOM.appDialogInputWrap.classList.remove('hidden');
        DOM.appDialogInput.value = defaultValue || '';
        DOM.appDialogInput.placeholder = options.placeholder || '';
        DOM.appDialogConfirm.textContent = options.confirmText || 'Lưu';
        DOM.appDialogCancel.textContent = options.cancelText || 'Hủy';

        let settled = false;
        const finish = (val) => {
            if (settled) return;
            settled = true;
            cleanup();
            closeModal(dlg);
            resolve(val);
        };
        const onConfirm = () => finish(DOM.appDialogInput.value);
        const onCancel = () => finish(null);
        const onClose = () => finish(null);
        const onKeyDown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                onConfirm();
            }
        };

        function cleanup() {
            DOM.appDialogConfirm.removeEventListener('click', onConfirm);
            DOM.appDialogCancel.removeEventListener('click', onCancel);
            DOM.appDialogClose.removeEventListener('click', onCancel);
            DOM.appDialogInput.removeEventListener('keydown', onKeyDown);
            dlg.removeEventListener('close', onClose);
        }

        DOM.appDialogConfirm.addEventListener('click', onConfirm);
        DOM.appDialogCancel.addEventListener('click', onCancel);
        DOM.appDialogClose.addEventListener('click', onCancel);
        DOM.appDialogInput.addEventListener('keydown', onKeyDown);
        dlg.addEventListener('close', onClose);

        openModal(dlg);
        DOM.appDialogInput.focus();
        DOM.appDialogInput.select();
    });
}

export function insertTextAtCursor(input, textToInsert) {
    if (!input) return;
    const start = input.selectionStart || input.value.length;
    const end = input.selectionEnd || input.value.length;
    const val = input.value;
    input.value = val.substring(0, start) + textToInsert + val.substring(end);
    input.selectionStart = input.selectionEnd = start + textToInsert.length;
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

export const DOM = {
    // Project & Sidebar
    btnNewProject: document.getElementById('btn-new-project'),
    projectsList: document.getElementById('projects-list'),
    projectTitleInput: document.getElementById('project-title-input'),
    btnEditTitle: document.getElementById('btn-edit-title'),
    saveStatus: document.getElementById('save-status'),
    systemStatus: document.getElementById('system-status'),
    systemBanner: document.getElementById('system-banner'),
    systemBannerText: document.getElementById('system-banner-text'),
    btnDismissBanner: document.getElementById('btn-dismiss-banner'),
    appDialog: document.getElementById('app-dialog'),
    appDialogTitle: document.getElementById('app-dialog-title'),
    appDialogMessage: document.getElementById('app-dialog-message'),
    appDialogInputWrap: document.getElementById('app-dialog-input-wrap'),
    appDialogInput: document.getElementById('app-dialog-input'),
    appDialogClose: document.getElementById('app-dialog-close'),
    appDialogCancel: document.getElementById('app-dialog-cancel'),
    appDialogConfirm: document.getElementById('app-dialog-confirm'),
    toastContainer: document.getElementById('toast-container'),

    // Editor & Toolbar
    scriptEditor: document.getElementById('script-editor'),
    wordCount: document.getElementById('word-count'),
    estDuration: document.getElementById('est-duration'),
    targetDurationDisplay: document.getElementById('target-duration-display'),
    btnRandomLength: document.getElementById('btn-random-length'),
    cheatsheetContent: document.querySelector('.cheatsheet-content'),
    presetSelector: document.getElementById('preset-selector'),
    btnSelectVoice: document.getElementById('btn-select-voice'),
    topVoiceName: document.getElementById('top-voice-name'),
    topAudioStatus: document.getElementById('top-audio-status'),
    btnPreviewAudio: document.getElementById('btn-preview-audio'),

    // Audio Preview & In-Editor Karaoke (R1.6)
    audioPreviewBar: document.getElementById('audio-preview-bar'),
    audioPreviewLabel: document.getElementById('audio-preview-label'),
    audioPreviewTag: document.getElementById('audio-preview-tag'),
    audioPlayer: document.getElementById('audio-player'),
    scriptKaraokeOverlay: document.getElementById('script-karaoke-overlay'),
    karaokeWordsContainer: document.getElementById('karaoke-words-container'),
    btnPreviewParagraph: document.getElementById('btn-preview-paragraph'),
    btnPreviewAll: document.getElementById('btn-preview-all'),
    btnCancelPreview: document.getElementById('btn-cancel-preview'),
    btnCloseAudio: document.getElementById('btn-close-audio'),

    // Voice Modal
    voiceModal: document.getElementById('voice-modal'),
    voiceOptionsList: document.getElementById('voice-options-list'),
    btnCloseVoiceModal: document.getElementById('btn-close-voice-modal'),
    btnCancelVoice: document.getElementById('btn-cancel-voice'),
    btnSaveVoice: document.getElementById('btn-save-voice'),

    // Export Pipeline & Modal
    btnExportProject: document.getElementById('btn-export-project'),
    exportModal: document.getElementById('export-modal'),
    exportModalTitle: document.getElementById('export-modal-title'),
    btnCloseExportModal: document.getElementById('btn-close-export-modal'),
    btnCloseExport: document.getElementById('btn-close-export'),
    exportPrecheckSection: document.getElementById('export-precheck-section'),
    btnModalPreviewAudio: document.getElementById('btn-modal-preview-audio'),
    exportAuditionStatus: document.getElementById('export-audition-status'),
    exportAuditionDuration: document.getElementById('export-audition-duration'),
    exportAuditionPlayer: document.getElementById('export-audition-player'),
    exportPrecheckWarning: document.getElementById('export-precheck-warning'),
    btnCancelPreExport: document.getElementById('btn-cancel-pre-export'),
    btnConfirmStartExport: document.getElementById('btn-confirm-start-export'),
    exportProgressSection: document.getElementById('export-progress-section'),
    exportStepLabel: document.getElementById('export-step-label'),
    exportProgressBar: document.getElementById('export-progress-bar'),
    exportProgressPercent: document.getElementById('export-progress-percent'),
    exportDurationInfo: document.getElementById('export-duration-info'),
    exportWarningBox: document.getElementById('export-warning-box'),
    exportResultSection: document.getElementById('export-result-section'),
    btnDownloadNarration: document.getElementById('btn-download-narration'),
    btnDownloadSubtitles: document.getElementById('btn-download-subtitles'),
    btnDownloadSources: document.getElementById('btn-download-sources'),

    // Export History Modal (R5.8, R5.9)
    btnExportHistory: document.getElementById('btn-export-history'),
    exportHistoryModal: document.getElementById('export-history-modal'),
    exportHistoryList: document.getElementById('export-history-list'),
    btnCloseHistoryModal: document.getElementById('btn-close-history-modal'),
    btnCloseHistory: document.getElementById('btn-close-history'),
    btnViewHistoryFromModal: document.getElementById('btn-view-history-from-modal'),

    // Audio FX Modal (R2.12)
    btnAudioFx: document.getElementById('btn-audio-fx'),
    audioFxModal: document.getElementById('audio-fx-modal'),
    btnCloseAudioFxModal: document.getElementById('btn-close-audio-fx-modal'),
    btnCloseAudioFx: document.getElementById('btn-close-audio-fx'),
    btnSaveAudioFx: document.getElementById('btn-save-audio-fx'),
    fxSaveStatus: document.getElementById('fx-save-status'),
    fxCompression: document.getElementById('fx-compression'),
    fxMaleEq: document.getElementById('fx-male-eq'),
    fxDeesser: document.getElementById('fx-deesser'),
    fxReverb: document.getElementById('fx-reverb'),
    fxLoudnorm: document.getElementById('fx-loudnorm'),

    // Paragraph Takes Modal (R2.11)
    btnParagraphTakes: document.getElementById('btn-paragraph-takes'),
    paragraphTakesModal: document.getElementById('paragraph-takes-modal'),
    btnCloseTakesModal: document.getElementById('btn-close-takes-modal'),
    btnCloseTakes: document.getElementById('btn-close-takes'),
    takesParagraphSelect: document.getElementById('takes-paragraph-select'),
    btnGenerateNewTake: document.getElementById('btn-generate-new-take'),
    takesParaPreview: document.getElementById('takes-para-preview'),
    takesLoading: document.getElementById('takes-loading'),
    paragraphTakesList: document.getElementById('paragraph-takes-list'),

    // Gemini Writing Assistant
    aiNotes: document.getElementById('ai-notes'),
    btnSuggestNext: document.getElementById('btn-suggest-next'),
    btnRewriteScript: document.getElementById('btn-rewrite-script'),
    btnOutlineDraft: document.getElementById('btn-outline-draft'),

    // Suggestions Modal
    suggestionsModal: document.getElementById('suggestions-modal'),
    suggestionsList: document.getElementById('suggestions-list'),
    btnCloseSuggestionsModal: document.getElementById('btn-close-suggestions-modal'),
    btnCancelSuggestions: document.getElementById('btn-cancel-suggestions'),

    // Rewrite Modal
    rewriteModal: document.getElementById('rewrite-modal'),
    rewriteOriginal: document.getElementById('rewrite-original'),
    rewriteResult: document.getElementById('rewrite-result'),
    btnCloseRewriteModal: document.getElementById('btn-close-rewrite-modal'),
    btnCancelRewrite: document.getElementById('btn-cancel-rewrite'),
    btnApplyRewrite: document.getElementById('btn-apply-rewrite'),

    // Outline Modal
    outlineModal: document.getElementById('outline-modal'),
    outlineTopic: document.getElementById('outline-topic'),
    outlineDuration: document.getElementById('outline-duration'),
    retentionMode: document.getElementById('retention-mode'),
    retentionControls: document.getElementById('retention-controls'),
    retentionDuration: document.getElementById('retention-duration'),
    retentionFacts: document.getElementById('retention-facts'),
    retentionReferences: document.getElementById('retention-references'),
    retentionStructure: document.getElementById('retention-structure'),
    retentionHooksList: document.getElementById('retention-hooks-list'),
    retentionWarnings: document.getElementById('retention-warnings'),
    retentionResult: document.getElementById('retention-result'),
    retentionResultSection: document.getElementById('retention-result-section'),
    outlineLoading: document.getElementById('outline-loading'),
    outlineResultSection: document.getElementById('outline-result-section'),
    outlineResult: document.getElementById('outline-result'),
    btnGenerateOutline: document.getElementById('btn-generate-outline'),
    btnApplyOutline: document.getElementById('btn-apply-outline'),
    btnCloseOutlineModal: document.getElementById('btn-close-outline-modal'),
    btnCancelOutline: document.getElementById('btn-cancel-outline'),

    // Auto-Pace Modal (R2.8)
    btnAutoPace: document.getElementById('btn-auto-pace'),
    autoPaceModal: document.getElementById('auto-pace-modal'),
    autoPaceOriginal: document.getElementById('auto-pace-original'),
    autoPaceResult: document.getElementById('auto-pace-result'),
    btnCloseAutoPaceModal: document.getElementById('btn-close-auto-pace-modal'),
    btnCancelAutoPace: document.getElementById('btn-cancel-auto-pace'),
    btnApplyAutoPace: document.getElementById('btn-apply-auto-pace'),

    // Content Impact Score Modal (R3.6 - Read-Only)
    btnEvaluateImpact: document.getElementById('btn-evaluate-impact'),
    impactModal: document.getElementById('impact-modal'),
    impactLoading: document.getElementById('impact-loading'),
    impactError: document.getElementById('impact-error'),
    impactResults: document.getElementById('impact-results'),
    impactOverallScore: document.getElementById('impact-overall-score'),
    impactVerdict: document.getElementById('impact-verdict'),
    impactReadability: document.getElementById('impact-readability'),
    impactCriteriaList: document.getElementById('impact-criteria-list'),
    impactStrengthsList: document.getElementById('impact-strengths-list'),
    impactRisksList: document.getElementById('impact-risks-list'),
    impactFixesList: document.getElementById('impact-fixes-list'),
    btnCloseImpactModal: document.getElementById('btn-close-impact-modal'),
    btnCloseImpact: document.getElementById('btn-close-impact'),

    // Proofread & Fact-check Modal
    btnProofread: document.getElementById('btn-proofread'),
    proofreadModal: document.getElementById('proofread-modal'),
    proofreadModeBadge: document.getElementById('proofread-mode-badge'),
    proofreadLoading: document.getElementById('proofread-loading'),
    proofreadError: document.getElementById('proofread-error'),
    proofreadResults: document.getElementById('proofread-results'),
    proofreadSummaryText: document.getElementById('proofread-summary-text'),
    proofreadGroups: document.getElementById('proofread-groups'),
    btnCloseProofreadModal: document.getElementById('btn-close-proofread-modal'),
    btnDiscardProofread: document.getElementById('btn-discard-proofread'),
    btnApplyProofread: document.getElementById('btn-apply-proofread'),

    // Fact Check (R4)
    btnModeFact: document.getElementById('btn-mode-fact'),
    btnModeHypo: document.getElementById('btn-mode-hypo'),
    btnCheckFacts: document.getElementById('btn-check-facts'),
    factcheckLoading: document.getElementById('factcheck-loading'),
    factcheckDisclaimer: document.getElementById('factcheck-disclaimer'),
    claimsList: document.getElementById('claims-list'),
    safeRewriteModal: document.getElementById('safe-rewrite-modal'),
    safeOrigSentence: document.getElementById('safe-orig-sentence'),
    safeNewSentence: document.getElementById('safe-new-sentence'),
    btnCloseSafeRewrite: document.getElementById('btn-close-safe-rewrite'),
    btnCancelSafeRewrite: document.getElementById('btn-cancel-safe-rewrite'),
    btnApplySafeRewrite: document.getElementById('btn-apply-safe-rewrite'),

    // Tabs
    tabButtons: document.querySelectorAll('.tab-btn'),
    tabContents: document.querySelectorAll('.tab-content')
};
