/**
 * YouTube Shorts Generator - Client Application
 */

// Application State
const state = {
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

function iconSvg(name, extraClass = '') {
    const cls = extraClass ? `icon ${extraClass}` : 'icon';
    return `<svg class="${cls}" aria-hidden="true"><use href="/static/icons.svg#${name}"></use></svg>`;
}

const modalReturnFocus = new WeakMap();

function openModal(dialogEl) {
    if (!dialogEl) return;
    modalReturnFocus.set(dialogEl, document.activeElement);
    if (typeof dialogEl.showModal === 'function') {
        if (!dialogEl.open) dialogEl.showModal();
    } else {
        dialogEl.setAttribute('open', '');
    }
}

function closeModal(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.close === 'function') {
        if (dialogEl.open) dialogEl.close();
    } else {
        dialogEl.removeAttribute('open');
    }
}

window.openAppModal = openModal;
window.closeAppModal = closeModal;

function setupDialogBehaviors() {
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

function showToast(message, type = 'info', durationMs = 4500) {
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

function confirmDialog(message, options = {}) {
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

function promptDialog(message, defaultValue = '', options = {}) {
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

// DOM Elements
const DOM = {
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

// ==========================================
// 1. Calculations & Stats
// ==========================================

function calculateStats(text) {
    if (!text || !text.trim()) {
        return { words: 0, duration: 0 };
    }

    // 1. Calculate pause time from [pause X] tags
    let pauseSeconds = 0;
    const pauseRegex = /\[pause\s+([0-9.]+)\]/gi;
    let match;
    while ((match = pauseRegex.exec(text)) !== null) {
        const val = parseFloat(match[1]);
        if (!isNaN(val)) pauseSeconds += val;
    }

    // 2. Remove pacing tags to count speakable words
    const cleanText = text
        .replace(/\[\/?(pause(\s+[0-9.]+)?|slow|fast|whisper|deep|shock|urgent|solemn|loud|suspense)\]/gi, ' ')
        .replace(/\*([^*]+)\*/g, '$1') // preserve word inside *emphasis*
        .trim();

    const words = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;

    // About 150 words per minute => 2.5 words/sec => 0.4s per word
    const duration = Math.round((words * 0.4) + pauseSeconds);

    return { words, duration };
}

function updateStatsDisplay() {
    const text = DOM.scriptEditor.value;
    const { words, duration } = calculateStats(text);

    DOM.wordCount.textContent = words;

    const mins = Math.floor(duration / 60);
    const secs = duration % 60;
    const durationText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
    DOM.estDuration.textContent = durationText;

    // Visual indicator if outside 60-180s target range
    const badge = DOM.estDuration.parentElement;
    if (duration > 0 && (duration < 60 || duration > 180)) {
        DOM.estDuration.classList.add('text-warning');
        DOM.estDuration.title = "Khuyến nghị thời lượng Shorts từ 60 đến 180 giây";
    } else {
        DOM.estDuration.classList.remove('text-warning');
        DOM.estDuration.title = "";
    }
}

function setTargetDuration(seconds) {
    if (!seconds) seconds = 90;
    const minWords = Math.round(seconds * 2.2);
    const maxWords = Math.round(seconds * 2.8);
    DOM.targetDurationDisplay.textContent = `Mục tiêu: ${seconds}s (~${minWords} - ${maxWords} từ)`;

    if (state.currentProject) {
        state.currentProject.target_duration = seconds;
        scheduleAutosave();
    }
}

function randomTargetDuration() {
    // Pick random between 60 and 180 seconds
    const randomSecs = Math.floor(Math.random() * (180 - 60 + 1)) + 60;
    setTargetDuration(randomSecs);
}

// ==========================================
// 2. Project Management (CRUD)
// ==========================================

async function fetchProjects() {
    try {
        const res = await fetch('/api/projects');
        if (!res.ok) throw new Error('Không thể tải danh sách dự án');
        return await res.json();
    } catch (err) {
        console.error(err);
        showToast('Lỗi tải danh sách dự án: ' + err.message, 'error');
        return null;
    }
}

async function renderProjectsList() {
    DOM.projectsList.innerHTML = `<div class="list-state list-loading">${iconSvg('loader', 'icon-sm')} <span>Đang tải danh sách dự án...</span></div>`;
    const projects = await fetchProjects();
    DOM.projectsList.innerHTML = '';

    if (!projects) {
        DOM.projectsList.innerHTML = `
            <div class="list-state list-error">
                ${iconSvg('alert-triangle', 'icon-sm')}
                <span>Không thể tải danh sách dự án.</span>
                <button type="button" class="btn-secondary btn-compact btn-retry-list">Thử lại</button>
            </div>
        `;
        const retryBtn = DOM.projectsList.querySelector('.btn-retry-list');
        if (retryBtn) retryBtn.addEventListener('click', renderProjectsList);
        return;
    }

    if (projects.length === 0) {
        DOM.projectsList.innerHTML = '<div class="list-state list-empty">Chưa có dự án nào.<br>Bấm "+ Mới" để bắt đầu!</div>';
        return;
    }

    projects.forEach(proj => {
        const item = document.createElement('div');
        item.className = 'project-item';
        if (state.currentProject && state.currentProject.id === proj.id) {
            item.classList.add('active');
        }

        const dateStr = proj.updated_at ? new Date(proj.updated_at).toLocaleDateString('vi-VN', {
            month: 'numeric',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) : '';

        const titleText = proj.title || 'Dự án chưa đặt tên';
        item.innerHTML = `
            <div class="project-info" data-id="${proj.id}">
                <div class="project-title" title="${escapeHtml(titleText)}">${escapeHtml(titleText)}</div>
                <div class="project-meta">
                    <span>${dateStr}</span>
                    <span>•</span>
                    <span>${proj.word_count || 0} từ</span>
                </div>
            </div>
            <div class="project-item-actions">
                <button class="btn-icon btn-compact btn-rename" data-id="${proj.id}" title="Đổi tên dự án" aria-label="Đổi tên dự án">${iconSvg('pencil', 'icon-sm')}</button>
                <button class="btn-icon btn-compact btn-dup" data-id="${proj.id}" title="Nhân bản" aria-label="Nhân bản">${iconSvg('copy', 'icon-sm')}</button>
                <button class="btn-icon btn-compact btn-del" data-id="${proj.id}" title="Xóa" aria-label="Xóa">${iconSvg('trash', 'icon-sm')}</button>
            </div>
        `;

        // Click to open
        item.querySelector('.project-info').addEventListener('click', () => {
            loadProject(proj.id);
        });

        // Rename
        item.querySelector('.btn-rename').addEventListener('click', (e) => {
            e.stopPropagation();
            renameProject(proj.id, proj.title);
        });

        // Duplicate
        item.querySelector('.btn-dup').addEventListener('click', (e) => {
            e.stopPropagation();
            duplicateProject(proj.id);
        });

        // Delete
        item.querySelector('.btn-del').addEventListener('click', (e) => {
            e.stopPropagation();
            deleteProject(proj.id, proj.title);
        });

        DOM.projectsList.appendChild(item);
    });
}

function setFactcheckMode(mode, { persist = true } = {}) {
    const nextMode = mode === 'hypothesis' ? 'hypothesis' : 'fact';
    state.factcheckMode = nextMode;
    if (DOM.btnModeFact && DOM.btnModeHypo) {
        DOM.btnModeFact.classList.toggle('active', nextMode === 'fact');
        DOM.btnModeHypo.classList.toggle('active', nextMode === 'hypothesis');
    }
    if (persist && state.currentProject) {
        localStorage.setItem(`fc_mode_${state.currentProject.id}`, nextMode);
    }
    if (nextMode === 'hypothesis') {
        const res = state.currentProject && state.currentProject.factcheck_result;
        if (res && (res.mode === 'hypothesis' || res.type === 'HYPOTHESIS')) {
            renderHypothesisView(res);
        } else {
            if (DOM.claimsList) {
                DOM.claimsList.innerHTML = '<p class="empty-hint">Chế độ Giả thuyết &amp; Bí ẩn: Bấm "Bóc tách &amp; Kiểm chứng" để phân tích đồng thuận khoa học và các giả thuyết.</p>';
            }
            if (DOM.factcheckDisclaimer) DOM.factcheckDisclaimer.classList.add('hidden');
        }
    } else {
        renderClaimsList((state.currentProject && state.currentProject.claims) || []);
    }
}

function restoreProjectPreview(proj) {
    if (DOM.audioPlayer) {
        DOM.audioPlayer.pause();
    }
    hideInEditorKaraoke();

    const prev = proj && proj.last_preview;
    if (!prev || !prev.audio_url) {
        if (DOM.audioPreviewBar) DOM.audioPreviewBar.classList.add('hidden');
        return;
    }

    if (DOM.audioPreviewBar) DOM.audioPreviewBar.classList.remove('hidden');
    if (DOM.audioPlayer) {
        DOM.audioPlayer.src = prev.audio_url;
    }

    const durStr = typeof prev.duration === 'number' ? prev.duration.toFixed(1) : '0.0';
    const scopeMap = { full: 'Toàn bài', paragraph: 'Đoạn này', selection: 'Đoạn chọn' };
    const scopeLabel = scopeMap[prev.scope] || 'Đã lưu';
    const editorVal = DOM.scriptEditor ? DOM.scriptEditor.value : '';
    const snap = (prev.text_snapshot || '').trim();

    const isExactFull = prev.scope === 'full' && snap && snap === editorVal.trim();
    const partialOffset = (prev.scope !== 'full' && snap) ? editorVal.indexOf(snap) : -1;
    const isSynced = isExactFull || partialOffset !== -1;

    if (DOM.audioPreviewLabel) {
        DOM.audioPreviewLabel.innerHTML = `${iconSvg('volume', 'icon-sm')} Đọc thử (${durStr}s):`;
    }
    if (DOM.audioPreviewTag) {
        if (isSynced) {
            DOM.audioPreviewTag.textContent = scopeLabel;
            DOM.audioPreviewTag.classList.remove('generating');
        } else {
            DOM.audioPreviewTag.textContent = 'Bản cũ (đã sửa chữ)';
            DOM.audioPreviewTag.classList.add('generating');
        }
    }

    if (isSynced && prev.words && prev.words.length > 0) {
        state.currentPreviewWords = prev.words;
        showInEditorKaraoke(prev.words, snap, isExactFull ? 0 : partialOffset);
    }
}

async function loadProject(id) {
    try {
        const res = await fetch(`/api/projects/${id}`);
        if (!res.ok) throw new Error('Không thể tải chi tiết dự án');
        const proj = await res.json();

        state.currentProject = proj;
        DOM.projectTitleInput.value = proj.title || 'Dự án chưa đặt tên';
        DOM.scriptEditor.value = proj.script || '';
        if (DOM.presetSelector) {
            DOM.presetSelector.value = proj.pacing_preset || 'mystery';
        }
        setTargetDuration(proj.target_duration || 90);
        updateStatsDisplay();

        DOM.saveStatus.textContent = 'Đã lưu';
        DOM.saveStatus.className = 'save-status';

        // Render fact-checked claims or hypothesis mode persisted per project
        const savedMode = localStorage.getItem(`fc_mode_${proj.id}`) || 'fact';
        if (savedMode === 'hypothesis') {
            const cachedHypo = localStorage.getItem(`fc_hypo_${proj.id}`);
            if (cachedHypo) {
                try {
                    proj.factcheck_result = JSON.parse(cachedHypo);
                } catch (_) {}
            }
        }
        setFactcheckMode(savedMode, { persist: false });
        restoreProjectPreview(proj);

        // Re-render project list to highlight active item
        renderProjectsList();
    } catch (err) {
        showToast('Lỗi tải dự án: ' + err.message, 'error');
    }
}

async function createNewProject() {
    try {
        const res = await fetch('/api/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: 'Dự án Shorts mới',
                script: ''
            })
        });
        if (!res.ok) throw new Error('Không thể tạo dự án mới');
        const newProj = await res.json();
        await loadProject(newProj.id);
    } catch (err) {
        showToast('Lỗi tạo dự án: ' + err.message, 'error');
    }
}

async function duplicateProject(id) {
    try {
        const res = await fetch(`/api/projects/${id}/duplicate`, { method: 'POST' });
        if (!res.ok) throw new Error('Không thể nhân bản dự án');
        const duplicated = await res.json();
        await loadProject(duplicated.id);
    } catch (err) {
        showToast('Lỗi nhân bản: ' + err.message, 'error');
    }
}

async function deleteProject(id, title) {
    const ok = await confirmDialog(`Bạn có chắc muốn xóa dự án "${title || id}"?`, {
        title: 'Xóa dự án',
        confirmText: 'Xóa dự án'
    });
    if (!ok) return;

    try {
        const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Không thể xóa dự án');

        if (state.currentProject && state.currentProject.id === id) {
            state.currentProject = null;
            DOM.projectTitleInput.value = '';
            DOM.scriptEditor.value = '';
            updateStatsDisplay();
        }

        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
            await loadProject(projects[0].id);
        } else if (projects) {
            await createNewProject();
        }
    } catch (err) {
        showToast('Lỗi xóa dự án: ' + err.message, 'error');
    }
}

async function renameProject(id, currentTitle) {
    const newTitle = await promptDialog('Nhập tên mới cho dự án:', currentTitle || '', {
        title: 'Đổi tên dự án',
        confirmText: 'Lưu tên'
    });
    if (newTitle === null) return; // Người dùng bấm Hủy
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
        showToast('Tên dự án không được để trống.', 'warning');
        return;
    }

    try {
        const res = await fetch(`/api/projects/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: cleanTitle })
        });
        if (!res.ok) throw new Error('Không thể đổi tên dự án');
        const updated = await res.json();

        // Nếu dự án đang mở đúng là dự án này thì cập nhật input và state
        if (state.currentProject && state.currentProject.id === id) {
            state.currentProject.title = updated.title;
            DOM.projectTitleInput.value = updated.title;
        }

        await renderProjectsList();
    } catch (err) {
        showToast('Lỗi đổi tên dự án: ' + err.message, 'error');
    }
}

// ==========================================
// 3. Autosave Engine
// ==========================================

function scheduleAutosave() {
    if (!state.currentProject) return;

    DOM.saveStatus.textContent = 'Đang lưu...';
    DOM.saveStatus.className = 'save-status saving';

    clearTimeout(state.autosaveTimer);
    state.autosaveTimer = setTimeout(async () => {
        await executeAutosave();
    }, 1500); // 1.5 seconds debounce
}

async function executeAutosave() {
    if (!state.currentProject || state.isSaving) return;

    state.isSaving = true;
    try {
        const payload = {
            title: DOM.projectTitleInput.value.trim() || 'Dự án chưa đặt tên',
            script: DOM.scriptEditor.value,
            target_duration: state.currentProject.target_duration || 90,
            pacing_preset: DOM.presetSelector ? DOM.presetSelector.value : 'mystery'
        };

        const res = await fetch(`/api/projects/${state.currentProject.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error('Lỗi phản hồi từ server');
        const updated = await res.json();
        state.currentProject = updated;

        const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        DOM.saveStatus.textContent = `Đã lưu (${timeStr})`;
        DOM.saveStatus.className = 'save-status saved';

        // Update title/word count in sidebar without full re-render
        const activeItem = DOM.projectsList.querySelector(`.project-item.active .project-title`);
        if (activeItem) {
            activeItem.textContent = updated.title;
        }
    } catch (err) {
        console.error('Autosave error:', err);
        DOM.saveStatus.textContent = 'Lỗi tự động lưu';
        DOM.saveStatus.className = 'save-status error';
    } finally {
        state.isSaving = false;
    }
}

// ==========================================
// 4. Interactive Cheatsheet & Quick Pacing Toolbar (R1.4, R2.13)
// ==========================================

function isKaraokePreviewActive() {
    return Boolean(
        DOM.scriptKaraokeOverlay &&
        !DOM.scriptKaraokeOverlay.classList.contains('hidden') &&
        DOM.audioPlayer &&
        !DOM.audioPlayer.paused
    );
}

function setPacingControlsDisabled(disabled) {
    const toolbar = document.getElementById('pacing-quick-toolbar');
    if (toolbar) {
        toolbar.querySelectorAll('button').forEach((btn) => {
            btn.disabled = disabled;
        });
    }
    const cheatsheetDropdown = document.querySelector('.cheatsheet-dropdown');
    if (cheatsheetDropdown) {
        if (disabled) {
            cheatsheetDropdown.open = false;
            cheatsheetDropdown.setAttribute('aria-disabled', 'true');
        } else {
            cheatsheetDropdown.removeAttribute('aria-disabled');
        }
    }
}

function setupQuickPacingToolbar() {
    const toolbar = document.getElementById('pacing-quick-toolbar');
    const textarea = DOM.scriptEditor;
    if (!toolbar || !textarea) return;

    toolbar.addEventListener('click', (e) => {
        if (isKaraokePreviewActive()) return;
        const btn = e.target.closest('.btn-pacing-tag');
        // Phase 15.4: Ignore clicks on non-tag buttons in the toolbar (the
        // "Thêm nhịp" toggle used to carry .btn-pacing-tag and inserted
        // "[undefined]text[/undefined]" into the script).
        if (!btn || !btn.dataset.pacingTag) return;
        e.preventDefault();

        const tag = btn.dataset.pacingTag;
        const val = btn.dataset.val || '0.5';

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        const selected = text.substring(start, end);

        let openTag = '';
        let closeTag = '';
        let defaultInner = '';

        if (tag === 'pause') {
            const pauseSnippet = `[pause ${val}] `;
            textarea.value = text.substring(0, start) + pauseSnippet + text.substring(end);
            const newPos = start + pauseSnippet.length;
            textarea.focus();
            textarea.setSelectionRange(newPos, newPos);
            updateStatsDisplay();
            scheduleAutosave();
            return;
        } else if (tag === 'emphasis') {
            openTag = '*';
            closeTag = '*';
            defaultInner = 'keyword';
        } else {
            // fast, slow, whisper, deep, shock, urgent, solemn, loud
            openTag = `[${tag}]`;
            closeTag = `[/${tag}]`;
            defaultInner = 'text';
        }

        const innerContent = selected || defaultInner;
        const insertion = openTag + innerContent + closeTag;

        textarea.value = text.substring(0, start) + insertion + text.substring(end);
        textarea.focus();

        if (selected) {
            // Move cursor after the closing tag
            const newPos = start + insertion.length;
            textarea.setSelectionRange(newPos, newPos);
        } else {
            // Highlight the default inner text so user can immediately type over it
            const selStart = start + openTag.length;
            const selEnd = selStart + defaultInner.length;
            textarea.setSelectionRange(selStart, selEnd);
        }

        updateStatsDisplay();
        scheduleAutosave();
    });
}

function setupCheatsheet() {
    if (!DOM.cheatsheetContent) return;

    const dropdown = document.querySelector('.cheatsheet-dropdown');
    const summary = dropdown ? dropdown.querySelector('summary') : null;
    if (summary) {
        summary.addEventListener('click', (e) => {
            if (isKaraokePreviewActive()) {
                e.preventDefault();
            }
        });
    }
    if (dropdown) {
        document.addEventListener('click', (e) => {
            if (dropdown.open && !dropdown.contains(e.target)) {
                dropdown.open = false;
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && dropdown.open) {
                dropdown.open = false;
                if (summary) summary.focus();
            }
        });
    }

    const items = DOM.cheatsheetContent.querySelectorAll('p');
    items.forEach(p => {
        p.title = 'Bấm để chèn vào vị trí con trỏ';
        p.addEventListener('click', () => {
            if (isKaraokePreviewActive()) return;
            const code = p.querySelector('code');
            if (code) {
                insertTagAtCursor(code.textContent);
            }
        });
    });
}

function insertTagAtCursor(tagText) {
    if (isKaraokePreviewActive()) return;
    const textarea = DOM.scriptEditor;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    let insertion = tagText;
    let newCursorPos = start + insertion.length;

    // If tag is paired (like [slow]văn bản[/slow] or *từ quan trọng*)
    if (tagText.includes('văn bản')) {
        const selected = text.substring(start, end) || 'text';
        const openTag = tagText.split('văn bản')[0];
        const closeTag = tagText.split('văn bản')[1];
        insertion = openTag + selected + closeTag;
        newCursorPos = start + openTag.length + selected.length;
    } else if (tagText.startsWith('*') && tagText.endsWith('*')) {
        const selected = text.substring(start, end) || 'word';
        insertion = `*${selected}*`;
        newCursorPos = start + insertion.length;
    }

    textarea.value = text.substring(0, start) + insertion + text.substring(end);
    textarea.focus();
    textarea.setSelectionRange(newCursorPos, newCursorPos);

    updateStatsDisplay();
    scheduleAutosave();
}

// ==========================================
// 5. System Status & Diagnostics (R5.7)
// ==========================================

function updateSystemBanner(kind, htmlContent) {
    if (!DOM.systemBanner || !DOM.systemBannerText) return;
    if (!kind) {
        DOM.systemBanner.classList.add('hidden');
        DOM.systemBanner.classList.remove('is-error', 'is-warn');
        DOM.systemBannerText.innerHTML = '';
        return;
    }
    const dismissedKey = `dismissed_banner_${kind}`;
    if (sessionStorage.getItem(dismissedKey) === '1') {
        DOM.systemBanner.classList.add('hidden');
        return;
    }
    DOM.systemBanner.dataset.bannerKind = kind;
    DOM.systemBanner.classList.remove('hidden', 'is-error', 'is-warn');
    DOM.systemBanner.classList.add(kind === 'ffmpeg' ? 'is-error' : 'is-warn');
    DOM.systemBannerText.innerHTML = htmlContent;
}

async function checkSystemStatus() {
    try {
        const res = await fetch('/api/status');
        if (!res.ok) throw new Error();
        const data = await res.json();

        let dotClass = 'status-dot-ok';
        let statusText = 'Hệ thống sẵn sàng';

        if (!data.ffmpeg) {
            dotClass = 'status-dot-error';
            statusText = `${iconSvg('alert-triangle', 'icon-sm')} Thiếu FFmpeg`;
            updateSystemBanner(
                'ffmpeg',
                `<span class="system-banner-icon">${iconSvg('alert-triangle', 'icon-sm')}</span>` +
                `<span><strong>Thiếu FFmpeg:</strong> Bắt buộc để ghép audio &amp; chuẩn hóa EBU R128. Mở PowerShell chạy <code>winget install Gyan.FFmpeg</code> rồi khởi động lại <code>start.bat</code>.</span>`
            );
        } else if (!data.has_gemini_key) {
            dotClass = 'status-dot-warn';
            statusText = `${iconSvg('alert-triangle', 'icon-sm')} Thiếu GEMINI_API_KEY`;
            updateSystemBanner(
                'gemini',
                `<span class="system-banner-icon">${iconSvg('alert-triangle', 'icon-sm')}</span>` +
                `<span><strong>Thiếu GEMINI_API_KEY:</strong> Trợ lý viết, tự thêm nhịp &amp; kiểm chứng cần khóa miễn phí tại aistudio.google.com. Thêm <code>GEMINI_API_KEY=...</code> vào file <code>.env</code> và khởi động lại.</span>`
            );
        } else {
            statusText = `Hệ thống sẵn sàng (${data.gpu && data.gpu.has_gpu ? 'GPU' : 'CPU'})`;
            updateSystemBanner(null, '');
        }

        DOM.systemStatus.onclick = null;
        DOM.systemStatus.classList.remove('is-clickable');
        const voiceName = (data.config && data.config.voice) ? data.config.voice : 'Chưa chọn';
        const modelName = (data.config && data.config.model) ? data.config.model : 'N/A';
        const shortVoice = voiceName.replace(/^en-[A-Z]{2}-/, '').replace(/Neural$/, '');

        if (DOM.topVoiceName) {
            DOM.topVoiceName.textContent = shortVoice;
        }
        if (DOM.btnSelectVoice) {
            DOM.btnSelectVoice.title = `Giọng đọc hiện tại: ${voiceName} (Bấm để đổi)`;
        }
        if (DOM.topAudioStatus) {
            DOM.topAudioStatus.classList.remove('is-ok', 'is-busy', 'is-error');
            if (!data.ffmpeg) {
                DOM.topAudioStatus.textContent = 'Thiếu FFmpeg';
                DOM.topAudioStatus.classList.add('is-error');
            } else {
                DOM.topAudioStatus.textContent = 'Sẵn sàng';
                DOM.topAudioStatus.classList.add('is-ok');
            }
        }

        DOM.systemStatus.innerHTML = `
            <div class="status-main"><span class="status-dot ${dotClass}"></span> <span>${statusText}</span></div>
            <div class="status-meta">${escapeHtml(shortVoice)} &middot; ${escapeHtml(modelName)}</div>
        `;
        DOM.systemStatus.title = `Model AI: ${modelName} | Giọng: ${voiceName}`;
    } catch (err) {
        DOM.systemStatus.innerHTML = `<div class="status-main"><span class="status-dot status-dot-error"></span> <span>Mất kết nối server</span></div>`;
        if (DOM.topAudioStatus) {
            DOM.topAudioStatus.textContent = 'Mất kết nối';
            DOM.topAudioStatus.classList.remove('is-ok', 'is-busy');
            DOM.topAudioStatus.classList.add('is-error');
        }
        DOM.systemStatus.onclick = null;
        DOM.systemStatus.classList.remove('is-clickable');
    }
}

// ==========================================
// 6. TTS Audio Preview & Voice Management
// ==========================================

let previewAbortController = null;

function cancelAudioPreview() {
    if (previewAbortController) {
        previewAbortController.abort();
        previewAbortController = null;
    }
    if (DOM.audioPlayer) {
        DOM.audioPlayer.pause();
    }
    hideInEditorKaraoke();
    resetPreviewState(`${iconSvg('square', 'icon-sm')} Đã hủy đọc thử`);
}

function resetPreviewState(statusMessage = null) {
    if (DOM.btnPreviewParagraph) {
        DOM.btnPreviewParagraph.disabled = false;
        DOM.btnPreviewParagraph.innerHTML = `${iconSvg('play', 'icon-sm')} Đoạn này`;
    }
    if (DOM.btnPreviewAll) {
        DOM.btnPreviewAll.disabled = false;
        DOM.btnPreviewAll.innerHTML = `${iconSvg('play', 'icon-sm')} Toàn bài`;
    }
    if (DOM.btnPreviewAudio) {
        DOM.btnPreviewAudio.disabled = false;
        DOM.btnPreviewAudio.innerHTML = `${iconSvg('volume', 'icon-sm')} Đọc thử`;
    }
    if (DOM.topAudioStatus && !DOM.topAudioStatus.classList.contains('is-error')) {
        DOM.topAudioStatus.textContent = 'Sẵn sàng';
        DOM.topAudioStatus.classList.remove('is-busy');
        DOM.topAudioStatus.classList.add('is-ok');
    }
    if (DOM.btnCancelPreview) {
        DOM.btnCancelPreview.classList.add('hidden');
    }
    if (DOM.audioPreviewTag) {
        DOM.audioPreviewTag.classList.remove('generating');
    }
    if (statusMessage && DOM.audioPreviewLabel) {
        DOM.audioPreviewLabel.innerHTML = statusMessage;
    }
}

// R1.6: In-Editor Inline Karaoke Read-Along display & helpers
function buildKaraokeRanges(fullText, words, startOffset = 0) {
    if (!fullText || !words || words.length === 0) return [];
    const ranges = [];
    // Tokenize fullText from startOffset skipping [pacing tags]; split on hyphens/apostrophes
    // so compound/contraction words match Whisper's word-level output 1:1.
    const tokens = [];
    let i = Math.max(0, startOffset);
    while (i < fullText.length) {
        if (fullText[i] === '[') {
            const closeIdx = fullText.indexOf(']', i);
            if (closeIdx !== -1 && closeIdx - i <= 32) {
                i = closeIdx + 1;
                continue;
            }
        }
        const ch = fullText[i];
        if (/[a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/.test(ch)) {
            const tStart = i;
            while (i < fullText.length && /[a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/.test(fullText[i])) {
                i++;
            }
            const rawTok = fullText.slice(tStart, i);
            const normTok = rawTok.toLowerCase();
            tokens.push({ start: tStart, end: i, norm: normTok, isDigits: /^\d+$/.test(normTok) });
        } else {
            i++;
        }
    }

    const numberWords = new Set([
        'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
        'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
        'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
        'hundred', 'thousand', 'million', 'billion'
    ]);

    let tokCursor = 0;
    let lastRange = null;
    words.forEach((w) => {
        const cleanWord = (w.word || '').replace(/[\[\]*]/g, '').trim();
        const normWord = cleanWord.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]/g, '');
        if (!normWord || tokCursor >= tokens.length) return;

        // If current text token is digits (e.g. "400") and Whisper emitted number words ("four", "hundred"),
        // keep highlighting that digit token until a non-number word arrives.
        if (tokens[tokCursor].isDigits && numberWords.has(normWord)) {
            const r = {
                start: tokens[tokCursor].start,
                end: tokens[tokCursor].end,
                startTime: w.start,
                endTime: w.end
            };
            ranges.push(r);
            lastRange = r;
            return;
        }
        if (tokCursor > 0 && tokens[tokCursor].isDigits === false && tokens[tokCursor - 1].isDigits && numberWords.has(normWord)) {
            // Continuation of a spoken multi-word number ("hundred") after we already started
            if (lastRange) {
                lastRange.endTime = Math.max(lastRange.endTime, w.end);
            }
            return;
        }

        let matchedIdx = -1;
        const limit = Math.min(tokens.length, tokCursor + 5);
        for (let j = tokCursor; j < limit; j++) {
            const tn = tokens[j].norm;
            if (tn === normWord) {
                matchedIdx = j;
                break;
            }
            if (normWord.length >= 4 && tn.length >= 4 && (tn.startsWith(normWord) || normWord.startsWith(tn))) {
                matchedIdx = j;
                break;
            }
        }

        if (matchedIdx !== -1) {
            const r = {
                start: tokens[matchedIdx].start,
                end: tokens[matchedIdx].end,
                startTime: w.start,
                endTime: w.end
            };
            ranges.push(r);
            lastRange = r;
            tokCursor = matchedIdx + 1;
        } else if (lastRange) {
            // Whisper split/extra token (e.g. "'t", "'s") without a matching token: extend previous word's endTime
            // instead of advancing tokCursor and racing ahead of the audio.
            lastRange.endTime = Math.max(lastRange.endTime, w.end);
        }
    });
    return ranges;
}

function renderKaraokeBackdrop() {
    if (!DOM.karaokeWordsContainer || !DOM.scriptEditor) return;
    const text = DOM.scriptEditor.value || '';

    let marker = null;
    let markerCls = '';
    if (state.karaokeActiveIndex >= 0 && state.karaokeRanges[state.karaokeActiveIndex]) {
        marker = state.karaokeRanges[state.karaokeActiveIndex];
        markerCls = 'active';
    } else if (state.karaokePausedRange) {
        marker = state.karaokePausedRange;
        markerCls = 'paused';
    }

    if (!marker || marker.start >= marker.end || marker.end > text.length) {
        DOM.karaokeWordsContainer.innerHTML = escapeHtml(text) + (text.endsWith('\n') ? '\n' : '');
    } else {
        const before = escapeHtml(text.slice(0, marker.start));
        const mid = escapeHtml(text.slice(marker.start, marker.end));
        const after = escapeHtml(text.slice(marker.end)) + (text.endsWith('\n') ? '\n' : '');
        DOM.karaokeWordsContainer.innerHTML = `${before}<span class="karaoke-word ${markerCls}" id="karaoke-marker">${mid}</span>${after}`;
    }

    if (DOM.scriptKaraokeOverlay) {
        DOM.scriptKaraokeOverlay.scrollTop = DOM.scriptEditor.scrollTop;
        if (markerCls === 'active') {
            const el = document.getElementById('karaoke-marker');
            if (el) {
                const elTop = el.offsetTop;
                const elBottom = elTop + el.offsetHeight;
                const viewTop = DOM.scriptEditor.scrollTop;
                const viewBottom = viewTop + DOM.scriptEditor.clientHeight;
                if (elTop < viewTop + 24 || elBottom > viewBottom - 24) {
                    DOM.scriptEditor.scrollTop = Math.max(0, elTop - DOM.scriptEditor.clientHeight * 0.35);
                    DOM.scriptKaraokeOverlay.scrollTop = DOM.scriptEditor.scrollTop;
                }
            }
        }
    }
}

function showInEditorKaraoke(words, rawText = '', startOffset = 0) {
    if (!DOM.scriptEditor || !DOM.scriptKaraokeOverlay) return;
    state.karaokeRanges = buildKaraokeRanges(DOM.scriptEditor.value, words, startOffset);
    state.karaokeSnapshot = DOM.scriptEditor.value;
    state.karaokeActiveIndex = state.karaokeRanges.length > 0 ? 0 : -1;
    state.karaokePausedRange = null;
    state.karaokeStale = false;
    DOM.scriptKaraokeOverlay.classList.remove('hidden');
    renderKaraokeBackdrop();
}

function hideInEditorKaraoke() {
    if (DOM.scriptKaraokeOverlay) {
        DOM.scriptKaraokeOverlay.classList.add('hidden');
    }
    if (DOM.karaokeWordsContainer) {
        DOM.karaokeWordsContainer.innerHTML = '';
    }
    state.currentPreviewWords = [];
    state.karaokeRanges = [];
    state.karaokeActiveIndex = -1;
    state.karaokePausedRange = null;
    state.karaokeSnapshot = '';
    state.karaokeStale = false;
}

function shiftPausedMarkerOnEdit(prevText, nextText) {
    if (!state.karaokePausedRange) return;
    let prefix = 0;
    const minLen = Math.min(prevText.length, nextText.length);
    while (prefix < minLen && prevText[prefix] === nextText[prefix]) prefix++;
    const delta = nextText.length - prevText.length;
    const { start, end } = state.karaokePausedRange;
    if (prefix <= start) {
        state.karaokePausedRange = {
            start: Math.max(0, start + delta),
            end: Math.max(0, end + delta)
        };
    } else if (prefix < end) {
        state.karaokePausedRange = {
            start,
            end: Math.max(start + 1, end + delta)
        };
    }
}

async function handleAudioPreview(scope = 'auto') {
    if (previewAbortController) {
        return; // Đang tạo âm thanh dở dang, chặn click lặp lại
    }

    const textarea = DOM.scriptEditor;
    const fullText = textarea.value.trim();
    if (!fullText) {
        showToast('Vui lòng nhập nội dung kịch bản để nghe đọc thử nhịp điệu.', 'warning');
        return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    let targetText = "";
    let scopeTag = "Toàn bài";
    let searchOffset = 0;

    if (scope === 'full') {
        targetText = fullText;
        scopeTag = "Toàn bài";
        searchOffset = 0;
    } else if (scope === 'paragraph') {
        const beforeCursor = textarea.value.substring(0, start);
        const afterCursor = textarea.value.substring(start);
        const paraStart = beforeCursor.lastIndexOf('\n') + 1;
        const paraEndRel = afterCursor.indexOf('\n');
        const paraEnd = paraEndRel === -1 ? textarea.value.length : start + paraEndRel;

        targetText = textarea.value.substring(paraStart, paraEnd).trim();
        searchOffset = paraStart;
        if (!targetText) {
            targetText = fullText.split('\n\n')[0].trim();
            searchOffset = 0;
        }
        scopeTag = "Đoạn này";
    } else {
        // 'auto' ("Đọc thử"): ưu tiên đọc toàn bài, trừ khi người dùng đang bôi đen đoạn cụ thể
        if (start !== end) {
            targetText = textarea.value.substring(start, end).trim();
            scopeTag = "Đoạn chọn";
            scope = 'selection';
            searchOffset = start;
        } else {
            targetText = fullText;
            scopeTag = "Toàn bài";
            scope = 'full';
            searchOffset = 0;
        }
    }

    if (!targetText) {
        showToast('Đoạn văn bản đang trống.', 'warning');
        return;
    }

    // Hiển thị thanh Audition ngay lập tức với chỉ báo khởi tạo
    DOM.audioPreviewBar.classList.remove('hidden');
    if (DOM.audioPreviewTag) {
        DOM.audioPreviewTag.textContent = scopeTag;
        DOM.audioPreviewTag.classList.add('generating');
    }
    if (DOM.audioPreviewLabel) {
        DOM.audioPreviewLabel.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang khởi tạo &amp; tạo âm thanh (${scopeTag})...`;
    }

    // Vô hiệu hóa các nút điều khiển để chống spam click nhiều lần
    if (DOM.btnPreviewParagraph) {
        DOM.btnPreviewParagraph.disabled = true;
        if (scope === 'paragraph' || (scope === 'auto' && scopeTag === 'Đoạn này')) {
            DOM.btnPreviewParagraph.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang tạo...`;
        }
    }
    if (DOM.btnPreviewAll) {
        DOM.btnPreviewAll.disabled = true;
        if (scope === 'full') {
            DOM.btnPreviewAll.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang tạo...`;
        }
    }
    if (DOM.btnPreviewAudio) {
        DOM.btnPreviewAudio.disabled = true;
        DOM.btnPreviewAudio.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang đọc...`;
    }
    if (DOM.topAudioStatus && !DOM.topAudioStatus.classList.contains('is-error')) {
        DOM.topAudioStatus.textContent = 'Đang tạo...';
        DOM.topAudioStatus.classList.remove('is-ok');
        DOM.topAudioStatus.classList.add('is-busy');
    }
    if (DOM.btnCancelPreview) {
        DOM.btnCancelPreview.classList.remove('hidden');
    }

    previewAbortController = new AbortController();

    try {
        const preset = DOM.presetSelector ? DOM.presetSelector.value : 'mystery';
        const res = await fetch('/api/tts/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                text: targetText,
                preset: preset,
                scope: scope,
                project_id: state.currentProject ? state.currentProject.id : null
            }),
            signal: previewAbortController.signal
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Lỗi từ máy chủ TTS');
        }

        const data = await res.json();
        if (data.audio_url) {
            if (state.currentProject) {
                state.currentProject.last_preview = data;
            }
            DOM.audioPreviewBar.classList.remove('hidden');
            if (DOM.audioPreviewTag) {
                DOM.audioPreviewTag.textContent = scopeTag;
                DOM.audioPreviewTag.classList.remove('generating');
            }
            DOM.audioPreviewLabel.innerHTML = `${iconSvg('volume', 'icon-sm')} Đọc thử (${data.duration.toFixed(1)}s):`;
            DOM.audioPlayer.src = data.audio_url;

            // R1.6: In-Editor Real-time Script Read-Along Karaoke
            if (data.words && data.words.length > 0) {
                state.currentPreviewWords = data.words;
                showInEditorKaraoke(data.words, targetText, searchOffset);
            } else {
                hideInEditorKaraoke();
            }

            DOM.audioPlayer.play().catch(e => console.log('Autoplay blocked:', e));
        }
    } catch (err) {
        if (err.name === 'AbortError') {
            if (DOM.audioPreviewLabel) DOM.audioPreviewLabel.innerHTML = `${iconSvg('square', 'icon-sm')} Đã hủy tạo âm thanh.`;
        } else {
            showToast('Lỗi nghe đọc thử: ' + err.message, 'error');
            if (DOM.audioPreviewLabel) DOM.audioPreviewLabel.innerHTML = `${iconSvg('x', 'icon-sm')} Lỗi tạo âm thanh.`;
        }
    } finally {
        previewAbortController = null;
        resetPreviewState();
    }
}

let selectedVoiceId = null;
let selectedVoiceProvider = null;
let allLoadedVoices = [];
let currentVoiceFilter = 'all';
let voicePreviewAudio = null;

function renderFilteredVoices() {
    DOM.voiceOptionsList.innerHTML = '';
    const filtered = allLoadedVoices.filter(v => {
        if (currentVoiceFilter === 'all') return true;
        return v.provider === currentVoiceFilter;
    });

    if (!filtered.length) {
        DOM.voiceOptionsList.innerHTML = '<div class="list-state list-empty">Không có giọng đọc nào trong danh mục này.</div>';
        return;
    }

    filtered.forEach(v => {
        const item = document.createElement('div');
        item.className = 'voice-item';
        if (v.id === selectedVoiceId) {
            item.classList.add('selected');
        }

        const isKokoro = v.provider === 'kokoro';
        const badgeClass = isKokoro ? 'voice-badge-kokoro' : 'voice-badge-edge';
        const badgeText = isKokoro
            ? `${iconSvg('cpu', 'icon-sm')} Kokoro Offline`
            : `${iconSvg('globe', 'icon-sm')} Microsoft Edge`;

        item.innerHTML = `
            <input type="radio" name="voice_radio" value="${v.id}" ${v.id === selectedVoiceId ? 'checked' : ''}>
            <div class="voice-info">
                <div class="voice-name-row">
                    <span class="voice-name">${escapeHtml(v.name)}</span>
                    <span class="voice-badge ${badgeClass}">${badgeText}</span>
                </div>
                <div class="voice-sub">${escapeHtml(v.locale)} • ${escapeHtml(v.id)}</div>
            </div>
            <button type="button" class="btn-voice-preview" title="Nghe thử giọng này">${iconSvg('volume', 'icon-sm')} Thử giọng</button>
        `;

        item.addEventListener('click', (e) => {
            if (e.target.closest('.btn-voice-preview')) return;
            selectedVoiceId = v.id;
            selectedVoiceProvider = v.provider;
            DOM.voiceOptionsList.querySelectorAll('.voice-item').forEach(el => el.classList.remove('selected'));
            item.classList.add('selected');
            item.querySelector('input').checked = true;
        });

        const previewBtn = item.querySelector('.btn-voice-preview');
        previewBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (voicePreviewAudio) {
                voicePreviewAudio.pause();
                voicePreviewAudio = null;
            }
            previewBtn.disabled = true;
            previewBtn.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang tạo...`;
            try {
                const sampleText = "Greenland sharks live for over four hundred years in the freezing Arctic ocean.";
                const res = await fetch('/api/tts/preview', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        text: sampleText,
                        voice: v.id,
                        provider: v.provider,
                        preset: 'mystery'
                    })
                });
                const pData = await res.json();
                if (!res.ok || !pData.success) throw new Error(pData.detail || 'Không thể tạo âm thanh nghe thử.');
                voicePreviewAudio = new Audio(pData.audio_url);
                voicePreviewAudio.onended = () => {
                    previewBtn.disabled = false;
                    previewBtn.innerHTML = `${iconSvg('volume', 'icon-sm')} Thử giọng`;
                };
                voicePreviewAudio.play();
                previewBtn.disabled = false;
                previewBtn.innerHTML = `${iconSvg('play', 'icon-sm')} Đang phát`;
            } catch (err) {
                showToast('Lỗi nghe thử: ' + err.message, 'error');
                previewBtn.disabled = false;
                previewBtn.innerHTML = `${iconSvg('volume', 'icon-sm')} Thử giọng`;
            }
        });

        DOM.voiceOptionsList.appendChild(item);
    });
}

function setupVoiceModalTabs() {
    const tabs = DOM.voiceModal.querySelectorAll('.voice-tab');
    tabs.forEach(tab => {
        tab.onclick = () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentVoiceFilter = tab.getAttribute('data-provider') || 'all';
            renderFilteredVoices();
        };
    });
}

async function openVoiceModal() {
    openModal(DOM.voiceModal);
    DOM.voiceOptionsList.innerHTML = `<div class="list-state list-loading">${iconSvg('loader', 'icon-sm')} <span>Đang tải danh sách giọng đọc nam tiếng Anh...</span></div>`;
    setupVoiceModalTabs();

    try {
        const res = await fetch('/api/tts/voices');
        if (!res.ok) throw new Error('Không thể tải danh sách giọng đọc');
        const data = await res.json();

        selectedVoiceId = data.current_voice || 'en-US-ChristopherNeural';
        allLoadedVoices = data.voices || [];

        const currentObj = allLoadedVoices.find(v => v.id === selectedVoiceId);
        selectedVoiceProvider = currentObj ? currentObj.provider : (data.current_provider || 'edge-tts');

        renderFilteredVoices();
    } catch (err) {
        DOM.voiceOptionsList.innerHTML = `
            <div class="list-state list-error">
                ${iconSvg('alert-triangle', 'icon-sm')}
                <span>Lỗi: ${escapeHtml(err.message)}</span>
                <button type="button" class="btn-secondary btn-compact btn-retry-list">Thử lại</button>
            </div>
        `;
        const retryBtn = DOM.voiceOptionsList.querySelector('.btn-retry-list');
        if (retryBtn) retryBtn.addEventListener('click', openVoiceModal);
    }
}

function cleanupVoicePreviewAudio() {
    if (voicePreviewAudio) {
        voicePreviewAudio.pause();
        voicePreviewAudio = null;
    }
}

function closeVoiceModal() {
    cleanupVoicePreviewAudio();
    closeModal(DOM.voiceModal);
}

async function saveSelectedVoice() {
    if (!selectedVoiceId) return;

    if (voicePreviewAudio) {
        voicePreviewAudio.pause();
        voicePreviewAudio = null;
    }

    DOM.btnSaveVoice.disabled = true;
    DOM.btnSaveVoice.textContent = 'Đang lưu...';

    try {
        const res = await fetch('/api/tts/lock-voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                voice: selectedVoiceId,
                provider: selectedVoiceProvider
            })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.detail || 'Không thể lưu giọng đọc');

        closeVoiceModal();
        checkSystemStatus();
        showToast(`Đã khóa thành công giọng đọc: ${selectedVoiceId} (${data.provider || 'edge-tts'})`, 'success');
    } catch (err) {
        showToast('Lỗi khóa giọng đọc: ' + err.message, 'error');
    } finally {
        DOM.btnSaveVoice.disabled = false;
        DOM.btnSaveVoice.textContent = 'Khóa giọng đọc này';
    }
}

// ==========================================
// 7. Export Pipeline & Modal Controls
// ==========================================

let exportPollTimer = null;

async function handleStartExport() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo một dự án trước.', 'warning');
        return;
    }

    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung kịch bản trước khi xuất.', 'warning');
        return;
    }

    // Ensure latest changes are saved first
    await executeAutosave();

    // Check estimated duration and unverified claims for inline warnings in modal
    const { duration } = calculateStats(script);
    const claims = state.currentProject.claims || [];
    const unclearClaims = claims.filter(c => c.label === 'CHƯA RÕ');

    let warnings = [];
    if (duration < 60 || duration > 180) {
        warnings.push(`${iconSvg('alert-triangle', 'icon-sm')} Thời lượng ước tính: ${duration}s (khuyến nghị cho Shorts là 60–180s).`);
    }
    if (unclearClaims.length > 0) {
        warnings.push(`${iconSvg('alert-triangle', 'icon-sm')} Có ${unclearClaims.length} luận điểm chưa được chứng minh (nhãn "CHƯA RÕ").`);
    }

    // Open export modal into Pre-Export Audition Review state (R5.10)
    openModal(DOM.exportModal);
    if (DOM.exportPrecheckSection) DOM.exportPrecheckSection.classList.remove('hidden');
    DOM.exportProgressSection.classList.add('hidden');
    DOM.exportResultSection.classList.add('hidden');
    DOM.exportWarningBox.classList.add('hidden');

    // Reset Audition Player
    if (DOM.exportAuditionPlayer) {
        DOM.exportAuditionPlayer.pause();
        DOM.exportAuditionPlayer.classList.add('hidden');
        DOM.exportAuditionPlayer.src = '';
    }
    if (DOM.exportAuditionStatus) DOM.exportAuditionStatus.textContent = 'Chưa nghe thử';
    if (DOM.exportAuditionDuration) DOM.exportAuditionDuration.textContent = '';

    if (DOM.exportPrecheckWarning) {
        if (warnings.length > 0) {
            DOM.exportPrecheckWarning.innerHTML = warnings.join('<br>');
            DOM.exportPrecheckWarning.classList.remove('hidden');
        } else {
            DOM.exportPrecheckWarning.classList.add('hidden');
        }
    }
}

async function handleModalAudition() {
    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống.', 'warning');
        return;
    }

    DOM.btnModalPreviewAudio.disabled = true;
    DOM.btnModalPreviewAudio.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang tổng hợp audio đọc thử...`;
    if (DOM.exportAuditionStatus) DOM.exportAuditionStatus.textContent = 'Đang xử lý nhịp điệu & Audio FX...';

    try {
        const preset = DOM.presetSelector ? DOM.presetSelector.value : 'mystery';
        const res = await fetch('/api/tts/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                text: script,
                preset: preset,
                scope: 'full'
            })
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Lỗi đọc thử audio');
        }

        const data = await res.json();
        if (data.audio_url) {
            DOM.exportAuditionPlayer.src = data.audio_url;
            DOM.exportAuditionPlayer.classList.remove('hidden');
            DOM.exportAuditionPlayer.play().catch(e => console.log('Autoplay blocked:', e));
            if (DOM.exportAuditionDuration) DOM.exportAuditionDuration.innerHTML = `${iconSvg('clock', 'icon-sm')} ${data.duration.toFixed(1)}s`;
            if (DOM.exportAuditionStatus) DOM.exportAuditionStatus.innerHTML = `<span class="status-text-success">${iconSvg('check', 'icon-sm')} Đã sẵn sàng phát</span>`;
        }
    } catch (err) {
        showToast('Lỗi đọc thử: ' + err.message, 'error');
        if (DOM.exportAuditionStatus) DOM.exportAuditionStatus.textContent = 'Lỗi đọc thử';
    } finally {
        DOM.btnModalPreviewAudio.disabled = false;
        DOM.btnModalPreviewAudio.innerHTML = `${iconSvg('volume', 'icon-sm')} Đọc thử toàn bộ kịch bản`;
    }
}

function showExportFailure(message) {
    DOM.exportStepLabel.innerHTML = `${iconSvg('x', 'icon-sm')} ${escapeHtml(message)}`;
    DOM.exportProgressBar.classList.add('is-error');

    let retryBtn = document.getElementById('btn-retry-export');
    if (!retryBtn && DOM.exportProgressSection) {
        retryBtn = document.createElement('button');
        retryBtn.id = 'btn-retry-export';
        retryBtn.type = 'button';
        retryBtn.className = 'btn-primary btn-retry-export';
        retryBtn.innerHTML = `${iconSvg('refresh', 'icon-sm')} Thử xuất lại`;
        retryBtn.addEventListener('click', executeActualExport);
        DOM.exportProgressSection.appendChild(retryBtn);
    }
    if (retryBtn) {
        retryBtn.classList.remove('hidden');
    }
    showToast('Lỗi xuất Audio & Phụ đề: ' + message, 'error');
}

async function executeActualExport() {
    if (DOM.exportAuditionPlayer) {
        DOM.exportAuditionPlayer.pause();
    }

    if (DOM.exportPrecheckSection) DOM.exportPrecheckSection.classList.add('hidden');
    DOM.exportProgressSection.classList.remove('hidden');
    DOM.exportResultSection.classList.add('hidden');
    DOM.exportWarningBox.classList.add('hidden');
    const retryBtn = document.getElementById('btn-retry-export');
    if (retryBtn) retryBtn.classList.add('hidden');

    DOM.exportStepLabel.textContent = 'Đang khởi động tiến trình xuất...';
    DOM.exportProgressBar.style.width = '5%';
    DOM.exportProgressBar.classList.remove('is-error');
    DOM.exportProgressPercent.textContent = '5%';
    DOM.exportDurationInfo.textContent = '';

    try {
        const res = await fetch(`/api/projects/${state.currentProject.id}/export`, {
            method: 'POST'
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể bắt đầu xuất');
        }

        const data = await res.json();
        const jobId = data.job_id;

        // Poll export status
        pollExportProgress(state.currentProject.id, jobId);
    } catch (err) {
        showExportFailure(err.message);
    }
}

function pollExportProgress(projectId, jobId) {
    clearInterval(exportPollTimer);
    let pollFailures = 0;

    exportPollTimer = setInterval(async () => {
        try {
            const res = await fetch(`/api/projects/${projectId}/export-status/${jobId}`);
            if (!res.ok) throw new Error('Mất kết nối với tiến trình xuất');
            const job = await res.json();
            pollFailures = 0;

            // Update progress
            DOM.exportProgressBar.style.width = `${job.progress || 5}%`;
            DOM.exportProgressPercent.textContent = `${job.progress || 5}%`;
            DOM.exportStepLabel.textContent = job.step || 'Đang xử lý...';

            if (job.duration) {
                DOM.exportDurationInfo.textContent = `Thời lượng audio: ${job.duration.toFixed(1)}s`;
            }

            // Completed
            if (job.status === 'completed') {
                clearInterval(exportPollTimer);
                DOM.exportStepLabel.innerHTML = `${iconSvg('check', 'icon-sm')} Gói xuất đã sẵn sàng!`;
                DOM.exportProgressBar.style.width = '100%';
                DOM.exportProgressPercent.textContent = '100%';

                // Setup download links
                DOM.btnDownloadNarration.href = `/api/projects/${projectId}/narration`;
                DOM.btnDownloadSubtitles.href = `/api/projects/${projectId}/subtitles`;
                DOM.btnDownloadSources.href = `/api/projects/${projectId}/sources`;

                DOM.exportResultSection.classList.remove('hidden');

                // Refresh sidebar projects
                renderProjectsList();
            }

            // Failed
            if (job.status === 'failed') {
                clearInterval(exportPollTimer);
                showExportFailure(job.error || 'Quá trình xuất thất bại');
            }
        } catch (err) {
            console.error('Polling error:', err);
            pollFailures += 1;
            if (pollFailures >= 3) {
                clearInterval(exportPollTimer);
                showExportFailure(err.message || 'Mất kết nối với tiến trình xuất');
            }
        }
    }, 1000);
}

function cleanupExportModalState() {
    clearInterval(exportPollTimer);
    exportPollTimer = null;
    if (DOM.exportAuditionPlayer) {
        DOM.exportAuditionPlayer.pause();
    }
}

function closeExportModal() {
    cleanupExportModalState();
    closeModal(DOM.exportModal);
}

// ==========================================
// 7.5. Export History Functions (R5.8, R5.9)
// ==========================================

async function openExportHistoryModal() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo một dự án trước.', 'warning');
        return;
    }

    openModal(DOM.exportHistoryModal);
    DOM.exportHistoryList.innerHTML = `<div class="list-state list-loading">${iconSvg('loader', 'icon-sm')} <span>Đang tải lịch sử các bản audio...</span></div>`;

    try {
        const res = await fetch(`/api/projects/${state.currentProject.id}/exports`);
        if (!res.ok) throw new Error('Không thể tải lịch sử xuất.');
        const data = await res.json();
        const exports = data.exports || [];

        if (exports.length === 0) {
            DOM.exportHistoryList.innerHTML = `
                <div class="list-empty-box">
                    ${iconSvg('folder', 'icon-lg')}
                    <p><strong>Dự án này chưa có bản audio nào được xuất.</strong></p>
                    <small>Bấm "Xuất Audio &amp; Phụ đề" để tạo và lưu trữ bản đầu tiên.</small>
                </div>
            `;
            return;
        }

        DOM.exportHistoryList.innerHTML = '';
        exports.forEach((exp) => {
            const card = document.createElement('div');
            card.className = 'history-card';
            
            const dateStr = exp.created_at ? new Date(exp.created_at).toLocaleString('vi-VN') : 'Không rõ thời gian';
            const durationStr = exp.duration ? `${exp.duration}s` : 'N/A';
            const presetStr = exp.pacing_preset ? exp.pacing_preset.toUpperCase() : 'MYSTERY';
            const previewText = exp.script_preview || 'Không có bản xem trước kịch bản';

            const audioUrl = exp.audio_url || `/api/projects/${state.currentProject.id}/exports/${exp.id}/audio`;
            const srtUrl = exp.subtitles_url || `/api/projects/${state.currentProject.id}/exports/${exp.id}/subtitles`;
            const sourcesUrl = exp.sources_url || `/api/projects/${state.currentProject.id}/exports/${exp.id}/sources`;

            card.innerHTML = `
                <div class="history-card-header">
                    <div class="history-title-group">
                        <span class="history-job-id">#${escapeHtml(exp.id)}</span>
                        <span class="history-time">${iconSvg('clock', 'icon-sm')} ${escapeHtml(dateStr)}</span>
                    </div>
                    <div class="history-badges">
                        <span class="history-badge">${iconSvg('clock', 'icon-sm')} ${escapeHtml(durationStr)}</span>
                        <span class="history-badge history-badge-preset">${iconSvg('music', 'icon-sm')} ${escapeHtml(presetStr)}</span>
                    </div>
                </div>
                <div class="history-preview">"${escapeHtml(previewText)}"</div>
                <div class="history-actions">
                    <button class="btn-primary btn-compact btn-play-history">
                        ${iconSvg('play', 'icon-sm')} Nghe audio này
                    </button>
                    <div class="history-download-links">
                        <a href="${audioUrl}" download class="history-link-btn" title="Tải file audio của job này">${iconSvg('music', 'icon-sm')} .mp3</a>
                        <a href="${srtUrl}" download class="history-link-btn" title="Tải file phụ đề SRT của job này">${iconSvg('file-text', 'icon-sm')} .srt</a>
                        <a href="${sourcesUrl}" download class="history-link-btn" title="Tải file nguồn kiểm chứng của job này">${iconSvg('link', 'icon-sm')} sources.txt</a>
                    </div>
                </div>
            `;

            // Audio Playback isolated to this job
            const btnPlay = card.querySelector('.btn-play-history');
            if (btnPlay) {
                btnPlay.addEventListener('click', () => {
                    hideInEditorKaraoke();
                    DOM.audioPreviewBar.classList.remove('hidden');
                    if (DOM.audioPreviewTag) {
                        DOM.audioPreviewTag.textContent = 'Lịch sử xuất';
                        DOM.audioPreviewTag.classList.remove('generating');
                    }
                    DOM.audioPreviewLabel.textContent = `Bản audio #${exp.id} (${durationStr}) - ${dateStr}`;
                    DOM.audioPlayer.src = audioUrl;
                    DOM.audioPlayer.play().catch(e => console.log('Autoplay blocked:', e));
                });
            }

            DOM.exportHistoryList.appendChild(card);
        });

    } catch (err) {
        DOM.exportHistoryList.innerHTML = `
            <div class="list-state list-error">
                ${iconSvg('alert-triangle', 'icon-sm')}
                <span>Lỗi: ${escapeHtml(err.message)}</span>
                <button type="button" class="btn-secondary btn-compact btn-retry-list">Thử lại</button>
            </div>
        `;
        const retryBtn = DOM.exportHistoryList.querySelector('.btn-retry-list');
        if (retryBtn) retryBtn.addEventListener('click', openExportHistoryModal);
    }
}

function closeExportHistoryModal() {
    closeModal(DOM.exportHistoryModal);
}

// ==========================================
// Audio Enhancements FX (R2.12)
// ==========================================

async function openAudioFxModal() {
    openModal(DOM.audioFxModal);
    if (DOM.fxSaveStatus) DOM.fxSaveStatus.classList.add('hidden');
    try {
        const res = await fetch('/api/config/audio-enhancements');
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Không thể tải cấu hình Audio FX');
        }
        const data = await res.json();
        const enh = data.enhancements || {};
        if (DOM.fxCompression) DOM.fxCompression.checked = enh.compression !== false;
        if (DOM.fxMaleEq) DOM.fxMaleEq.checked = enh.male_eq !== false;
        if (DOM.fxDeesser) DOM.fxDeesser.checked = enh.deesser !== false;
        if (DOM.fxReverb) DOM.fxReverb.checked = enh.reverb !== false;
        if (DOM.fxLoudnorm) DOM.fxLoudnorm.checked = enh.loudnorm !== false;
    } catch (err) {
        console.error('Lỗi tải cấu hình FX:', err);
        showToast('Lỗi tải cấu hình Audio FX: ' + err.message, 'error');
    }
}

function closeAudioFxModal() {
    closeModal(DOM.audioFxModal);
}

async function saveAudioFxSettings() {
    const enhancements = {
        compression: DOM.fxCompression ? DOM.fxCompression.checked : true,
        male_eq: DOM.fxMaleEq ? DOM.fxMaleEq.checked : true,
        deesser: DOM.fxDeesser ? DOM.fxDeesser.checked : true,
        reverb: DOM.fxReverb ? DOM.fxReverb.checked : true,
        loudnorm: DOM.fxLoudnorm ? DOM.fxLoudnorm.checked : true
    };

    DOM.btnSaveAudioFx.disabled = true;
    DOM.btnSaveAudioFx.textContent = 'Đang lưu...';

    try {
        const res = await fetch('/api/config/audio-enhancements', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enhancements })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể lưu cài đặt âm thanh');
        }
        if (DOM.fxSaveStatus) DOM.fxSaveStatus.classList.remove('hidden');
        setTimeout(() => {
            if (DOM.fxSaveStatus) DOM.fxSaveStatus.classList.add('hidden');
        }, 2500);
    } catch (err) {
        showToast('Lỗi khi lưu cấu hình âm thanh: ' + err.message, 'error');
    } finally {
        DOM.btnSaveAudioFx.disabled = false;
        DOM.btnSaveAudioFx.textContent = 'Lưu cấu hình';
    }
}

// ==========================================
// Paragraph Takes & Multi-Take Selector (R2.11)
// ==========================================

let takesParagraphs = [];
let currentTakeParaIndex = 0;

function getScriptParagraphs() {
    const fullText = DOM.scriptEditor.value.trim();
    if (!fullText) return [];
    let paras = fullText.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 0);
    if (paras.length <= 1 && fullText.includes('\n')) {
        paras = fullText.split('\n').map(p => p.trim()).filter(p => p.length > 0);
    }
    return paras.length > 0 ? paras : [fullText];
}

async function openParagraphTakesModal() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo một dự án trước.', 'warning');
        return;
    }

    takesParagraphs = getScriptParagraphs();
    if (takesParagraphs.length === 0) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung kịch bản trước khi tạo bản thu.', 'warning');
        return;
    }

    // Determine current paragraph at cursor
    const cursor = DOM.scriptEditor.selectionStart || 0;
    const textBefore = DOM.scriptEditor.value.substring(0, cursor);
    const beforeCount = (textBefore.match(/\n\s*\n/g) || []).length;
    currentTakeParaIndex = Math.min(beforeCount, takesParagraphs.length - 1);

    // Populate dropdown
    DOM.takesParagraphSelect.innerHTML = '';
    takesParagraphs.forEach((para, idx) => {
        const opt = document.createElement('option');
        opt.value = idx;
        const words = para.split(/\s+/).filter(Boolean).length;
        const excerpt = para.length > 30 ? para.substring(0, 30) + '...' : para;
        opt.textContent = `Đoạn ${idx + 1} (${words} từ): "${excerpt}"`;
        if (idx === currentTakeParaIndex) opt.selected = true;
        DOM.takesParagraphSelect.appendChild(opt);
    });

    updateTakesParaPreview();
    openModal(DOM.paragraphTakesModal);
    await loadParagraphTakes(currentTakeParaIndex);
}

function updateTakesParaPreview() {
    const paraText = takesParagraphs[currentTakeParaIndex] || '';
    DOM.takesParaPreview.value = paraText;
}

function closeParagraphTakesModal() {
    closeModal(DOM.paragraphTakesModal);
}

async function loadParagraphTakes(paraIndex) {
    DOM.paragraphTakesList.innerHTML = `<div class="list-state list-loading">${iconSvg('loader', 'icon-sm')} <span>Đang tải danh sách bản thu...</span></div>`;

    try {
        const res = await fetch(`/api/projects/${state.currentProject.id}/paragraph-takes/${paraIndex}`);
        if (!res.ok) throw new Error('Không thể tải danh sách bản thu');
        const data = await res.json();
        const takes = data.takes || [];

        renderParagraphTakes(takes, paraIndex);
    } catch (err) {
        DOM.paragraphTakesList.innerHTML = `
            <div class="list-state list-error">
                ${iconSvg('alert-triangle', 'icon-sm')}
                <span>Lỗi: ${escapeHtml(err.message)}</span>
                <button type="button" class="btn-secondary btn-compact btn-retry-list">Thử lại</button>
            </div>
        `;
        const retryBtn = DOM.paragraphTakesList.querySelector('.btn-retry-list');
        if (retryBtn) retryBtn.addEventListener('click', () => loadParagraphTakes(paraIndex));
    }
}

function renderParagraphTakes(takes, paraIndex) {
    DOM.paragraphTakesList.innerHTML = '';
    if (takes.length === 0) {
        DOM.paragraphTakesList.innerHTML = `
            <div class="empty-dashed-box">
                Chưa có bản thu nào cho đoạn này.<br>
                Bấm <strong>"Tạo Take mới cho đoạn này"</strong> để thu âm giọng đọc và lưu take (tối đa 4 bản).
            </div>
        `;
        return;
    }

    takes.forEach((t) => {
        const card = document.createElement('div');
        card.className = `take-card ${t.is_selected ? 'is-selected' : ''}`;

        const timeStr = t.created_at ? new Date(t.created_at).toLocaleTimeString() : '';

        card.innerHTML = `
            <div class="take-header">
                <span class="take-title">
                    Take #${t.take_number}
                    ${t.is_selected ? `<span class="take-badge-selected">${iconSvg('star', 'icon-sm')} Bản chính đang chọn</span>` : ''}
                </span>
                <span class="take-meta">${iconSvg('clock', 'icon-sm')} ${t.duration ? t.duration.toFixed(1) : 0}s &bull; ${timeStr}</span>
            </div>
            <div class="take-audio-wrapper">
                <audio class="take-audio-player" controls preload="none" src="${t.audio_url}"></audio>
            </div>
            <div class="take-actions">
                <button class="take-select-btn ${t.is_selected ? 'active' : ''}">
                    ${t.is_selected ? `${iconSvg('check', 'icon-sm')} Đang chọn làm bản phát` : `${iconSvg('star', 'icon-sm')} Chọn Take này`}
                </button>
            </div>
        `;

        const selectBtn = card.querySelector('.take-select-btn');
        if (!t.is_selected) {
            selectBtn.addEventListener('click', async () => {
                await selectParagraphTake(paraIndex, t.id);
            });
        }

        DOM.paragraphTakesList.appendChild(card);
    });
}

async function generateNewTake() {
    if (!state.currentProject) return;
    const text = takesParagraphs[currentTakeParaIndex];
    if (!text) {
        showToast('Đoạn văn bản đang trống.', 'warning');
        return;
    }

    DOM.btnGenerateNewTake.disabled = true;
    DOM.takesLoading.classList.remove('hidden');

    try {
        const preset = DOM.presetSelector ? DOM.presetSelector.value : 'mystery';
        const res = await fetch('/api/tts/paragraph-take', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                project_id: state.currentProject.id,
                paragraph_index: currentTakeParaIndex,
                text: text,
                preset: preset
            })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể tạo bản thu mới.');
        }

        const data = await res.json();
        renderParagraphTakes(data.takes, currentTakeParaIndex);
    } catch (err) {
        showToast('Lỗi tạo take mới: ' + err.message, 'error');
    } finally {
        DOM.btnGenerateNewTake.disabled = false;
        DOM.takesLoading.classList.add('hidden');
    }
}

async function selectParagraphTake(paraIndex, takeId) {
    try {
        const res = await fetch(`/api/projects/${state.currentProject.id}/paragraph-takes/${paraIndex}/select?take_id=${takeId}`, {
            method: 'PUT'
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể chọn Take.');
        }
        const data = await res.json();
        renderParagraphTakes(data.takes, paraIndex);
    } catch (err) {
        showToast('Lỗi chọn take: ' + err.message, 'error');
    }
}

// ==========================================
// 8. Gemini Writing Assistant Actions (R3)
// ==========================================

async function handleSuggestNext() {
    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung hiện tại để Gemini gợi ý đoạn tiếp theo.', 'warning');
        return;
    }

    const notes = DOM.aiNotes ? DOM.aiNotes.value.trim() : '';
    const origText = DOM.btnSuggestNext.innerHTML;
    DOM.btnSuggestNext.disabled = true;
    DOM.btnSuggestNext.innerHTML = `<strong>${iconSvg('loader', 'icon-sm')} Đang suy nghĩ...</strong><small>Gemini đang tạo 3 ý tưởng nối tiếp</small>`;

    try {
        const res = await fetch('/api/gemini/suggest-next', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ script, notes })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể tạo gợi ý từ Gemini');
        }

        const data = await res.json();
        const suggestions = data.suggestions || [];

        DOM.suggestionsList.innerHTML = '';
        suggestions.forEach((text, idx) => {
            const card = document.createElement('div');
            card.className = 'btn-card suggestion-card';
            card.innerHTML = `
                <div class="suggestion-card-title">Lựa chọn ${idx + 1}:</div>
                <div class="suggestion-card-text">${escapeHtml(text)}</div>
                <button class="btn-primary btn-compact">${iconSvg('plus', 'icon-sm')} Chèn đoạn này</button>
            `;

            card.addEventListener('click', () => {
                const current = DOM.scriptEditor.value.trim();
                DOM.scriptEditor.value = current ? `${current}\n\n${text}` : text;
                updateStatsDisplay();
                scheduleAutosave();
                closeModal(DOM.suggestionsModal);
            });

            DOM.suggestionsList.appendChild(card);
        });

        openModal(DOM.suggestionsModal);
    } catch (err) {
        showToast('Lỗi gợi ý: ' + err.message, 'error');
    } finally {
        DOM.btnSuggestNext.disabled = false;
        DOM.btnSuggestNext.innerHTML = origText;
    }
}

async function handleRewriteScript() {
    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung trước khi yêu cầu viết lại.', 'warning');
        return;
    }

    const notes = DOM.aiNotes ? DOM.aiNotes.value.trim() : '';
    const targetDuration = state.currentProject ? state.currentProject.target_duration : 90;
    const origText = DOM.btnRewriteScript.innerHTML;
    DOM.btnRewriteScript.disabled = true;
    DOM.btnRewriteScript.innerHTML = `<strong>${iconSvg('loader', 'icon-sm')} Đang viết lại...</strong><small>Đang tối ưu cấu trúc và nhịp kể</small>`;

    try {
        const res = await fetch('/api/gemini/rewrite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ script, notes, target_duration: targetDuration })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể viết lại kịch bản');
        }

        const data = await res.json();
        DOM.rewriteOriginal.value = data.original || script;
        DOM.rewriteResult.value = data.rewritten || '';

        openModal(DOM.rewriteModal);
    } catch (err) {
        showToast('Lỗi viết lại: ' + err.message, 'error');
    } finally {
        DOM.btnRewriteScript.disabled = false;
        DOM.btnRewriteScript.innerHTML = origText;
    }
}

function handleApplyRewrite() {
    const rewritten = DOM.rewriteResult.value.trim();
    if (rewritten) {
        DOM.scriptEditor.value = rewritten;
        updateStatsDisplay();
        scheduleAutosave();
    }
    closeModal(DOM.rewriteModal);
}

function handleOpenOutlineModal() {
    const sel = DOM.scriptEditor.value.substring(DOM.scriptEditor.selectionStart, DOM.scriptEditor.selectionEnd).trim();
    DOM.outlineTopic.value = sel || '';
    DOM.outlineLoading.classList.add('hidden');
    DOM.outlineResultSection.classList.add('hidden');
    DOM.btnApplyOutline.classList.add('hidden');
    openModal(DOM.outlineModal);
}

async function handleGenerateOutline() {
    const topic = DOM.outlineTopic.value.trim();
    if (!topic) {
        showToast('Vui lòng nhập chủ đề hoặc sự thật cần tạo kịch bản.', 'warning');
        return;
    }

    const notes = DOM.aiNotes ? DOM.aiNotes.value.trim() : '';
    const duration = parseInt(DOM.outlineDuration.value) || 90;

    DOM.outlineLoading.classList.remove('hidden');
    DOM.outlineResultSection.classList.add('hidden');
    DOM.btnApplyOutline.classList.add('hidden');
    DOM.btnGenerateOutline.disabled = true;

    try {
        const res = await fetch('/api/gemini/outline', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic, notes, target_duration: duration })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể dựng khung kịch bản');
        }

        const data = await res.json();
        DOM.outlineResult.value = data.draft || '';
        DOM.outlineResultSection.classList.remove('hidden');
        DOM.btnApplyOutline.classList.remove('hidden');
    } catch (err) {
        showToast('Lỗi tạo khung: ' + err.message, 'error');
    } finally {
        DOM.outlineLoading.classList.add('hidden');
        DOM.btnGenerateOutline.disabled = false;
    }
}

async function handleApplyOutline() {
    const draft = DOM.outlineResult.value.trim();
    if (draft) {
        const proceed = DOM.scriptEditor.value.trim() === '' || await confirmDialog('Thay thế nội dung kịch bản hiện tại bằng kịch bản vừa dựng?', {
            title: 'Áp dụng kịch bản phác thảo',
            confirmText: 'Thay thế'
        });
        if (proceed) {
            DOM.scriptEditor.value = draft;
            updateStatsDisplay();
            scheduleAutosave();
        }
    }
    closeModal(DOM.outlineModal);
}

async function handleAutoPace() {
    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung kịch bản trước khi thêm nhịp.', 'warning');
        return;
    }

    const origText = DOM.btnAutoPace.innerHTML;
    DOM.btnAutoPace.disabled = true;
    DOM.btnAutoPace.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang phân tích nhịp...`;

    try {
        const res = await fetch('/api/gemini/auto-pace', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ script })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể tự động thêm nhịp điệu');
        }

        const data = await res.json();
        DOM.autoPaceOriginal.value = data.original || script;
        DOM.autoPaceResult.value = data.paced || '';

        openModal(DOM.autoPaceModal);
    } catch (err) {
        showToast('Lỗi thêm nhịp điệu: ' + err.message, 'error');
    } finally {
        DOM.btnAutoPace.disabled = false;
        DOM.btnAutoPace.innerHTML = origText;
    }
}

function handleApplyAutoPace() {
    const paced = DOM.autoPaceResult.value.trim();
    if (paced) {
        DOM.scriptEditor.value = paced;
        updateStatsDisplay();
        scheduleAutosave();
    }
    closeModal(DOM.autoPaceModal);
}

// ==========================================
// 8.5. Fact Checking Actions (R4)
// ==========================================

function renderClaimsList(claims) {
    if (!DOM.claimsList) return;
    DOM.claimsList.innerHTML = '';

    const fcMeta = state.currentProject && state.currentProject.factcheck_result;
    const noticeText = fcMeta && fcMeta.notice ? String(fcMeta.notice).trim() : '';

    if (DOM.factcheckDisclaimer) {
        const span = DOM.factcheckDisclaimer.querySelector('span');
        if (span) {
            const defaultMsg = 'Nhãn kiểm chứng là gợi ý từ AI. Hãy bấm mở link để đối chiếu trực tiếp. Bạn có thể tự đổi nhãn hoặc thêm link nguồn cho mỗi luận điểm.';
            span.textContent = noticeText ? `${noticeText} ${defaultMsg}` : defaultMsg;
        }
        if ((claims && claims.length > 0) || noticeText) {
            DOM.factcheckDisclaimer.classList.remove('hidden');
        } else {
            DOM.factcheckDisclaimer.classList.add('hidden');
        }
    }

    if (!claims || claims.length === 0) {
        const emptyMsg = noticeText
            ? escapeHtml(noticeText)
            : 'Bấm "Bóc tách &amp; Kiểm chứng" để phân tích các luận điểm và nguồn tài liệu tham khảo.';
        DOM.claimsList.innerHTML = `<p class="empty-hint">${emptyMsg}</p>`;
        return;
    }

    claims.forEach((claim, idx) => {
        const isProven = claim.label === 'ĐÃ CHỨNG MINH';
        const card = document.createElement('div');
        card.className = `claim-card ${isProven ? 'status-proven' : 'status-unclear'}`;

        const urlsHtml = (claim.urls && claim.urls.length > 0)
            ? claim.urls.map(u => `<a class="claim-url-link" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${iconSvg('link', 'icon-sm')} ${escapeHtml(u)}</a>`).join('')
            : '<span class="claim-empty-url">Chưa có link nguồn tài liệu</span>';

        card.innerHTML = `
            <div class="claim-header">
                <span class="claim-badge ${isProven ? 'badge-proven' : 'badge-unclear'}">${escapeHtml(claim.label)}</span>
                <select class="claim-label-select" title="Ghi đè nhãn thủ công (R4.7)">
                    <option value="ĐÃ CHỨNG MINH" ${isProven ? 'selected' : ''}>ĐÃ CHỨNG MINH</option>
                    <option value="CHƯA RÕ" ${!isProven ? 'selected' : ''}>CHƯA RÕ</option>
                </select>
            </div>
            <div class="claim-text">${escapeHtml(claim.text || '')}</div>
            <div class="claim-sentence-ref" title="Bấm để tô sáng câu này trong kịch bản">
                ${iconSvg('search', 'icon-sm')} <span>Trích: "${escapeHtml(claim.sentence || '')}"</span>
            </div>
            <div class="claim-evidence">
                ${iconSvg('lightbulb', 'icon-sm')} ${escapeHtml(claim.evidence || '')}
                ${claim.quote ? `<div class="claim-quote">“${escapeHtml(claim.quote)}”</div>` : ''}
                ${claim.read_this_part ? `<div class="claim-read-part">${iconSvg('book', 'icon-sm')} Phần cần đọc: ${escapeHtml(claim.read_this_part)}</div>` : ''}
            </div>
            <div class="claim-urls-section">
                <div class="claim-urls-label">Nguồn kiểm chứng:</div>
                <div class="claim-urls-list">${urlsHtml}</div>
                <div class="claim-url-input-row">
                    <input type="text" class="input-new-url" placeholder="Thêm link nguồn (https://...)">
                    <button class="btn-secondary btn-add-url">+ Thêm</button>
                </div>
            </div>
            ${!isProven ? `<button class="btn-rewrite-safe" data-id="${claim.id}">${iconSvg('shield', 'icon-sm')} Sửa câu này cho an toàn</button>` : ''}
        `;

        // Click to highlight sentence in scriptEditor (R4.5)
        const refSentence = card.querySelector('.claim-sentence-ref');
        if (refSentence) {
            refSentence.addEventListener('click', () => {
                highlightSentenceInEditor(claim.sentence);
            });
        }

        // Manual label override (R4.7)
        const labelSelect = card.querySelector('.claim-label-select');
        if (labelSelect) {
            labelSelect.addEventListener('change', () => {
                claim.label = labelSelect.value;
                saveProjectClaims();
                renderClaimsList(state.currentProject.claims);
            });
        }

        // Add custom URL (R4.7)
        const inputUrl = card.querySelector('.input-new-url');
        const btnAddUrl = card.querySelector('.btn-add-url');
        if (btnAddUrl && inputUrl) {
            btnAddUrl.addEventListener('click', () => {
                const val = inputUrl.value.trim();
                if (val) {
                    if (!claim.urls) claim.urls = [];
                    claim.urls.push(val);
                    inputUrl.value = '';
                    saveProjectClaims();
                    renderClaimsList(state.currentProject.claims);
                }
            });
        }

        // Safe rewrite button (R4.6)
        const btnSafe = card.querySelector('.btn-rewrite-safe');
        if (btnSafe) {
            btnSafe.addEventListener('click', () => {
                handleSafeRewrite(claim);
            });
        }

        DOM.claimsList.appendChild(card);
    });
}

function highlightSentenceInEditor(sentence) {
    if (!sentence || !DOM.scriptEditor) return;
    const text = DOM.scriptEditor.value;
    const cleanSentence = sentence.trim();
    let idx = text.indexOf(cleanSentence);

    // If exact match not found (e.g. markup tags inside), search by key words
    if (idx === -1) {
        const words = cleanSentence.split(/\s+/).filter(w => w.length > 3);
        if (words.length > 0) {
            idx = text.indexOf(words[0]);
        }
    }

    if (idx !== -1) {
        DOM.scriptEditor.focus();
        DOM.scriptEditor.setSelectionRange(idx, idx + cleanSentence.length);
        const linesBefore = text.substring(0, idx).split('\n').length;
        const computed = window.getComputedStyle(DOM.scriptEditor);
        let lineHeight = parseFloat(computed.lineHeight);
        if (isNaN(lineHeight)) {
            const fontSize = parseFloat(computed.fontSize) || 16;
            lineHeight = fontSize * 1.65;
        }
        DOM.scriptEditor.scrollTop = Math.max(0, (linesBefore - 2) * lineHeight);
    }
}

async function saveProjectClaims() {
    if (!state.currentProject) return;
    try {
        const res = await fetch(`/api/projects/${state.currentProject.id}/claims`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ claims: state.currentProject.claims || [] })
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Không thể lưu thay đổi kiểm chứng');
        }
    } catch (err) {
        console.error('Error saving claims:', err);
        showToast('Lỗi lưu danh sách kiểm chứng: ' + err.message, 'error');
    }
}

function insertTextAtCursor(input, textToInsert) {
    if (!input) return;
    const start = input.selectionStart || input.value.length;
    const end = input.selectionEnd || input.value.length;
    const val = input.value;
    input.value = val.substring(0, start) + textToInsert + val.substring(end);
    input.selectionStart = input.selectionEnd = start + textToInsert.length;
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

function renderHypothesisView(data) {
    if (!DOM.claimsList) return;
    DOM.claimsList.innerHTML = '';
    if (DOM.factcheckDisclaimer) DOM.factcheckDisclaimer.classList.remove('hidden');

    const consensusMap = {
        'SOLVED': { text: 'ĐÃ CÓ LỜI GIẢI', cls: 'consensus-solved' },
        'LEADING_THEORY_EXISTS': { text: 'CÓ GIẢ THUYẾT CHỦ ĐẠO', cls: 'consensus-leading' },
        'OPEN_DEBATE': { text: 'ĐANG TRANH LUẬN MỞ', cls: 'consensus-debate' },
        'UNKNOWN': { text: 'HOÀN TOÀN BÍ ẨN', cls: 'consensus-unknown' }
    };
    const cons = consensusMap[data.scientific_consensus] || { text: data.scientific_consensus || 'CHƯA RÕ', cls: 'consensus-debate' };

    const container = document.createElement('div');
    container.className = 'hypothesis-view';

    const headerHtml = `
        <div class="hypo-summary-card">
            <div class="hypo-summary-head">
                <span class="hypo-consensus-badge ${cons.cls}">
                    ${iconSvg('scale', 'icon-sm')} Đồng thuận: ${escapeHtml(cons.text)}
                </span>
                <span class="hypo-verdict">
                    Đánh giá: <strong>${escapeHtml(data.overall_verdict || 'SAFE_TO_USE')}</strong>
                </span>
            </div>
            ${data.summary ? `<div class="hypo-summary-text">${escapeHtml(data.summary)}</div>` : ''}
        </div>
    `;

    let safeWordingHtml = '';
    if (data.safe_wording_for_video && data.safe_wording_for_video.length > 0) {
        safeWordingHtml = `
            <div class="safe-wording-box">
                <div class="safe-wording-title">
                    ${iconSvg('shield', 'icon-sm')} Gợi ý cách dùng từ an toàn cho video (Bấm để chèn):
                </div>
                <div class="safe-wording-list">
                    ${data.safe_wording_for_video.map(w => `
                        <button type="button" class="btn-insert-wording" data-wording="${escapeHtml(w)}">
                            + "${escapeHtml(w)}"
                        </button>
                    `).join('')}
                </div>
            </div>
        `;
    }

    let factsHtml = '';
    const facts = data.established_facts || [];
    if (facts.length > 0) {
        factsHtml = `
            <div>
                <div class="hypo-section-title is-success">
                    ${iconSvg('pin', 'icon-sm')} Sự thật đã quan sát &amp; chứng minh (${facts.length}):
                </div>
                <div class="hypo-list">
                    ${facts.map(f => {
                        const s = (f.sources && f.sources[0]) || {};
                        return `
                            <div class="hypo-card is-established">
                                <div class="hypo-card-title">${escapeHtml(f.fact || '')}</div>
                                ${s.url ? `<div class="hypo-source-row"><a class="claim-url-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${iconSvg('link', 'icon-sm')} ${escapeHtml(s.site_name || s.url)}</a></div>` : ''}
                                ${s.quote ? `<div class="claim-quote">“${escapeHtml(s.quote)}”</div>` : ''}
                                ${s.read_this_part ? `<div class="claim-read-part">${iconSvg('book', 'icon-sm')} Đọc: ${escapeHtml(s.read_this_part)}</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    let hyposHtml = '';
    const hypos = data.hypotheses || [];
    if (hypos.length > 0) {
        hyposHtml = `
            <div>
                <div class="hypo-section-title is-warning">
                    ${iconSvg('lightbulb', 'icon-sm')} Các giả thuyết khoa học đang cạnh tranh (${hypos.length}):
                </div>
                <div class="hypo-list">
                    ${hypos.map(h => {
                        const supMap = {
                            'LEADING': { text: 'CHỦ ĐẠO', cls: 'support-leading' },
                            'COMPETING': { text: 'CẠNH TRANH', cls: 'support-competing' },
                            'MINORITY': { text: 'THIỂU SỐ', cls: 'support-minority' },
                            'FRINGE': { text: 'NGOẠI VI / BỊ BÁC', cls: 'support-fringe' }
                        };
                        const badge = supMap[h.support_level] || { text: h.support_level || 'GIẢ THUYẾT', cls: 'support-minority' };
                        const s = (h.sources && h.sources[0]) || {};
                        return `
                            <div class="hypo-card ${badge.cls}">
                                <div class="hypo-card-head">
                                    <span class="hypo-card-title">${escapeHtml(h.name || '')}</span>
                                    <span class="hypo-support-badge ${badge.cls}">${escapeHtml(badge.text)}</span>
                                </div>
                                <div class="hypo-meta">
                                    Đề xuất: <strong>${escapeHtml(h.proposed_by || 'Nhà nghiên cứu')}</strong> ${h.year ? `(${escapeHtml(h.year)})` : ''}
                                </div>
                                ${h.evidence_for ? `<div class="hypo-evidence-for">${iconSvg('check', 'icon-sm')} <strong>Ủng hộ:</strong> ${escapeHtml(h.evidence_for)}</div>` : ''}
                                ${h.evidence_against ? `<div class="hypo-evidence-against">${iconSvg('x', 'icon-sm')} <strong>Chống lại:</strong> ${escapeHtml(h.evidence_against)}</div>` : ''}
                                ${s.url ? `<div class="hypo-source-row"><a class="claim-url-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${iconSvg('link', 'icon-sm')} ${escapeHtml(s.site_name || s.url)}</a></div>` : ''}
                                ${s.quote ? `<div class="claim-quote">“${escapeHtml(s.quote)}”</div>` : ''}
                                ${s.read_this_part ? `<div class="claim-read-part">${iconSvg('book', 'icon-sm')} Đọc: ${escapeHtml(s.read_this_part)}</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    container.innerHTML = headerHtml + safeWordingHtml + factsHtml + hyposHtml;
    DOM.claimsList.appendChild(container);

    container.querySelectorAll('.btn-insert-wording').forEach(btn => {
        btn.addEventListener('click', () => {
            const wording = btn.getAttribute('data-wording');
            if (wording && DOM.scriptEditor) {
                insertTextAtCursor(DOM.scriptEditor, ` ${wording} `);
            }
        });
    });
}

async function handleCheckFacts() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo dự án trước khi kiểm chứng.', 'warning');
        return;
    }

    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung trước khi kiểm chứng.', 'warning');
        return;
    }

    // Ensure autosave first
    await executeAutosave();

    DOM.btnCheckFacts.disabled = true;
    DOM.btnCheckFacts.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang kiểm chứng...`;
    if (DOM.factcheckLoading) DOM.factcheckLoading.classList.remove('hidden');

    try {
        const mode = state.factcheckMode || 'fact';
        const res = await fetch(`/api/projects/${state.currentProject.id}/factcheck?mode=${mode}`, {
            method: 'POST'
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể kiểm chứng kịch bản');
        }

        const data = await res.json();
        state.currentProject.claims = data.claims || [];
        state.currentProject.factcheck_result = data;

        if (data.mode === 'hypothesis' || data.type === 'HYPOTHESIS') {
            try {
                localStorage.setItem(`fc_hypo_${state.currentProject.id}`, JSON.stringify(data));
            } catch (_) {}
            renderHypothesisView(data);
        } else {
            renderClaimsList(state.currentProject.claims);
        }
    } catch (err) {
        showToast('Lỗi kiểm chứng: ' + err.message, 'error');
        if (DOM.claimsList) {
            DOM.claimsList.innerHTML = `
                <div class="list-state list-error">
                    ${iconSvg('alert-triangle', 'icon-sm')}
                    <span>Lỗi kiểm chứng: ${escapeHtml(err.message)}</span>
                    <button type="button" class="btn-secondary btn-compact btn-retry-list">Thử lại</button>
                </div>
            `;
            const retryBtn = DOM.claimsList.querySelector('.btn-retry-list');
            if (retryBtn) retryBtn.addEventListener('click', handleCheckFacts);
        }
    } finally {
        DOM.btnCheckFacts.disabled = false;
        DOM.btnCheckFacts.innerHTML = `${iconSvg('search', 'icon-sm')} Bóc tách &amp; Kiểm chứng`;
        if (DOM.factcheckLoading) DOM.factcheckLoading.classList.add('hidden');
    }
}

let currentSafeClaim = null;

async function handleSafeRewrite(claim) {
    currentSafeClaim = claim;
    DOM.safeOrigSentence.value = claim.sentence || claim.text;
    DOM.safeNewSentence.value = 'Đang phân tích câu an toàn...';
    DOM.btnApplySafeRewrite.disabled = true;
    openModal(DOM.safeRewriteModal);

    try {
        const res = await fetch('/api/factcheck/rewrite-sentence', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                claim_text: claim.text,
                sentence: claim.sentence || claim.text,
                reason: claim.evidence || ''
            })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Không thể viết lại câu an toàn');
        }

        const data = await res.json();
        DOM.safeNewSentence.value = data.safe_sentence || '';
        DOM.btnApplySafeRewrite.disabled = false;
    } catch (err) {
        DOM.safeNewSentence.value = 'Lỗi: ' + err.message;
    }
}

function handleApplySafeRewrite() {
    if (!currentSafeClaim) return;
    const oldSentence = DOM.safeOrigSentence.value.trim();
    const newSentence = DOM.safeNewSentence.value.trim();

    if (newSentence && oldSentence) {
        const editorText = DOM.scriptEditor.value;
        if (editorText.includes(oldSentence)) {
            DOM.scriptEditor.value = editorText.replace(oldSentence, newSentence);
        } else {
            DOM.scriptEditor.value += `\n\n${newSentence}`;
        }
        currentSafeClaim.sentence = newSentence;
        saveProjectClaims();
        updateStatsDisplay();
        scheduleAutosave();
        renderClaimsList(state.currentProject.claims);
    }
    closeModal(DOM.safeRewriteModal);
}

// ==========================================
// 9. Utility Functions
// ==========================================

async function handleEvaluateImpact() {
    const scriptText = DOM.scriptEditor ? DOM.scriptEditor.value : '';
    if (!scriptText.trim()) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung để đánh giá impact.', 'warning');
        return;
    }

    if (DOM.impactLoading) DOM.impactLoading.classList.remove('hidden');
    if (DOM.impactError) {
        DOM.impactError.classList.add('hidden');
        DOM.impactError.textContent = '';
    }
    if (DOM.impactResults) DOM.impactResults.classList.add('hidden');
    openModal(DOM.impactModal);

    if (DOM.btnEvaluateImpact) DOM.btnEvaluateImpact.disabled = true;
    try {
        const res = await fetch('/api/scripts/impact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: scriptText })
        });
        const data = await res.json();
        if (!res.ok || data.error) {
            const msg = data.error_message || data.detail || 'Không thể đánh giá kịch bản lúc này.';
            if (DOM.impactError) {
                DOM.impactError.textContent = msg;
                DOM.impactError.classList.remove('hidden');
            }
            return;
        }
        renderImpactResults(data);
    } catch (err) {
        if (DOM.impactError) {
            DOM.impactError.textContent = `Lỗi kết nối khi đánh giá impact: ${err.message}`;
            DOM.impactError.classList.remove('hidden');
        }
    } finally {
        if (DOM.impactLoading) DOM.impactLoading.classList.add('hidden');
        if (DOM.btnEvaluateImpact) DOM.btnEvaluateImpact.disabled = false;
    }
}

function renderImpactResults(data) {
    if (!DOM.impactResults) return;
    const overall = Number(data.overall ?? 0);
    if (DOM.impactOverallScore) DOM.impactOverallScore.textContent = overall.toFixed(1);

    if (DOM.impactVerdict) {
        DOM.impactVerdict.textContent = data.verdict || '';
        DOM.impactVerdict.className = 'impact-verdict';
        if (overall >= 8.0) DOM.impactVerdict.classList.add('verdict-strong');
        else if (overall >= 6.0) DOM.impactVerdict.classList.add('verdict-good');
        else DOM.impactVerdict.classList.add('verdict-rework');
    }

    if (DOM.impactReadability) {
        DOM.impactReadability.textContent = data.readability_grade !== null && data.readability_grade !== undefined
            ? `Readability (Flesch-Kincaid): Grade ${data.readability_grade}`
            : 'Readability: N/A';
    }

    if (DOM.impactCriteriaList) {
        const criteria = Array.isArray(data.criteria) ? data.criteria : [];
        DOM.impactCriteriaList.innerHTML = criteria.map((c) => {
            const score = Math.max(0, Math.min(10, Number(c.score ?? 0)));
            return `
                <div class="impact-criterion-row">
                    <div class="impact-criterion-head">
                        <span class="impact-criterion-name">${escapeHtml(c.name || '')}</span>
                        <span class="impact-criterion-score">${score.toFixed(1)} / 10</span>
                    </div>
                    <progress class="impact-bar-track" max="10" value="${score}"></progress>
                    <div class="impact-criterion-note">${escapeHtml(c.note || '')}</div>
                </div>
            `;
        }).join('');
    }

    if (DOM.impactStrengthsList) {
        const strengths = Array.isArray(data.strengths) ? data.strengths : [];
        DOM.impactStrengthsList.innerHTML = strengths.length
            ? strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('')
            : '<li class="empty-state">Chưa ghi nhận điểm mạnh nổi bật.</li>';
    }

    if (DOM.impactRisksList) {
        const risks = Array.isArray(data.risks) ? data.risks : [];
        DOM.impactRisksList.innerHTML = risks.length
            ? risks.map((r) => `<li><code class="impact-quote">${escapeHtml(r.line || '')}</code><span>${escapeHtml(r.issue || '')}</span></li>`).join('')
            : '<li class="empty-state">Không phát hiện rủi ro lớn.</li>';
    }

    if (DOM.impactFixesList) {
        const fixes = Array.isArray(data.fixes) ? data.fixes : [];
        DOM.impactFixesList.innerHTML = fixes.length
            ? fixes.map((f) => `<li><code class="impact-quote">${escapeHtml(f.line || '')}</code><span>${escapeHtml(f.suggestion || '')}</span></li>`).join('')
            : '<li class="empty-state">Không có đề xuất chỉnh sửa thêm.</li>';
    }

    DOM.impactResults.classList.remove('hidden');
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// Tab Switching
function setupTabs() {
    DOM.tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');

            DOM.tabButtons.forEach(b => b.classList.remove('active'));
            DOM.tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            const targetEl = document.getElementById(targetTab);
            if (targetEl) targetEl.classList.add('active');
        });
    });
}

// Phase 15: Collapsible sidebar/panel, pacing "more" toggle.
// (The workflow steps bar was removed in Phase 15.2 at the user's request.)
function setupWorkflowUI() {
    const layout = document.querySelector('.app-layout');

    const sidebarToggle = document.getElementById('btn-toggle-sidebar');
    if (sidebarToggle && layout) {
        sidebarToggle.addEventListener('click', () => layout.classList.toggle('sidebar-collapsed'));
    }

    const panelToggle = document.getElementById('btn-toggle-panel');
    if (panelToggle && layout) {
        panelToggle.addEventListener('click', () => layout.classList.toggle('panel-collapsed'));
    }

    const moreBtn = document.getElementById('btn-pacing-more');
    const extra = document.querySelector('.pacing-extra');
    if (moreBtn && extra) {
        moreBtn.addEventListener('click', () => {
            const hidden = extra.classList.toggle('hidden');
            moreBtn.innerHTML = hidden
                ? `${iconSvg('plus', 'icon-sm')} Thêm nhịp ${iconSvg('chevron-down', 'icon-sm')}`
                : `${iconSvg('minus', 'icon-sm')} Thu gọn ${iconSvg('chevron-up', 'icon-sm')}`;
        });
    }

    // Phase 15.4: The toolbar Topics button is owned by static/topics.js
    // (it opens the topics modal); nothing to wire here.

}

// ==========================================
// 7. Initialization
// ==========================================

async function init() {
    setupTabs();
    setupCheatsheet();
    setupQuickPacingToolbar();
    setupWorkflowUI();

    // Event Listeners
    DOM.btnNewProject.addEventListener('click', createNewProject);
    DOM.btnRandomLength.addEventListener('click', randomTargetDuration);

    // Audio Menu Dropdown Toggle (stays open until clicked outside or Esc)
    const audioMenuToggle = document.getElementById('btn-audio-menu-toggle');
    const audioMenuDropdown = document.getElementById('audio-menu-dropdown');
    if (audioMenuToggle && audioMenuDropdown) {
        audioMenuToggle.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            audioMenuDropdown.classList.toggle('hidden');
        });

        document.addEventListener('click', (e) => {
            if (!audioMenuDropdown.contains(e.target) && !audioMenuToggle.contains(e.target)) {
                audioMenuDropdown.classList.add('hidden');
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !audioMenuDropdown.classList.contains('hidden')) {
                audioMenuDropdown.classList.add('hidden');
                audioMenuToggle.focus();
            }
        });
    }

    if (DOM.btnPreviewAudio) {
        DOM.btnPreviewAudio.addEventListener('click', () => handleAudioPreview('auto'));
    }
    if (DOM.btnPreviewParagraph) {
        DOM.btnPreviewParagraph.addEventListener('click', () => handleAudioPreview('paragraph'));
    }
    if (DOM.btnPreviewAll) {
        DOM.btnPreviewAll.addEventListener('click', () => handleAudioPreview('full'));
    }
    if (DOM.btnCancelPreview) {
        DOM.btnCancelPreview.addEventListener('click', cancelAudioPreview);
    }
    if (DOM.btnCloseAudio) {
        DOM.btnCloseAudio.addEventListener('click', () => {
            cancelAudioPreview();
            DOM.audioPreviewBar.classList.add('hidden');
            hideInEditorKaraoke();
        });
    }
    // R1.6: Real-time In-Editor Inline Karaoke Word Highlighting sync & pause marker
    if (DOM.audioPlayer) {
        DOM.audioPlayer.addEventListener('timeupdate', () => {
            if (!state.karaokeRanges || state.karaokeRanges.length === 0) return;
            const cur = DOM.audioPlayer.currentTime;
            let nextIdx = -1;
            for (let i = 0; i < state.karaokeRanges.length; i++) {
                const r = state.karaokeRanges[i];
                if (cur >= r.startTime && cur <= r.endTime) {
                    nextIdx = i;
                    break;
                }
            }
            if (nextIdx !== -1 && nextIdx !== state.karaokeActiveIndex) {
                state.karaokeActiveIndex = nextIdx;
                state.karaokePausedRange = null;
                renderKaraokeBackdrop();
            }
        });
        DOM.audioPlayer.addEventListener('pause', () => {
            if (DOM.audioPlayer.ended || !state.karaokeRanges || state.karaokeRanges.length === 0) return;
            const idx = state.karaokeActiveIndex >= 0 ? state.karaokeActiveIndex : 0;
            const r = state.karaokeRanges[idx];
            if (r) {
                state.karaokePausedRange = { start: r.start, end: r.end };
            }
            state.karaokeActiveIndex = -1;
            renderKaraokeBackdrop();
        });
        DOM.audioPlayer.addEventListener('play', () => {
            if (state.karaokeRanges && state.karaokeRanges.length > 0) {
                state.karaokePausedRange = null;
                if (DOM.scriptKaraokeOverlay) DOM.scriptKaraokeOverlay.classList.remove('hidden');
            }
        });
        DOM.audioPlayer.addEventListener('ended', () => {
            hideInEditorKaraoke();
        });
    }

    if (DOM.scriptEditor) {
        DOM.scriptEditor.addEventListener('scroll', () => {
            if (DOM.scriptKaraokeOverlay) {
                DOM.scriptKaraokeOverlay.scrollTop = DOM.scriptEditor.scrollTop;
            }
        });
        DOM.scriptEditor.addEventListener('input', () => {
            if (DOM.scriptKaraokeOverlay && !DOM.scriptKaraokeOverlay.classList.contains('hidden')) {
                if (DOM.audioPlayer && !DOM.audioPlayer.paused) {
                    const idx = state.karaokeActiveIndex >= 0 ? state.karaokeActiveIndex : 0;
                    const r = state.karaokeRanges[idx];
                    if (r) {
                        state.karaokePausedRange = { start: r.start, end: r.end };
                    }
                    state.karaokeActiveIndex = -1;
                    DOM.audioPlayer.pause();
                }
                state.karaokeStale = true;
                if (DOM.audioPreviewTag) {
                    DOM.audioPreviewTag.textContent = 'Bản cũ (đã sửa chữ)';
                    DOM.audioPreviewTag.classList.add('generating');
                }
                shiftPausedMarkerOnEdit(state.karaokeSnapshot, DOM.scriptEditor.value);
                state.karaokeSnapshot = DOM.scriptEditor.value;
                renderKaraokeBackdrop();
            }
        });
    }

    if (DOM.btnSelectVoice) {
        DOM.btnSelectVoice.addEventListener('click', openVoiceModal);
    }
    if (DOM.btnCloseVoiceModal) {
        DOM.btnCloseVoiceModal.addEventListener('click', closeVoiceModal);
    }
    if (DOM.btnCancelVoice) {
        DOM.btnCancelVoice.addEventListener('click', closeVoiceModal);
    }
    if (DOM.btnSaveVoice) {
        DOM.btnSaveVoice.addEventListener('click', saveSelectedVoice);
    }

    if (DOM.btnExportProject) {
        DOM.btnExportProject.addEventListener('click', handleStartExport);
    }
    if (DOM.btnModalPreviewAudio) {
        DOM.btnModalPreviewAudio.addEventListener('click', handleModalAudition);
    }
    if (DOM.btnConfirmStartExport) {
        DOM.btnConfirmStartExport.addEventListener('click', executeActualExport);
    }
    if (DOM.btnCancelPreExport) {
        DOM.btnCancelPreExport.addEventListener('click', closeExportModal);
    }
    if (DOM.btnCloseExportModal) {
        DOM.btnCloseExportModal.addEventListener('click', closeExportModal);
    }
    if (DOM.btnCloseExport) {
        DOM.btnCloseExport.addEventListener('click', closeExportModal);
    }

    // Export History Event Listeners (R5.8, R5.9)
    if (DOM.btnExportHistory) {
        DOM.btnExportHistory.addEventListener('click', openExportHistoryModal);
    }
    if (DOM.btnCloseHistoryModal) {
        DOM.btnCloseHistoryModal.addEventListener('click', closeExportHistoryModal);
    }
    if (DOM.btnCloseHistory) {
        DOM.btnCloseHistory.addEventListener('click', closeExportHistoryModal);
    }
    if (DOM.btnViewHistoryFromModal) {
        DOM.btnViewHistoryFromModal.addEventListener('click', () => {
            closeExportModal();
            openExportHistoryModal();
        });
    }

    // Audio FX Event Listeners (R2.12)
    if (DOM.btnAudioFx) {
        DOM.btnAudioFx.addEventListener('click', openAudioFxModal);
    }
    if (DOM.btnCloseAudioFxModal) {
        DOM.btnCloseAudioFxModal.addEventListener('click', closeAudioFxModal);
    }
    if (DOM.btnCloseAudioFx) {
        DOM.btnCloseAudioFx.addEventListener('click', closeAudioFxModal);
    }
    if (DOM.btnSaveAudioFx) {
        DOM.btnSaveAudioFx.addEventListener('click', saveAudioFxSettings);
    }

    // Paragraph Takes Event Listeners (R2.11)
    if (DOM.btnParagraphTakes) {
        DOM.btnParagraphTakes.addEventListener('click', openParagraphTakesModal);
    }
    if (DOM.btnCloseTakesModal) {
        DOM.btnCloseTakesModal.addEventListener('click', closeParagraphTakesModal);
    }
    if (DOM.btnCloseTakes) {
        DOM.btnCloseTakes.addEventListener('click', closeParagraphTakesModal);
    }
    if (DOM.takesParagraphSelect) {
        DOM.takesParagraphSelect.addEventListener('change', async (e) => {
            currentTakeParaIndex = parseInt(e.target.value, 10) || 0;
            updateTakesParaPreview();
            await loadParagraphTakes(currentTakeParaIndex);
        });
    }
    if (DOM.btnGenerateNewTake) {
        DOM.btnGenerateNewTake.addEventListener('click', generateNewTake);
    }

    // AI Assistant Event Listeners (R3)
    if (DOM.btnSuggestNext) {
        DOM.btnSuggestNext.addEventListener('click', handleSuggestNext);
    }
    if (DOM.btnCloseSuggestionsModal) {
        DOM.btnCloseSuggestionsModal.addEventListener('click', () => closeModal(DOM.suggestionsModal));
    }
    if (DOM.btnCancelSuggestions) {
        DOM.btnCancelSuggestions.addEventListener('click', () => closeModal(DOM.suggestionsModal));
    }

    if (DOM.btnRewriteScript) {
        DOM.btnRewriteScript.addEventListener('click', handleRewriteScript);
    }
    if (DOM.btnCloseRewriteModal) {
        DOM.btnCloseRewriteModal.addEventListener('click', () => closeModal(DOM.rewriteModal));
    }
    if (DOM.btnCancelRewrite) {
        DOM.btnCancelRewrite.addEventListener('click', () => closeModal(DOM.rewriteModal));
    }
    if (DOM.btnApplyRewrite) {
        DOM.btnApplyRewrite.addEventListener('click', handleApplyRewrite);
    }

    if (DOM.btnOutlineDraft) {
        DOM.btnOutlineDraft.addEventListener('click', handleOpenOutlineModal);
    }
    if (DOM.btnGenerateOutline) {
        DOM.btnGenerateOutline.addEventListener('click', handleGenerateOutline);
    }
    if (DOM.btnApplyOutline) {
        DOM.btnApplyOutline.addEventListener('click', handleApplyOutline);
    }
    if (DOM.btnCloseOutlineModal) {
        DOM.btnCloseOutlineModal.addEventListener('click', () => closeModal(DOM.outlineModal));
    }
    if (DOM.btnCancelOutline) {
        DOM.btnCancelOutline.addEventListener('click', () => closeModal(DOM.outlineModal));
    }

    if (DOM.btnAutoPace) {
        DOM.btnAutoPace.addEventListener('click', handleAutoPace);
    }
    if (DOM.btnEvaluateImpact) {
        DOM.btnEvaluateImpact.addEventListener('click', handleEvaluateImpact);
    }
    if (DOM.btnCloseImpactModal) {
        DOM.btnCloseImpactModal.addEventListener('click', () => closeModal(DOM.impactModal));
    }
    if (DOM.btnCloseImpact) {
        DOM.btnCloseImpact.addEventListener('click', () => closeModal(DOM.impactModal));
    }
    if (DOM.btnCloseAutoPaceModal) {
        DOM.btnCloseAutoPaceModal.addEventListener('click', () => closeModal(DOM.autoPaceModal));
    }
    if (DOM.btnCancelAutoPace) {
        DOM.btnCancelAutoPace.addEventListener('click', () => closeModal(DOM.autoPaceModal));
    }
    if (DOM.btnApplyAutoPace) {
        DOM.btnApplyAutoPace.addEventListener('click', handleApplyAutoPace);
    }

    // Fact Check Event Listeners (R4)
    if (DOM.btnModeFact && DOM.btnModeHypo) {
        DOM.btnModeFact.addEventListener('click', () => setFactcheckMode('fact'));
        DOM.btnModeHypo.addEventListener('click', () => setFactcheckMode('hypothesis'));
    }

    if (DOM.btnCheckFacts) {
        DOM.btnCheckFacts.addEventListener('click', handleCheckFacts);
    }
    if (DOM.btnCloseSafeRewrite) {
        DOM.btnCloseSafeRewrite.addEventListener('click', () => closeModal(DOM.safeRewriteModal));
    }
    if (DOM.btnCancelSafeRewrite) {
        DOM.btnCancelSafeRewrite.addEventListener('click', () => closeModal(DOM.safeRewriteModal));
    }
    if (DOM.btnApplySafeRewrite) {
        DOM.btnApplySafeRewrite.addEventListener('click', handleApplySafeRewrite);
    }

    setupDialogBehaviors();
    if (DOM.voiceModal) {
        DOM.voiceModal.addEventListener('close', cleanupVoicePreviewAudio);
    }
    if (DOM.exportModal) {
        DOM.exportModal.addEventListener('close', cleanupExportModalState);
    }
    if (DOM.btnDismissBanner && DOM.systemBanner) {
        DOM.btnDismissBanner.addEventListener('click', () => {
            const kind = DOM.systemBanner.dataset.bannerKind;
            if (kind) sessionStorage.setItem(`dismissed_banner_${kind}`, '1');
            DOM.systemBanner.classList.add('hidden');
        });
    }

    if (DOM.presetSelector) {
        DOM.presetSelector.addEventListener('change', () => {
            if (state.currentProject) {
                state.currentProject.pacing_preset = DOM.presetSelector.value;
                scheduleAutosave();
            }
        });
    }

    DOM.scriptEditor.addEventListener('input', () => {
        updateStatsDisplay();
        scheduleAutosave();
    });

    if (DOM.btnEditTitle) {
        DOM.btnEditTitle.addEventListener('click', () => {
            DOM.projectTitleInput.focus();
            DOM.projectTitleInput.select();
        });
    }

    DOM.projectTitleInput.addEventListener('input', () => {
        scheduleAutosave();
    });

    DOM.projectTitleInput.addEventListener('keydown', async (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            DOM.projectTitleInput.blur();
        }
    });

    DOM.projectTitleInput.addEventListener('blur', async () => {
        if (state.currentProject) {
            clearTimeout(state.autosaveTimer);
            await executeAutosave();
        }
    });

    // Check system status
    checkSystemStatus();

    // Initial project load
    const projects = await fetchProjects();
    if (projects && projects.length > 0) {
        await loadProject(projects[0].id);
    } else if (projects) {
        await createNewProject();
    }
}

document.addEventListener('DOMContentLoaded', init);
