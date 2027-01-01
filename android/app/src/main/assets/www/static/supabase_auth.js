/* Clipify AI — Shared Cross-Platform Cloudflare Worker Auth (Google + Discord OAuth + JWT)
 * Zero Supabase dependency. Talks directly to https://db.projectclipzy.workers.dev
 * - Strict monochrome B&W aesthetic with sharp responsive ASCII art logo.
 * - Android startup gate when signed out (with "Continue without account" guest mode).
 * - Windows opens straight into workspace (no startup gate).
 * - Generation gate blocks create/generate/export actions when signed out on both platforms.
 * - Persists JWT in localStorage ('clipify_cf_jwt_v1') and hydrates user via GET /api/me.
 * - Bridges authenticated user into 'clipify_supabase_session_v1' key for backward compat
 *   across existing UI modules without any Supabase network calls.
 */
(function () {
  'use strict';
  if (window.__clipifyCfAuthInit) return;
  window.__clipifyCfAuthInit = true;

  const injected = (window.__CLIPIFY_AUTH_CONFIG__ && typeof window.__CLIPIFY_AUTH_CONFIG__ === 'object')
    ? window.__CLIPIFY_AUTH_CONFIG__
    : {};
  const API_BASE = String(injected.apiBase || 'https://db.projectclipzy.workers.dev').replace(/\/+$/, '');
  const JWT_KEY = 'clipify_cf_jwt_v1';
  const USER_KEY = 'clipify_cf_user_v1';
  const BRIDGE_SESSION_KEY = 'clipify_supabase_session_v1';
  const GUEST_DISMISSED_KEY = 'clipify_android_guest_dismissed_v1';

  const isAndroidApp = !!(window.AndroidBridge || (/ClipifyAndroid|wv\)/i.test(navigator.userAgent || '') && window.location.protocol === 'file:'));
  const isLocalDesktop = !isAndroidApp && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(window.location.origin || '');

  const ASCII_LOGO = [
    '  ___ _    ___ ___ ___ _____   __    _   ___ ',
    ' / __| |  |_ _| _ \\_ _| __\\ \\ / /   /_\\ |_ _|',
    '| (__| |__ | ||  _/| || _| \\ V /   / _ \\ | | ',
    ' \\___|____|___|_| |___|_|   |_|   /_/ \\_\\___|',
  ].join('\n');

  const GOOGLE_ICON_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="flex-shrink:0;"><path fill="currentColor" d="M21.35 11.1h-9.18v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"/></svg>`;
  const DISCORD_ICON_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style="flex-shrink:0;"><path fill="currentColor" d="M20.32 4.37A19.8 19.8 0 0 0 15.43 2.86a.07.07 0 0 0-.08.04c-.21.37-.44.86-.61 1.25a18.27 18.27 0 0 0-5.49 0 12.64 12.64 0 0 0-.62-1.25.08.08 0 0 0-.08-.04A19.74 19.74 0 0 0 3.68 4.37a.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .09-.03c.46-.63.87-1.3 1.22-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13c.13-.09.25-.19.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.77 1.36 1.22 1.99a.08.08 0 0 0 .09.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.98 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z"/></svg>`;

  let authState = null; // { access_token, user: { id, username, avatar }, profile: { id, nickname, avatar_url } }
  let pendingAfterAuth = null;
  let desktopPollTimer = null;
  let startupShown = false;
  const listeners = new Set();

  function safeAvatar(u) {
    const raw = String(u || '').trim();
    if (/^(https:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(raw)) return raw;
    return '';
  }

  function readAcctCache(userKey) {
    const k = String(userKey || '').trim().toLowerCase();
    if (!k) return null;
    try {
      const m = JSON.parse(localStorage.getItem('clipify_acct_cache_v1') || '{}');
      return (m && typeof m === 'object' && m[k]) ? m[k] : null;
    } catch (_) {
      return null;
    }
  }

  function readBridge() {
    try { return JSON.parse(localStorage.getItem(BRIDGE_SESSION_KEY) || 'null'); } catch (_) { return null; }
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

  function writeBridge(state) {
    if (state && state.user) {
      const prev = readBridge() || {};
      const nextUid = String(state.user.id || prev.user_id || '');
      const cached = nextUid ? readAcctCache(nextUid) : null;
      const uname = String(state.user.username || (cached && cached.username) || prev.username || 'creator').trim();
      const email = String(state.user.email || (prev.user_id === nextUid ? (prev.email || '') : '')).trim().toLowerCase();
      const av = safeAvatar(state.user.avatar) || safeAvatar(prev.avatar_url || prev.pfp_url) || safeAvatar(cached && cached.avatar);
      const isEa = Boolean(
        state.user.is_early_access === true
        || (Array.isArray(state.user.badges) && state.user.badges.some((b) => String(b || '').trim().toLowerCase() === 'early access'))
      );
      const badges = normalizeBadges(state.user.badges, isEa);
      const sameUser = !!(prev.user_id && nextUid && prev.user_id === nextUid);
      const keptTokens = sameUser && prev.tokens !== undefined
        ? Number(prev.tokens)
        : (cached && cached.tokens !== undefined ? Number(cached.tokens) : 0);
      const bridged = {
        username: uname,
        nickname: uname,
        user_id: nextUid,
        email,
        pfp_url: av,
        avatar_url: av,
        is_early_access: isEa,
        badges,
        auth_provider: 'cloudflare',
        tokens: Number.isFinite(keptTokens) ? keptTokens : 0,
        ads_watched: Number(sameUser ? (prev.ads_watched || 0) : 0),
      };
      try { localStorage.setItem(BRIDGE_SESSION_KEY, JSON.stringify(bridged)); } catch (_) {}
      window.dispatchEvent(new CustomEvent('clipify:sessionChanged', { detail: { session: bridged } }));
    } else {
      try { localStorage.removeItem(BRIDGE_SESSION_KEY); } catch (_) {}
      window.dispatchEvent(new CustomEvent('clipify:sessionChanged', { detail: { session: null } }));
    }
  }

  function persistAuth(next, eventName) {
    authState = next;
    try {
      if (next && next.access_token) {
        localStorage.setItem(JWT_KEY, next.access_token);
        if (next.user) localStorage.setItem(USER_KEY, JSON.stringify(next.user));
      } else {
        localStorage.removeItem(JWT_KEY);
        localStorage.removeItem(USER_KEY);
      }
    } catch (_) {}
    writeBridge(next);
    listeners.forEach((cb) => {
      try { cb(eventName || (next ? 'SIGNED_IN' : 'SIGNED_OUT'), next); } catch (_) {}
    });
    window.dispatchEvent(new CustomEvent('clipify:authChanged', { detail: { event: eventName || (next ? 'SIGNED_IN' : 'SIGNED_OUT'), session: next } }));
    updateAuthIndicators();
  }

  function sanitizeJwt(raw) {
    return String(raw || '')
      .trim()
      .replace(/^["']+|["']+$/g, '')
      .replace(/^Bearer\s+/i, '')
      .replace(/[^\x21-\x7E]/g, '')
      .trim();
  }

  function readStoredAuth() {
    try {
      const jwt = sanitizeJwt(localStorage.getItem(JWT_KEY) || '');
      if (!jwt) return null;
      const rawUser = localStorage.getItem(USER_KEY);
      const prev = readBridge() || {};
      const user = rawUser ? JSON.parse(rawUser) : (prev.user_id || prev.username ? {
        id: prev.user_id || '',
        username: prev.username || 'creator',
        email: prev.email || '',
        avatar: prev.avatar_url || prev.pfp_url || '',
        badges: Array.isArray(prev.badges) ? prev.badges : [],
        is_early_access: Boolean(prev.is_early_access),
      } : null);
      return {
        access_token: jwt,
        user: user || { id: '', username: 'creator', avatar: '' },
        profile: user ? { id: user.id, nickname: user.username, avatar_url: user.avatar } : null,
      };
    } catch (_) {
      return null;
    }
  }

  function isSignedIn() {
    return !!(authState && authState.access_token && authState.user && authState.user.username);
  }

  function setModalMessage(text, isErr) {
    const el = document.getElementById('caAuthMsg');
    if (!el) return;
    el.textContent = text || '';
    el.style.color = isErr ? '#ffffff' : '#999999';
    el.style.opacity = text ? '1' : '0';
  }

  function setOAuthBtnsBusy(busy, provider) {
    const gBtn = document.getElementById('caGoogleBtn');
    const dBtn = document.getElementById('caDiscordBtn');
    if (gBtn) {
      gBtn.disabled = !!busy;
      const lbl = gBtn.querySelector('.ca-google-label');
      if (lbl) lbl.textContent = (busy && provider === 'google') ? 'Waiting for Google sign-in…' : 'Continue with Google';
    }
    if (dBtn) {
      dBtn.disabled = !!busy;
      const lbl = dBtn.querySelector('.ca-discord-label');
      if (lbl) lbl.textContent = (busy && provider === 'discord') ? 'Waiting for Discord sign-in…' : 'Continue with Discord';
    }
  }

  function stopDesktopPolling() {
    if (desktopPollTimer) {
      clearInterval(desktopPollTimer);
      desktopPollTimer = null;
    }
  }

  async function fetchMeWithRetry(cleanJwt, retries) {
    const meUrl = `${API_BASE}/api/me`;
    const maxAttempts = Math.max(1, (retries == null ? 2 : retries) + 1);
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const r = await fetch(meUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${cleanJwt}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        });
        if (r.ok) {
          return { ok: true, response: r };
        }
        const rawBody = await r.text().catch(() => '');
        const snippet = rawBody.replace(/\s+/g, ' ').trim().slice(0, 180);
        console.error('[ClipifyAuth] /api/me failed', {
          url: meUrl,
          method: 'GET',
          status: r.status,
          attempt,
          body: snippet,
        });
        if (r.status === 401 || r.status === 403) {
          return { ok: false, status: r.status, snippet, unauthorized: true };
        }
        lastErr = { ok: false, status: r.status, snippet, unauthorized: false };
        if ((r.status === 502 || r.status === 503 || r.status === 504) && attempt < maxAttempts) {
          await new Promise((res) => setTimeout(res, attempt * 600));
          continue;
        }
        return lastErr;
      } catch (netErr) {
        console.error('[ClipifyAuth] /api/me network error', {
          url: meUrl,
          attempt,
          error: (netErr && netErr.message) || String(netErr),
        });
        lastErr = { ok: false, status: 0, snippet: (netErr && netErr.message) || 'Network error', unauthorized: false };
        if (attempt < maxAttempts) {
          await new Promise((res) => setTimeout(res, attempt * 600));
          continue;
        }
      }
    }
    return lastErr || { ok: false, status: 0, snippet: 'Network error', unauthorized: false };
  }

  async function hydrateFromToken(jwt) {
    const clean = sanitizeJwt(jwt);
    if (!clean || clean.length < 12) throw new Error('Invalid sign-in token.');
    const res = await fetchMeWithRetry(clean, 2);
    if (!res.ok) {
      if (res.unauthorized) {
        persistAuth(null, 'SIGNED_OUT');
        throw new Error('Sign-in token is invalid or expired.');
      }
      // On 503 quota_limited or network glitch, NEVER wipe cached user/avatar/tokens!
      if (res.status === 503 || res.status === 0) {
        const refEl = document.getElementById('catRefreshMsg');
        if (refEl) {
          refEl.style.color = '#fcd34d';
          refEl.textContent = 'Sync paused — retrying after reset';
        }
        try {
          const cachedRaw = localStorage.getItem('clipify_supabase_session_v1');
          const cachedSess = cachedRaw ? JSON.parse(cachedRaw) : null;
          if (cachedSess && (cachedSess.username || cachedSess.email)) {
            return cachedSess;
          }
        } catch (_) {}
      }
      const codeLabel = res.status ? `HTTP ${res.status}` : 'network error';
      const detail = res.snippet ? ` — ${res.snippet}` : '';
      throw new Error(`Could not verify account (${codeLabel})${detail}.`);
    }
    const d = await res.response.json().catch(() => null);
    if (!d || typeof d !== 'object') {
      throw new Error('Could not verify account (invalid JSON response).');
    }
    const isEa = Boolean(
      d.is_early_access === true
      || (Array.isArray(d.badges) && d.badges.some((b) => String(b || '').trim().toLowerCase() === 'early access'))
    );
    const badges = normalizeBadges(d.badges, isEa);
    const user = {
      id: String(d.id || ''),
      username: String(d.username || 'creator'),
      email: String(d.email || '').trim().toLowerCase(),
      avatar: safeAvatar(d.avatar),
      is_early_access: isEa,
      badges,
    };
    const next = {
      access_token: clean,
      user,
      profile: { id: user.id, nickname: user.username, email: user.email, avatar_url: user.avatar, is_early_access: isEa, badges },
    };
    persistAuth(next, 'SIGNED_IN');
    try { sessionStorage.setItem(GUEST_DISMISSED_KEY, '1'); } catch (_) {}
    closeAuthModal();
    if (typeof pendingAfterAuth === 'function') {
      const cb = pendingAfterAuth;
      pendingAfterAuth = null;
      cb(next);
    }
    return next;
  }

  async function signInWithOAuthProvider(provider) {
    const cleanProvider = provider === 'discord' ? 'discord' : 'google';
    const label = cleanProvider === 'discord' ? 'Discord' : 'Google';
    setModalMessage('', false);
    setOAuthBtnsBusy(true, cleanProvider);
    stopDesktopPolling();

    const authUrl = `${API_BASE}/auth/${cleanProvider}`;

    if (isAndroidApp && window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
      window.AndroidBridge.openExternalUrl(authUrl);
      setModalMessage(`Finish ${label} sign-in in your browser, then tap "Open in Android App" (or paste your token below).`, false);
      showPasteTokenBox(true);
      setTimeout(() => setOAuthBtnsBusy(false), 3500);
      return;
    }

    if (isLocalDesktop) {
      try {
        const r = await fetch('/api/auth/start-desktop-callback', { method: 'POST' });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d && d.state_id) startDesktopCallbackPoll(d.state_id);
      } catch (_) {}
      window.open(authUrl, '_blank', 'noopener,noreferrer');
      setModalMessage(`Complete ${label} sign-in in your browser, then copy & paste your token below.`, false);
      showPasteTokenBox(true);
      setTimeout(() => setOAuthBtnsBusy(false), 2000);
      return;
    }

    window.location.href = authUrl;
  }

  function signInWithGoogle() { return signInWithOAuthProvider('google'); }
  function signInWithDiscord() { return signInWithOAuthProvider('discord'); }

  function startDesktopCallbackPoll(stateId) {
    stopDesktopPolling();
    const started = Date.now();
    desktopPollTimer = setInterval(async () => {
      if (Date.now() - started > 5 * 60 * 1000) {
        stopDesktopPolling();
        setOAuthBtnsBusy(false);
        return;
      }
      try {
        const r = await fetch(`/api/auth/callback-status?state=${encodeURIComponent(stateId || '')}`, { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json().catch(() => null);
        if (!d || d.status === 'pending') return;
        stopDesktopPolling();
        if (d.status === 'error') {
          setOAuthBtnsBusy(false);
          setModalMessage(d.error || 'Sign-in was cancelled or failed.', true);
          return;
        }
        if (d.token) {
          await hydrateFromToken(d.token);
        }
        setOAuthBtnsBusy(false);
      } catch (_) {}
    }, 1000);
  }

  async function handleOAuthCallback(tokenOrCode, errorMsg) {
    if (errorMsg) {
      openAuthModal({ startup: false });
      setOAuthBtnsBusy(false);
      setModalMessage(String(errorMsg), true);
      return false;
    }
    if (!tokenOrCode) return false;
    try {
      setModalMessage('Signing you in…', false);
      setOAuthBtnsBusy(true);
      await hydrateFromToken(tokenOrCode);
      setOAuthBtnsBusy(false);
      return true;
    } catch (err) {
      openAuthModal({ startup: false });
      setOAuthBtnsBusy(false);
      setModalMessage((err && err.message) || 'Could not complete sign-in.', true);
      return false;
    }
  }

  async function handleBrowserRedirectOnLoad() {
    try {
      const url = new URL(window.location.href);
      const t = url.searchParams.get('token');
      const err = url.searchParams.get('error_description') || url.searchParams.get('error');
      if (t || err) {
        url.searchParams.delete('token');
        url.searchParams.delete('error');
        url.searchParams.delete('error_description');
        const nextUrl = url.pathname + (url.search ? url.search : '') + url.hash;
        window.history.replaceState({}, document.title, nextUrl || '/');
      }
      if (err) {
        setTimeout(() => handleOAuthCallback('', err), 120);
        return;
      }
      if (t && t.trim().length > 10) {
        await hydrateFromToken(t.trim());
      }
    } catch (_) {}
  }

  async function signOut() {
    stopDesktopPolling();
    persistAuth(null, 'SIGNED_OUT');
  }

  async function getSession() {
    if (!authState) authState = readStoredAuth();
    if (!authState || !authState.access_token) return null;
    const res = await fetchMeWithRetry(authState.access_token, 1);
    if (!res.ok) {
      // Only wipe the saved token on explicit 401/403 — never on transient 503/network glitches
      if (res.unauthorized) {
        persistAuth(null, 'SIGNED_OUT');
        return null;
      }
      return authState;
    }
    try {
      const d = await res.response.json();
      const hasServerEa = Object.prototype.hasOwnProperty.call(d, 'is_early_access') || Array.isArray(d.badges);
      const isEa = hasServerEa
        ? Boolean(d.is_early_access === true || (Array.isArray(d.badges) && d.badges.some((b) => String(b || '').trim().toLowerCase() === 'early access')))
        : Boolean(authState.user.is_early_access === true);
      const badges = normalizeBadges(Array.isArray(d.badges) ? d.badges : authState.user.badges, isEa);
      const user = {
        id: String(d.id || authState.user.id || ''),
        username: String(d.username || authState.user.username || 'creator'),
        email: String(d.email || authState.user.email || '').trim().toLowerCase(),
        avatar: safeAvatar(d.avatar || authState.user.avatar),
        is_early_access: isEa,
        badges,
      };
      persistAuth({
        access_token: authState.access_token,
        user,
        profile: { id: user.id, nickname: user.username, email: user.email, avatar_url: user.avatar, is_early_access: isEa, badges },
      }, 'TOKEN_REFRESHED');
    } catch (_) {}
    return authState;
  }

  function onAuthStateChange(cb) {
    if (typeof cb !== 'function') return () => {};
    listeners.add(cb);
    try { cb(authState ? 'INITIAL_SESSION' : 'SIGNED_OUT', authState); } catch (_) {}
    return () => listeners.delete(cb);
  }

  function showPasteTokenBox(show) {
    const box = document.getElementById('caPasteTokenBox');
    if (box) box.style.display = show ? 'flex' : 'none';
  }

  function ensureAuthStyles() {
    if (document.getElementById('clipifyAuthStyles')) return;
    const st = document.createElement('style');
    st.id = 'clipifyAuthStyles';
    st.textContent = `
      .ca-overlay { position: fixed; inset: 0; z-index: 2147483646; display: none; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; background: rgba(0,0,0,0.92); backdrop-filter: blur(10px); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #fff; }
      .ca-overlay.open { display: flex; }
      .ca-overlay.ca-fullscreen { background: #000; backdrop-filter: none; padding: 24px 16px; }
      .ca-card { position: relative; width: 100%; max-width: 440px; background: #0a0a0a; border: 1px solid #262626; border-radius: 16px; padding: 28px 22px 24px; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 15px; box-shadow: 0 24px 80px rgba(0,0,0,0.95); }
      .ca-overlay.ca-fullscreen .ca-card { background: #000; border-color: #1f1f1f; box-shadow: none; max-width: 400px; padding: 24px 14px; }
      .ca-close { position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; border-radius: 8px; border: 1px solid #262626; background: #111; color: #d4d4d4; cursor: pointer; font-size: 0.9rem; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }
      .ca-close:hover { border-color: #525252; color: #fff; }
      .ca-ascii-wrap { width: 100%; overflow: hidden; padding: 14px 8px 10px; background: #050505; border: 1px solid #1e1e1e; border-radius: 10px; box-sizing: border-box; }
      .ca-ascii { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: clamp(5.8px, 2.0vw, 9.6px); font-weight: 700; line-height: 1.15; color: #fff; white-space: pre; text-align: center; user-select: none; }
      .ca-title { margin: 0; font-size: 1.15rem; font-weight: 800; letter-spacing: -0.02em; color: #fff; }
      .ca-sub { margin: 0; font-size: 0.84rem; line-height: 1.45; color: #999; max-width: 330px; }
      .ca-oauth-stack { width: 100%; display: flex; flex-direction: column; gap: 10px; }
      .ca-google-btn { width: 100%; height: 46px; border-radius: 10px; border: 1px solid #fff; background: #fff; color: #000; font-size: 0.9rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 10px; }
      .ca-google-btn:hover:not(:disabled) { opacity: 0.9; }
      .ca-google-btn:disabled { opacity: 0.55; cursor: wait; }
      .ca-discord-btn { width: 100%; height: 46px; border-radius: 10px; border: 1px solid #3a3a3a; background: #111; color: #fff; font-size: 0.9rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 10px; }
      .ca-discord-btn:hover:not(:disabled) { border-color: #fff; background: #191919; }
      .ca-discord-btn:disabled { opacity: 0.55; cursor: wait; }
      .ca-guest-btn { width: 100%; height: 42px; border-radius: 10px; border: 1px solid #2b2b2b; background: transparent; color: #d4d4d4; font-size: 0.84rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
      .ca-guest-btn:hover { border-color: #525252; color: #fff; }
      .ca-msg { font-size: 0.78rem; line-height: 1.4; min-height: 16px; color: #999; }
      .ca-paste-box { width: 100%; display: none; gap: 6px; margin-top: 2px; }
      .ca-paste-box input { flex: 1; height: 36px; border-radius: 8px; border: 1px solid #2e2e2e; background: #050505; color: #fff; padding: 0 10px; font-size: 0.78rem; box-sizing: border-box; }
      .ca-paste-box button { height: 36px; padding: 0 12px; border-radius: 8px; border: 1px solid #fff; background: #fff; color: #000; font-size: 0.78rem; font-weight: 700; cursor: pointer; }
    `;
    document.head.appendChild(st);
  }

  function ensureAuthOverlay() {
    ensureAuthStyles();
    let el = document.getElementById('clipifySupabaseAuthOverlay');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'clipifySupabaseAuthOverlay';
    el.className = 'ca-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Sign in to Clipify AI');
    el.innerHTML = `
      <div class="ca-card">
        <button type="button" class="ca-close" id="caCloseBtn" aria-label="Close">✕</button>
        <div class="ca-ascii-wrap"><pre class="ca-ascii" aria-label="CLIPIFY AI">${ASCII_LOGO}</pre></div>
        <div style="display:flex;flex-direction:column;gap:6px;align-items:center;">
          <h2 class="ca-title" id="caTitle">Sign in to Clipify AI</h2>
          <p class="ca-sub" id="caSubtitle">Completely free. Sign in with Google or Discord to generate clips and join Global Chat.</p>
        </div>
        <div class="ca-oauth-stack">
          <button type="button" class="ca-google-btn" id="caGoogleBtn">${GOOGLE_ICON_SVG}<span class="ca-google-label">Continue with Google</span></button>
          <button type="button" class="ca-discord-btn" id="caDiscordBtn">${DISCORD_ICON_SVG}<span class="ca-discord-label">Continue with Discord</span></button>
        </div>
        <div class="ca-paste-box" id="caPasteTokenBox">
          <input type="text" id="caPasteTokenInput" placeholder="Paste sign-in token from browser…">
          <button type="button" id="caPasteTokenBtn">Sign In</button>
        </div>
        <button type="button" class="ca-guest-btn" id="caGuestBtn" style="display:none;">Continue without account</button>
        <div class="ca-msg" id="caAuthMsg"></div>
      </div>
    `;
    document.body.appendChild(el);

    document.getElementById('caGoogleBtn').addEventListener('click', signInWithGoogle);
    document.getElementById('caDiscordBtn').addEventListener('click', signInWithDiscord);
    document.getElementById('caCloseBtn').addEventListener('click', closeAuthModal);
    document.getElementById('caGuestBtn').addEventListener('click', () => {
      try { sessionStorage.setItem(GUEST_DISMISSED_KEY, '1'); } catch (_) {}
      pendingAfterAuth = null;
      closeAuthModal();
    });
    document.getElementById('caPasteTokenBtn').addEventListener('click', async () => {
      const inp = document.getElementById('caPasteTokenInput');
      const val = (inp && inp.value || '').trim();
      if (!val) { setModalMessage('Paste the token copied from ai.projectclipzy.workers.dev.', true); return; }
      try {
        setModalMessage('Verifying token…', false);
        await hydrateFromToken(val);
        if (inp) inp.value = '';
      } catch (err) {
        setModalMessage((err && err.message) || 'Invalid token.', true);
      }
    });
    el.addEventListener('click', (e) => {
      if (e.target === el && !el.classList.contains('ca-fullscreen')) closeAuthModal();
    });
    return el;
  }

  function openAuthModal(opts) {
    const o = opts || {};
    const el = ensureAuthOverlay();
    const isStartup = !!o.startup;
    el.classList.toggle('ca-fullscreen', isStartup);
    const closeBtn = document.getElementById('caCloseBtn');
    const guestBtn = document.getElementById('caGuestBtn');
    const subtitle = document.getElementById('caSubtitle');
    if (closeBtn) closeBtn.style.display = isStartup ? 'none' : 'inline-flex';
    if (guestBtn) guestBtn.style.display = isStartup ? 'inline-flex' : 'none';
    if (subtitle) {
      subtitle.textContent = o.reason
        ? String(o.reason)
        : (isStartup
            ? 'Completely free — create viral clips and chat globally.'
            : 'Completely free. Sign in with Google or Discord to generate clips and join Global Chat.');
    }
    showPasteTokenBox(false);
    setModalMessage('', false);
    setOAuthBtnsBusy(false);
    el.classList.add('open');
  }

  function closeAuthModal() {
    stopDesktopPolling();
    const el = document.getElementById('clipifySupabaseAuthOverlay');
    if (el) el.classList.remove('open');
  }

  function requireAuth(onAllowed, reason) {
    if (isSignedIn()) {
      if (typeof onAllowed === 'function') onAllowed();
      return true;
    }
    pendingAfterAuth = typeof onAllowed === 'function' ? onAllowed : null;
    openAuthModal({ startup: false, reason: reason || 'Completely free — sign in with Google or Discord to create and generate with Clipify AI.' });
    return false;
  }

  function updateAuthIndicators() {
    const signed = isSignedIn();
    document.querySelectorAll('[data-clipify-auth-state]').forEach((node) => {
      node.setAttribute('data-clipify-auth-state', signed ? 'signed-in' : 'signed-out');
    });
  }

  function waitForEngineBootDone() {
    return new Promise((resolve) => {
      if (!isAndroidApp) return resolve();
      // Already finished (subsequent app launches or already dismissed)
      if (window.__clipifyEngine7BootDone === true) return resolve();
      // If first-boot setup is already saved as done and no overlay exists, don't stall
      let firstBootDone = false;
      try { firstBootDone = localStorage.getItem('clipify_e7_first_boot_done') === '1'; } catch (_) {}
      const splashEl = document.getElementById('clipifyEngine7Boot');
      if (firstBootDone && !splashEl) return resolve();

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('clipify:engine7BootDone', finish);
        resolve();
      };
      window.addEventListener('clipify:engine7BootDone', finish);
      // Safety ceiling so Sign-In can never hang forever if overlay was skipped
      setTimeout(finish, firstBootDone ? 350 : 4200);
    });
  }

  async function init() {
    authState = readStoredAuth();
    if (authState && authState.access_token) {
      writeBridge(authState);
      getSession().catch(() => {});
    }
    await handleBrowserRedirectOnLoad();
    if (isAndroidApp && !isSignedIn() && !startupShown) {
      let dismissed = false;
      try { dismissed = sessionStorage.getItem(GUEST_DISMISSED_KEY) === '1'; } catch (_) {}
      if (!dismissed) {
        // Never show Sign-In behind "Setting up Clipify Engine 7" — wait until it closes first
        await waitForEngineBootDone();
        if (!isSignedIn() && !startupShown) {
          let dismissedAfter = false;
          try { dismissedAfter = sessionStorage.getItem(GUEST_DISMISSED_KEY) === '1'; } catch (_) {}
          if (!dismissedAfter) {
            startupShown = true;
            openAuthModal({ startup: true });
          }
        }
      }
    }
    updateAuthIndicators();
  }

  window.ClipifyAuth = {
    apiBase: API_BASE,
    isAndroidApp,
    isSignedIn,
    getToken: () => (authState && authState.access_token) || '',
    getSession,
    getCurrentSync: () => authState,
    onAuthStateChange,
    signInWithGoogle,
    signInWithDiscord,
    signOut,
    hydrateFromToken,
    openAuthModal,
    closeAuthModal,
    requireAuth,
    handleOAuthCallback,
    asciiLogo: ASCII_LOGO,
    getDisplayName: () => (authState && authState.user && authState.user.username) || '',
    getAvatarUrl: () => (authState && authState.user && authState.user.avatar) || '',
    getEmail: () => '',
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
