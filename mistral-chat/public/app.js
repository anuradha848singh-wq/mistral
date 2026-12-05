const providerListEl = document.getElementById("provider-list");
const messagesEl = document.getElementById("messages");
const welcomeEl = document.getElementById("welcome");
const greetingEl = document.getElementById("greeting");
const formEl = document.getElementById("chat-form");
const inputEl = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");
const newChatBtn = document.getElementById("new-chat-btn");
const settingsBtn = document.getElementById("settings-btn");
const sessionItem = document.getElementById("session-item");
const sessionName = document.getElementById("session-name");

const modelBtn = document.getElementById("model-btn");
const modelBtnLabel = document.getElementById("model-btn-label");
const modelMenu = document.getElementById("model-menu");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const modalFree = document.getElementById("modal-free");
const modalKeyLink = document.getElementById("modal-keylink");
const modalKey = document.getElementById("modal-key");
const modalStatus = document.getElementById("modal-status");
const modalConnect = document.getElementById("modal-connect");
const modalDisconnect = document.getElementById("modal-disconnect");
const modalClose = document.getElementById("modal-close");

const USERNAME = "Anurudh Pratap";
const DEFAULT_MODEL_LABEL = "GLM-5.3 Flash (Mistral Hosted)";

let providers = [];
let current = { provider: null, model: null };
let modalProvider = null;
let busy = false;
let sessionCount = 1;

/* ---------- greeting ---------- */

function setGreeting() {
  const h = new Date().getHours();
  const part =
    h >= 5 && h < 12 ? "Good morning" :
    h >= 12 && h < 17 ? "Good afternoon" :
    h >= 17 && h < 22 ? "Good evening" : "Quiet hours";
  greetingEl.textContent = `${part}, ${USERNAME}, steady code`;
}
setGreeting();
setInterval(setGreeting, 60000);

/* ---------- providers ---------- */

async function loadProviders() {
  const res = await fetch("/api/providers");
  providers = await res.json();

  renderProviderList();

  const active = providers.find((p) => p.id === current.provider && p.connected);
  if (!active) {
    const first = providers.find((p) => p.connected);
    if (first) selectProvider(first.id, first.defaultModel);
    else {
      current = { provider: null, model: null };
      updateComposer();
    }
  }
  updateComposer();
}

function renderProviderList() {
  providerListEl.innerHTML = "";
  for (const p of providers) {
    const btn = document.createElement("button");
    btn.className = "provider-row" + (p.connected ? " connected" : "");
    btn.innerHTML = `<span class="dot"></span><span class="p-name">${p.label}</span>` +
      (p.connected ? `<span class="p-tag">✓</span>` : `<span class="p-tag">Add</span>`);
    btn.addEventListener("click", () => openModal(p.id));
    providerListEl.appendChild(btn);
  }
}

function updateComposer() {
  const p = providers.find((x) => x.id === current.provider);
  if (p && p.connected) {
    modelBtnLabel.textContent = `${p.label} · ${current.model || p.defaultModel}`;
    sendBtn.disabled = busy;
  } else {
    modelBtnLabel.textContent = DEFAULT_MODEL_LABEL;
    sendBtn.disabled = true;
  }
}

/* ---------- connect modal ---------- */

function openModal(providerId) {
  modalProvider = providerId;
  const p = providers.find((x) => x.id === providerId);
  modalTitle.textContent = `Connect ${p.label}`;
  modalFree.textContent = p.freeInfo;
  modalKeyLink.href = p.keyUrl;
  modalStatus.textContent = "";
  modalStatus.className = "modal-status";
  modalKey.value = "";
  const connected = p.connected;
  modalDisconnect.classList.toggle("hidden", !connected);
  modalConnect.textContent = connected ? "Reconnect / Update key" : "Connect";
  modalBackdrop.classList.remove("hidden");
  modelMenu.classList.add("hidden");
  modalKey.focus();
}

function closeModal() {
  modalBackdrop.classList.add("hidden");
  modalProvider = null;
}

modalClose.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (e) => {
  if (e.target === modalBackdrop) closeModal();
});

modalConnect.addEventListener("click", async () => {
  const key = modalKey.value.trim();
  if (!key) {
    modalStatus.textContent = "Paste your API key first.";
    modalStatus.className = "modal-status error";
    return;
  }
  modalConnect.disabled = true;
  modalStatus.textContent = "Validating key and fetching models…";
  modalStatus.className = "modal-status";
  try {
    const res = await fetch("/api/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: modalProvider, apiKey: key }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Connection failed");

    modalStatus.textContent = `✓ Connected — ${data.models.length} models available`;
    modalStatus.className = "modal-status ok";
    await loadProviders();
    selectProvider(modalProvider, data.defaultModel);
    setTimeout(closeModal, 700);
  } catch (err) {
    modalStatus.textContent = err.message;
    modalStatus.className = "modal-status error";
  } finally {
    modalConnect.disabled = false;
  }
});

modalDisconnect.addEventListener("click", async () => {
  await fetch("/api/disconnect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: modalProvider }),
  });
  if (current.provider === modalProvider) current = { provider: null, model: null };
  await loadProviders();
  closeModal();
});

/* ---------- model selector ---------- */

function selectProvider(providerId, model) {
  current = { provider: providerId, model: model || null };
  updateComposer();
}

function positionModelMenu() {
  const r = modelBtn.getBoundingClientRect();
  modelMenu.style.left = Math.max(8, Math.min(r.left - 140, window.innerWidth - 300)) + "px";
  modelMenu.style.bottom = window.innerHeight - r.top + 8 + "px";
  modelMenu.style.top = "auto";
}

modelBtn.addEventListener("click", () => {
  if (!modelMenu.classList.contains("hidden")) {
    modelMenu.classList.add("hidden");
    return;
  }
  modelMenu.innerHTML = "";
  const connected = providers.filter((p) => p.connected);

  if (connected.length === 0) {
    const empty = document.createElement("p");
    empty.className = "mm-empty";
    empty.textContent = "No providers connected yet — pick one in the sidebar and paste a free API key.";
    modelMenu.appendChild(empty);
  }

  for (const p of connected) {
    const head = document.createElement("p");
    head.className = "mm-provider";
    head.textContent = p.label;
    modelMenu.appendChild(head);

    const models = p.models.length ? p.models : [p.defaultModel];
    for (const m of models) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "mm-item" + (current.provider === p.id && current.model === m ? " active" : "");
      item.textContent = m;
      item.addEventListener("click", () => {
        selectProvider(p.id, m);
        modelMenu.classList.add("hidden");
      });
      modelMenu.appendChild(item);
    }
  }

  const manageWrap = document.createElement("div");
  manageWrap.className = "mm-manage";
  const manage = document.createElement("button");
  manage.type = "button";
  manage.className = "mm-item";
  manage.textContent = "Manage API connections…";
  manage.addEventListener("click", () => {
    modelMenu.classList.add("hidden");
    const target = connected[0] || providers[0];
    openModal(target.id);
  });
  manageWrap.appendChild(manage);
  modelMenu.appendChild(manageWrap);

  positionModelMenu();
  modelMenu.classList.remove("hidden");
});

document.addEventListener("click", (e) => {
  if (!modelMenu.classList.contains("hidden") && !modelMenu.contains(e.target) && !modelBtn.contains(e.target)) {
    modelMenu.classList.add("hidden");
  }
});

settingsBtn.addEventListener("click", () => {
  const firstDisconnected = providers.find((p) => !p.connected);
  openModal((firstDisconnected || providers[0]).id);
});

/* ---------- theme ---------- */

const themeBtn = document.getElementById("theme-btn");
const moonIcon = document.getElementById("theme-icon-moon");
const sunIcon = document.getElementById("theme-icon-sun");

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  moonIcon.classList.toggle("hidden", theme === "dark");
  sunIcon.classList.toggle("hidden", theme !== "dark");
  localStorage.setItem("vibe-theme", theme);
}

applyTheme(localStorage.getItem("vibe-theme") || "light");
themeBtn.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

/* ---------- pro plan ---------- */

const proBackdrop = document.getElementById("pro-backdrop");
const proClose = document.getElementById("pro-close");
const upgradeBtn = document.getElementById("upgrade-btn");
const upgradeBtnLabel = document.getElementById("upgrade-btn-label");
const proBadge = document.getElementById("pro-badge");
const proActivate = document.getElementById("pro-activate");
const proDeactivate = document.getElementById("pro-deactivate");

function applyPro(on) {
  document.body.classList.toggle("pro", on);
  proBadge.classList.toggle("hidden", !on);
  proActivate.classList.toggle("hidden", on);
  proDeactivate.classList.toggle("hidden", !on);
  upgradeBtnLabel.textContent = on ? "Pro active ✓" : "Upgrade to Pro";
  localStorage.setItem("vibe-pro", on ? "1" : "0");
}

applyPro(localStorage.getItem("vibe-pro") === "1");

upgradeBtn.addEventListener("click", () => proBackdrop.classList.remove("hidden"));
proClose.addEventListener("click", () => proBackdrop.classList.add("hidden"));
proBackdrop.addEventListener("click", (e) => {
  if (e.target === proBackdrop) proBackdrop.classList.add("hidden");
});
proActivate.addEventListener("click", () => {
  applyPro(true);
  proBackdrop.classList.add("hidden");
});
proDeactivate.addEventListener("click", () => {
  applyPro(false);
});

/* ---------- chat ---------- */

const history = [];

function addRow(role) {
  welcomeEl.style.display = "none";
  const row = document.createElement("div");
  row.className = `row ${role}`;

  const avatar = document.createElement("div");
  avatar.className = `avatar ${role}`;
  avatar.textContent = role === "assistant" ? "M" : "A";

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  row.appendChild(avatar);
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}

function newSession() {
  history.length = 0;
  messagesEl.querySelectorAll(".row").forEach((r) => r.remove());
  welcomeEl.style.display = "";
  sessionCount += 1;
  sessionName.textContent =
    sessionCount === 2 ? "Mistral API web app" : `Session ${sessionCount - 1}`;
  inputEl.focus();
}

function titleSession(text) {
  const title = text.length > 26 ? text.slice(0, 26).trimEnd() + "…" : text;
  sessionName.textContent = title;
}

newChatBtn.addEventListener("click", newSession);
sessionItem.addEventListener("click", newSession);

inputEl.addEventListener("input", () => {
  inputEl.style.height = "auto";
  inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + "px";
});

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    formEl.requestSubmit();
  }
});

formEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy || !current.provider) return;

  const text = inputEl.value.trim();
  if (!text) return;

  inputEl.value = "";
  inputEl.style.height = "auto";
  busy = true;
  sendBtn.disabled = true;

  addRow("user").textContent = text;
  history.push({ role: "user", content: text });
  if (history.length === 1) titleSession(text);

  const typing = addRow("assistant");
  typing.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: current.provider,
        model: current.model,
        messages: history.slice(-20),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");

    typing.remove();
    const bubble = addRow("assistant");
    bubble.textContent = data.reply;

    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(data.reply);
      copyBtn.textContent = "Copied!";
      setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
    });
    bubble.appendChild(copyBtn);

    history.push({ role: "assistant", content: data.reply });
  } catch (err) {
    typing.remove();
    const bubble = addRow("assistant");
    bubble.classList.add("error");
    bubble.textContent = err.message;
  } finally {
    busy = false;
    updateComposer();
    inputEl.focus();
  }
});

/* ---------- init ---------- */

loadProviders();
