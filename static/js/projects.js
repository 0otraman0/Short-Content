/**
 * projects.js - Script stats, project CRUD, autosave, and preview/factcheck restoration.
 */

import {
    state,
    DOM,
    iconSvg,
    escapeHtml,
    showToast,
    confirmDialog,
    promptDialog
} from './core.js';

let _hooks = {
    hideInEditorKaraoke: () => {},
    showInEditorKaraoke: () => {},
    renderClaimsList: () => {},
    renderHypothesisView: () => {}
};

export function registerProjectHooks(hooks = {}) {
    _hooks = { ..._hooks, ...hooks };
}

// ==========================================
// 1. Calculations & Stats
// ==========================================

export function calculateStats(text) {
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

export function updateStatsDisplay() {
    const text = DOM.scriptEditor.value;
    const { words, duration } = calculateStats(text);

    DOM.wordCount.textContent = words;

    const mins = Math.floor(duration / 60);
    const secs = duration % 60;
    const durationText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
    DOM.estDuration.textContent = durationText;

    // Visual indicator if outside 60-180s target range
    if (duration > 0 && (duration < 60 || duration > 180)) {
        DOM.estDuration.classList.add('text-warning');
        DOM.estDuration.title = "Khuyến nghị thời lượng Shorts từ 60 đến 180 giây";
    } else {
        DOM.estDuration.classList.remove('text-warning');
        DOM.estDuration.title = "";
    }
}

export function setTargetDuration(seconds) {
    if (!seconds) seconds = 90;
    const minWords = Math.round(seconds * 2.2);
    const maxWords = Math.round(seconds * 2.8);
    DOM.targetDurationDisplay.textContent = `Mục tiêu: ${seconds}s (~${minWords} - ${maxWords} từ)`;

    if (state.currentProject) {
        state.currentProject.target_duration = seconds;
        scheduleAutosave();
    }
}

export function randomTargetDuration() {
    // Pick random between 60 and 180 seconds
    const randomSecs = Math.floor(Math.random() * (180 - 60 + 1)) + 60;
    setTargetDuration(randomSecs);
}

// ==========================================
// 2. Project Management (CRUD)
// ==========================================

export async function fetchProjects() {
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

export async function renderProjectsList() {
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

export function setFactcheckMode(mode, { persist = true } = {}) {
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
            _hooks.renderHypothesisView(res);
        } else {
            if (DOM.claimsList) {
                DOM.claimsList.innerHTML = '<p class="empty-hint">Chế độ Giả thuyết &amp; Bí ẩn: Bấm "Bóc tách &amp; Kiểm chứng" để phân tích đồng thuận khoa học và các giả thuyết.</p>';
            }
            if (DOM.factcheckDisclaimer) DOM.factcheckDisclaimer.classList.add('hidden');
        }
    } else {
        _hooks.renderClaimsList((state.currentProject && state.currentProject.claims) || []);
    }
}

export function restoreProjectPreview(proj) {
    if (DOM.audioPlayer) {
        DOM.audioPlayer.pause();
    }
    _hooks.hideInEditorKaraoke();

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
        _hooks.showInEditorKaraoke(prev.words, snap, isExactFull ? 0 : partialOffset);
    }
}

export async function loadProject(id) {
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

export async function createNewProject() {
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

export async function duplicateProject(id) {
    try {
        const res = await fetch(`/api/projects/${id}/duplicate`, { method: 'POST' });
        if (!res.ok) throw new Error('Không thể nhân bản dự án');
        const duplicated = await res.json();
        await loadProject(duplicated.id);
    } catch (err) {
        showToast('Lỗi nhân bản: ' + err.message, 'error');
    }
}

export async function deleteProject(id, title) {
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

export async function renameProject(id, currentTitle) {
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

export function scheduleAutosave() {
    if (!state.currentProject) return;

    DOM.saveStatus.textContent = 'Đang lưu...';
    DOM.saveStatus.className = 'save-status saving';

    clearTimeout(state.autosaveTimer);
    state.autosaveTimer = setTimeout(async () => {
        await executeAutosave();
    }, 1500); // 1.5 seconds debounce
}

export async function executeAutosave() {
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
