/* Clipify AI 7 — Website Cloudflare Worker Auth (Google + Discord OAuth) & Global Chat
 * Zero Supabase dependency. Talks directly to https://db.projectclipzy.workers.dev
 */
(function () {
  'use strict';
  if (window.__clipifyCfSiteInit) return;
  window.__clipifyCfSiteInit = true;

  const API_BASE = 'https://db.projectclipzy.workers.dev';
  const JWT_KEY = 'clipify_cf_jwt_v1';
  const USER_KEY = 'clipify_cf_user_v1';
  const POLL_MS = 5000;

  let token = '';
  let user = null; // { id, username, avatar }
  let messages = [];
  let chatOpen = false;
  let pollTimer = null;
  let sending = false;
  let freshOAuthToken = false;

  const GOOGLE_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M21.35 11.1h-9.18v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"/></svg>`;
  const DISCORD_SVG = `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M20.32 4.37A19.8 19.8 0 0 0 15.43 2.86a.07.07 0 0 0-.08.04c-.21.37-.44.86-.61 1.25a18.27 18.27 0 0 0-5.49 0 12.64 12.64 0 0 0-.62-1.25.08.08 0 0 0-.08-.04A19.74 19.74 0 0 0 3.68 4.37a.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .09-.03c.46-.63.87-1.3 1.22-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13c.13-.09.25-.19.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.77 1.36 1.22 1.99a.08.08 0 0 0 .09.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.98 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z"/></svg>`;
  const ASCII_LOGO = [
    '  ___ _    ___ ___ ___ _____   __    _   ___ ',
    ' / __| |  |_ _| _ \\_ _| __\\ \\ / /   /_\\ |_ _|',
    '| (__| |__ | ||  _/| || _| \\ V /   / _ \\ | | ',
    ' \\___|____|___|_| |___|_|   |_|   /_/ \\_\\___|',
  ].join('\n');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function safeAvatar(url) {
    const u = String(url || '').trim();
    return /^https:\/\//i.test(u) ? u : '';
  }

  function fmtTime(val) {
    if (!val) return '';
    const d = typeof val === 'number' ? new Date(val < 1e12 ? val * 1000 : val) : new Date(val);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function readStorage() {
    try {
      token = localStorage.getItem(JWT_KEY) || '';
      const rawUser = localStorage.getItem(USER_KEY);
      user = rawUser ? JSON.parse(rawUser) : null;
    } catch (_) {
      token = '';
      user = null;
    }
  }

  function saveAuth(newToken, newUser) {
    token = newToken || '';
    user = newUser || null;
    try {
      if (token) localStorage.setItem(JWT_KEY, token);
      else localStorage.removeItem(JWT_KEY);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_KEY);
    } catch (_) {}
    renderAuthUI();
    renderChatFooter();
  }

  function clearAuth() {
    saveAuth('', null);
    const bar = document.getElementById('cfHandoffBar');
    if (bar) bar.remove();
  }

  async function fetchMe() {
    if (!token) {
      clearAuth();
      return null;
    }
    try {
      const r = await fetch(`${API_BASE}/api/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (r.status === 401 || r.status === 403) {
        clearAuth();
        return null;
      }
      if (!r.ok) return user;
      const d = await r.json();
      if (d && (d.id || d.username)) {
        const clean = {
          id: String(d.id || ''),
          username: String(d.username || 'creator'),
          avatar: safeAvatar(d.avatar),
        };
        saveAuth(token, clean);
        return clean;
      }
      return user;
    } catch (_) {
      return user;
    }
  }

  function captureTokenFromUrl() {
    try {
      const url = new URL(window.location.href);
      const t = url.searchParams.get('token');
      if (t && t.trim().length > 10) {
        token = t.trim();
        freshOAuthToken = true;
        try { localStorage.setItem(JWT_KEY, token); } catch (_) {}
        url.searchParams.delete('token');
        const nextUrl = url.pathname + (url.search ? url.search : '') + url.hash;
        window.history.replaceState({}, document.title, nextUrl || '/');
        return true;
      }
    } catch (_) {}
    return false;
  }

  function loginWith(provider) {
    const p = provider === 'discord' ? 'discord' : 'google';
    window.location.href = `${API_BASE}/auth/${p}`;
  }

  async function loadMessages() {
    const feed = document.getElementById('cfChatFeed');
    try {
      const r = await fetch(`${API_BASE}/api/messages`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const rows = await r.json();
      messages = Array.isArray(rows) ? rows : [];
      renderMessages();
      const st = document.getElementById('cfChatStatus');
      if (st && st.dataset.err !== '1') st.textContent = '';
    } catch (_) {
      if (feed && !messages.length) {
        feed.innerHTML = `<div class="cf-empty">Could not load messages. Tap Refresh to retry.</div>`;
      }
    }
  }

  async function sendMessage() {
    if (sending) return;
    const inp = document.getElementById('cfChatInput');
    const st = document.getElementById('cfChatStatus');
    const btn = document.getElementById('cfChatSendBtn');
    const content = (inp && inp.value || '').trim();
    if (!token || !user) {
      openAuthModal();
      return;
    }
    if (!content) return;
    sending = true;
    if (btn) btn.disabled = true;
    if (st) { st.dataset.err = '0'; st.textContent = 'Sending…'; }
    try {
      const r = await fetch(`${API_BASE}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      });
      if (r.status === 401 || r.status === 403) {
        clearAuth();
        if (st) { st.dataset.err = '1'; st.textContent = 'Session expired. Please sign in again.'; }
        return;
      }
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        if (st) { st.dataset.err = '1'; st.textContent = err.error || `Failed to send (HTTP ${r.status}).`; }
        return;
      }
      if (inp) inp.value = '';
      if (st) { st.dataset.err = '0'; st.textContent = ''; }
      await loadMessages();
      const feed = document.getElementById('cfChatFeed');
      if (feed) feed.scrollTop = feed.scrollHeight;
    } catch (_) {
      if (st) { st.dataset.err = '1'; st.textContent = 'Network error. Please retry.'; }
    } finally {
      sending = false;
      if (btn) btn.disabled = false;
    }
  }

  function injectStyles() {
    if (document.getElementById('cfSiteAuthStyles')) return;
    const st = document.createElement('style');
    st.id = 'cfSiteAuthStyles';
    st.textContent = `
      .cf-nav-auth { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }
      .cf-nav-btn { height: 34px; padding: 0 14px; border-radius: 999px; border: 1px solid #262626; background: #0a0a0a; color: #ffffff; font: 600 12px/1 "Plus Jakarta Sans", -apple-system, sans-serif; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; transition: border-color .15s, background .15s; }
      .cf-nav-btn:hover { border-color: #ffffff; background: #141414; }
      .cf-nav-user { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 10px 0 4px; border-radius: 999px; border: 1px solid #262626; background: #0a0a0a; color: #fff; font: 600 12px/1 "Plus Jakarta Sans", -apple-system, sans-serif; }
      .cf-nav-user img { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; border: 1px solid #333; }
      .cf-nav-initials { width: 26px; height: 26px; border-radius: 50%; background: #222; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
      .cf-nav-logout { background: none; border: none; color: #a3a3a3; font: 600 11px/1 "Plus Jakarta Sans", sans-serif; cursor: pointer; padding: 4px 6px; border-left: 1px solid #262626; margin-left: 2px; }
      .cf-nav-logout:hover { color: #fff; }
      .cf-modal-bd { position: fixed; inset: 0; z-index: 99990; display: none; align-items: center; justify-content: center; padding: 20px; background: rgba(0,0,0,0.88); backdrop-filter: blur(8px); }
      .cf-modal-bd.open { display: flex; }
      .cf-modal-card { position: relative; width: 100%; max-width: 420px; background: #0a0a0a; border: 1px solid #262626; border-radius: 16px; padding: 28px 22px 24px; color: #fff; text-align: center; display: flex; flex-direction: column; gap: 14px; font-family: "Plus Jakarta Sans", -apple-system, sans-serif; box-shadow: 0 24px 70px rgba(0,0,0,0.8); }
      .cf-modal-x { position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; border-radius: 8px; border: 1px solid #262626; background: #111; color: #d4d4d4; cursor: pointer; }
      .cf-modal-x:hover { border-color: #fff; color: #fff; }
      .cf-ascii-box { background: #050505; border: 1px solid #1e1e1e; border-radius: 10px; padding: 14px 8px 10px; overflow: hidden; }
      .cf-ascii { margin: 0; font: 700 clamp(5.6px, 1.9vw, 9.2px)/1.15 ui-monospace, Consolas, monospace; color: #fff; white-space: pre; }
      .cf-oauth-btn { width: 100%; height: 44px; border-radius: 10px; font: 700 13.5px/1 "Plus Jakarta Sans", sans-serif; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 10px; transition: opacity .15s, border-color .15s, background .15s; }
      .cf-oauth-google { background: #fff; color: #000; border: 1px solid #fff; }
      .cf-oauth-google:hover { opacity: .9; }
      .cf-oauth-discord { background: #111; color: #fff; border: 1px solid #3a3a3a; }
      .cf-oauth-discord:hover { border-color: #fff; background: #191919; }
      .cf-chat-fab { position: fixed; right: 20px; bottom: 20px; z-index: 9990; height: 44px; padding: 0 16px; border-radius: 999px; border: 1px solid #333; background: #0a0a0a; color: #fff; font: 700 13px/1 "Plus Jakarta Sans", sans-serif; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 10px 28px rgba(0,0,0,0.45); }
      .cf-chat-fab:hover { border-color: #fff; background: #141414; }
      .cf-chat-panel { position: fixed; right: 20px; bottom: 74px; z-index: 9991; width: min(370px, calc(100vw - 24px)); height: min(520px, calc(100vh - 110px)); border-radius: 16px; border: 1px solid #262626; background: #09090b; color: #fff; display: none; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.65); font-family: "Plus Jakarta Sans", -apple-system, sans-serif; }
      .cf-chat-panel.open { display: flex; }
      .cf-chat-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid #1f1f1f; background: #0d0d10; }
      .cf-chat-title { font-size: 13px; font-weight: 800; letter-spacing: -0.01em; }
      .cf-chat-head-btns { display: flex; gap: 6px; }
      .cf-chat-iconbtn { height: 28px; padding: 0 9px; border-radius: 7px; border: 1px solid #27272a; background: #141417; color: #d4d4d8; font-size: 11px; font-weight: 600; cursor: pointer; }
      .cf-chat-iconbtn:hover { border-color: #fff; color: #fff; }
      .cf-chat-feed { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 9px; }
      .cf-empty { color: #71717a; font-size: 12.5px; text-align: center; margin: auto; padding: 20px; }
      .cf-msg { display: flex; align-items: flex-start; gap: 9px; }
      .cf-msg-av { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; flex-shrink: 0; border: 1px solid #27272a; background: #18181b; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
      .cf-msg-body { min-width: 0; flex: 1; background: #121216; border: 1px solid #202024; border-radius: 10px; padding: 7px 10px; }
      .cf-msg-meta { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 2px; }
      .cf-msg-name { font-size: 12px; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cf-msg-time { font-size: 10px; color: #71717a; flex-shrink: 0; }
      .cf-msg-text { font-size: 12.5px; line-height: 1.42; color: #e4e4e7; word-break: break-word; }
      .cf-chat-foot { padding: 10px 12px; border-top: 1px solid #1f1f1f; background: #0d0d10; display: flex; flex-direction: column; gap: 7px; }
      .cf-compose { display: flex; gap: 7px; }
      .cf-input { flex: 1; height: 36px; border-radius: 9px; border: 1px solid #27272a; background: #09090b; color: #fff; padding: 0 11px; font-size: 12.5px; outline: none; }
      .cf-input:focus { border-color: #fff; }
      .cf-send { height: 36px; padding: 0 14px; border-radius: 9px; border: 1px solid #fff; background: #fff; color: #000; font: 700 12px/1 "Plus Jakarta Sans", sans-serif; cursor: pointer; }
      .cf-send:disabled { opacity: .45; cursor: not-allowed; }
      .cf-gate-stack { display: flex; flex-direction: column; gap: 6px; }
      .cf-chat-status { font-size: 11px; color: #a1a1aa; min-height: 14px; }
      .cf-handoff { position: fixed; left: 50%; transform: translateX(-50%); bottom: 18px; z-index: 99995; background: #0a0a0a; border: 1px solid #fff; color: #fff; border-radius: 12px; padding: 10px 14px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; max-width: calc(100vw - 24px); box-shadow: 0 18px 48px rgba(0,0,0,0.65); font: 600 12px/1.3 "Plus Jakarta Sans", sans-serif; }
      .cf-handoff button, .cf-handoff a { height: 30px; padding: 0 11px; border-radius: 8px; border: 1px solid #333; background: #18181b; color: #fff; text-decoration: none; font: 700 11.5px/28px "Plus Jakarta Sans", sans-serif; cursor: pointer; }
      .cf-handoff .primary { background: #fff; color: #000; border-color: #fff; }
      @media (max-width: 720px) { .cf-nav-user span.cf-uname { display: none; } }
    `;
    document.head.appendChild(st);
  }

  function renderAuthUI() {
    const slot = document.getElementById('cfNavAuthSlot');
    if (!slot) return;
    if (user && token) {
      const av = user.avatar
        ? `<img src="${esc(user.avatar)}" alt="">`
        : `<span class="cf-nav-initials">${esc((user.username || 'C').slice(0, 1).toUpperCase())}</span>`;
      slot.innerHTML = `
        <span class="cf-nav-user">
          ${av}
          <span class="cf-uname">${esc(user.username)}</span>
          <button type="button" class="cf-nav-logout" id="cfNavLogoutBtn">Sign out</button>
        </span>
      `;
      document.getElementById('cfNavLogoutBtn')?.addEventListener('click', clearAuth);
    } else {
      slot.innerHTML = `<button type="button" class="cf-nav-btn" id="cfNavSignInBtn">Sign In</button>`;
      document.getElementById('cfNavSignInBtn')?.addEventListener('click', openAuthModal);
    }
  }

  function renderMessages() {
    const feed = document.getElementById('cfChatFeed');
    if (!feed) return;
    if (!messages.length) {
      feed.innerHTML = `<div class="cf-empty">No messages yet. Say hi in Global Chat!</div>`;
      return;
    }
    feed.innerHTML = messages.map((m) => {
      const av = safeAvatar(m.avatar)
        ? `<img class="cf-msg-av" src="${esc(safeAvatar(m.avatar))}" alt="">`
        : `<span class="cf-msg-av">${esc((m.username || 'C').slice(0, 1).toUpperCase())}</span>`;
      return `
        <div class="cf-msg">
          ${av}
          <div class="cf-msg-body">
            <div class="cf-msg-meta">
              <span class="cf-msg-name">${esc(m.username || 'Creator')}</span>
              <span class="cf-msg-time">${esc(fmtTime(m.created_at))}</span>
            </div>
            <div class="cf-msg-text">${esc(m.content || '')}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderChatFooter() {
    const foot = document.getElementById('cfChatFoot');
    if (!foot) return;
    if (token && user) {
      foot.innerHTML = `
        <div class="cf-compose">
          <input type="text" class="cf-input" id="cfChatInput" maxlength="500" placeholder="Message as ${esc(user.username)}…">
          <button type="button" class="cf-send" id="cfChatSendBtn">Send</button>
        </div>
        <div class="cf-chat-status" id="cfChatStatus"></div>
      `;
      document.getElementById('cfChatSendBtn')?.addEventListener('click', sendMessage);
      document.getElementById('cfChatInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
      });
    } else {
      foot.innerHTML = `
        <div class="cf-gate-stack">
          <button type="button" class="cf-oauth-btn cf-oauth-google" id="cfChatGoogleBtn">${GOOGLE_SVG}<span>Continue with Google</span></button>
          <button type="button" class="cf-oauth-btn cf-oauth-discord" id="cfChatDiscordBtn">${DISCORD_SVG}<span>Continue with Discord</span></button>
        </div>
      `;
      document.getElementById('cfChatGoogleBtn')?.addEventListener('click', () => loginWith('google'));
      document.getElementById('cfChatDiscordBtn')?.addEventListener('click', () => loginWith('discord'));
    }
  }

  function openAuthModal() {
    const m = document.getElementById('cfAuthModal');
    if (m) m.classList.add('open');
  }

  function closeAuthModal() {
    const m = document.getElementById('cfAuthModal');
    if (m) m.classList.remove('open');
  }

  function toggleChat(force) {
    chatOpen = typeof force === 'boolean' ? force : !chatOpen;
    const panel = document.getElementById('cfChatPanel');
    if (panel) panel.classList.toggle('open', chatOpen);
    if (chatOpen) {
      renderChatFooter();
      loadMessages();
      if (!pollTimer) pollTimer = setInterval(loadMessages, POLL_MS);
    } else if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function showAppHandoffBanner() {
    if (!freshOAuthToken || !token || document.getElementById('cfHandoffBar')) return;
    const bar = document.createElement('div');
    bar.id = 'cfHandoffBar';
    bar.className = 'cf-handoff';
    bar.innerHTML = `
      <span>Signed in${user && user.username ? ` as ${esc(user.username)}` : ''}.</span>
      <button type="button" class="primary" id="cfCopyTokenBtn">Copy token for Desktop</button>
      <a href="clipify://auth/callback?token=${encodeURIComponent(token)}">Open in Android App</a>
      <button type="button" id="cfDismissHandoffBtn">✕</button>
    `;
    document.body.appendChild(bar);
    document.getElementById('cfCopyTokenBtn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(token);
        const b = document.getElementById('cfCopyTokenBtn');
        if (b) b.textContent = 'Copied!';
      } catch (_) {}
    });
    document.getElementById('cfDismissHandoffBtn')?.addEventListener('click', () => bar.remove());
  }

  function mountUI() {
    injectStyles();

    // Header auth control
    const navRow = document.querySelector('#siteHeader .nav-row');
    if (navRow && !document.getElementById('cfNavAuthSlot')) {
      const slot = document.createElement('div');
      slot.id = 'cfNavAuthSlot';
      slot.className = 'cf-nav-auth';
      const menuBtn = document.getElementById('navMenuBtn');
      if (menuBtn) navRow.insertBefore(slot, menuBtn);
      else navRow.appendChild(slot);
    }

    // Auth Modal
    if (!document.getElementById('cfAuthModal')) {
      const modal = document.createElement('div');
      modal.id = 'cfAuthModal';
      modal.className = 'cf-modal-bd';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="cf-modal-card">
          <button type="button" class="cf-modal-x" id="cfAuthClose" aria-label="Close">✕</button>
          <div class="cf-ascii-box"><pre class="cf-ascii">${ASCII_LOGO}</pre></div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <h3 style="margin:0;font-size:18px;font-weight:800;">Sign in to Clipify AI</h3>
            <p style="margin:0;font-size:13px;color:#a1a1aa;">Completely free. Continue with Google or Discord to join Global Chat.</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" class="cf-oauth-btn cf-oauth-google" id="cfModalGoogle">${GOOGLE_SVG}<span>Continue with Google</span></button>
            <button type="button" class="cf-oauth-btn cf-oauth-discord" id="cfModalDiscord">${DISCORD_SVG}<span>Continue with Discord</span></button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      document.getElementById('cfAuthClose')?.addEventListener('click', closeAuthModal);
      document.getElementById('cfModalGoogle')?.addEventListener('click', () => loginWith('google'));
      document.getElementById('cfModalDiscord')?.addEventListener('click', () => loginWith('discord'));
      modal.addEventListener('click', (e) => { if (e.target === modal) closeAuthModal(); });
    }

    // Global Chat FAB + Panel
    if (!document.getElementById('cfChatFab')) {
      const fab = document.createElement('button');
      fab.id = 'cfChatFab';
      fab.type = 'button';
      fab.className = 'cf-chat-fab';
      fab.textContent = 'Global Chat';
      fab.addEventListener('click', () => toggleChat());
      document.body.appendChild(fab);
    }
    if (!document.getElementById('cfChatPanel')) {
      const panel = document.createElement('div');
      panel.id = 'cfChatPanel';
      panel.className = 'cf-chat-panel';
      panel.innerHTML = `
        <div class="cf-chat-head">
          <span class="cf-chat-title">Global Chat</span>
          <div class="cf-chat-head-btns">
            <button type="button" class="cf-chat-iconbtn" id="cfChatRefreshBtn">Refresh</button>
            <button type="button" class="cf-chat-iconbtn" id="cfChatCloseBtn">✕</button>
          </div>
        </div>
        <div class="cf-chat-feed" id="cfChatFeed"><div class="cf-empty">Loading messages…</div></div>
        <div class="cf-chat-foot" id="cfChatFoot"></div>
      `;
      document.body.appendChild(panel);
      document.getElementById('cfChatRefreshBtn')?.addEventListener('click', loadMessages);
      document.getElementById('cfChatCloseBtn')?.addEventListener('click', () => toggleChat(false));
    }

    renderAuthUI();
    renderChatFooter();
  }

  async function init() {
    readStorage();
    captureTokenFromUrl();
    mountUI();
    if (token) {
      await fetchMe();
      if (freshOAuthToken) showAppHandoffBanner();
    }
  }

  window.ClipifySiteAuth = {
    apiBase: API_BASE,
    getToken: () => token,
    getUser: () => user,
    loginWith,
    signOut: clearAuth,
    openAuthModal,
    toggleChat,
    loadMessages,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
