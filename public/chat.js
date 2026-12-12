const messagesEl = document.getElementById('messages');
const inputEl = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const brandBtn = document.getElementById('brand-btn');
const menuBtn = document.getElementById('menu-btn');
const menuDropdown = document.getElementById('menu-dropdown');
const chatView = document.getElementById('chat-view');
const historyView = document.getElementById('history-view');
const aboutView = document.getElementById('about-view');
const historyListEl = document.getElementById('history-list');
const clearHistoryBtn = document.getElementById('clear-history-btn');
const starterQuestionsEl = document.getElementById('starter-questions');
const newChatButtons = document.querySelectorAll('.new-chat-btn');
const navViewButtons = document.querySelectorAll('[data-view]');

const SESSIONS_KEY = 'chembot_sessions_v1';
const ACTIVE_CHAT_KEY = 'chembot_active_chat_v1';
const MAX_HISTORY_MESSAGES = 20; // 10 question and answer pairs
const MAX_SAVED_CHATS = 30;
const WELCOME_TEXT =
  "Hi, I'm ChemBot. I can explain NCERT chemistry concepts (Classes 9 to 12), and for numericals I give hints and point out mistakes rather than just handing over the final answer. Ask me anything you're stuck on.";

let sessions = [];
let activeChatId = null;
let history = [];
let isLoading = false;

// ---- Reliable full-height sizing on mobile (avoids gaps when the on-screen keyboard opens/closes) ----
function setAppHeight() {
  const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${vh}px`);
}
setAppHeight();
window.addEventListener('resize', setAppHeight);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', setAppHeight);
}

// ---- localStorage helpers (safe if storage is blocked or data is corrupted) ----
function sanitizeMessages(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (item) =>
        item &&
        (item.role === 'user' || item.role === 'model') &&
        Array.isArray(item.parts) &&
        typeof item.parts[0]?.text === 'string'
    )
    .slice(-MAX_HISTORY_MESSAGES);
}

function loadSessions() {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.messages))
      .map((s) => ({
        id: s.id,
        title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : 'Chemistry chat',
        updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
        messages: sanitizeMessages(s.messages)
      }))
      .filter((s) => s.messages.length > 0)
      .slice(0, MAX_SAVED_CHATS);
  } catch (err) {
    return [];
  }
}

function saveSessions() {
  try {
    const trimmed = sessions.slice(0, MAX_SAVED_CHATS);
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(trimmed));
  } catch (err) {
    // Ignore storage errors (private mode, quota full, etc.)
  }
}

function loadActiveChatId() {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY) || null;
  } catch (err) {
    return null;
  }
}

function saveActiveChatId(id) {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_CHAT_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_CHAT_KEY);
    }
  } catch (err) {
    // Ignore storage errors
  }
}

function upsertActiveSession(firstUserText) {
  const now = Date.now();
  if (!activeChatId) {
    activeChatId = `chat_${now}_${Math.random().toString(36).slice(2, 7)}`;
  }

  const existingIndex = sessions.findIndex((s) => s.id === activeChatId);
  const titleSource =
    existingIndex >= 0
      ? sessions[existingIndex].title
      : (firstUserText || 'Chemistry chat').replace(/\s+/g, ' ').trim().slice(0, 70);

  const updatedSession = {
    id: activeChatId,
    title: titleSource || 'Chemistry chat',
    updatedAt: now,
    messages: history.slice(-MAX_HISTORY_MESSAGES)
  };

  if (existingIndex >= 0) {
    sessions.splice(existingIndex, 1);
  }
  sessions.unshift(updatedSession);
  sessions = sessions.slice(0, MAX_SAVED_CHATS);

  saveSessions();
  saveActiveChatId(activeChatId);
}

// ---- Navigation / view switching ----
function showView(view) {
  chatView.classList.toggle('hidden', view !== 'chat');
  historyView.classList.toggle('hidden', view !== 'history');
  aboutView.classList.toggle('hidden', view !== 'about');

  document.querySelectorAll('.desktop-nav .nav-link[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  if (view === 'history') {
    renderHistoryList();
  }
}

brandBtn.addEventListener('click', () => {
  showView('chat');
  menuDropdown.classList.add('hidden');
  menuBtn.setAttribute('aria-expanded', 'false');
});

menuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const isNowHidden = menuDropdown.classList.toggle('hidden');
  menuBtn.setAttribute('aria-expanded', String(!isNowHidden));
});

document.addEventListener('click', () => {
  menuDropdown.classList.add('hidden');
  menuBtn.setAttribute('aria-expanded', 'false');
});

navViewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    showView(btn.dataset.view);
    menuDropdown.classList.add('hidden');
    menuBtn.setAttribute('aria-expanded', 'false');
  });
});

// ---- Input handling (no scrollbar unless text exceeds max height) ----
function resizeInput() {
  inputEl.style.height = 'auto';
  const maxHeight = 144;
  const nextHeight = Math.min(inputEl.scrollHeight, maxHeight);
  inputEl.style.height = nextHeight + 'px';
  inputEl.style.overflowY = inputEl.scrollHeight > maxHeight ? 'auto' : 'hidden';
}

inputEl.addEventListener('input', resizeInput);

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

sendBtn.addEventListener('click', () => sendMessage());

// ---- Starter questions ----
document.querySelectorAll('.starter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (isLoading) return;
    const question = btn.dataset.question;
    if (question) {
      inputEl.value = question;
      resizeInput();
      sendMessage();
    }
  });
});

// ---- New chat ----
function setLoadingState(loading) {
  isLoading = loading;
  inputEl.disabled = loading;
  sendBtn.disabled = loading;
  newChatButtons.forEach((btn) => {
    btn.disabled = loading;
  });
}

function startNewChat() {
  if (isLoading) return;
  activeChatId = null;
  history = [];
  saveActiveChatId(null);
  renderCurrentChat();
  showView('chat');
  menuDropdown.classList.add('hidden');
  menuBtn.setAttribute('aria-expanded', 'false');
  inputEl.value = '';
  resizeInput();
  inputEl.focus();
}

newChatButtons.forEach((btn) => {
  btn.addEventListener('click', startNewChat);
});

// ---- History view rendering ----
function formatTime(timestamp) {
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  } catch (err) {
    return '';
  }
}

function openSession(id) {
  if (isLoading) return;
  const session = sessions.find((s) => s.id === id);
  if (!session) return;

  activeChatId = session.id;
  history = session.messages.slice(-MAX_HISTORY_MESSAGES);
  saveActiveChatId(activeChatId);
  renderCurrentChat();
  showView('chat');
}

function deleteSession(id) {
  sessions = sessions.filter((s) => s.id !== id);
  saveSessions();

  if (activeChatId === id) {
    activeChatId = null;
    history = [];
    saveActiveChatId(null);
    renderCurrentChat();
  }
  renderHistoryList();
}

clearHistoryBtn.addEventListener('click', () => {
  if (isLoading) return;
  sessions = [];
  activeChatId = null;
  history = [];
  saveSessions();
  saveActiveChatId(null);
  renderCurrentChat();
  renderHistoryList();
});

function renderHistoryList() {
  historyListEl.innerHTML = '';

  if (sessions.length === 0) {
    clearHistoryBtn.classList.add('hidden');
    const emptyEl = document.createElement('div');
    emptyEl.className = 'history-empty';
    emptyEl.textContent = 'No saved chats yet. Ask a chemistry question and your conversations will appear here.';
    historyListEl.appendChild(emptyEl);
    return;
  }

  clearHistoryBtn.classList.remove('hidden');

  sessions.forEach((session) => {
    const itemEl = document.createElement('div');
    itemEl.className = `history-item${session.id === activeChatId ? ' active' : ''}`;

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'history-open-btn';

    const titleEl = document.createElement('p');
    titleEl.className = 'history-title';
    titleEl.textContent = session.title;

    const lastModelMsg = [...session.messages].reverse().find((m) => m.role === 'model');
    const previewText = lastModelMsg
      ? lastModelMsg.parts[0].text.replace(/\s+/g, ' ').trim()
      : '';

    const previewEl = document.createElement('p');
    previewEl.className = 'history-preview';
    previewEl.textContent = previewText;

    const metaEl = document.createElement('span');
    metaEl.className = 'history-meta';
    const pairCount = Math.ceil(session.messages.length / 2);
    const label = pairCount === 1 ? '1 exchange' : `${pairCount} exchanges`;
    metaEl.textContent = `${label} · ${formatTime(session.updatedAt)}`;

    openBtn.appendChild(titleEl);
    if (previewText) openBtn.appendChild(previewEl);
    openBtn.appendChild(metaEl);
    openBtn.addEventListener('click', () => openSession(session.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'history-delete-btn';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteSession(session.id);
    });

    itemEl.appendChild(openBtn);
    itemEl.appendChild(deleteBtn);
    historyListEl.appendChild(itemEl);
  });
}

// ---- Safe Markdown + LaTeX rendering ----
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderFormattedText(text) {
  const mathSegments = [];

  // Protect code blocks first so '$' inside code is not treated as math,
  // and replace LaTeX math segments with placeholders before marked runs.
  const pattern =
    /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$|\s)(?:\\\$|[^$\n])+?(?<![\\\s])\$)/g;

  const protectedText = text.replace(pattern, (match) => {
    if (match.startsWith('`')) {
      return match;
    }
    const index = mathSegments.length;
    mathSegments.push(match);
    return `CHEMBOTMATH${index}PLACEHOLDER`;
  });

  // Run marked on the text with math safely hidden behind placeholders
  let html = marked.parse(protectedText, { breaks: true });

  // Restore each math segment HTML-escaped so DOMPurify does not strip '<' or '>'
  html = html.replace(/CHEMBOTMATH(\d+)PLACEHOLDER/g, (_, idx) => {
    return escapeHtml(mathSegments[Number(idx)]);
  });

  // Sanitize the final HTML before inserting into the page
  return DOMPurify.sanitize(html);
}

// ---- Copy helper ----
async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const temp = document.createElement('textarea');
  temp.value = text;
  temp.style.position = 'fixed';
  temp.style.opacity = '0';
  document.body.appendChild(temp);
  temp.select();
  document.execCommand('copy');
  temp.remove();
}

// ---- Sending & displaying messages ----
async function sendMessage() {
  if (isLoading) return;
  const text = inputEl.value.trim();
  if (!text) return;

  starterQuestionsEl.classList.add('hidden');
  appendMessage(text, 'user');
  inputEl.value = '';
  resizeInput();
  setLoadingState(true);

  const thinkingEl = document.createElement('div');
  thinkingEl.className = 'typing';
  thinkingEl.innerHTML = '<span></span><span></span><span></span>';
  messagesEl.appendChild(thinkingEl);
  scrollToBottom();

  try {
    const recentHistory = history.slice(-MAX_HISTORY_MESSAGES);
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history: recentHistory })
    });

    const data = await response.json();
    thinkingEl.remove();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch');
    }

    appendMessage(data.reply, 'assistant', { showCopy: true });

    // Update history for Gemini (roles must be 'user' or 'model') and keep last 20 messages
    history.push({ role: 'user', parts: [{ text }] });
    history.push({ role: 'model', parts: [{ text: data.reply }] });
    history = history.slice(-MAX_HISTORY_MESSAGES);
    upsertActiveSession(text);
  } catch (err) {
    thinkingEl.remove();
    appendMessage('Something went wrong — try again', 'assistant error', { showCopy: false });
  } finally {
    setLoadingState(false);
  }
}

function appendMessage(text, type, options = {}) {
  const showCopy = options.showCopy === true;
  const div = document.createElement('div');
  div.className = `message ${type}`;

  const contentEl = document.createElement('div');
  contentEl.className = 'message-content';
  contentEl.innerHTML = renderFormattedText(text);
  div.appendChild(contentEl);

  if (showCopy) {
    const actionsEl = document.createElement('div');
    actionsEl.className = 'message-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'copy-btn';
    copyBtn.textContent = 'Copy';

    copyBtn.addEventListener('click', async () => {
      try {
        await copyText(text);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy';
        }, 1500);
      } catch (err) {
        copyBtn.textContent = 'Failed';
        setTimeout(() => {
          copyBtn.textContent = 'Copy';
        }, 1500);
      }
    });

    actionsEl.appendChild(copyBtn);
    div.appendChild(actionsEl);
  }

  messagesEl.appendChild(div);

  // Typeset any LaTeX math in the message ($...$, $$...$$, \(...\), \[...\])
  if (window.renderMathInElement) {
    renderMathInElement(contentEl, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false }
      ],
      throwOnError: false
    });
  }

  scrollToBottom();
}

function renderCurrentChat() {
  messagesEl.innerHTML = '';
  appendMessage(WELCOME_TEXT, 'assistant', { showCopy: false });

  if (history.length > 0) {
    starterQuestionsEl.classList.add('hidden');
    history.forEach((item) => {
      const text = item.parts[0].text;
      if (item.role === 'user') {
        appendMessage(text, 'user');
      } else {
        appendMessage(text, 'assistant', { showCopy: true });
      }
    });
  } else {
    starterQuestionsEl.classList.remove('hidden');
  }
}

function scrollToBottom() {
  const container = document.getElementById('chat-container');
  container.scrollTop = container.scrollHeight;
}

// ---- Initialize chat on page load ----
function initChat() {
  sessions = loadSessions();
  const savedId = loadActiveChatId();
  const activeSession = sessions.find((s) => s.id === savedId);

  if (activeSession) {
    activeChatId = activeSession.id;
    history = activeSession.messages.slice(-MAX_HISTORY_MESSAGES);
  } else {
    activeChatId = null;
    history = [];
  }

  renderCurrentChat();
  resizeInput();
}

initChat();
