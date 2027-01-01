(function () {
  const config = window.BLOG_BOT_CONFIG || {};
  const endpoint = config.endpoint || "";
  const title = config.title || "Blog Bot";
  const rootPrefix = (document.body && document.body.dataset.root) || "";

  const host = document.createElement("div");
  host.setAttribute("data-blog-bot", "");
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
        color-scheme: inherit;
        font-family: var(--font-sans, "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif);
      }
      * { box-sizing: border-box; }
      button, textarea { font: inherit; }
      .launcher {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 900;
        width: 40px;
        height: 40px;
        display: grid;
        place-items: center;
        border: 1px solid var(--line-strong, #c6c2b6);
        border-radius: 50%;
        background: var(--surface, #fcfbf8);
        color: var(--accent, #b3452a);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
        cursor: pointer;
      }
      .launcher:hover { border-color: var(--accent, #b3452a); }
      .launcher:focus-visible, .close:focus-visible, .send:focus-visible, textarea:focus-visible, .full-link:focus-visible {
        outline: 2px solid var(--accent, #b3452a);
        outline-offset: 2px;
      }
      .panel {
        position: fixed;
        right: 20px;
        bottom: 70px;
        z-index: 900;
        width: 356px;
        max-width: calc(100vw - 40px);
        height: 470px;
        max-height: calc(100vh - 108px);
        display: none;
        grid-template-rows: auto 1fr auto;
        overflow: hidden;
        border: 1px solid var(--line-strong, #c6c2b6);
        border-radius: 8px;
        background: var(--bg, #f6f4ee);
        box-shadow: var(--shadow-pop, 0 18px 48px rgba(28, 28, 24, 0.14));
        color: var(--text, #2e332e);
      }
      .panel.open { display: grid; }
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 11px 14px;
        border-bottom: 1px solid var(--line, #dedbd1);
        background: var(--surface, #fcfbf8);
      }
      h2 { margin: 0; font-size: 14.5px; font-weight: 650; color: var(--ink, #1f2320); }
      .head-actions { display: flex; align-items: center; gap: 10px; }
      .full-link { font-size: 12px; color: var(--accent, #b3452a); text-decoration: none; }
      .full-link:hover { text-decoration: underline; }
      .close {
        width: 28px; height: 28px;
        border: 0; border-radius: 4px;
        background: transparent;
        color: var(--muted, #5d635a);
        font-size: 18px; line-height: 1;
        cursor: pointer;
      }
      .close:hover { background: var(--surface-subtle, #eeece4); color: var(--ink, #1f2320); }
      .messages {
        margin: 0;
        padding: 12px;
        list-style: none;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .message { display: flex; }
      .message.user { justify-content: flex-end; }
      .bubble {
        max-width: 88%;
        padding: 8px 11px;
        border-radius: 8px;
        border: 1px solid var(--line, #dedbd1);
        background: var(--surface, #fcfbf8);
        font-size: 13.5px;
        line-height: 1.65;
        overflow-wrap: anywhere;
      }
      .message.user .bubble {
        background: var(--accent-soft, rgba(179,69,42,.09));
        border-color: var(--accent-line, rgba(179,69,42,.36));
        color: var(--ink, #1f2320);
        white-space: pre-wrap;
      }
      .bubble p { margin: 0 0 0.55em; }
      .bubble p:last-child { margin-bottom: 0; }
      .bubble .md-heading { font-weight: 600; margin: 0.4em 0 0.2em; color: var(--ink, #1f2320); }
      .bubble ul, .bubble ol { margin: 0.25em 0 0.5em; padding-left: 1.35em; }
      .bubble code { font-family: var(--font-mono, monospace); font-size: 0.88em; background: var(--code-bg, #eae7de); padding: 0 3px; border-radius: 3px; }
      .bubble pre { margin: 0.4em 0 0.5em; padding: 8px 10px; border-radius: 5px; background: var(--pre-bg, #efede5); border: 1px solid var(--line, #dedbd1); overflow-x: auto; font-size: 12px; }
      .bubble pre code { background: none; padding: 0; white-space: pre; }
      .bubble a { color: var(--accent, #b3452a); }
      form { padding: 10px 12px 12px; border-top: 1px solid var(--line, #dedbd1); background: var(--surface, #fcfbf8); }
      textarea {
        width: 100%;
        min-height: 58px;
        padding: 7px 9px;
        border: 1px solid var(--line-strong, #c6c2b6);
        border-radius: 6px;
        background: var(--bg, #f6f4ee);
        color: var(--ink, #1f2320);
        font-size: 13.5px;
        line-height: 1.5;
        resize: vertical;
      }
      textarea:focus { outline: none; border-color: var(--accent, #b3452a); }
      .actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
      .status { color: var(--muted, #5d635a); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .status.error { color: #b42318; }
      .send {
        flex-shrink: 0;
        min-width: 58px;
        height: 32px;
        padding: 0 12px;
        border: 1px solid var(--accent, #b3452a);
        border-radius: 5px;
        background: var(--accent, #b3452a);
        color: #fff;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }
      .send:disabled { opacity: 0.55; cursor: not-allowed; }
      @media (max-width: 959px) {
        .launcher, .panel { display: none !important; }
      }
    </style>
    <button class="launcher" type="button" aria-label="打开 Blog Bot" aria-expanded="false" title="Blog Bot">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg>
    </button>
    <section class="panel" role="dialog" aria-label="${escapeHtml(title)}">
      <div class="head">
        <h2>${escapeHtml(title)}</h2>
        <div class="head-actions">
          <a class="full-link" href="${escapeHtml(rootPrefix)}chatbot.html">完整页 ↗</a>
          <button class="close" type="button" aria-label="关闭">×</button>
        </div>
      </div>
      <ol class="messages" aria-live="polite">
        <li class="message bot"><div class="bubble">你好，我是 Blog Bot。可以问我博客里的主题或帮你找相关笔记。</div></li>
      </ol>
      <form>
        <label style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">输入问题</label>
        <textarea maxlength="1200" placeholder="输入问题…（Enter 发送）" required></textarea>
        <div class="actions">
          <span class="status">已就绪</span>
          <button class="send" type="submit">发送</button>
        </div>
      </form>
    </section>
  `;

  const launcher = shadow.querySelector(".launcher");
  const panel = shadow.querySelector(".panel");
  const close = shadow.querySelector(".close");
  const form = shadow.querySelector("form");
  const input = shadow.querySelector("textarea");
  const messages = shadow.querySelector(".messages");
  const status = shadow.querySelector(".status");
  const send = shadow.querySelector(".send");
  const history = [
    { role: "system", content: "你是一个博客里的中文小助手。回答要简洁、友好、准确；不知道时说明不知道。" }
  ];

  launcher.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  close.addEventListener("click", () => setOpen(false, true));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.classList.contains("open")) {
      setOpen(false, true);
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || send.disabled) return;

    input.value = "";
    send.disabled = true;
    append("user", text);
    const reply = append("bot", "思考中…");
    setStatus("正在连接", false);

    try {
      const answer = await ask(text);
      renderInto(reply, answer, false);
      history.push({ role: "user", content: text }, { role: "assistant", content: answer });
      trimHistory();
      setStatus("已完成", false);
    } catch (error) {
      renderInto(reply, error.message, true);
      setStatus(error.message, true);
    } finally {
      send.disabled = false;
      input.focus({ preventScroll: true });
    }
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  function setOpen(open, returnFocus) {
    panel.classList.toggle("open", open);
    launcher.setAttribute("aria-expanded", String(open));
    launcher.setAttribute("aria-label", open ? "关闭 Blog Bot" : "打开 Blog Bot");
    if (open) {
      input.focus({ preventScroll: true });
    } else if (returnFocus) {
      launcher.focus();
    }
  }

  function renderInto(bubble, text, isError) {
    if (!isError && window.FTFMarkdown) {
      bubble.innerHTML = window.FTFMarkdown.render(text);
    } else {
      bubble.textContent = text;
    }
    messages.scrollTop = messages.scrollHeight;
  }

  function append(role, text) {
    const item = document.createElement("li");
    const bubble = document.createElement("div");
    item.className = `message ${role === "user" ? "user" : "bot"}`;
    bubble.className = "bubble";
    bubble.textContent = text;
    item.appendChild(bubble);
    messages.appendChild(item);
    messages.scrollTop = messages.scrollHeight;
    return bubble;
  }

  function setStatus(text, isError) {
    status.textContent = text;
    status.classList.toggle("error", Boolean(isError));
  }

  function trimHistory() {
    const system = history[0];
    const tail = history.slice(-12);
    history.splice(0, history.length, system, ...tail.filter((message) => message.role !== "system"));
  }

  async function ask(text) {
    if (!endpoint || endpoint.includes("YOUR_WORKER_SUBDOMAIN")) {
      throw new Error("聊天接口还没有配置。");
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [...history, { role: "user", content: text }] })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || `请求失败：${response.status}`);
    }
    if (payload.remaining !== undefined) {
      setStatus(`今日剩余额度：${payload.remaining}`, false);
    }
    return payload.reply || "我暂时没有生成有效回复。";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }
})();
