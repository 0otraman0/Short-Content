/**
 * pacing_karaoke.js - Quick pacing toolbar, cheatsheet, in-editor karaoke backdrop, and TTS preview.
 */

import { state, DOM, iconSvg, escapeHtml, showToast } from './core.js';
import { updateStatsDisplay, scheduleAutosave } from './projects.js';

// ==========================================
// 4. Interactive Cheatsheet & Quick Pacing Toolbar (R1.4, R2.13)
// ==========================================

export function isKaraokePreviewActive() {
    return Boolean(
        DOM.scriptKaraokeOverlay &&
        !DOM.scriptKaraokeOverlay.classList.contains('hidden') &&
        DOM.audioPlayer &&
        !DOM.audioPlayer.paused
    );
}

export function setPacingControlsDisabled(disabled) {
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

export function setupQuickPacingToolbar() {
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
            const newPos = start + insertion.length;
            textarea.setSelectionRange(newPos, newPos);
        } else {
            const selStart = start + openTag.length;
            const selEnd = selStart + defaultInner.length;
            textarea.setSelectionRange(selStart, selEnd);
        }

        updateStatsDisplay();
        scheduleAutosave();
    });
}

export function setupCheatsheet() {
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

export function insertTagAtCursor(tagText) {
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
// 6. TTS Audio Preview & In-Editor Karaoke (R1.6)
// ==========================================

let previewAbortController = null;

export function cancelAudioPreview() {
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

export function resetPreviewState(statusMessage = null) {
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

export function buildKaraokeRanges(fullText, words, startOffset = 0) {
    if (!fullText || !words || words.length === 0) return [];
    const ranges = [];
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
            lastRange.endTime = Math.max(lastRange.endTime, w.end);
        }
    });
    return ranges;
}

export function renderKaraokeBackdrop() {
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

export function showInEditorKaraoke(words, rawText = '', startOffset = 0) {
    if (!DOM.scriptEditor || !DOM.scriptKaraokeOverlay) return;
    state.karaokeRanges = buildKaraokeRanges(DOM.scriptEditor.value, words, startOffset);
    state.karaokeSnapshot = DOM.scriptEditor.value;
    state.karaokeActiveIndex = state.karaokeRanges.length > 0 ? 0 : -1;
    state.karaokePausedRange = null;
    state.karaokeStale = false;
    DOM.scriptKaraokeOverlay.classList.remove('hidden');
    renderKaraokeBackdrop();
}

export function hideInEditorKaraoke() {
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

export function shiftPausedMarkerOnEdit(prevText, nextText) {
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

export async function handleAudioPreview(scope = 'auto') {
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

    DOM.audioPreviewBar.classList.remove('hidden');
    if (DOM.audioPreviewTag) {
        DOM.audioPreviewTag.textContent = scopeTag;
        DOM.audioPreviewTag.classList.add('generating');
    }
    if (DOM.audioPreviewLabel) {
        DOM.audioPreviewLabel.innerHTML = `${iconSvg('loader', 'icon-sm')} Đang khởi tạo &amp; tạo âm thanh (${scopeTag})...`;
    }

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
