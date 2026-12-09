/**
 * export.js - Export precheck modal, audition, progress polling, and export history modal.
 */

import { state, DOM, iconSvg, openModal, closeModal, escapeHtml, showToast } from './core.js';
import { calculateStats, executeAutosave, renderProjectsList } from './projects.js';
import { hideInEditorKaraoke } from './pacing_karaoke.js';

// ==========================================
// 7. Export Pipeline & Modal Controls
// ==========================================

let exportPollTimer = null;

export async function handleStartExport() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo một dự án trước.', 'warning');
        return;
    }

    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung kịch bản trước khi xuất.', 'warning');
        return;
    }

    await executeAutosave();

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

    openModal(DOM.exportModal);
    if (DOM.exportPrecheckSection) DOM.exportPrecheckSection.classList.remove('hidden');
    DOM.exportProgressSection.classList.add('hidden');
    DOM.exportResultSection.classList.add('hidden');
    DOM.exportWarningBox.classList.add('hidden');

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

export async function handleModalAudition() {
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

export function showExportFailure(message) {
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

export async function executeActualExport() {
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

        pollExportProgress(state.currentProject.id, jobId);
    } catch (err) {
        showExportFailure(err.message);
    }
}

export function pollExportProgress(projectId, jobId) {
    clearInterval(exportPollTimer);
    let pollFailures = 0;

    exportPollTimer = setInterval(async () => {
        try {
            const res = await fetch(`/api/projects/${projectId}/export-status/${jobId}`);
            if (!res.ok) throw new Error('Mất kết nối với tiến trình xuất');
            const job = await res.json();
            pollFailures = 0;

            DOM.exportProgressBar.style.width = `${job.progress || 5}%`;
            DOM.exportProgressPercent.textContent = `${job.progress || 5}%`;
            DOM.exportStepLabel.textContent = job.step || 'Đang xử lý...';

            if (job.duration) {
                DOM.exportDurationInfo.textContent = `Thời lượng audio: ${job.duration.toFixed(1)}s`;
            }

            if (job.status === 'completed') {
                clearInterval(exportPollTimer);
                DOM.exportStepLabel.innerHTML = `${iconSvg('check', 'icon-sm')} Gói xuất đã sẵn sàng!`;
                DOM.exportProgressBar.style.width = '100%';
                DOM.exportProgressPercent.textContent = '100%';

                DOM.btnDownloadNarration.href = `/api/projects/${projectId}/narration`;
                DOM.btnDownloadSubtitles.href = `/api/projects/${projectId}/subtitles`;
                DOM.btnDownloadSources.href = `/api/projects/${projectId}/sources`;

                DOM.exportResultSection.classList.remove('hidden');

                renderProjectsList();
            }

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

export function cleanupExportModalState() {
    clearInterval(exportPollTimer);
    exportPollTimer = null;
    if (DOM.exportAuditionPlayer) {
        DOM.exportAuditionPlayer.pause();
    }
}

export function closeExportModal() {
    cleanupExportModalState();
    closeModal(DOM.exportModal);
}

// ==========================================
// 7.5. Export History Functions (R5.8, R5.9)
// ==========================================

export async function openExportHistoryModal() {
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

export function closeExportHistoryModal() {
    closeModal(DOM.exportHistoryModal);
}
