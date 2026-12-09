/**
 * YouTube Shorts Generator - Client Application
 */

import {
    state,
    DOM,
    iconSvg,
    openModal,
    closeModal,
    setupDialogBehaviors,
    escapeHtml,
    showToast,
    confirmDialog,
    promptDialog,
    insertTextAtCursor
} from './js/core.js';
import {
    registerProjectHooks,
    updateStatsDisplay,
    randomTargetDuration,
    fetchProjects,
    loadProject,
    createNewProject,
    setFactcheckMode,
    scheduleAutosave,
    executeAutosave
} from './js/projects.js';
import {
    setPacingControlsDisabled,
    setupQuickPacingToolbar,
    setupCheatsheet,
    cancelAudioPreview,
    renderKaraokeBackdrop,
    showInEditorKaraoke,
    hideInEditorKaraoke,
    shiftPausedMarkerOnEdit,
    handleAudioPreview
} from './js/pacing_karaoke.js';
import {
    registerVoicesAudioHooks,
    openVoiceModal,
    cleanupVoicePreviewAudio,
    closeVoiceModal,
    saveSelectedVoice,
    openAudioFxModal,
    closeAudioFxModal,
    saveAudioFxSettings,
    openParagraphTakesModal,
    onTakesParagraphChange,
    closeParagraphTakesModal,
    generateNewTake
} from './js/voices_audio.js';
import {
    handleStartExport,
    handleModalAudition,
    executeActualExport,
    cleanupExportModalState,
    closeExportModal,
    openExportHistoryModal,
    closeExportHistoryModal
} from './js/export.js';
import {
    handleSuggestNext,
    handleRewriteScript,
    handleApplyRewrite,
    handleOpenOutlineModal,
    handleGenerateOutline,
    handleApplyOutline,
    handleAutoPace,
    handleApplyAutoPace,
    handleEvaluateImpact
} from './js/gemini_assistant.js';
import {
    renderClaimsList,
    renderHypothesisView,
    handleCheckFacts,
    handleApplySafeRewrite
} from './js/factcheck.js';

window.openAppModal = openModal;
window.closeAppModal = closeModal;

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
    registerVoicesAudioHooks({ checkSystemStatus });
    registerProjectHooks({
        hideInEditorKaraoke,
        showInEditorKaraoke,
        renderClaimsList,
        renderHypothesisView
    });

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
            await onTakesParagraphChange(parseInt(e.target.value, 10) || 0);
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

window.updateStatsDisplay = updateStatsDisplay;
window.scheduleAutosave = scheduleAutosave;

document.addEventListener('DOMContentLoaded', init);
