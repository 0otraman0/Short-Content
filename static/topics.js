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
  const nicheInput = document.getElementById("topic-niche-input");
  const angleSelect = document.getElementById("topic-angle-select");
  const quickChipsEl = document.getElementById("topic-quick-chips");
  const recentChipsEl = document.getElementById("topic-recent-chips");
  const tabBtnAi = document.getElementById("topics-tab-btn-ai");
  const tabBtnBank = document.getElementById("topics-tab-btn-bank");
  const tabBtnStyle = document.getElementById("topics-tab-btn-style");
  const panelAi = document.getElementById("topics-panel-ai");
  const panelBank = document.getElementById("topics-panel-bank");
  const panelStyle = document.getElementById("topics-panel-style");
  const aiCountBadge = document.getElementById("topics-ai-count");
  const bankCountBadge = document.getElementById("topics-bank-count");
  const styleCountBadge = document.getElementById("topics-style-count");
  const styleListEl = document.getElementById("style-reference-list");
  const styleFormEl = document.getElementById("style-reference-form");
  const newStyleBtn = document.getElementById("btn-new-style-reference");
  const saveStyleBtn = document.getElementById("btn-save-style-reference");
  const styleStatusEl = document.getElementById("style-reference-status");
  const sessionGeneratedHooks = [];
  if (!modalEl || !listEl || !openBtn) return; // Modal HTML not added yet: do nothing.

  function switchTopicsTab(tabName) {
    const isBank = tabName === "bank";
    const isStyle = tabName === "style";
    if (tabBtnAi) {
      tabBtnAi.classList.toggle("active", !isBank && !isStyle);
      tabBtnAi.setAttribute("aria-selected", !isBank && !isStyle ? "true" : "false");
    }
    if (tabBtnBank) {
      tabBtnBank.classList.toggle("active", isBank);
      tabBtnBank.setAttribute("aria-selected", isBank ? "true" : "false");
    }
    if (tabBtnStyle) {
      tabBtnStyle.classList.toggle("active", isStyle);
      tabBtnStyle.setAttribute("aria-selected", isStyle ? "true" : "false");
    }
    if (panelAi) panelAi.classList.toggle("active", !isBank && !isStyle);
    if (panelBank) panelBank.classList.toggle("active", isBank);
    if (panelStyle) panelStyle.classList.toggle("active", isStyle);
    if (isStyle) loadStyleReferences();
  }

  function iconSvg(name, extraClass) {
    const cls = extraClass ? "icon " + extraClass : "icon";
    return '<svg class="' + cls + '" aria-hidden="true"><use href="/static/icons.svg#' + name + '"></use></svg>';
  }

  function resetTopicFormState() {
    if (formEl) formEl.classList.add("hidden");
    if (newBtn) newBtn.innerHTML = iconSvg("plus", "icon-sm") + " Tạo chủ đề mới";
    if (statusEl) statusEl.textContent = "";
  }

  function renderRecentChips(searches) {
    if (!recentChipsEl) return;
    if (!searches || !searches.length) {
      recentChipsEl.innerHTML = "";
      recentChipsEl.classList.add("hidden");
      return;
    }
    recentChipsEl.classList.remove("hidden");
    recentChipsEl.innerHTML = '<span class="topic-chips-label">Tìm gần đây:</span>';
    searches.forEach(function (term) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-chip topic-chip-btn";
      btn.textContent = term;
      btn.onclick = function () {
        if (nicheInput) {
          nicheInput.value = term;
          nicheInput.focus();
        }
      };
      recentChipsEl.appendChild(btn);
    });
  }

  async function loadSearchState() {
    try {
      const res = await fetch("/api/topics/search-state");
      if (!res.ok) return;
      const data = await res.json();
      if (!data.success) return;
      const lq = data.last_query || {};
      if (nicheInput && !nicheInput.value) {
        nicheInput.value = lq.niche || "";
      }
      if (angleSelect && lq.angle) {
        angleSelect.value = lq.angle;
      }
      renderRecentChips(data.recent_searches || []);
      if (aiSlot && !aiSlot.innerHTML.trim() && data.last_generated_topics && data.last_generated_topics.length) {
        renderAiTopics(data.last_generated_topics, true);
      }
    } catch (_) {}
  }

  function openModal() {
    if (typeof window.openAppModal === "function") {
      window.openAppModal(modalEl);
    } else if (typeof modalEl.showModal === "function" && !modalEl.open) {
      modalEl.showModal();
    }
    if (topicsStatus) topicsStatus.textContent = "";
    loadSearchState();
    loadTopics();
  }

  function closeModal() {
    if (typeof window.closeAppModal === "function") {
      window.closeAppModal(modalEl);
    } else if (typeof modalEl.close === "function" && modalEl.open) {
      modalEl.close();
    }
    resetTopicFormState();
  }

  modalEl.addEventListener("close", resetTopicFormState);

  function applyTopicToEditor(t) {
    const editor = document.getElementById("script-editor");
    if (editor) {
      editor.value = t.hook + " " + t.fact;
      editor.focus();
      if (typeof updateStatsDisplay === "function") updateStatsDisplay();
      if (typeof scheduleAutosave === "function") scheduleAutosave();
    }
    if (t.topic_type === "hypothesis") {
      const btnHypo = document.getElementById("btn-mode-hypo");
      if (btnHypo) btnHypo.click();
    } else {
      const btnFact = document.getElementById("btn-mode-fact");
      if (btnFact) btnFact.click();
    }
    closeModal();
  }

  async function loadTopics() {
    listEl.innerHTML = "<div class='list-state list-loading'>" + iconSvg("loader", "icon-sm") + " <span>Đang tải chủ đề...</span></div>";
    try {
      const res = await fetch("/api/topics?only_unused=true");
      const data = await res.json();
      if (!data.success) throw new Error(data.detail || "Không tải được chủ đề.");
      renderTopics(data.topics || [], data);
    } catch (e) {
      listEl.innerHTML =
        "<div class='list-state list-error'>" +
        iconSvg("alert-triangle", "icon-sm") +
        " <span>Lỗi: " + escapeHtml(e.message) + "</span>" +
        "<button type='button' class='btn-secondary btn-compact btn-retry-list'>Thử lại</button>" +
        "</div>";
      const retryBtn = listEl.querySelector(".btn-retry-list");
      if (retryBtn) retryBtn.onclick = loadTopics;
    }

    async function loadStyleReferences() {
      if (!styleListEl) return;
      styleListEl.innerHTML = "<div class='list-state list-loading'>" + iconSvg("loader", "icon-sm") + " <span>Đang tải Style Bank...</span></div>";
      try {
        const res = await fetch("/api/style-bank");
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.detail || "Không tải được Style Bank.");
        renderStyleReferences(data.references || []);
      } catch (e) {
        styleListEl.innerHTML =
          "<div class='list-state list-error'>" +
          iconSvg("alert-triangle", "icon-sm") +
          " <span>Lỗi: " + escapeHtml(e.message) + "</span>" +
          "<button type='button' class='btn-secondary btn-compact btn-retry-list'>Thử lại</button>" +
          "</div>";
        const retryBtn = styleListEl.querySelector(".btn-retry-list");
        if (retryBtn) retryBtn.onclick = loadStyleReferences;
      }
    }

    function renderStyleReferences(references) {
      if (styleCountBadge) styleCountBadge.textContent = "(" + references.length + ")";
      if (!references.length) {
        styleListEl.innerHTML = "<div class='list-state list-empty'>Chưa có reference. Dán transcript thật để bắt đầu.</div>";
        return;
      }
      styleListEl.innerHTML = "";
      references.forEach(function (reference) {
        const card = document.createElement("div");
        card.className = "style-reference-card";
        card.innerHTML =
          "<div class='style-reference-head'>" +
          "<strong>" + escapeHtml(reference.channel) + " — " + escapeHtml(reference.video_title) + "</strong>" +
          "<span class='style-reference-state'>" + (reference.active ? "Đang bật" : "Đã tắt") + "</span>" +
          "</div>" +
          "<p class='topic-card-source'>" + escapeHtml(reference.url || "Không có URL") + "</p>" +
          "<p class='style-reference-analysis'>" +
          escapeHtml(reference.analysis && reference.analysis.hook_type ? "Hook: " + reference.analysis.hook_type : "Chưa có phân tích") +
          "</p>";

        const actions = document.createElement("div");
        actions.className = "topic-card-actions";
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn-secondary btn-compact";
        toggleBtn.textContent = reference.active ? "Tắt" : "Bật";
        toggleBtn.onclick = async function () {
          try {
            const res = await fetch("/api/style-bank/" + encodeURIComponent(reference.id) + "/active", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ active: !reference.active }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.detail || "Không cập nhật được.");
            loadStyleReferences();
          } catch (e) {
            if (styleStatusEl) styleStatusEl.textContent = "Lỗi: " + e.message;
          }
        };

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn-secondary btn-compact";
        deleteBtn.textContent = "Xóa";
        deleteBtn.onclick = async function () {
          try {
            const res = await fetch("/api/style-bank/" + encodeURIComponent(reference.id), { method: "DELETE" });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.detail || "Không xóa được.");
            loadStyleReferences();
          } catch (e) {
            if (styleStatusEl) styleStatusEl.textContent = "Lỗi: " + e.message;
          }
        };

        actions.appendChild(toggleBtn);
        actions.appendChild(deleteBtn);
        card.appendChild(actions);
        styleListEl.appendChild(card);
      });
    }

    async function saveStyleReference() {
      const channel = document.getElementById("style-reference-channel").value.trim();
      const videoTitle = document.getElementById("style-reference-title").value.trim();
      const url = document.getElementById("style-reference-url").value.trim();
      const transcript = document.getElementById("style-reference-transcript").value.trim();
      if (!channel || !videoTitle || !transcript) {
        styleStatusEl.textContent = "Nhập channel, title và transcript thật.";
        return;
      }
      saveStyleBtn.disabled = true;
      styleStatusEl.textContent = "Đang phân tích cấu trúc bằng Gemini...";
      try {
        const res = await fetch("/api/style-bank", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: channel, video_title: videoTitle, url: url, transcript: transcript }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.detail || "Không lưu được reference.");
        styleStatusEl.textContent = "Đã lưu và phân tích reference.";
        styleFormEl.classList.add("hidden");
        loadStyleReferences();
      } catch (e) {
        styleStatusEl.textContent = "Lỗi: " + e.message;
      } finally {
        saveStyleBtn.disabled = false;
      }
    }
  }

  function renderTopics(topics, meta) {
    if (countEl) countEl.textContent = "Còn " + meta.unused + "/" + meta.total + " chủ đề chưa dùng.";
    if (bankCountBadge) bankCountBadge.textContent = "(" + meta.unused + "/" + meta.total + ")";
    if (!topics.length) {
      listEl.innerHTML = "<div class='list-state list-empty'>Đã dùng hết chủ đề. Bấm '+ Tạo chủ đề mới' để thêm chủ đề của bạn.</div>";
      return;
    }
    listEl.innerHTML = "";

    topics.forEach(function (t) {
      const card = document.createElement("div");
      card.className = "topic-card";
      card.innerHTML =
        "<strong>#" + escapeHtml(t.id) + " - " + escapeHtml(t.hook) + "</strong>" +
        "<p class='topic-card-fact'>" + escapeHtml(t.fact) + "</p>" +
        "<p class='topic-card-source'>Nguồn: " + escapeHtml(t.source) + "</p>";

      const actions = document.createElement("div");
      actions.className = "topic-card-actions";

      const useBtn = document.createElement("button");
      useBtn.className = "btn-secondary btn-compact";
      useBtn.innerHTML = iconSvg("pencil", "icon-sm") + " Dùng chủ đề này";
      useBtn.onclick = function () {
        applyTopicToEditor(t);
      };

      const doneBtn = document.createElement("button");
      doneBtn.className = "btn-secondary btn-compact";
      doneBtn.innerHTML = iconSvg("check", "icon-sm") + " Đã dùng";
      doneBtn.onclick = async function () {
        await fetch("/api/topics/" + encodeURIComponent(t.id) + "/use", { method: "POST" });
        loadTopics();
      };

      actions.appendChild(useBtn);
      actions.appendChild(doneBtn);
      card.appendChild(actions);
      listEl.appendChild(card);
    });
  }

  function renderAiTopics(topics, isRestored) {
    aiSlot.innerHTML = "";
    if (aiCountBadge) aiCountBadge.textContent = topics && topics.length ? "(" + topics.length + ")" : "";
    if (!topics || !topics.length) return;

    const container = document.createElement("div");
    container.className = "ai-topics-box";

    const header = document.createElement("div");
    header.className = "ai-topics-header";
    const headerLabel = isRestored
      ? "ĐỢT GỢI Ý GẦN NHẤT (" + topics.length + " CHỦ ĐỀ ĐÃ LƯU) — HÃY TRA LẠI NGUỒN"
      : "ĐÃ TẠO " + topics.length + " CHỦ ĐỀ AI — CHƯA KIỂM CHỨNG, HÃY TRA LẠI NGUỒN";
    header.innerHTML =
      "<p class='ai-topics-warning'>" + iconSvg("sparkles", "icon-sm") + " " + headerLabel + "</p>";

    const saveAllBtn = document.createElement("button");
    saveAllBtn.className = "btn-secondary btn-compact";
    saveAllBtn.innerHTML = iconSvg("save", "icon-sm") + " Lưu tất cả (" + topics.length + ") vào ngân hàng";
    saveAllBtn.onclick = async function () {
      saveAllBtn.disabled = true;
      saveAllBtn.innerHTML = iconSvg("loader", "icon-sm") + " Đang lưu...";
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
      saveAllBtn.innerHTML = iconSvg("check", "icon-sm") + " Đã lưu xong";
    };

    header.appendChild(saveAllBtn);
    container.appendChild(header);

    const cardsWrapper = document.createElement("div");
    cardsWrapper.className = "ai-topics-list";

    topics.forEach(function (t, idx) {
      const isHypo = (t.topic_type === "hypothesis");
      const badgeHtml = isHypo
        ? "<span class='topic-type-badge'>" + iconSvg("sparkles", "icon-sm") + " Giả thuyết &amp; Bí ẩn</span>"
        : "<span class='topic-type-badge'>" + iconSvg("flask", "icon-sm") + " Sự thật</span>";

      const card = document.createElement("div");
      card.className = "ai-topic-card";
      card.innerHTML =
        "<div class='ai-topic-card-head'>" +
        "<strong class='ai-topic-card-title'>" + (idx + 1) + ". " + escapeHtml(t.hook) + "</strong>" +
        badgeHtml +
        "</div>" +
        "<p class='topic-card-fact'>" + escapeHtml(t.fact) + "</p>" +
        "<p class='topic-card-source'>Nguồn: " + escapeHtml(t.source) + "</p>";

      const actions = document.createElement("div");
      actions.className = "topic-card-actions";

      const useBtn = document.createElement("button");
      useBtn.className = "btn-secondary btn-compact";
      useBtn.innerHTML = iconSvg("pencil", "icon-sm") + " Dùng chủ đề này";
      useBtn.onclick = function () {
        applyTopicToEditor(t);
      };

      const saveBtn = document.createElement("button");
      saveBtn.className = "btn-secondary btn-compact";
      saveBtn.innerHTML = iconSvg("save", "icon-sm") + " Lưu vào ngân hàng";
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
          saveBtn.innerHTML = iconSvg("check", "icon-sm") + " Đã lưu #" + data.topic.id;
          topicsStatus.textContent = "Đã lưu chủ đề #" + data.topic.id + " vào ngân hàng.";
          loadTopics();
        } catch (e) {
          topicsStatus.textContent = "Lỗi: " + e.message;
          saveBtn.disabled = false;
        }
      };

      const moreLikeBtn = document.createElement("button");
      moreLikeBtn.className = "btn-secondary btn-compact";
      moreLikeBtn.innerHTML = iconSvg("sparkles", "icon-sm") + " Tương tự ý này";
      moreLikeBtn.onclick = function () {
        generateTopicsByType(t.topic_type || "fact", t.hook);
      };

      actions.appendChild(useBtn);
      actions.appendChild(saveBtn);
      actions.appendChild(moreLikeBtn);
      card.appendChild(actions);
      cardsWrapper.appendChild(card);
    });

    container.appendChild(cardsWrapper);
    aiSlot.appendChild(container);
  }

  async function generateTopicsByType(type, seedHook) {
    switchTopicsTab("ai");
    const isHypo = (type === "hypothesis");
    const activeBtn = isHypo ? genMysteryBtn : genBtn;
    const nicheVal = nicheInput ? nicheInput.value.trim() : "";
    const angleVal = angleSelect ? angleSelect.value : "any";
    const cleanSeed = seedHook ? String(seedHook).trim() : "";

    if (activeBtn) {
      activeBtn.disabled = true;
      activeBtn.innerHTML = iconSvg("loader", "icon-sm") + " Đang tạo...";
    }
    topicsStatus.textContent = cleanSeed
      ? "Đang tìm thêm 10 ý tương tự..."
      : (isHypo
        ? "Đang nhờ AI nghĩ 10 bí ẩn & giả thuyết khoa học" + (nicheVal ? " về \"" + nicheVal + "\"" : "") + "..."
        : "Đang nhờ AI nghĩ 10 sự thật khoa học" + (nicheVal ? " về \"" + nicheVal + "\"" : "") + "...");

    aiSlot.innerHTML = "<p class='empty-hint is-centered'>" + iconSvg("loader", "icon-sm") + " Đang kết nối Gemini để tạo 10 " + (isHypo ? "giả thuyết &amp; bí ẩn khoa học" : "sự thật khoa học") + "...</p>";

    try {
      const res = await fetch("/api/topics/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: 10,
          exclude_hooks: sessionGeneratedHooks,
          topic_type: type,
          niche: nicheVal,
          angle: angleVal,
          seed_hook: cleanSeed,
        }),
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
      renderAiTopics(topics, false);
      loadSearchState();
      topicsStatus.textContent = "Đã tạo thành công " + topics.length + (isHypo ? " bí ẩn & giả thuyết khoa học!" : " sự thật khoa học mới!");
    } catch (e) {
      topicsStatus.textContent = "Lỗi: " + e.message;
    } finally {
      if (activeBtn) {
        activeBtn.disabled = false;
        activeBtn.innerHTML = isHypo
          ? iconSvg("refresh", "icon-sm") + " Tạo 10 bí ẩn khác"
          : iconSvg("refresh", "icon-sm") + " Tạo 10 sự thật khác";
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
      newBtn.innerHTML = iconSvg("plus", "icon-sm") + " Tạo chủ đề mới";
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
  if (tabBtnAi) tabBtnAi.addEventListener("click", () => switchTopicsTab("ai"));
  if (tabBtnBank) tabBtnBank.addEventListener("click", () => switchTopicsTab("bank"));
  if (tabBtnStyle) tabBtnStyle.addEventListener("click", () => switchTopicsTab("style"));
  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
  modalEl.addEventListener("click", function (e) {
    if (e.target === modalEl) closeModal();
  });
  if (quickChipsEl) {
    quickChipsEl.addEventListener("click", function (e) {
      const btn = e.target.closest(".topic-chip-btn");
      if (!btn || !nicheInput) return;
      nicheInput.value = btn.getAttribute("data-niche") || "";
      nicheInput.focus();
    });
  }
  if (genBtn) genBtn.addEventListener("click", () => generateTopicsByType("fact", ""));
  if (genMysteryBtn) genMysteryBtn.addEventListener("click", () => generateTopicsByType("hypothesis", ""));
  if (newBtn) {
    newBtn.addEventListener("click", function () {
      const hidden = formEl.classList.toggle("hidden");
      newBtn.innerHTML = hidden
        ? iconSvg("plus", "icon-sm") + " Tạo chủ đề mới"
        : iconSvg("minus", "icon-sm") + " Đóng form";
      if (!hidden) hookInput.focus();
    });
  }
  if (saveBtn) saveBtn.addEventListener("click", saveNewTopic);
  if (newStyleBtn) {
    newStyleBtn.addEventListener("click", function () {
      styleFormEl.classList.toggle("hidden");
      styleStatusEl.textContent = "";
    });
  }
  if (saveStyleBtn) saveStyleBtn.addEventListener("click", saveStyleReference);
})();
