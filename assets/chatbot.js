(function () {
  const config = window.BLOG_BOT_CONFIG || {};
  const endpoint = config.endpoint || "";
  const form = document.querySelector("#chat-form");
  const input = document.querySelector("#chat-input");
  const list = document.querySelector("#message-list");
  const status = document.querySelector("#chat-status");
  const quotaHint = document.querySelector("#quota-hint");
  const submitButton = form.querySelector('button[type="submit"]');
  const suggestions = document.querySelector("[data-prompt-suggestions]");

  const state = {
    messages: [
      {
        role: "system",
        content: "你是一个博客里的中文小助手。回答要简洁、友好、准确；不知道时说明不知道。"
      }
    ],
    busy: false
  };

  function setStatus(text, isError) {
    status.textContent = text;
    status.classList.toggle("error", Boolean(isError));
  }

  function scrollToBottom() {
    list.scrollTop = list.scrollHeight;
  }

  function appendMessage(role, text, isMarkdown) {
    const item = document.createElement("li");
    const bubble = document.createElement("div");
    item.className = `message ${role === "user" ? "user" : "bot"}`;
    bubble.className = "message-bubble";
    if (isMarkdown && window.FTFMarkdown) {
      bubble.innerHTML = window.FTFMarkdown.render(text);
    } else {
      bubble.textContent = text;
    }
    item.appendChild(bubble);
    list.appendChild(item);
    scrollToBottom();
    return bubble;
  }

  function renderReply(bubble, text, isError) {
    if (!isError && window.FTFMarkdown) {
      bubble.innerHTML = window.FTFMarkdown.render(text);
    } else {
      bubble.textContent = text;
      bubble.classList.add("error");
    }
    scrollToBottom();
  }

  function trimHistory() {
    const system = state.messages[0];
    const tail = state.messages.slice(-12);
    state.messages = [system, ...tail.filter((message) => message.role !== "system")];
  }

  async function sendMessage(message) {
    if (!endpoint || endpoint.includes("YOUR_WORKER_SUBDOMAIN")) {
      throw new Error("聊天接口还没有配置。");
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [...state.messages, { role: "user", content: message }]
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || `请求失败：${response.status}`);
    }

    if (payload.remaining !== undefined && quotaHint) {
      quotaHint.textContent = `今日剩余额度：${payload.remaining}`;
    }

    return payload.reply || "我暂时没有生成有效回复。";
  }

  async function submitCurrent() {
    const message = input.value.trim();
    if (!message || state.busy) return;

    state.busy = true;
    submitButton.disabled = true;
    input.value = "";
    if (suggestions) suggestions.hidden = true;
    appendMessage("user", message, false);
    const replyBubble = appendMessage("bot", "思考中…", false);
    setStatus("正在连接 Blog Bot…", false);

    try {
      const reply = await sendMessage(message);
      renderReply(replyBubble, reply, false);
      state.messages.push({ role: "user", content: message }, { role: "assistant", content: reply });
      trimHistory();
      setStatus("已回复", false);
    } catch (error) {
      renderReply(replyBubble, error.message, true);
      setStatus(error.message, true);
    } finally {
      state.busy = false;
      submitButton.disabled = false;
      input.focus({ preventScroll: true });
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitCurrent();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submitCurrent();
    }
  });

  if (suggestions) {
    suggestions.querySelectorAll("[data-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        input.value = btn.dataset.prompt || btn.textContent;
        input.focus({ preventScroll: true });
      });
    });
  }
})();
