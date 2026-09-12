/**
 * script.js  –  Cris AI Chat Interface
 * =====================================================================
 * Handles:
 *  - Sending user messages to the FastAPI /chat endpoint
 *  - Rendering AI and user message bubbles
 *  - Animated typing indicator while waiting for a response
 *  - Auto-growing textarea (Enter to send, Shift+Enter for new line)
 *  - Copy-to-clipboard for AI messages
 *  - Clear chat button
 *  - Light / Dark theme toggle (persisted in localStorage)
 *  - Status indicator (Online / Error)
 *  - Suggestion chip quick-starts
 *  - Auto-scroll to the latest message
 * =====================================================================
 */

// ─────────────────────────────────────────────────────────────────────
// 1. Configuration
// ─────────────────────────────────────────────────────────────────────

/** Base URL for the FastAPI backend. Never put API keys here! */
const API_URL = "http://127.0.0.1:8000/chat";


// ─────────────────────────────────────────────────────────────────────
// 2. DOM element references
// ─────────────────────────────────────────────────────────────────────

const messagesContainer = document.getElementById("messages-container");
const userInput          = document.getElementById("user-input");
const sendBtn            = document.getElementById("send-btn");
const clearChatBtn       = document.getElementById("clear-chat-btn");
const themeToggleBtn     = document.getElementById("theme-toggle-btn");
const emptyState         = document.getElementById("empty-state");
const statusDot          = document.getElementById("status-dot");
const statusLabel        = document.getElementById("status-label");
const htmlRoot           = document.documentElement;   // <html> element


// ─────────────────────────────────────────────────────────────────────
// 3. App state
// ─────────────────────────────────────────────────────────────────────

/** Whether the app is currently waiting for a backend response. */
let isLoading = false;

/** Track how many messages have been added (used for unique IDs). */
let messageCount = 0;


// ─────────────────────────────────────────────────────────────────────
// 4. Theme toggle
// ─────────────────────────────────────────────────────────────────────

/**
 * Apply a theme by setting the data-theme attribute on <html>
 * and storing the preference in localStorage.
 * @param {"dark"|"light"} theme
 */
function applyTheme(theme) {
  htmlRoot.setAttribute("data-theme", theme);
  localStorage.setItem("cris-ai-theme", theme);
}

/** Toggle between dark and light themes. */
function toggleTheme() {
  const current = htmlRoot.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
}

// Load saved theme on page open (default: dark)
const savedTheme = localStorage.getItem("cris-ai-theme") || "dark";
applyTheme(savedTheme);

themeToggleBtn.addEventListener("click", toggleTheme);


// ─────────────────────────────────────────────────────────────────────
// 5. Status indicator helpers
// ─────────────────────────────────────────────────────────────────────

/** Show the status badge as "Online" (green). */
function setStatusOnline() {
  statusDot.classList.remove("error");
  statusLabel.textContent = "Online";
}

/** Show the status badge as "Error" (red). */
function setStatusError() {
  statusDot.classList.add("error");
  statusLabel.textContent = "Error";
}


// ─────────────────────────────────────────────────────────────────────
// 6. Timestamp helper
// ─────────────────────────────────────────────────────────────────────

/**
 * Return a human-readable current time string like "9:45 AM".
 * @returns {string}
 */
function getTimestamp() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}


// ─────────────────────────────────────────────────────────────────────
// 7. Empty-state visibility
// ─────────────────────────────────────────────────────────────────────

/** Hide the welcome / empty state panel. */
function hideEmptyState() {
  emptyState.classList.add("hidden");
}

/** Show the welcome / empty state panel. */
function showEmptyState() {
  emptyState.classList.remove("hidden");
}


// ─────────────────────────────────────────────────────────────────────
// 8. Scroll to bottom
// ─────────────────────────────────────────────────────────────────────

/** Smoothly scroll the chat area to the most recent message. */
function scrollToBottom() {
  const chatArea = document.getElementById("chat-area");
  chatArea.scrollTo({ top: chatArea.scrollHeight, behavior: "smooth" });
}


// ─────────────────────────────────────────────────────────────────────
// 9. Render a USER message bubble
// ─────────────────────────────────────────────────────────────────────

/**
 * Append a user message bubble to the chat.
 * @param {string} text – The user's message text.
 */
function appendUserMessage(text) {
  hideEmptyState();

  messageCount++;
  const id = `msg-user-${messageCount}`;

  const group = document.createElement("div");
  group.classList.add("message-group", "user");
  group.id = id;

  group.innerHTML = `
    <div class="bubble" role="article" aria-label="Your message">${escapeHTML(text)}</div>
    <span class="message-timestamp" aria-label="Sent at ${getTimestamp()}">${getTimestamp()}</span>
  `;

  messagesContainer.appendChild(group);
  scrollToBottom();
}


// ─────────────────────────────────────────────────────────────────────
// 10. Render an AI message bubble
// ─────────────────────────────────────────────────────────────────────

/**
 * Append a Cris AI message bubble with a copy button.
 * @param {string} text – The AI's response text.
 */
function appendAIMessage(text) {
  messageCount++;
  const id = `msg-ai-${messageCount}`;
  const timestamp = getTimestamp();

  const group = document.createElement("div");
  group.classList.add("message-group", "ai");
  group.id = id;

  group.innerHTML = `
    <div class="ai-header" aria-hidden="true">
      <img src="avatar.jpg" class="ai-avatar" alt="Cris AI" />
      <span class="ai-name">Cris AI</span>
    </div>
    <div class="bubble" role="article" aria-label="Cris AI message">${escapeHTML(text)}</div>
    <div class="bubble-footer">
      <span class="message-timestamp" aria-label="Received at ${timestamp}">${timestamp}</span>
      <button class="copy-btn" aria-label="Copy response" data-target-id="${id}" title="Copy">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
          width="13" height="13" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
      </button>
    </div>
  `;

  messagesContainer.appendChild(group);

  // Wire up the copy button
  const copyBtn = group.querySelector(".copy-btn");
  copyBtn.addEventListener("click", () => copyMessage(copyBtn, text));

  scrollToBottom();
}


// ─────────────────────────────────────────────────────────────────────
// 11. Render an ERROR message bubble
// ─────────────────────────────────────────────────────────────────────

/**
 * Append a user-friendly error bubble.
 * @param {string} message – Friendly error text.
 */
function appendErrorMessage(message) {
  messageCount++;

  const group = document.createElement("div");
  group.classList.add("message-group", "ai");
  group.id = `msg-error-${messageCount}`;

  group.innerHTML = `
    <div class="ai-header" aria-hidden="true">
      <img src="avatar.jpg" class="ai-avatar" alt="Cris AI" />
      <span class="ai-name">Cris AI</span>
    </div>
    <div class="bubble error" role="alert">⚠️ ${escapeHTML(message)}</div>
    <span class="message-timestamp">${getTimestamp()}</span>
  `;

  messagesContainer.appendChild(group);
  scrollToBottom();
}


// ─────────────────────────────────────────────────────────────────────
// 12. Typing indicator
// ─────────────────────────────────────────────────────────────────────

let typingIndicatorEl = null;

/** Show the animated "Cris AI is typing…" indicator. */
function showTypingIndicator() {
  typingIndicatorEl = document.createElement("div");
  typingIndicatorEl.classList.add("typing-indicator");
  typingIndicatorEl.setAttribute("aria-label", "Cris AI is typing");
  typingIndicatorEl.setAttribute("role", "status");
  typingIndicatorEl.innerHTML = `
    <div class="ai-header" style="padding-left: 0;" aria-hidden="true">
      <img src="avatar.jpg" class="ai-avatar" alt="Cris AI" />
      <span class="ai-name">Cris AI</span>
    </div>
    <div class="typing-bubble">
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
    </div>
    <span class="typing-label">Cris AI is typing…</span>
  `;
  messagesContainer.appendChild(typingIndicatorEl);
  scrollToBottom();
}

/** Remove the typing indicator from the DOM. */
function removeTypingIndicator() {
  if (typingIndicatorEl) {
    typingIndicatorEl.remove();
    typingIndicatorEl = null;
  }
}


// ─────────────────────────────────────────────────────────────────────
// 13. Copy to clipboard
// ─────────────────────────────────────────────────────────────────────

/**
 * Copy message text to clipboard and give visual feedback on the button.
 * @param {HTMLButtonElement} btn   – The copy button element.
 * @param {string}            text  – The text to copy.
 */
async function copyMessage(btn, text) {
  try {
    await navigator.clipboard.writeText(text);
    btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
    btn.classList.add("copied");
    setTimeout(() => {
      btn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
          width="13" height="13" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>`;
      btn.classList.remove("copied");
    }, 2000);
  } catch {
    // Clipboard API not available – silent fail (no leaking errors to the user)
    console.warn("Clipboard API not available.");
  }
}


// ─────────────────────────────────────────────────────────────────────
// 14. Clear chat
// ─────────────────────────────────────────────────────────────────────

/** Remove all messages and show the welcome screen again. */
function clearChat() {
  messagesContainer.innerHTML = "";
  messageCount = 0;
  showEmptyState();
  setStatusOnline();
}

clearChatBtn.addEventListener("click", clearChat);


// ─────────────────────────────────────────────────────────────────────
// 15. HTML escape helper (prevent XSS)
// ─────────────────────────────────────────────────────────────────────

/**
 * Escape special HTML characters so that raw user / AI text is
 * never treated as markup.
 * @param {string} str
 * @returns {string}
 */
function escapeHTML(str) {
  return str
    .replace(/&/g,  "&amp;")
    .replace(/</g,  "&lt;")
    .replace(/>/g,  "&gt;")
    .replace(/"/g,  "&quot;")
    .replace(/'/g,  "&#039;");
}


// ─────────────────────────────────────────────────────────────────────
// 16. Send message to FastAPI backend
// ─────────────────────────────────────────────────────────────────────

/**
 * Main function – takes the user's text, renders it, calls the API,
 * and renders the AI response (or an error).
 * @param {string} text – The user's message.
 */
async function sendMessage(text) {
  // Guard: no empty messages
  const trimmed = text.trim();
  if (!trimmed || isLoading) return;

  // Disable input while waiting
  isLoading = true;
  sendBtn.disabled = true;
  userInput.disabled = true;

  // Render user bubble
  appendUserMessage(trimmed);

  // Clear the textarea and reset its height
  userInput.value = "";
  userInput.style.height = "auto";

  // Show typing indicator
  showTypingIndicator();

  try {
    // ── Call the FastAPI /chat endpoint ──────────────────────────────
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: trimmed }),
    });

    // Handle HTTP errors
    if (!response.ok) {
      throw new Error(`Server responded with status ${response.status}`);
    }

    const data = await response.json();

    // The backend may return { response: "..." } or { error: "..." }
    if (data.error) {
      throw new Error(data.error);
    }

    if (!data.response) {
      throw new Error("No response received from the server.");
    }

    // All good – render AI message
    removeTypingIndicator();
    appendAIMessage(data.response);
    setStatusOnline();

  } catch (err) {
    // Something went wrong – show a friendly error (no raw stack traces)
    removeTypingIndicator();
    setStatusError();

    const isNetworkError = err instanceof TypeError && err.message === "Failed to fetch";

    appendErrorMessage(
      isNetworkError
        ? "I couldn't reach the server. Please make sure the backend is running and try again."
        : "Something went wrong. Please try again in a moment."
    );

    // Log the actual error only to the developer console
    console.error("[Cris AI] Error:", err);

  } finally {
    // Re-enable input
    isLoading = false;
    userInput.disabled = false;
    sendBtn.disabled = !userInput.value.trim(); // keep disabled if input is empty
    userInput.focus();
  }
}


// ─────────────────────────────────────────────────────────────────────
// 17. Textarea auto-grow & keyboard shortcuts
// ─────────────────────────────────────────────────────────────────────

/** Dynamically resize the textarea to fit its content (up to max-height). */
function autoGrowTextarea() {
  userInput.style.height = "auto";
  userInput.style.height = userInput.scrollHeight + "px";
}

userInput.addEventListener("input", () => {
  autoGrowTextarea();
  // Enable / disable send button based on non-empty content
  sendBtn.disabled = !userInput.value.trim();
});

userInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    // Enter without Shift → send
    e.preventDefault();
    sendMessage(userInput.value);
  }
  // Shift + Enter → default behaviour (new line) – no extra handling needed
});


// ─────────────────────────────────────────────────────────────────────
// 18. Send button click
// ─────────────────────────────────────────────────────────────────────

sendBtn.addEventListener("click", () => {
  sendMessage(userInput.value);
});


// ─────────────────────────────────────────────────────────────────────
// 19. Suggestion chips
// ─────────────────────────────────────────────────────────────────────

/**
 * When a suggestion chip is clicked, populate the textarea with its
 * preset question and immediately send it.
 */
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const msg = chip.getAttribute("data-msg");
    if (msg) {
      userInput.value = msg;
      autoGrowTextarea();
      sendMessage(msg);
    }
  });
});


// ─────────────────────────────────────────────────────────────────────
// 20. Focus input on page load
// ─────────────────────────────────────────────────────────────────────

userInput.focus();
