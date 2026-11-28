// topics.js - Topic Suggestion modal for Short-Content.
// Opens like the voice modal: a centered overlay listing all unused topics
// plus a form to add a new one. Triggered by #btn-topics-toolbar in the
// editor toolbar. No dependency on app.js internals:
// "Dung chu de nay" only puts hook + fact into #script-editor, closes the
// modal, then the user presses the existing "Dung khung tu dau" button.

(function () {
  const modalEl = document.getElementById("topics-modal");
  const listEl = document.getElementById("topics-modal-list");
  const countEl = document.getElementById("topics-count");
  const openBtn = document.getElementById("btn-topics-toolbar");
  const closeBtn = document.getElementById("btn-close-topics-modal");
  const cancelBtn = document.getElementById("btn-cancel-topics");
  const newBtn = document.getElementById("btn-new-topic");
  const genBtn = document.getElementById("btn-generate-topic");
  const genMysteryBtn = document.getElementById("btn-generate-mystery");
  const aiSlot = document.getElementById("ai-topic-slot");
  const topicsStatus = document.getElementById("topics-status");
  const formEl = document.getElementById("new-topic-form");
  const hookInput = document.getElementById("new-topic-hook");
  const factInput = document.getElementById("new-topic-fact");
  const sourceInput = document.getElementById("new-topic-source");
  const saveBtn = document.getElementById("btn-save-new-topic");
  const statusEl = document.getElementById("new-topic-status");
  const sessionGeneratedHooks = [];
  if (!modalEl || !listEl || !openBtn) return; // Modal HTML not added yet: do nothing.

  function openModal() {
    modalEl.classList.remove("hidden");
    if (aiSlot) aiSlot.innerHTML = "";
    if (topicsStatus) topicsStatus.textContent = "";
    loadTopics();
  }

  function closeModal() {
    modalEl.classList.add("hidden");
    if (formEl) formEl.classList.add("hidden");
    if (newBtn) newBtn.textContent = "＋ Tạo chủ đề mới";
    if (statusEl) statusEl.textContent = "";
  }

  async function loadTopics() {
    listEl.innerHTML = "<p class='empty-hint'>Đang tải chủ đề...</p>";
    try {
      const res = await fetch("/api/topics?only_unused=true");
      const data = await res.json();
      if (!data.success) throw new Error(data.detail || "Không tải được chủ đề.");
      renderTopics(data.topics || [], data);
    } catch (e) {
      listEl.innerHTML = "<p class='empty-hint'>Lỗi: " + escapeHtml(e.message) + "</p>";
    }
  }

  function renderTopics(topics, meta) {
    if (countEl) countEl.textContent = "Còn " + meta.unused + "/" + meta.total + " chủ đề chưa dùng.";
    if (!topics.length) {
      listEl.innerHTML = "<p class='empty-hint'>Đã dùng hết chủ đề. Bấm '＋ Tạo chủ đề mới' để thêm chủ đề của bạn.</p>";
      return;
    }
    listEl.innerHTML = "";

    topics.forEach(function (t) {
      const card = document.createElement("div");
      card.className = "topic-card";
      card.style.cssText = "border:1px solid var(--border-color);border-radius:8px;padding:12px;margin:0;";
      card.innerHTML =
        "<strong>#" + escapeHtml(t.id) + " - " + escapeHtml(t.hook) + "</strong>" +
        "<p style='font-size:0.85rem;margin:6px 0;'>" + escapeHtml(t.fact) + "</p>" +
        "<p style='font-size:0.75rem;color:var(--text-muted);margin:0 0 8px;'>Nguồn: " + escapeHtml(t.source) + "</p>";

      const useBtn = document.createElement("button");
      useBtn.className = "btn-secondary";
      useBtn.textContent = "✍️ Dùng chủ đề này";
      useBtn.onclick = function () {
        const editor = document.getElementById("script-editor");
        if (editor) {
          editor.value = t.hook + " " + t.fact;
          editor.focus();
        }
        if (t.topic_type === "hypothesis") {
          const btnHypo = document.getElementById("btn-mode-hypo");
          if (btnHypo) btnHypo.click();
        } else {
          const btnFact = document.getElementById("btn-mode-fact");
          if (btnFact) btnFact.click();
        }
        closeModal();
      };

      const doneBtn = document.createElement("button");
      doneBtn.className = "btn-secondary";
      doneBtn.style.marginLeft = "8px";
      doneBtn.textContent = "✅ Đã dùng";
      doneBtn.onclick = async function () {
        await fetch("/api/topics/" + encodeURIComponent(t.id) + "/use", { method: "POST" });
        loadTopics();
      };

      card.appendChild(useBtn);
      card.appendChild(doneBtn);
      listEl.appendChild(card);
    });
  }

  function renderAiTopics(topics) {
    aiSlot.innerHTML = "";
    if (!topics || !topics.length) return;

    const container = document.createElement("div");
    container.style.cssText = "border:1px solid var(--accent);border-radius:8px;padding:12px;background:rgba(99,102,241,0.08);";

    const header = document.createElement("div");
    header.style.cssText = "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;";
    header.innerHTML =
      "<p style='font-size:0.78rem;color:var(--accent);font-weight:700;margin:0;'>✨ ĐÃ TẠO " + topics.length + " CHỦ ĐỀ AI — CHƯA KIỂM CHỨNG, HÃY TRA LẠI NGUỒN</p>";

    const saveAllBtn = document.createElement("button");
    saveAllBtn.className = "btn-secondary";
    saveAllBtn.style.fontSize = "0.78rem";
    saveAllBtn.textContent = "💾 Lưu tất cả (" + topics.length + ") vào ngân hàng";
    saveAllBtn.onclick = async function () {
      saveAllBtn.disabled = true;
      saveAllBtn.textContent = "⏳ Đang lưu...";
      let savedCount = 0;
      for (const t of topics) {
        try {
          const res = await fetch("/api/topics", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hook: t.hook, fact: t.fact, source: t.source }),
          });
          const data = await res.json();
          if (res.ok && data.success) savedCount++;
        } catch (_) {}
      }
      topicsStatus.textContent = "Đã lưu thành công " + savedCount + "/" + topics.length + " chủ đề vào ngân hàng.";
      loadTopics();
      saveAllBtn.textContent = "✅ Đã lưu xong";
    };

    header.appendChild(saveAllBtn);
    container.appendChild(header);

    const cardsWrapper = document.createElement("div");
    cardsWrapper.style.cssText = "display:flex;flex-direction:column;gap:10px;max-height:420px;overflow-y:auto;padding-right:4px;";

    topics.forEach(function (t, idx) {
      const isHypo = (t.topic_type === "hypothesis");
      const badgeHtml = isHypo
        ? "<span style='font-size:0.68rem;font-weight:700;color:#c084fc;background:rgba(168,85,247,0.15);padding:1px 6px;border-radius:3px;margin-left:6px;'>🌌 Giả thuyết & Bí ẩn</span>"
        : "<span style='font-size:0.68rem;font-weight:700;color:#38bdf8;background:rgba(56,189,248,0.15);padding:1px 6px;border-radius:3px;margin-left:6px;'>🔬 Sự thật</span>";

      const card = document.createElement("div");
      card.style.cssText = "border:1px solid rgba(255,255,255,0.1);border-radius:6px;padding:10px;background:var(--bg-surface-elevated, #1f2937);";
      card.innerHTML =
        "<div style='display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-bottom:4px;'>" +
        "<strong style='color:var(--text-primary);'>" + (idx + 1) + ". " + escapeHtml(t.hook) + "</strong>" +
        badgeHtml +
        "</div>" +
        "<p style='font-size:0.85rem;margin:4px 0 6px;color:var(--text-secondary);'>" + escapeHtml(t.fact) + "</p>" +
        "<p style='font-size:0.75rem;color:var(--text-muted);margin:0 0 8px;'>Nguồn: " + escapeHtml(t.source) + "</p>";

      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;gap:8px;";

      const useBtn = document.createElement("button");
      useBtn.className = "btn-secondary";
      useBtn.style.fontSize = "0.78rem";
      useBtn.textContent = "✍️ Dùng chủ đề này";
      useBtn.onclick = function () {
        const editor = document.getElementById("script-editor");
        if (editor) {
          editor.value = t.hook + " " + t.fact;
          editor.focus();
        }
        if (isHypo) {
          const btnHypo = document.getElementById("btn-mode-hypo");
          if (btnHypo) btnHypo.click();
        } else {
          const btnFact = document.getElementById("btn-mode-fact");
          if (btnFact) btnFact.click();
        }
        closeModal();
      };

      const saveBtn = document.createElement("button");
      saveBtn.className = "btn-secondary";
      saveBtn.style.fontSize = "0.78rem";
      saveBtn.textContent = "💾 Lưu vào ngân hàng";
      saveBtn.onclick = async function () {
        saveBtn.disabled = true;
        try {
          const res = await fetch("/api/topics", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hook: t.hook, fact: t.fact, source: t.source }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error((data && data.detail) || "Không lưu được.");
          saveBtn.textContent = "✅ Đã lưu #" + data.topic.id;
          topicsStatus.textContent = "Đã lưu chủ đề #" + data.topic.id + " vào ngân hàng.";
          loadTopics();
        } catch (e) {
          topicsStatus.textContent = "Lỗi: " + e.message;
          saveBtn.disabled = false;
        }
      };

      actions.appendChild(useBtn);
      actions.appendChild(saveBtn);
      card.appendChild(actions);
      cardsWrapper.appendChild(card);
    });

    container.appendChild(cardsWrapper);
    aiSlot.appendChild(container);
  }

  async function generateTopicsByType(type) {
    const isHypo = (type === "hypothesis");
    const activeBtn = isHypo ? genMysteryBtn : genBtn;
    const origText = isHypo ? "🌌 10 Giả thuyết & Bí ẩn" : "🔬 10 Sự thật khoa học";

    if (activeBtn) {
      activeBtn.disabled = true;
      activeBtn.textContent = "⏳ Đang tạo...";
    }
    topicsStatus.textContent = isHypo
      ? "Đang nhờ AI nghĩ 10 bí ẩn & giả thuyết khoa học chưa giải, không trùng lặp..."
      : "Đang nhờ AI nghĩ 10 sự thật khoa học mới độc đáo, không trùng lặp...";

    aiSlot.innerHTML = "<p class='empty-hint' style='text-align:center;padding:12px;'>⏳ Đang kết nối Gemini để tạo 10 " + (isHypo ? "giả thuyết & bí ẩn khoa học" : "sự thật khoa học") + "...</p>";

    try {
      const res = await fetch("/api/topics/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: 10, exclude_hooks: sessionGeneratedHooks, topic_type: type }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error((data && data.detail) || "Không tạo được chủ đề.");
      const topics = data.topics || (data.topic ? [data.topic] : []);
      topics.forEach(function (t) {
        if (!t.topic_type) t.topic_type = type;
        if (t.hook && !sessionGeneratedHooks.includes(t.hook)) {
          sessionGeneratedHooks.push(t.hook);
        }
      });
      renderAiTopics(topics);
      topicsStatus.textContent = "Đã tạo thành công " + topics.length + (isHypo ? " bí ẩn & giả thuyết khoa học!" : " sự thật khoa học mới!");
    } catch (e) {
      topicsStatus.textContent = "Lỗi: " + e.message;
    } finally {
      if (activeBtn) {
        activeBtn.disabled = false;
        activeBtn.textContent = isHypo ? "🔄 Tạo 10 bí ẩn khác" : "🔄 Tạo 10 sự thật khác";
      }
    }
  }

  async function saveNewTopic() {
    const hook = hookInput.value.trim();
    const fact = factInput.value.trim();
    const source = sourceInput.value.trim();
    if (!hook || !fact) {
      statusEl.textContent = "Nhập hook và fact rồi mới lưu.";
      return;
    }
    saveBtn.disabled = true;
    statusEl.textContent = "Đang lưu...";
    try {
      const res = await fetch("/api/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hook: hook, fact: fact, source: source }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error((data && data.detail) || "Không lưu được chủ đề.");
      hookInput.value = "";
      factInput.value = "";
      sourceInput.value = "";
      formEl.classList.add("hidden");
      newBtn.textContent = "＋ Tạo chủ đề mới";
      statusEl.textContent = "Đã thêm chủ đề #" + data.topic.id + ".";
      loadTopics();
    } catch (e) {
      statusEl.textContent = "Lỗi: " + e.message;
    } finally {
      saveBtn.disabled = false;
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  openBtn.addEventListener("click", openModal);
  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
  modalEl.addEventListener("click", function (e) {
    if (e.target === modalEl) closeModal();
  });
  if (genBtn) genBtn.addEventListener("click", () => generateTopicsByType("fact"));
  if (genMysteryBtn) genMysteryBtn.addEventListener("click", () => generateTopicsByType("hypothesis"));
  if (newBtn) {
    newBtn.addEventListener("click", function () {
      const hidden = formEl.classList.toggle("hidden");
      newBtn.textContent = hidden ? "＋ Tạo chủ đề mới" : "－ Đóng form";
      if (!hidden) hookInput.focus();
    });
  }
  if (saveBtn) saveBtn.addEventListener("click", saveNewTopic);
})();
