/**
 * gemini_assistant.js - Gemini writing assistant (suggest-next, rewrite, outline, auto-pace) and Content Impact Score.
 */

import { state, DOM, iconSvg, openModal, closeModal, escapeHtml, showToast, confirmDialog } from './core.js';
import { updateStatsDisplay, scheduleAutosave } from './projects.js';

// ==========================================
// 8. Gemini Writing Assistant Actions (R3)
// ==========================================

export async function handleSuggestNext() {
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

export async function handleRewriteScript() {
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

export function handleApplyRewrite() {
    const rewritten = DOM.rewriteResult.value.trim();
    if (rewritten) {
        DOM.scriptEditor.value = rewritten;
        updateStatsDisplay();
        scheduleAutosave();
    }
    closeModal(DOM.rewriteModal);
}

export function handleOpenOutlineModal() {
    const sel = DOM.scriptEditor.value.substring(DOM.scriptEditor.selectionStart, DOM.scriptEditor.selectionEnd).trim();
    DOM.outlineTopic.value = sel || '';
    DOM.outlineLoading.classList.add('hidden');
    DOM.outlineResultSection.classList.add('hidden');
    DOM.btnApplyOutline.classList.add('hidden');
    DOM.btnApplyOutline.textContent = 'Đưa vào trình soạn thảo';
    if (DOM.retentionResultSection) DOM.retentionResultSection.classList.add('hidden');
    if (DOM.retentionStructure) DOM.retentionStructure.classList.add('hidden');
    syncRetentionControls();
    loadRetentionReferences();
    openModal(DOM.outlineModal);
}

export async function handleGenerateOutline() {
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
        if (DOM.retentionMode && DOM.retentionMode.checked) {
            const facts = DOM.retentionFacts.value
                .split('\n')
                .map((fact) => fact.trim())
                .filter(Boolean);
            if (!facts.length) {
                throw new Error('Nhập ít nhất một fact đã xác minh, mỗi dòng một fact.');
            }
            const retentionDuration = parseInt(DOM.retentionDuration.value, 10) || 60;
            const activeReferenceIds = Array.from(DOM.retentionReferences.querySelectorAll('[data-reference-id]'))
                .filter((input) => input.checked)
                .map((input) => input.dataset.referenceId);
            const res = await fetch('/api/scripts/generate-retention', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    topic,
                    facts,
                    duration_seconds: retentionDuration,
                    active_reference_ids: activeReferenceIds,
                    language: 'en'
                })
            });
            const data = await res.json();
            if (!res.ok || data.error) {
                throw new Error(data.detail || data.error_message || 'Không thể tạo kịch bản Retention mode.');
            }
            renderRetentionResult(data);
            return;
        }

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

export async function handleApplyOutline() {
    const retentionActive = DOM.retentionMode && DOM.retentionMode.checked;
    const draft = retentionActive
        ? DOM.retentionResult.value.trim()
        : DOM.outlineResult.value.trim();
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

function syncRetentionControls() {
    if (!DOM.retentionMode || !DOM.retentionControls) return;
    const enabled = DOM.retentionMode.checked;
    DOM.retentionControls.classList.toggle('hidden', !enabled);
    DOM.outlineDuration.disabled = enabled;
    if (enabled && DOM.retentionDuration && DOM.retentionDurationOutput) {
        DOM.retentionDurationOutput.textContent = `${DOM.retentionDuration.value}s`;
    }
}

async function loadRetentionReferences() {
    if (!DOM.retentionReferences) return;
    DOM.retentionReferences.innerHTML = '<span class="empty-hint">Đang tải Style Bank...</span>';
    try {
        const res = await fetch('/api/style-bank?active_only=true');
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.detail || 'Không tải được Style Bank.');
        const references = data.references || [];
        if (!references.length) {
            DOM.retentionReferences.innerHTML = '<span class="empty-hint">Không có reference đang bật.</span>';
            return;
        }
        DOM.retentionReferences.innerHTML = references.map((reference) => `
            <label class="retention-reference-item">
                <input type="checkbox" data-reference-id="${escapeHtml(reference.id)}" checked>
                <span>${escapeHtml(reference.channel)} — ${escapeHtml(reference.video_title)}</span>
            </label>
        `).join('');
    } catch (err) {
        DOM.retentionReferences.innerHTML = `<span class="list-state list-error">${escapeHtml(err.message)}</span>`;
    }
}

function renderRetentionResult(data) {
    DOM.retentionResult.value = data.script || '';
    DOM.retentionResultSection.classList.remove('hidden');
    DOM.retentionStructure.classList.remove('hidden');
    DOM.btnApplyOutline.classList.remove('hidden');
    DOM.btnApplyOutline.textContent = 'Use this script';

    DOM.retentionHooksList.innerHTML = (data.hooks || []).map((hook) => `
        <div class="retention-hook-row">
            <span class="retention-hook-time">${Number(hook.at || 0).toFixed(1)}s</span>
            <span class="retention-hook-type">${escapeHtml(hook.type || 'hook')}</span>
            <span>${escapeHtml(hook.text || '')}</span>
        </div>
    `).join('');

    const warnings = [...(data.warnings || []), ...(data.validation_problems || [])];
    DOM.retentionWarnings.innerHTML = warnings.length
        ? `<p class="warning-alert">${warnings.map(escapeHtml).join('<br>')}</p>`
        : '<p class="retention-safe-note">Không có cảnh báo; vẫn cần kiểm tra facts trước khi ghi âm.</p>';
}

if (DOM.retentionMode) {
    DOM.retentionMode.addEventListener('change', syncRetentionControls);
}
if (DOM.retentionDuration) {
    DOM.retentionDuration.addEventListener('input', () => {
        DOM.retentionDurationOutput.textContent = `${DOM.retentionDuration.value}s`;
    });
}
document.querySelectorAll('.retention-duration-preset').forEach((button) => {
    button.addEventListener('click', () => {
        DOM.retentionDuration.value = button.dataset.duration;
        DOM.retentionDurationOutput.textContent = `${button.dataset.duration}s`;
    });
});

export async function handleAutoPace() {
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

export function handleApplyAutoPace() {
    const paced = DOM.autoPaceResult.value.trim();
    if (paced) {
        DOM.scriptEditor.value = paced;
        updateStatsDisplay();
        scheduleAutosave();
    }
    closeModal(DOM.autoPaceModal);
}

// ==========================================
// Content Impact Score (R3.6 - Read-Only)
// ==========================================

export async function handleEvaluateImpact() {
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
