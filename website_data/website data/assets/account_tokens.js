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
  const PROFILE_OVERRIDE_KEY = 'clipify_cf_profile_override_v1';
  const PROMO_STORAGE_KEY = 'clipify_redeemed_promos_v1';
  const PROMO_CODES = {
    'CLIPIFYPR-101100': 3,
    'CLIPCODE-2027': 10,
  };
  const TOKEN_IMG = 'assets/token.jpg';
  const BOT_ICON_URL = 'assets/icon.png';
  const POLL_MS = 5000;

  // Maintainable word-boundary slur/profanity blocklist (add extra terms here as needed)
  const SLUR_TERMS = [
    'nigger', 'nigga', 'faggot', 'fag', 'kike', 'chink', 'spic', 'wetback',
    'tranny', 'retard', 'retarded', 'cunt',
    'motherfucker', 'fucking', 'fucked', 'fucker', 'fuck',
    'bullshit', 'shitty', 'shit',
    'bitches', 'bitch', 'asshole', 'dumbass', 'bastard',
    'dick', 'cock', 'pussy', 'slut', 'whore',
  ];
  const PROFANITY_RE = new RegExp('\\b(' + SLUR_TERMS.slice().sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'gi');
  const BETA_CODE_RE = /(?<![a-zA-Z0-9])(b[\s._-]*e[\s._-]*t[\s._-]*a[\s._-]*c[\s._-]*l[\s._-]*i[\s._-]*p[\s._-]*p[\s._-]*y[\s._-]*2[\s._-]*0[\s._-]*2[\s._-]*7|b[\s._-]*3[\s._-]*t[\s._-]*a[\s._-]*2[\s._-]*0[\s._-]*2[\s._-]*7)(?![a-zA-Z0-9])/gi;
  const URL_OR_DATA_RE = /(data:[a-zA-Z0-9.+/-]+;base64,[A-Za-z0-9+/=]+|https?:\/\/[^\s<>"')\]}]+)/gi;
  const BOT_MARKER_RE = /^\s*\[\[CLIPIFY_AI_BOT\]\]\s*/;

  function censorMessageText(s) {
    const raw = String(s || '');
    if (!raw) return '';
    const parts = raw.split(URL_OR_DATA_RE);
    for (let i = 0; i < parts.length; i += 2) {
      parts[i] = parts[i]
        .replace(BETA_CODE_RE, (m) => '#'.repeat(m.length))
        .replace(PROFANITY_RE, (m) => '#'.repeat(m.length));
    }
    return parts.join('');
  }

  function isBotRecord(row, contentStr) {
    if (!row || typeof row !== 'object') return false;
    const uid = String(row.user_id || '').trim().toLowerCase();
    const plat = String(row.platform || '').trim().toUpperCase();
    return Boolean(
      row.is_bot === true
      || row.is_ai === true
      || uid === 'clipify_ai_bot'
      || uid === 'clipify_ai'
      || plat === 'AI'
      || BOT_MARKER_RE.test(String(contentStr != null ? contentStr : (row.content || '')))
    );
  }

  function stripBotMarker(text) {
    return String(text || '').replace(BOT_MARKER_RE, '');
  }

  let token = '';
  let user = null; // { id, username, avatar }
  let tokenBalance = null;
  let messages = [];
  let chatOpen = false;
  let pollTimer = null;
  let sending = false;
  let freshOAuthToken = false;
  let adTimer = null;
  let adBusy = false;
  let pendingAvatarDraft = '';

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
    if (/^https:\/\//i.test(u) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(u)) return u;
    return '';
  }

  function fmtTokens(n) {
    const v = Number(n ?? 0);
    if (!Number.isFinite(v)) return '0';
    const r = Math.round(v * 100) / 100;
    return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0+$/, '');
  }

  function readProfileOverrides() {
    try {
      const m = JSON.parse(localStorage.getItem(PROFILE_OVERRIDE_KEY) || '{}');
      return (m && typeof m === 'object') ? m : {};
    } catch (_) { return {}; }
  }

  function getUserOverride(uid) {
    if (!uid) return null;
    const m = readProfileOverrides();
    return m[String(uid)] || null;
  }

  function saveUserOverride(uid, data) {
    if (!uid) return;
    try {
      const m = readProfileOverrides();
      m[String(uid)] = data;
      localStorage.setItem(PROFILE_OVERRIDE_KEY, JSON.stringify(m));
    } catch (_) {}
  }

  function normalizeBadges(rawBadges, isEarlyFlag) {
    const out = [];
    const seen = new Set();
    const add = (b) => {
      const label = String(b || '').trim();
      const k = label.toLowerCase();
      if (label && !seen.has(k)) { seen.add(k); out.push(label); }
    };
    if (Array.isArray(rawBadges)) rawBadges.forEach(add);
    if (isEarlyFlag === true) add('Early Access');
    return out;
  }

  function hasEarlyAccessFlag(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.is_early_access === true) return true;
    if (Array.isArray(obj.badges) && obj.badges.some((b) => String(b || '').trim().toLowerCase() === 'early access')) return true;
    return false;
  }

  function applyProfileOverride(u) {
    if (!u || !u.id) return u;
    const ov = getUserOverride(u.id);
    const isEa = hasEarlyAccessFlag(u);
    const badges = normalizeBadges(u.badges, isEa);
    if (!ov) return Object.assign({}, u, { is_early_access: isEa, badges });
    return {
      id: u.id,
      username: (ov.username && String(ov.username).trim()) || u.username,
      avatar: safeAvatar(ov.avatar) || safeAvatar(u.avatar),
      is_early_access: isEa,
      badges,
    };
  }

  function getRedeemedPromos(uid) {
    try {
      const m = JSON.parse(localStorage.getItem(PROMO_STORAGE_KEY) || '{}');
      const arr = m && typeof m === 'object' ? m[String(uid || '__guest__').toLowerCase()] : [];
      return Array.isArray(arr) ? arr.map((x) => String(x).toUpperCase()) : [];
    } catch (_) { return []; }
  }

  function markPromoRedeemed(uid, code) {
    try {
      const m = JSON.parse(localStorage.getItem(PROMO_STORAGE_KEY) || '{}');
      const key = String(uid || '__guest__').toLowerCase();
      const set = new Set(Array.isArray(m[key]) ? m[key] : []);
      set.add(String(code).toUpperCase());
      m[key] = Array.from(set);
      localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(m));
    } catch (_) {}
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
    tokenBalance = null;
    saveAuth('', null);
    closeProfileModal();
    const bar = document.getElementById('cfHandoffBar');
    if (bar) bar.remove();
  }

  async function fetchTokens() {
    if (!token) { tokenBalance = null; renderAuthUI(); return null; }
    try {
      const r = await fetch(`${API_BASE}/api/tokens`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (r.ok) {
        const d = await r.json().catch(() => ({}));
        tokenBalance = Number(d.tokens ?? 0);
        renderAuthUI();
        updateProfileModalTokens();
        return tokenBalance;
      }
    } catch (_) {}
    return tokenBalance;
  }

  async function rewardTokens(amount = 0.1) {
    if (!token) return { ok: false, error: 'Sign in first.' };
    const cleanAmt = Math.round((Number(amount) || 0.1) * 100) / 100;
    try {
      const r = await fetch(`${API_BASE}/api/tokens/reward`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount: cleanAmt }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.ok === false) {
        return { ok: false, error: d.error || `Failed (HTTP ${r.status}).` };
      }
      if (d.tokens !== undefined) {
        tokenBalance = Number(d.tokens);
        renderAuthUI();
        updateProfileModalTokens();
      }
      await fetchTokens();
      return { ok: true, tokens: tokenBalance ?? Number(d.tokens ?? 0) };
    } catch (_) {
      return { ok: false, error: 'Network error while claiming tokens.' };
    }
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
        const isEa = hasEarlyAccessFlag(d);
        const badges = normalizeBadges(d.badges, isEa);
        const raw = {
          id: String(d.id || ''),
          username: String(d.username || 'creator'),
          avatar: safeAvatar(d.avatar),
          is_early_access: isEa,
          badges,
        };
        const merged = applyProfileOverride(raw);
        saveAuth(token, merged);
        fetchTokens();
        return merged;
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
      if (!r.ok) {
        const body = await r.text().catch(() => '');
        console.error('[SiteGlobalChat] GET failed', r.status, body.slice(0, 180));
        throw new Error(`HTTP ${r.status}`);
      }
      const rows = await r.json();
      messages = Array.isArray(rows) ? rows.map((row) => {
        const rawContent = String(row.content || '');
        const isBot = isBotRecord(row, rawContent);
        const cleanContent = censorMessageText(stripBotMarker(rawContent));
        if (isBot) {
          return {
            id: row.id,
            user_id: 'clipify_ai_bot',
            username: 'Clipify AI',
            avatar: safeAvatar(row.avatar || row.pfp_url) || BOT_ICON_URL,
            content: cleanContent,
            created_at: row.created_at || '',
            is_early_access: false,
            badges: ['AI'],
            is_bot: true,
          };
        }
        const isEa = hasEarlyAccessFlag(row);
        const badges = normalizeBadges(row.badges, isEa);
        return {
          id: row.id,
          user_id: row.user_id || '',
          username: row.username || 'Creator',
          avatar: row.avatar || row.pfp_url || '',
          content: cleanContent,
          created_at: row.created_at || '',
          is_early_access: isEa,
          badges,
          is_bot: false,
        };
      }) : [];
      renderMessages();
      const st = document.getElementById('cfChatStatus');
      if (st && st.dataset.err !== '1') st.textContent = '';
    } catch (err) {
      console.error('[SiteGlobalChat] GET error', err);
      if (feed && !messages.length) {
        feed.innerHTML = `<div class="cf-empty">Could not load messages (${esc((err && err.message) || 'network error')}). Tap Refresh to retry.</div>`;
      }
    }
  }

  async function sendMessage() {
    if (sending) return;
    const inp = document.getElementById('cfChatInput');
    const st = document.getElementById('cfChatStatus');
    const btn = document.getElementById('cfChatSendBtn');
    const content = censorMessageText((inp && inp.value || '').trim());
    const cleanToken = String(token || '').trim().replace(/^["']+|["']+$/g, '').replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7E]/g, '').trim();
    if (!cleanToken || !user) {
      openAuthModal();
      return;
    }
    if (!content) return;
    sending = true;
    if (btn) btn.disabled = true;
    if (st) { st.dataset.err = '0'; st.textContent = 'Sending…'; }
    try {
      let r = null;
      let rawText = '';
      for (let attempt = 1; attempt <= 2; attempt++) {
        r = await fetch(`${API_BASE}/api/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cleanToken}`,
          },
          body: JSON.stringify({ content }),
        });
        rawText = await r.text().catch(() => '');
        if ((r.status === 502 || r.status === 503 || r.status === 504) && attempt < 2) {
          await new Promise((res) => setTimeout(res, 600));
          continue;
        }
        break;
      }
      if (r.status === 401 || r.status === 403) {
        clearAuth();
        if (st) { st.dataset.err = '1'; st.textContent = 'Session expired. Please sign in again.'; }
        return;
      }
      if (!r.ok) {
        let errObj = {};
        try { errObj = rawText ? JSON.parse(rawText) : {}; } catch (_) {}
        console.error('[SiteGlobalChat] POST failed', r.status, rawText.slice(0, 180));
        if (st) { st.dataset.err = '1'; st.textContent = errObj.error || `Failed to send (HTTP ${r.status}).`; }
        return;
      }
      if (inp) inp.value = '';
      if (st) { st.dataset.err = '0'; st.textContent = ''; }
      try {
        const posted = rawText ? JSON.parse(rawText) : null;
        if (posted && typeof posted === 'object' && posted.id != null) {
          const isEa = hasEarlyAccessFlag(posted);
          const badges = normalizeBadges(posted.badges, isEa);
          const optMsg = {
            id: posted.id,
            user_id: posted.user_id || user.id || '',
            username: posted.username || user.username || 'Creator',
            avatar: posted.avatar || user.avatar || '',
            content: posted.content || content,
            created_at: posted.created_at || new Date().toISOString(),
            is_early_access: isEa,
            badges,
          };
          if (!messages.some((x) => String(x.id) === String(optMsg.id))) {
            messages = messages.concat([optMsg]);
            renderMessages();
          }
        }
      } catch (_) {}
      await loadMessages();
      const feed = document.getElementById('cfChatFeed');
      if (feed) feed.scrollTop = feed.scrollHeight;
    } catch (err) {
      console.error('[SiteGlobalChat] POST error', err);
      if (st) { st.dataset.err = '1'; st.textContent = `Could not send (${(err && err.message) || 'network/CORS error'}). Please retry.`; }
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
      .cf-nav-user { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 10px 0 4px; border-radius: 999px; border: 1px solid #262626; background: #0a0a0a; color: #fff; font: 600 12px/1 "Plus Jakarta Sans", -apple-system, sans-serif; }
      .cf-nav-profile-btn { background: none; border: none; color: inherit; font: inherit; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; padding: 0 2px 0 0; }
      .cf-nav-profile-btn:hover .cf-uname { text-decoration: underline; text-underline-offset: 2px; }
      .cf-nav-token-pill { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 7px; border-radius: 999px; background: #18181b; border: 1px solid #303036; color: #fafafa; font: 700 11px/1 "Plus Jakarta Sans", sans-serif; }
      .cf-nav-token-pill img { width: 14px; height: 14px; border-radius: 50%; object-fit: cover; border: none; }
      .cf-nav-user img.cf-nav-av { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; border: 1px solid #333; }
      .cf-nav-initials { width: 26px; height: 26px; border-radius: 50%; background: #222; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
      .cf-nav-logout { background: none; border: none; color: #a3a3a3; font: 600 11px/1 "Plus Jakarta Sans", sans-serif; cursor: pointer; padding: 4px 6px; border-left: 1px solid #262626; margin-left: 2px; }
      .cf-nav-logout:hover { color: #fff; }
      .cf-prof-card { max-width: 460px; text-align: left; gap: 16px; }
      .cf-prof-head { display: flex; align-items: center; gap: 14px; }
      .cf-prof-av-wrap { position: relative; width: 64px; height: 64px; flex-shrink: 0; }
      .cf-prof-av { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; border: 1px solid #333; background: #18181b; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 800; color: #fff; }
      .cf-prof-section { background: #111114; border: 1px solid #232329; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
      .cf-prof-label { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #a1a1aa; }
      .cf-prof-row { display: flex; gap: 8px; align-items: center; }
      .cf-prof-input { flex: 1; height: 38px; border-radius: 9px; border: 1px solid #2e2e36; background: #09090b; color: #fff; padding: 0 11px; font: 500 13px/1 "Plus Jakarta Sans", sans-serif; outline: none; min-width: 0; }
      .cf-prof-input:focus { border-color: #fff; }
      .cf-prof-btn { height: 38px; padding: 0 14px; border-radius: 9px; border: 1px solid #333; background: #18181b; color: #fff; font: 700 12.5px/1 "Plus Jakarta Sans", sans-serif; cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
      .cf-prof-btn:hover:not(:disabled) { border-color: #fff; background: #222228; }
      .cf-prof-btn:disabled { opacity: .5; cursor: not-allowed; }
      .cf-prof-btn.primary { background: #fff; color: #000; border-color: #fff; }
      .cf-prof-btn.primary:hover:not(:disabled) { opacity: .9; background: #f4f4f5; }
      .cf-tok-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .cf-tok-val { display: inline-flex; align-items: center; gap: 10px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; color: #fff; }
      .cf-tok-val img { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; border: 1px solid #333; }
      .cf-prof-msg { font-size: 12px; min-height: 15px; color: #a1a1aa; }
      .cf-prof-msg.ok { color: #86efac; }
      .cf-prof-msg.err { color: #fca5a5; }
      .cf-ad-bar { width: 100%; height: 6px; border-radius: 999px; background: #232329; overflow: hidden; }
      .cf-ad-fill { height: 100%; width: 0%; background: #fff; transition: width .2s linear; }
      @media (max-width: 720px) { .cf-nav-user span.cf-uname { display: none; } }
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
      .cf-msg-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 2px; }
      .cf-msg-meta-left { display: inline-flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
      .cf-msg-name { font-size: 12px; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cf-badge-early { display: inline-flex; align-items: center; gap: 3px; font-size: 9px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; padding: 2px 6px; border-radius: 999px; border: 1px solid rgba(56,189,248,0.46); background: linear-gradient(135deg, rgba(14,165,233,0.24), rgba(7,89,133,0.18)); color: #e0f2fe; white-space: nowrap; line-height: 1.2; }
      .cf-badge-admin { display: inline-flex; align-items: center; gap: 3px; font-size: 9px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; padding: 2px 6px; border-radius: 999px; border: 1px solid rgba(251,191,36,0.52); background: linear-gradient(135deg, rgba(245,158,11,0.24), rgba(146,64,14,0.2)); color: #fef3c7; white-space: nowrap; line-height: 1.2; }
      .cf-badge-ai { display: inline-flex; align-items: center; gap: 3px; font-size: 9px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; padding: 2px 6px; border-radius: 999px; border: 1px solid rgba(167,139,250,0.52); background: linear-gradient(135deg, rgba(139,92,246,0.24), rgba(76,29,149,0.2)); color: #ede9fe; white-space: nowrap; line-height: 1.2; }
      .cf-msg.is-bot { border-left: 2px solid rgba(167,139,250,0.45); padding-left: 8px; }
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
        ? `<img class="cf-nav-av" src="${esc(user.avatar)}" alt="">`
        : `<span class="cf-nav-initials">${esc((user.username || 'C').slice(0, 1).toUpperCase())}</span>`;
      const tokTxt = tokenBalance == null ? '…' : fmtTokens(tokenBalance);
      slot.innerHTML = `
        <span class="cf-nav-user">
          <button type="button" class="cf-nav-profile-btn" id="cfNavProfileBtn" title="Account, Profile & Tokens">
            ${av}
            <span class="cf-uname">${esc(user.username)}</span>
            <span class="cf-nav-token-pill"><img src="${TOKEN_IMG}" alt=""><span id="cfNavTokVal">${esc(tokTxt)}</span></span>
          </button>
          <button type="button" class="cf-nav-logout" id="cfNavLogoutBtn">Sign out</button>
        </span>
      `;
      document.getElementById('cfNavProfileBtn')?.addEventListener('click', openProfileModal);
      document.getElementById('cfNavLogoutBtn')?.addEventListener('click', clearAuth);
    } else {
      slot.innerHTML = `<button type="button" class="cf-nav-btn" id="cfNavSignInBtn">Sign In</button>`;
      document.getElementById('cfNavSignInBtn')?.addEventListener('click', openAuthModal);
    }
  }

  function updateProfileModalTokens() {
    const el = document.getElementById('cfProfTokVal');
    if (el) el.textContent = tokenBalance == null ? '…' : fmtTokens(tokenBalance);
    const navTok = document.getElementById('cfNavTokVal');
    if (navTok) navTok.textContent = tokenBalance == null ? '…' : fmtTokens(tokenBalance);
  }

  function renderProfileModalPreview() {
    if (!user) return;
    const prev = document.getElementById('cfProfAvPreview');
    const nameEl = document.getElementById('cfProfNamePreview');
    const src = safeAvatar(pendingAvatarDraft || user.avatar);
    if (prev) {
      if (src) {
        prev.innerHTML = `<img class="cf-prof-av" src="${esc(src)}" alt="">`;
      } else {
        prev.innerHTML = `<div class="cf-prof-av">${esc((user.username || 'C').slice(0, 1).toUpperCase())}</div>`;
      }
    }
    if (nameEl) nameEl.textContent = user.username || 'creator';
    const eaEl = document.getElementById('cfProfEarlyBadge');
    if (eaEl) eaEl.style.display = hasEarlyAccessFlag(user) ? 'inline-flex' : 'none';
  }

  function setProfMsg(id, text, kind) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'cf-prof-msg' + (kind ? ' ' + kind : '');
  }

  function openProfileModal() {
    if (!token || !user) { openAuthModal(); return; }
    pendingAvatarDraft = user.avatar || '';
    const m = document.getElementById('cfProfileModal');
    if (!m) return;
    const uInp = document.getElementById('cfProfUsernameInput');
    const aInp = document.getElementById('cfProfAvatarInput');
    if (uInp) uInp.value = user.username || '';
    if (aInp) aInp.value = /^https:\/\//i.test(user.avatar || '') ? user.avatar : '';
    renderProfileModalPreview();
    updateProfileModalTokens();
    setProfMsg('cfProfSaveMsg', '');
    setProfMsg('cfProfTokMsg', '');
    setProfMsg('cfProfPromoMsg', '');
    m.classList.add('open');
    fetchTokens();
  }

  function closeProfileModal() {
    if (adTimer) {
      clearInterval(adTimer);
      adTimer = null;
      adBusy = false;
      const fill = document.getElementById('cfAdFill');
      if (fill) fill.style.width = '0%';
      const btn = document.getElementById('cfWatchAdBtn');
      if (btn) { btn.disabled = false; btn.textContent = 'Watch Ad (+0.1 Token)'; }
    }
    const m = document.getElementById('cfProfileModal');
    if (m) m.classList.remove('open');
  }

  async function saveProfileChanges() {
    if (!token || !user) return;
    const uInp = document.getElementById('cfProfUsernameInput');
    const aInp = document.getElementById('cfProfAvatarInput');
    const btn = document.getElementById('cfSaveProfileBtn');
    const newName = String(uInp?.value || '').trim();
    const typedUrl = String(aInp?.value || '').trim();
    if (newName.length < 2 || newName.length > 24) {
      setProfMsg('cfProfSaveMsg', 'Username must be 2–24 characters.', 'err');
      return;
    }
    if (typedUrl && !/^https:\/\//i.test(typedUrl)) {
      setProfMsg('cfProfSaveMsg', 'Avatar URL must start with https:// (or upload an image).', 'err');
      return;
    }
    const finalAvatar = safeAvatar(typedUrl || pendingAvatarDraft || user.avatar);
    if (btn) btn.disabled = true;
    setProfMsg('cfProfSaveMsg', 'Saving profile…');

    let syncedRemote = false;
    let remoteMe = null;
    try {
      const r = await fetch(`${API_BASE}/api/me`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ username: newName, avatar: finalAvatar }),
      });
      if (r.ok) {
        syncedRemote = true;
        remoteMe = await r.json().catch(() => null);
      }
    } catch (_) {}

    const nextEa = remoteMe && (Object.prototype.hasOwnProperty.call(remoteMe, 'is_early_access') || Array.isArray(remoteMe.badges))
      ? hasEarlyAccessFlag(remoteMe)
      : hasEarlyAccessFlag(user);
    const nextBadges = normalizeBadges((remoteMe && Array.isArray(remoteMe.badges)) ? remoteMe.badges : user.badges, nextEa);
    saveUserOverride(user.id, { username: newName, avatar: finalAvatar });
    const updated = { id: user.id, username: newName, avatar: finalAvatar, is_early_access: nextEa, badges: nextBadges };
    saveAuth(token, updated);
    pendingAvatarDraft = finalAvatar;
    renderProfileModalPreview();
    if (btn) btn.disabled = false;
    setProfMsg(
      'cfProfSaveMsg',
      syncedRemote ? 'Profile saved & synced!' : 'Profile saved on this browser.',
      'ok'
    );
  }

  function handleAvatarFilePick(file) {
    if (!file || !/^image\//i.test(file.type || '')) {
      setProfMsg('cfProfSaveMsg', 'Please pick a valid image file (PNG, JPG, WebP).', 'err');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 256;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          pendingAvatarDraft = canvas.toDataURL('image/jpeg', 0.86);
          const aInp = document.getElementById('cfProfAvatarInput');
          if (aInp) aInp.value = '';
          renderProfileModalPreview();
          setProfMsg('cfProfSaveMsg', 'Image ready — tap Save Profile.', '');
        } catch (_) {
          setProfMsg('cfProfSaveMsg', 'Could not process image.', 'err');
        }
      };
      img.onerror = () => setProfMsg('cfProfSaveMsg', 'Invalid image file.', 'err');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  function startWebRewardedAd() {
    if (adBusy) return;
    if (!token || !user) { openAuthModal(); return; }
    adBusy = true;
    const btn = document.getElementById('cfWatchAdBtn');
    const wrap = document.getElementById('cfAdWrap');
    const fill = document.getElementById('cfAdFill');
    if (wrap) wrap.style.display = 'block';
    if (fill) fill.style.width = '0%';
    let left = 5;
    if (btn) { btn.disabled = true; btn.textContent = `Watching ad (${left}s)…`; }
    setProfMsg('cfProfTokMsg', 'Keep this window open to earn +0.1 token.');

    adTimer = setInterval(async () => {
      left -= 1;
      const pct = Math.min(100, Math.round(((5 - left) / 5) * 100));
      if (fill) fill.style.width = pct + '%';
      if (left > 0) {
        if (btn) btn.textContent = `Watching ad (${left}s)…`;
        return;
      }
      clearInterval(adTimer);
      adTimer = null;
      if (btn) btn.textContent = 'Crediting +0.1 token…';
      const res = await rewardTokens(0.1);
      adBusy = false;
      if (wrap) setTimeout(() => { wrap.style.display = 'none'; if (fill) fill.style.width = '0%'; }, 400);
      if (btn) { btn.disabled = false; btn.textContent = 'Watch Ad (+0.1 Token)'; }
      if (res.ok) {
        setProfMsg('cfProfTokMsg', `+0.1 token added! Balance: ${fmtTokens(res.tokens)}`, 'ok');
      } else {
        setProfMsg('cfProfTokMsg', res.error || 'Could not credit token reward.', 'err');
      }
    }, 1000);
  }

  async function redeemSitePromo() {
    if (!token || !user) { openAuthModal(); return; }
    const inp = document.getElementById('cfProfPromoInput');
    const btn = document.getElementById('cfProfPromoBtn');
    const code = String(inp?.value || '').trim().toUpperCase();
    if (!code) { setProfMsg('cfProfPromoMsg', 'Enter a promo code.', 'err'); return; }
    const bonus = PROMO_CODES[code];
    if (!bonus) { setProfMsg('cfProfPromoMsg', 'Invalid promo code.', 'err'); return; }
    const uid = user.id || user.username || '';
    if (getRedeemedPromos(uid).includes(code)) {
      setProfMsg('cfProfPromoMsg', 'Promo code already redeemed.', 'err');
      return;
    }
    if (btn) btn.disabled = true;
    setProfMsg('cfProfPromoMsg', 'Redeeming…');
    const res = await rewardTokens(bonus);
    if (btn) btn.disabled = false;
    if (!res.ok) {
      setProfMsg('cfProfPromoMsg', res.error || 'Could not redeem promo code.', 'err');
      return;
    }
    markPromoRedeemed(uid, code);
    if (inp) inp.value = '';
    setProfMsg('cfProfPromoMsg', `+${bonus} tokens added!`, 'ok');
  }

  function renderMessages() {
    const feed = document.getElementById('cfChatFeed');
    if (!feed) return;
    if (!messages.length) {
      feed.innerHTML = `<div class="cf-empty">No messages yet. Say hi in Global Chat!</div>`;
      return;
    }
    feed.innerHTML = messages.map((m) => {
      const isBot = isBotRecord(m, m.content);
      const dispName = isBot ? 'Clipify AI' : (m.username || 'Creator');
      const avSrc = isBot ? (safeAvatar(m.avatar) || BOT_ICON_URL) : safeAvatar(m.avatar);
      const av = avSrc
        ? `<img class="cf-msg-av" src="${esc(avSrc)}" alt="${esc(dispName)}"${isBot ? ` onerror="this.onerror=null;this.src='${BOT_ICON_URL}'"` : ''}>`
        : `<span class="cf-msg-av">${esc(dispName.slice(0, 1).toUpperCase())}</span>`;
      const isEa = !isBot && hasEarlyAccessFlag(m);
      const badgeList = isBot ? ['AI'] : normalizeBadges(m.badges, isEa);
      if (!isBot) {
        const uidLow = String(m.user_id || '').trim().toLowerCase();
        if (uidLow === '686526504875982888' || uidLow === 'discord_686526504875982888' || String(m.username || '').trim().toLowerCase() === 'gauthamnairindia@gmail.com') {
          if (!badgeList.some((b) => b.toLowerCase() === 'admin')) badgeList.unshift('Admin');
        }
      }
      const badgesHtml = badgeList.map((b) => {
        const low = b.toLowerCase();
        if (low === 'ai') return `<span class="cf-badge-ai">✦ AI</span>`;
        if (low === 'admin') return `<span class="cf-badge-admin">👑 Admin</span>`;
        if (low === 'early access') return `<span class="cf-badge-early">⚡ Early Access</span>`;
        return `<span class="cf-badge-early">${esc(b)}</span>`;
      }).join('');
      const displayContent = censorMessageText(stripBotMarker(m.content || ''));
      return `
        <div class="cf-msg${isBot ? ' is-bot' : ''}">
          ${av}
          <div class="cf-msg-body">
            <div class="cf-msg-meta">
              <span class="cf-msg-meta-left">
                <span class="cf-msg-name">${esc(dispName)}</span>
                ${badgesHtml}
              </span>
              <span class="cf-msg-time">${esc(fmtTime(m.created_at))}</span>
            </div>
            <div class="cf-msg-text">${esc(displayContent)}</div>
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

    // Account / Profile / Tokens Modal
    if (!document.getElementById('cfProfileModal')) {
      const pm = document.createElement('div');
      pm.id = 'cfProfileModal';
      pm.className = 'cf-modal-bd';
      pm.setAttribute('role', 'dialog');
      pm.setAttribute('aria-modal', 'true');
      pm.setAttribute('aria-label', 'Account, Profile and Tokens');
      pm.innerHTML = `
        <div class="cf-modal-card cf-prof-card">
          <button type="button" class="cf-modal-x" id="cfProfClose" aria-label="Close">✕</button>
          <div class="cf-prof-head">
            <div class="cf-prof-av-wrap" id="cfProfAvPreview"></div>
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <div style="font-size:17px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" id="cfProfNamePreview">creator</div>
                <span class="cf-badge-early" id="cfProfEarlyBadge" style="display:none;">⚡ Early Access</span>
              </div>
              <div style="font-size:12px;color:#a1a1aa;">Manage your profile, avatar &amp; tokens</div>
            </div>
          </div>

          <div class="cf-prof-section">
            <span class="cf-prof-label">Tokens &amp; Rewards</span>
            <div class="cf-tok-row">
              <div class="cf-tok-val"><img src="${TOKEN_IMG}" alt=""><span id="cfProfTokVal">…</span></div>
              <div style="display:flex;gap:7px;">
                <button type="button" class="cf-prof-btn" id="cfRefreshTokBtn">Refresh</button>
                <button type="button" class="cf-prof-btn primary" id="cfWatchAdBtn">Watch Ad (+0.1 Token)</button>
              </div>
            </div>
            <div id="cfAdWrap" style="display:none;"><div class="cf-ad-bar"><div class="cf-ad-fill" id="cfAdFill"></div></div></div>
            <div class="cf-prof-msg" id="cfProfTokMsg"></div>
            <div class="cf-prof-row" style="margin-top:2px;">
              <input type="text" class="cf-prof-input" id="cfProfPromoInput" placeholder="Enter promo code…" autocomplete="off">
              <button type="button" class="cf-prof-btn" id="cfProfPromoBtn">Redeem</button>
            </div>
            <div class="cf-prof-msg" id="cfProfPromoMsg"></div>
          </div>

          <div class="cf-prof-section">
            <span class="cf-prof-label">Profile (Username &amp; Picture)</span>
            <div class="cf-prof-row">
              <input type="text" class="cf-prof-input" id="cfProfUsernameInput" maxlength="24" placeholder="Username (2–24 chars)">
            </div>
            <div class="cf-prof-row">
              <input type="url" class="cf-prof-input" id="cfProfAvatarInput" placeholder="Avatar URL (https://...) or upload">
              <button type="button" class="cf-prof-btn" id="cfUploadAvBtn">Upload</button>
              <input type="file" id="cfProfAvatarFile" accept="image/*" style="display:none;">
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div class="cf-prof-msg" id="cfProfSaveMsg" style="flex:1;"></div>
              <button type="button" class="cf-prof-btn primary" id="cfSaveProfileBtn">Save Profile</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(pm);
      document.getElementById('cfProfClose')?.addEventListener('click', closeProfileModal);
      document.getElementById('cfRefreshTokBtn')?.addEventListener('click', async () => {
        setProfMsg('cfProfTokMsg', 'Syncing balance…');
        const b = await fetchTokens();
        setProfMsg('cfProfTokMsg', b == null ? 'Could not refresh balance.' : `Balance synced: ${fmtTokens(b)} tokens.`, b == null ? 'err' : 'ok');
      });
      document.getElementById('cfWatchAdBtn')?.addEventListener('click', startWebRewardedAd);
      document.getElementById('cfProfPromoBtn')?.addEventListener('click', redeemSitePromo);
      document.getElementById('cfSaveProfileBtn')?.addEventListener('click', saveProfileChanges);
      document.getElementById('cfUploadAvBtn')?.addEventListener('click', () => document.getElementById('cfProfAvatarFile')?.click());
      document.getElementById('cfProfAvatarFile')?.addEventListener('change', (e) => {
        const f = e.target && e.target.files && e.target.files[0];
        if (f) handleAvatarFilePick(f);
      });
      document.getElementById('cfProfAvatarInput')?.addEventListener('input', (e) => {
        const v = String(e.target?.value || '').trim();
        if (/^https:\/\//i.test(v)) {
          pendingAvatarDraft = v;
          renderProfileModalPreview();
        }
      });
      pm.addEventListener('click', (e) => { if (e.target === pm) closeProfileModal(); });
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
    getTokens: () => tokenBalance,
    loginWith,
    signOut: clearAuth,
    openAuthModal,
    openProfileModal,
    closeProfileModal,
    refreshTokens: fetchTokens,
    toggleChat,
    loadMessages,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
