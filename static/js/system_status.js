/**
 * system_status.js - System readiness status indicator and diagnostic warning banner (R5.7).
 */

import { DOM, iconSvg, escapeHtml } from './core.js';

export function updateSystemBanner(kind, htmlContent) {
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

export async function checkSystemStatus() {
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
