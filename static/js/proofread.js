/**
 * proofread.js - Proofread & Fact-check ("Soát lỗi") modal and correction applier.
 * Never auto-applies corrections; only applies items explicitly accepted by the user.
 */

import { DOM, openModal, closeModal, showToast, escapeHtml } from './core.js';

const SRT_TS_RE = /^\s*\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/m;

const SEVERITY_ORDER = ['critical', 'major', 'minor'];
const SEVERITY_LABELS = {
    critical: 'Critical (Tên riêng / Số liệu / Sự thật)',
    major: 'Major (Ngữ pháp / Nghĩa câu)',
    minor: 'Minor (Dấu câu / Khoảng trắng)',
};
const TYPE_LABELS = {
    proper_noun: 'Proper noun',
    grammar: 'Grammar',
    punctuation_spacing: 'Punctuation & spacing',
    numbers_units: 'Numbers & units',
    srt_structure: 'SRT',
};

let proofreadState = {
    inputType: 'script',
    sourceText: '',
    issues: [], // { ...issue, _id, _decision: 'pending' | 'accepted' | 'rejected' }
};

let onApplyCallbacks = {
    updateStats: () => {},
    scheduleAutosave: () => {},
};

export function registerProofreadHooks({ updateStats, scheduleAutosave } = {}) {
    if (typeof updateStats === 'function') onApplyCallbacks.updateStats = updateStats;
    if (typeof scheduleAutosave === 'function') onApplyCallbacks.scheduleAutosave = scheduleAutosave;
}

export function detectProofreadInputType(text) {
    if (!text) return 'script';
    return SRT_TS_RE.test(text) ? 'srt' : 'script';
}

function updateApplyButtonState() {
    if (!DOM.btnApplyProofread) return;
    const acceptedCount = proofreadState.issues.filter(
        (i) => i._decision === 'accepted'
    ).length;
    DOM.btnApplyProofread.disabled = acceptedCount === 0;
    DOM.btnApplyProofread.textContent = acceptedCount > 0
        ? `Apply accepted (${acceptedCount})`
        : 'Apply accepted';
}

function renderProofreadIssues() {
    if (!DOM.proofreadGroups) return;

    const issues = proofreadState.issues;
    if (!issues.length) {
        DOM.proofreadGroups.innerHTML = '<div class="proofread-empty">Không phát hiện lỗi nào.</div>';
        updateApplyButtonState();
        return;
    }

    const grouped = { critical: [], major: [], minor: [] };
    for (const item of issues) {
        const sev = SEVERITY_ORDER.includes(item.severity) ? item.severity : 'minor';
        grouped[sev].push(item);
    }

    const locPrefix = proofreadState.inputType === 'srt' ? 'Segment #' : 'Dòng ';
    const htmlParts = [];

    for (const sev of SEVERITY_ORDER) {
        const list = grouped[sev];
        if (!list.length) continue;

        const itemsHtml = list.map((item) => {
            const typeLabel = TYPE_LABELS[item.type] || item.type || 'Grammar';
            const hasTextChange = Boolean(item.original && item.original !== item.correction);
            const decisionClass = item._decision === 'accepted'
                ? 'is-accepted'
                : (item._decision === 'rejected' ? 'is-rejected' : '');
            const diffHtml = hasTextChange
                ? `<span class="proofread-orig">${escapeHtml(item.original || '')}</span>
                   <span class="proofread-arrow">→</span>
                   <span class="proofread-corr">${escapeHtml(item.correction || '')}</span>`
                : `<span class="proofread-verify-term">${escapeHtml(item.original || '')}</span>
                   <span class="proofread-verify-note">(verify / no text change)</span>`;

            return `
                <div class="proofread-item severity-${sev} ${decisionClass}" data-issue-id="${item._id}">
                    <div class="proofread-item-head">
                        <span class="proofread-loc">${locPrefix}${escapeHtml(String(item.line))}</span>
                        <span class="proofread-type-badge">${escapeHtml(typeLabel)}</span>
                        <span class="proofread-sev-badge sev-${sev}">${escapeHtml(sev)}</span>
                    </div>
                    <div class="proofread-diff">
                        ${diffHtml}
                    </div>
                    <div class="proofread-explanation">${escapeHtml(item.explanation || '')}</div>
                    <div class="proofread-actions">
                        <button type="button" class="btn-proofread-accept ${item._decision === 'accepted' ? 'active' : ''}" data-action="accept" data-issue-id="${item._id}">Accept</button>
                        <button type="button" class="btn-proofread-reject ${item._decision === 'rejected' ? 'active' : ''}" data-action="reject" data-issue-id="${item._id}">Reject</button>
                    </div>
                </div>
            `;
        }).join('');

        htmlParts.push(`
            <div class="proofread-group proofread-group-${sev}">
                <h4 class="proofread-group-title">${escapeHtml(SEVERITY_LABELS[sev])} (${list.length})</h4>
                <div class="proofread-items-list">${itemsHtml}</div>
            </div>
        `);
    }

    DOM.proofreadGroups.innerHTML = htmlParts.join('');
    updateApplyButtonState();
}

export async function handleProofread() {
    const activeText = DOM.scriptEditor ? DOM.scriptEditor.value : '';
    if (!activeText.trim()) {
        showToast('Nội dung đang trống. Vui lòng nhập kịch bản hoặc phụ đề SRT để soát lỗi.', 'warning');
        return;
    }

    const inputType = detectProofreadInputType(activeText);
    proofreadState = {
        inputType,
        sourceText: activeText,
        issues: [],
    };

    if (DOM.proofreadModeBadge) {
        DOM.proofreadModeBadge.textContent = inputType === 'srt' ? 'SRT' : 'Script';
    }
    if (DOM.proofreadLoading) DOM.proofreadLoading.classList.remove('hidden');
    if (DOM.proofreadError) {
        DOM.proofreadError.classList.add('hidden');
        DOM.proofreadError.textContent = '';
    }
    if (DOM.proofreadResults) DOM.proofreadResults.classList.add('hidden');
    updateApplyButtonState();
    openModal(DOM.proofreadModal);

    if (DOM.btnProofread) DOM.btnProofread.disabled = true;
    try {
        const res = await fetch('/api/scripts/proofread', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: activeText, input_type: inputType }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
            const msg = data.error_message || data.detail || 'Không thể soát lỗi lúc này.';
            if (DOM.proofreadError) {
                DOM.proofreadError.textContent = msg;
                DOM.proofreadError.classList.remove('hidden');
            }
            return;
        }

        const rawIssues = Array.isArray(data.issues) ? data.issues : [];
        proofreadState.issues = rawIssues.map((item, idx) => ({
            ...item,
            _id: idx,
            _decision: 'pending',
        }));

        const summary = data.summary || { critical: 0, major: 0, minor: 0 };
        if (DOM.proofreadSummaryText) {
            DOM.proofreadSummaryText.textContent =
                `${summary.critical || 0} critical, ${summary.major || 0} major, ${summary.minor || 0} minor`;
        }
        renderProofreadIssues();
        if (DOM.proofreadResults) DOM.proofreadResults.classList.remove('hidden');
    } catch (err) {
        if (DOM.proofreadError) {
            DOM.proofreadError.textContent = `Lỗi kết nối khi soát lỗi: ${err.message}`;
            DOM.proofreadError.classList.remove('hidden');
        }
    } finally {
        if (DOM.proofreadLoading) DOM.proofreadLoading.classList.add('hidden');
        if (DOM.btnProofread) DOM.btnProofread.disabled = false;
    }
}

export function handleProofreadListClick(event) {
    const btn = event.target.closest('button[data-action][data-issue-id]');
    if (!btn) return;
    const issueId = Number(btn.getAttribute('data-issue-id'));
    const action = btn.getAttribute('data-action');
    const item = proofreadState.issues.find((i) => i._id === issueId);
    if (!item) return;

    if (action === 'accept') {
        item._decision = item._decision === 'accepted' ? 'pending' : 'accepted';
    } else if (action === 'reject') {
        item._decision = item._decision === 'rejected' ? 'pending' : 'rejected';
    }
    renderProofreadIssues();
}

function applyAcceptedToSrt(srtText, accepted) {
    const normalized = srtText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const blocks = normalized.trim().split(/\n\s*\n/);
    const segments = [];

    for (let i = 0; i < blocks.length; i += 1) {
        const lines = blocks[i].split('\n');
        let tsIdx = -1;
        for (let j = 0; j < Math.min(3, lines.length); j += 1) {
            if (/^\s*\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(lines[j])) {
                tsIdx = j;
                break;
            }
        }
        if (tsIdx === -1) {
            segments.push({ rawBlock: blocks[i], isRaw: true });
            continue;
        }
        const rawIndex = tsIdx > 0 ? lines[0].trim() : String(i + 1);
        const segNum = Number.parseInt(rawIndex, 10) || (i + 1);
        const timestampLine = lines[tsIdx].trim();
        const segText = lines.slice(tsIdx + 1).join('\n');
        segments.push({ index: segNum, rawIndex, timestampLine, text: segText, isRaw: false });
    }

    for (const issue of accepted) {
        const orig = issue.original || '';
        const corr = issue.correction || '';
        if (!orig || orig === corr) continue;
        let applied = false;
        for (const seg of segments) {
            if (!seg.isRaw && seg.index === issue.line && seg.text.includes(orig)) {
                seg.text = seg.text.replace(orig, corr);
                applied = true;
                break;
            }
        }
        if (!applied) {
            for (const seg of segments) {
                if (!seg.isRaw && seg.text.includes(orig)) {
                    seg.text = seg.text.replace(orig, corr);
                    break;
                }
            }
        }
    }

    return segments
        .map((seg) => (seg.isRaw ? seg.rawBlock : `${seg.rawIndex}\n${seg.timestampLine}\n${seg.text}`))
        .join('\n\n');
}

function applyAcceptedToScript(scriptText, accepted) {
    const endsWithNewline = scriptText.endsWith('\n');
    const lines = scriptText.split('\n');

    for (const issue of accepted) {
        const orig = issue.original || '';
        const corr = issue.correction || '';
        if (!orig || orig === corr) continue;
        const lineIdx = Number(issue.line) - 1;
        let applied = false;
        if (Number.isInteger(lineIdx) && lineIdx >= 0 && lineIdx < lines.length && lines[lineIdx].includes(orig)) {
            lines[lineIdx] = lines[lineIdx].replace(orig, corr);
            applied = true;
        }
        if (!applied) {
            for (let i = 0; i < lines.length; i += 1) {
                if (lines[i].includes(orig)) {
                    lines[i] = lines[i].replace(orig, corr);
                    break;
                }
            }
        }
    }

    let result = lines.join('\n');
    if (endsWithNewline && !result.endsWith('\n')) {
        result += '\n';
    }
    return result;
}

export function handleApplyProofread() {
    if (!DOM.scriptEditor) {
        closeModal(DOM.proofreadModal);
        return;
    }
    const accepted = proofreadState.issues.filter((i) => i._decision === 'accepted');
    if (!accepted.length) {
        closeModal(DOM.proofreadModal);
        return;
    }

    const textChanges = accepted.filter((i) => i.original && i.original !== i.correction);
    if (textChanges.length > 0) {
        const currentText = DOM.scriptEditor.value;
        const updatedText = proofreadState.inputType === 'srt'
            ? applyAcceptedToSrt(currentText, textChanges)
            : applyAcceptedToScript(currentText, textChanges);

        DOM.scriptEditor.value = updatedText;
        DOM.scriptEditor.dispatchEvent(new Event('input', { bubbles: true }));
        onApplyCallbacks.updateStats();
        onApplyCallbacks.scheduleAutosave();
        showToast(`Đã áp dụng ${textChanges.length} sửa lỗi đã chọn.`, 'success');
    } else {
        showToast(`Đã xác nhận ${accepted.length} mục (không có thay đổi văn bản).`, 'info');
    }
    closeModal(DOM.proofreadModal);
}

export function handleDiscardProofread() {
    closeModal(DOM.proofreadModal);
}
