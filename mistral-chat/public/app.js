const messagesEl = document.getElementById("messages");
const welcomeEl = document.getElementById("welcome");
const formEl = document.getElementById("chat-form");
const inputEl = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");
const newChatBtn = document.getElementById("new-chat-btn");

const history = [];
let busy = false;

inputEl.addEventListener("input", () => {
  inputEl.style.height = "auto";
  inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + "px";
});

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    formEl.requestSubmit();
  }
});

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    inputEl.value = chip.dataset.prompt;
    inputEl.dispatchEvent(new Event("input"));
    formEl.requestSubmit();
  });
});

newChatBtn.addEventListener("click", () => {
  history.length = 0;
  messagesEl.querySelectorAll(".row").forEach((r) => r.remove());
  welcomeEl.style.display = "";
  inputEl.focus();
});

function addRow(role) {
  welcomeEl.style.display = "none";
  const row = document.createElement("div");
  row.className = `row ${role}`;

  const avatar = document.createElement("div");
  avatar.className = `avatar ${role}`;
  avatar.textContent = role === "assistant" ? "M" : "You";

  const bubble = document.createElement("div");
  bubble.className = `bubble`;

  row.appendChild(avatar);
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}

function showTyping() {
  const bubble = addRow("assistant");
  bubble.innerHTML =
    '<span class="typing"><span></span><span></span><span></span></span>';
  return bubble;
}

formEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;

  const text = inputEl.value.trim();
  if (!text) return;

  inputEl.value = "";
  inputEl.style.height = "auto";
  busy = true;
  sendBtn.disabled = true;

  addRow("user").textContent = text;
  history.push({ role: "user", content: text });

  const typing = showTyping();

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history.slice(-20) }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");

    typing.remove();
    const replyBubble = addRow("assistant");
    replyBubble.textContent = data.reply;

    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(data.reply);
      copyBtn.textContent = "Copied!";
      setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
    });
    replyBubble.appendChild(copyBtn);

    history.push({ role: "assistant", content: data.reply });
  } catch (err) {
    typing.remove();
    const errBubble = addRow("assistant");
    errBubble.classList.add("error");
    errBubble.textContent =
      err.message === "Failed to get a response from Mistral"
        ? "Mistral API error — check the server terminal for details (often billing or an invalid API key)."
        : err.message;
  } finally {
    busy = false;
    sendBtn.disabled = false;
    inputEl.focus();
  }
});
