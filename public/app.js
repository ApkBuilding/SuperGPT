
const API_BASE = "";

const STORAGE_KEY = "supergpt_chats_v1";
const ACTIVE_KEY = "supergpt_active_chat_v1";

const $ = (id) => document.getElementById(id);

const elements = {
  chatList: $("chatList"),
  messages: $("messages"),
  welcome: $("welcome"),
  input: $("messageInput"),
  form: $("chatForm"),
  send: $("sendBtn"),
  newChat: $("newChat"),
  newChatTop: $("newChatTop"),
  menuBtn: $("menuBtn"),
  closeSidebar: $("closeSidebar"),
  sidebar: $("sidebar"),
  webSearch: $("webSearchBtn"),
  voice: $("voiceBtn"),
  file: $("fileInput"),
  settings: $("settingsBtn"),
  settingsModal: $("settingsModal"),
  closeSettings: $("closeSettings"),
  clearChats: $("clearChats"),
  model: $("modelSelect")
};

let chats = loadChats();
let activeChatId = localStorage.getItem(ACTIVE_KEY);
let webSearchEnabled = false;
let selectedFile = null;
let busy = false;
let recognition = null;

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function makeId() {
  return Date.now().toString(36) +
    Math.random().toString(36).slice(2, 8);
}

function getActiveChat() {
  return chats.find(chat => chat.id === activeChatId);
}

function createChat() {
  const chat = {
    id: makeId(),
    title: "New chat",
    messages: [],
    createdAt: Date.now()
  };

  chats.unshift(chat);
  activeChatId = chat.id;

  saveChats();
  localStorage.setItem(ACTIVE_KEY, activeChatId);

  renderAll();
  elements.input.focus();
}

function autoTitle(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 34
    ? clean.slice(0, 34) + "..."
    : clean || "New chat";
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function renderSidebar() {
  elements.chatList.innerHTML = "";

  chats.forEach(chat => {
    const item = document.createElement("div");
    item.className =
      "chat-item" + (chat.id === activeChatId ? " active" : "");

    const title = document.createElement("span");
    title.textContent = chat.title;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.title = "Delete chat";

    item.append(title, remove);

    title.addEventListener("click", () => {
      activeChatId = chat.id;
      localStorage.setItem(ACTIVE_KEY, activeChatId);
      renderAll();
      closeSidebar();
    });

    remove.addEventListener("click", event => {
      event.stopPropagation();

      if (!confirm("Delete this chat?")) return;

      chats = chats.filter(c => c.id !== chat.id);

      if (activeChatId === chat.id) {
        activeChatId = chats[0]?.id || null;
      }

      if (!chats.length) createChat();

      saveChats();
      localStorage.setItem(ACTIVE_KEY, activeChatId);
      renderAll();
    });

    elements.chatList.appendChild(item);
  });
}

function renderMessages() {
  const chat = getActiveChat();

  elements.messages.innerHTML = "";

  if (!chat || !chat.messages.length) {
    elements.welcome.classList.remove("hidden");
    return;
  }

  elements.welcome.classList.add("hidden");

  chat.messages.forEach(message => {
    const wrapper = document.createElement("div");
    wrapper.className = "message " + message.role;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent =
      message.role === "user" ? "U" : "S";

    const content = document.createElement("div");
    content.className = "message-content";
    content.textContent = message.content;

    wrapper.append(avatar, content);
    elements.messages.appendChild(wrapper);
  });

  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function renderAll() {
  renderSidebar();
  renderMessages();
}

function addMessage(role, content) {
  const chat = getActiveChat();
  if (!chat) return;

  chat.messages.push({
    role,
    content,
    createdAt: Date.now()
  });

  saveChats();
  renderAll();
}

async function sendMessage(text) {
  text = text.trim();

  if (!text || busy) return;

  if (!getActiveChat()) createChat();

  const chat = getActiveChat();

  if (chat.messages.length === 0) {
    chat.title = autoTitle(text);
  }

  addMessage("user", text);

  const history = chat.messages
    .slice(-30)
    .map(message => ({
      role: message.role,
      content: message.content
    }));

  elements.input.value = "";
  elements.input.style.height = "auto";

  busy = true;
  elements.send.disabled = true;
  elements.send.textContent = "…";

  const loading = document.createElement("div");
  loading.className = "message assistant";
  loading.id = "aiLoading";
  loading.innerHTML =
    '<div class="message-avatar">S</div>' +
    '<div class="message-content">SuperGPT is thinking...</div>';

  elements.messages.appendChild(loading);

  try {
    const response = await fetch(API_BASE + "/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: history,
        webSearch: webSearchEnabled
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "AI request failed.");
    }

    addMessage("assistant", data.reply || "No response received.");

  } catch (error) {
    addMessage(
      "assistant",
      "Sorry, an error occurred: " + error.message
    );
  } finally {
    document.getElementById("aiLoading")?.remove();

    busy = false;
    elements.send.disabled = false;
    elements.send.textContent = "↑";
    renderAll();
  }
}

// Send message
elements.form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(elements.input.value);
});

// Enter to send, Shift + Enter for new line
elements.input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    elements.form.requestSubmit();
  }
});

// Auto resize input
elements.input.addEventListener("input", () => {
  elements.input.style.height = "auto";
  elements.input.style.height =
    Math.min(elements.input.scrollHeight, 180) + "px";
});

// New chat
elements.newChat.addEventListener("click", createChat);
elements.newChatTop.addEventListener("click", createChat);

// Sidebar
elements.menuBtn.addEventListener("click", () => {
  elements.sidebar.classList.add("open");
});

function closeSidebar() {
  elements.sidebar.classList.remove("open");
}

elements.closeSidebar.addEventListener("click", closeSidebar);

// Suggestions
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    elements.input.value = button.dataset.prompt;
    elements.form.requestSubmit();
  });
});

// Web search toggle
elements.webSearch.addEventListener("click", () => {
  webSearchEnabled = !webSearchEnabled;

  elements.webSearch.style.background =
    webSearchEnabled ? "#51458e" : "transparent";

  elements.webSearch.textContent =
    webSearchEnabled ? "◎ Web ON" : "◎ Web";
});

// File selection
elements.file.addEventListener("change", () => {
  selectedFile = elements.file.files[0] || null;

  if (selectedFile) {
    elements.input.value =
      "Selected file: " + selectedFile.name +
      "\nPlease help me understand this file.";
  }
});

// Voice input
const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "bn-BD";
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onresult = event => {
    elements.input.value +=
      (elements.input.value ? " " : "") +
      event.results[0][0].transcript;
  };

  recognition.onerror = () => {
    alert("Voice recognition failed. Please try again.");
  };

  elements.voice.addEventListener("click", () => {
    recognition.start();
  });
} else {
  elements.voice.addEventListener("click", () => {
    alert("Voice recognition is not supported in this browser.");
  });
}

// Settings
elements.settings.addEventListener("click", () => {
  elements.settingsModal.classList.remove("hidden");
});

elements.closeSettings.addEventListener("click", () => {
  elements.settingsModal.classList.add("hidden");
});

elements.settingsModal.addEventListener("click", event => {
  if (event.target === elements.settingsModal) {
    elements.settingsModal.classList.add("hidden");
  }
});

// Clear history
elements.clearChats.addEventListener("click", () => {
  if (!confirm("Clear all SuperGPT chat history?")) return;

  chats = [];
  activeChatId = null;

  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(ACTIVE_KEY);

  elements.settingsModal.classList.add("hidden");
  createChat();
});

// Initialize
if (!getActiveChat()) {
  if (chats.length) {
    activeChatId = chats[0].id;
  } else {
    createChat();
  }
}

localStorage.setItem(ACTIVE_KEY, activeChatId);
renderAll();
