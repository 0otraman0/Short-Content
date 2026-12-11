/**
 * factcheck.js - Fact-checking claims list, hypothesis view, and safe rewrite actions.
 */

import { state, DOM, iconSvg, openModal, closeModal, escapeHtml, showToast, insertTextAtCursor } from './core.js';
import { updateStatsDisplay, scheduleAutosave, executeAutosave } from './projects.js';

// ==========================================
// 8.5. Fact Checking Actions (R4)
// ==========================================

export function renderClaimsList(claims) {
    if (!DOM.claimsList) return;
    DOM.claimsList.innerHTML = '';

    const fcMeta = state.currentProject && state.currentProject.factcheck_result;
    const noticeText = fcMeta && fcMeta.notice ? String(fcMeta.notice).trim() : '';
    const groundingSources = fcMeta && Array.isArray(fcMeta.grounding_sources)
        ? fcMeta.grounding_sources
        : [];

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

    claims.forEach((claim) => {
        const isProven = claim.label === 'ĐÃ CHỨNG MINH';
        const card = document.createElement('div');
        card.className = `claim-card ${isProven ? 'status-proven' : 'status-unclear'}`;

        const urlsHtml = (claim.urls && claim.urls.length > 0)
            ? claim.urls.map(u => renderSourceLink(u, groundingSources)).join('')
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

        const refSentence = card.querySelector('.claim-sentence-ref');
        if (refSentence) {
            refSentence.addEventListener('click', () => {
                highlightSentenceInEditor(claim.sentence);
            });
        }

        const labelSelect = card.querySelector('.claim-label-select');
        if (labelSelect) {
            labelSelect.addEventListener('change', () => {
                claim.label = labelSelect.value;
                saveProjectClaims();
                renderClaimsList(state.currentProject.claims);
            });
        }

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

        const btnSafe = card.querySelector('.btn-rewrite-safe');
        if (btnSafe) {
            btnSafe.addEventListener('click', () => {
                handleSafeRewrite(claim);
            });
        }

        DOM.claimsList.appendChild(card);
    });
}

function renderSourceLink(url, groundingSources) {
    const source = groundingSources.find((item) => item && item.uri === url) || {};
    let domain = source.domain || '';
    if (!domain) {
        try {
            domain = new URL(url).hostname.replace(/^www\./i, '');
        } catch (_) {
            domain = '';
        }
    }

    const title = source.title || source.page_title || source.site_name || '';
    const label = title && domain
        ? `${title} · ${domain}`
        : title || domain || url;

    return `<a class="claim-url-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${iconSvg('link', 'icon-sm')} ${escapeHtml(label)}</a>`;
}

function highlightSentenceInEditor(sentence) {
    if (!sentence || !DOM.scriptEditor) return;
    const text = DOM.scriptEditor.value;
    const cleanSentence = sentence.trim();
    let idx = text.indexOf(cleanSentence);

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

export function renderHypothesisView(data) {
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
    const groundedUrls = new Set(
        (data.grounding_sources || [])
            .map(source => source && source.uri)
            .filter(Boolean)
    );
    const claimUrlsAt = (index) => {
        const urls = data.claims && data.claims[index] && data.claims[index].urls;
        return Array.isArray(urls)
            ? urls.filter(url => groundedUrls.has(url))
            : [];
    };
    const sourceHtml = (urls, source) => {
        if (urls.length === 0) {
            return '<div class="hypo-source-row claim-empty-url">Chưa có nguồn</div>';
        }
        return urls.map(url => {
            const label = source.site_name || source.page_title || url;
            return `<div class="hypo-source-row"><a class="claim-url-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${iconSvg('link', 'icon-sm')} ${escapeHtml(label)}</a></div>`;
        }).join('');
    };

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
                    ${facts.map((f, index) => {
                        const s = (f.sources && f.sources[0]) || {};
                        return `
                            <div class="hypo-card is-established">
                                <div class="hypo-card-title">${escapeHtml(f.fact || '')}</div>
                                ${sourceHtml(claimUrlsAt(index), s)}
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
                    ${hypos.map((h, index) => {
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
                                ${sourceHtml(claimUrlsAt(facts.length + index), s)}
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

export async function handleCheckFacts() {
    if (!state.currentProject) {
        showToast('Vui lòng chọn hoặc tạo dự án trước khi kiểm chứng.', 'warning');
        return;
    }

    const script = DOM.scriptEditor.value.trim();
    if (!script) {
        showToast('Kịch bản đang trống. Vui lòng nhập nội dung trước khi kiểm chứng.', 'warning');
        return;
    }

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

export function handleApplySafeRewrite() {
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
