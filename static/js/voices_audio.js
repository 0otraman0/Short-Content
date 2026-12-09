/**
 * voices_audio.js - Voice selection modal, Audio FX settings modal, and Paragraph Multi-Take selector.
 */

import { state, DOM, iconSvg, openModal, closeModal, escapeHtml, showToast } from './core.js';

let _hooks = {
    checkSystemStatus: () => {}
};

export function registerVoicesAudioHooks(hooks = {}) {
    _hooks = { ..._hooks, ...hooks };
}

// ==========================================
// 6. Voice Management
// ==========================================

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

export async function openVoiceModal() {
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

export function cleanupVoicePreviewAudio() {
    if (voicePreviewAudio) {
        voicePreviewAudio.pause();
        voicePreviewAudio = null;
    }
}

export function closeVoiceModal() {
    cleanupVoicePreviewAudio();
    closeModal(DOM.voiceModal);
}

export async function saveSelectedVoice() {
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
        _hooks.checkSystemStatus();
        showToast(`Đã khóa thành công giọng đọc: ${selectedVoiceId} (${data.provider || 'edge-tts'})`, 'success');
    } catch (err) {
        showToast('Lỗi khóa giọng đọc: ' + err.message, 'error');
    } finally {
        DOM.btnSaveVoice.disabled = false;
        DOM.btnSaveVoice.textContent = 'Khóa giọng đọc này';
    }
}

// ==========================================
// Audio Enhancements FX (R2.12)
// ==========================================

export async function openAudioFxModal() {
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

export function closeAudioFxModal() {
    closeModal(DOM.audioFxModal);
}

export async function saveAudioFxSettings() {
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

export async function openParagraphTakesModal() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo một dự án trước.', 'warning');
        return;
    }

    takesParagraphs = getScriptParagraphs();
    if (takesParagraphs.length === 0) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung kịch bản trước khi tạo bản thu.', 'warning');
        return;
    }

    const cursor = DOM.scriptEditor.selectionStart || 0;
    const textBefore = DOM.scriptEditor.value.substring(0, cursor);
    const beforeCount = (textBefore.match(/\n\s*\n/g) || []).length;
    currentTakeParaIndex = Math.min(beforeCount, takesParagraphs.length - 1);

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

export function updateTakesParaPreview() {
    const paraText = takesParagraphs[currentTakeParaIndex] || '';
    DOM.takesParaPreview.value = paraText;
}

export async function onTakesParagraphChange(paraIndex) {
    currentTakeParaIndex = paraIndex;
    updateTakesParaPreview();
    await loadParagraphTakes(currentTakeParaIndex);
}

export function closeParagraphTakesModal() {
    closeModal(DOM.paragraphTakesModal);
}

export async function loadParagraphTakes(paraIndex) {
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

export async function generateNewTake() {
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
