/* Clipify AI — Account, Cloudflare D1 Tokens API & Google AdMob Rewarded Ads
 * Backend: https://db.projectclipzy.workers.dev (Authorization: Bearer <JWT>)
 *   GET  /api/tokens         -> { tokens: number }
 *   POST /api/tokens/reward  -> { amount: 0.1 } -> { ok: true, tokens: number }
 *   POST /api/tokens/spend   -> { amount: 1 } -> { ok: true, tokens: number } | 400 { error: "Insufficient tokens" }
 *
 * Flows:
 *   - Guest tries to generate -> prompts sign-in / create account (Google or Discord).
 *   - Signed-in user tries to generate -> opens Clip Gate modal: Spend 1 Token OR Watch 1 Ad (Free).
 *   - Account & Token section -> shows live Cloudflare D1 balance + "Watch Ad (+0.1 Token)".
 *   - Android uses native AdMob Rewarded Ads (AndroidBridge.showRewardedAd); reward/generation
 *     fires strictly inside OnUserEarnedRewardListener (window.onAdMobRewardResult).
 */
(function () {
  'use strict';
  if (window.__clipifyAccountTokensInit) return;
  window.__clipifyAccountTokensInit = true;

  const API_BASE = 'https://db.projectclipzy.workers.dev';
  const AD_REWARD_AMOUNT = 0.1;
  const SESSION_KEY = 'clipify_supabase_session_v1';
  const JWT_KEY = 'clipify_cf_jwt_v1';
  const PROMO_STORAGE_KEY = 'clipify_redeemed_promos_v1';
  const ACCT_CACHE_KEY = 'clipify_acct_cache_v1';
  const PENDING_REWARDS_KEY = 'clipify_pending_rewards_v1';
  const TOKEN_CACHE_TTL_MS = 60 * 1000;
  const MAX_QUEUED_REWARD_TOKENS = 1.0;
  let tokenFetchInFlight = null;
  let lastTokenFetchAt = 0;
  let lastTokenFetchUserId = '';
  let rewardFlushInFlight = null;
  const PROMO_CODES = {
    'CLIPIFYPR-101100': 3,
    'CLIPCODE-2027': 10,
  };
  const isApp = !!document.getElementById('navUpdateLink') || !!window.isAndroidApp || !!document.querySelector('link[href^="static/"]');
  const TOKEN_IMG = isApp ? 'static/token.jpg' : 'assets/token.jpg';

  let activeSession = null;
  let pendingGateCallback = null;
  let adBusy = false;
  let adResultCallback = null;
  let fallbackAdTimer = null;
  let fallbackUnlockTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function safeAvatar(raw) {
    const u = String(raw || '').trim();
    if (/^(https:\/\/|static\/|assets\/|data:image\/(png|jpeg|webp);base64,)/i.test(u)) return u;
    return TOKEN_IMG;
  }

  function fmtTokens(n) {
    const v = Number(n || 0);
    if (!Number.isFinite(v)) return '0';
    const rounded = Math.round(v * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '');
  }

  function getPromoUserKey() {
    loadSessionFromStorage();
    const uid = activeSession?.user_id || activeSession?.id || activeSession?.username || '';
    return String(uid).trim().toLowerCase() || '__guest__';
  }

  function getRedeemedPromos(userKey) {
    try {
      const map = JSON.parse(localStorage.getItem(PROMO_STORAGE_KEY) || '{}');
      const list = map && typeof map === 'object' ? map[userKey] : [];
      return Array.isArray(list) ? list.map((x) => String(x).toUpperCase()) : [];
    } catch (_) {
      return [];
    }
  }

  function markPromoRedeemed(userKey, code) {
    try {
      const map = JSON.parse(localStorage.getItem(PROMO_STORAGE_KEY) || '{}');
      const next = map && typeof map === 'object' ? map : {};
      const list = new Set(Array.isArray(next[userKey]) ? next[userKey] : []);
      list.add(String(code).toUpperCase());
      next[userKey] = Array.from(list);
      localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function getDeviceIdSafe() {
    try {
      if (typeof window.ClipifyGetDeviceId === 'function') return window.ClipifyGetDeviceId();
      const KEY = 'clipify_device_id_v1';
      let id = localStorage.getItem(KEY);
      if (id && id.length >= 8) return id;
      id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(KEY, id);
      return id;
    } catch (_) {
      return 'dev_unknown';
    }
  }

  function formatPromoRewardText(d) {
    if (d && d.reward_summary) return `Redeemed! ${String(d.reward_summary)}`;
    if (d && d.message) return String(d.message);
    const parts = [];
    const tok = Number((d && (d.reward_amount ?? d.tokens_added ?? d.token_amount ?? d.amount)) || 0);
    if (tok > 0) parts.push(`+${fmtTokens(tok)} token${tok === 1 ? '' : 's'}`);
    const role = String((d && (d.reward_role || d.badge_role || d.role_granted || d.role)) || '').trim();
    if (role) {
      const lbl = ({ vip: 'VIP', early_access: 'Early Access', bug_hunter: 'Bug Hunter', admin: 'Admin' }[role.toLowerCase()] || role);
      const days = Number(d && d.reward_days);
      const dur = days > 0 ? ` (${days}d)` : (d && d.vip_duration ? ` (${d.vip_duration})` : '');
      parts.push(`${lbl}${dur}`);
    }
    return parts.length ? `Redeemed! Granted ${parts.join(' + ')}.` : 'Promo code redeemed!';
  }

  async function redeemPromoCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return { ok: false, error: 'Please enter a promo code.' };
    if (!getJwt()) {
      return { ok: false, needsAuth: true, error: 'Sign in first to redeem a promo code.' };
    }
    const userKey = getPromoUserKey();
    const deviceId = getDeviceIdSafe();

    // 1. Primary path: authoritative Cloudflare Worker endpoint POST /api/promo/redeem
    let shouldTryLegacyFallback = false;
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
      const r = await fetch(`${API_BASE}/api/promo/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getJwt()}`,
        },
        body: JSON.stringify({ code, device_id: deviceId }),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);

      if (r.status === 404) {
        shouldTryLegacyFallback = true;
      } else {
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) {
          return { ok: false, status: 401, needsAuth: true, error: 'Please sign in again to redeem a promo code.' };
        }
        if (!r.ok || d.ok === false) {
          // NEVER fall back to legacy codes on 400 / 401 / 403 / 409 / 410!
          return {
            ok: false,
            status: r.status,
            alreadyRedeemed: r.status === 409 || /already/i.test(String(d.error || '')),
            error: d.error || (r.status === 409 ? 'Promo code already redeemed.' : (r.status === 410 ? 'Promo code has expired or reached max uses.' : (r.status === 403 ? 'Promo code is paused or not eligible.' : 'Invalid promo code.'))),
          };
        }
        if (d.tokens !== undefined) updateTokenBalanceLocal(d.tokens);
        else await fetchTokenBalance();
        // Immediately refresh roles/VIP badge & native app icon gating
        try {
          if (typeof window.ClipifySyncUserRoles === 'function') await window.ClipifySyncUserRoles(undefined, { force: true });
          if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.rerender) window.ClipifyGlobalChat.rerender();
        } catch (_) {}
        markPromoRedeemed(userKey, code);
        return {
          ok: true,
          code: d.code || code,
          reward_type: d.reward_type,
          amount: Number(d.reward_amount ?? d.tokens_added ?? d.token_amount ?? d.amount ?? 0),
          tokens: Number(d.tokens ?? (activeSession ? activeSession.tokens : 0)),
          roles: d.roles || [],
          badges: d.badges || [],
          reward_summary: d.reward_summary || '',
          reward: d,
          message: formatPromoRewardText(d),
        };
      }
    } catch (_) {
      shouldTryLegacyFallback = true;
    }

    if (!shouldTryLegacyFallback) {
      return { ok: false, error: 'Could not redeem promo code.' };
    }

    // 2. Fallback strictly on network error or 404 (never on 400/401/403/409/410)
    const bonus = PROMO_CODES[code];
    if (!bonus) {
      return { ok: false, invalid: true, error: 'Invalid promo code.' };
    }
    const already = getRedeemedPromos(userKey);
    if (already.includes(code)) {
      return { ok: false, alreadyRedeemed: true, error: 'Promo code already redeemed.' };
    }
    const res = await rewardTokens(bonus);
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not credit promo tokens.' };
    }
    markPromoRedeemed(userKey, code);
    return {
      ok: true,
      code,
      amount: bonus,
      tokens: res.tokens,
      message: `+${bonus} tokens added!`,
    };
  }

  function getJwt() {
    try {
      let raw = '';
      if (window.ClipifyAuth && typeof window.ClipifyAuth.getToken === 'function') {
        raw = String(window.ClipifyAuth.getToken() || '');
      }
      if (!raw) raw = String(localStorage.getItem(JWT_KEY) || '');
      return raw.trim().replace(/^["']+|["']+$/g, '').replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7E]/g, '').trim();
    } catch (_) {
      return '';
    }
  }

  function hasAndroidAdMob() {
    return !!(window.AndroidBridge && typeof window.AndroidBridge.showRewardedAd === 'function');
  }

  function loadSessionFromStorage() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      activeSession = raw ? JSON.parse(raw) : null;
      if (activeSession && activeSession.username === 'demo') {
        activeSession = null;
        localStorage.removeItem(SESSION_KEY);
      }
    } catch (_) {
      activeSession = null;
    }
  }

  function getCurrentUserCacheKey() {
    if (!activeSession) loadSessionFromStorage();
    const uid = activeSession && (activeSession.user_id || activeSession.id || activeSession.email || activeSession.username);
    return String(uid || '').trim().toLowerCase();
  }

  function readUserAcctCache(userKey) {
    const k = String(userKey || getCurrentUserCacheKey() || '').trim().toLowerCase();
    if (!k) return null;
    try {
      const map = JSON.parse(localStorage.getItem(ACCT_CACHE_KEY) || '{}');
      return (map && typeof map === 'object' && map[k]) ? map[k] : null;
    } catch (_) {
      return null;
    }
  }

  function writeUserAcctCache(patch) {
    const k = getCurrentUserCacheKey();
    if (!k) return;
    try {
      const map = JSON.parse(localStorage.getItem(ACCT_CACHE_KEY) || '{}');
      const next = (map && typeof map === 'object') ? map : {};
      const prev = (next[k] && typeof next[k] === 'object') ? next[k] : {};
      const merged = Object.assign({}, prev, patch || {}, { updated_at: Date.now() });
      if (merged.tokens === undefined || !Number.isFinite(Number(merged.tokens))) {
        if (prev.tokens !== undefined) merged.tokens = prev.tokens;
      }
      if (!merged.avatar && prev.avatar) merged.avatar = prev.avatar;
      if (!merged.username && prev.username) merged.username = prev.username;
      next[k] = merged;
      localStorage.setItem(ACCT_CACHE_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function readPendingRewards(userKey) {
    const k = String(userKey || getCurrentUserCacheKey() || '').trim().toLowerCase();
    if (!k) return [];
    try {
      const map = JSON.parse(localStorage.getItem(PENDING_REWARDS_KEY) || '{}');
      const arr = map && typeof map === 'object' ? map[k] : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writePendingRewards(userKey, list) {
    const k = String(userKey || getCurrentUserCacheKey() || '').trim().toLowerCase();
    if (!k) return;
    try {
      const map = JSON.parse(localStorage.getItem(PENDING_REWARDS_KEY) || '{}');
      const next = (map && typeof map === 'object') ? map : {};
      if (!list || !list.length) delete next[k];
      else next[k] = list;
      localStorage.setItem(PENDING_REWARDS_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function queuePendingAdReward(amount) {
    const k = getCurrentUserCacheKey();
    if (!k) return { queued: false, totalQueued: 0 };
    const cleanAmt = Math.round((Number(amount) || AD_REWARD_AMOUNT) * 100) / 100;
    const list = readPendingRewards(k);
    const currentTotal = Math.round(list.reduce((s, it) => s + (Number(it.amount) || 0), 0) * 100) / 100;
    if (currentTotal + cleanAmt > MAX_QUEUED_REWARD_TOKENS + 1e-6) {
      return { queued: false, capped: true, totalQueued: currentTotal };
    }
    list.push({ id: `rw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, amount: cleanAmt, ts: Date.now() });
    writePendingRewards(k, list);
    return { queued: true, totalQueued: Math.round((currentTotal + cleanAmt) * 100) / 100 };
  }

  async function flushPendingAdRewards() {
    const jwt = getJwt();
    const k = getCurrentUserCacheKey();
    if (!jwt || !k || rewardFlushInFlight) return { ok: true, flushed: 0 };
    const list = readPendingRewards(k);
    if (!list.length) return { ok: true, flushed: 0 };

    rewardFlushInFlight = (async () => {
      const remaining = [];
      let flushed = 0;
      let latestTokens = null;
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        try {
          const r = await fetch(`${API_BASE}/api/tokens/reward`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${jwt}`,
            },
            body: JSON.stringify({ amount: Math.round((Number(entry.amount) || AD_REWARD_AMOUNT) * 100) / 100 }),
          });
          if (r.ok) {
            const d = await r.json().catch(() => ({}));
            if (d.ok !== false) {
              flushed += 1;
              if (d.tokens !== undefined) latestTokens = Number(d.tokens);
              continue;
            }
          }
          // Keep entry queued on 503/quota_limited/5xx or failure; stop flushing rest for now
          if (r.status === 503 || r.status === 429 || r.status >= 500) {
            remaining.push(...list.slice(i));
            break;
          }
          // Drop malformed 400-class entries permanently so queue doesn't jam
        } catch (_) {
          remaining.push(...list.slice(i));
          break;
        }
      }
      writePendingRewards(k, remaining);
      if (latestTokens !== null) {
        updateTokenBalanceLocal(latestTokens);
        lastTokenFetchAt = Date.now();
        lastTokenFetchUserId = k;
      }
      return { ok: remaining.length === 0, flushed, remaining: remaining.length, tokens: latestTokens };
    })();

    try {
      return await rewardFlushInFlight;
    } finally {
      rewardFlushInFlight = null;
    }
  }

  function showSyncPausedNote(msg) {
    const text = msg || 'Sync paused — retrying after reset';
    const refEl = document.getElementById('catRefreshMsg');
    if (refEl) {
      refEl.style.color = '#fcd34d';
      refEl.textContent = text;
    }
    const cgSub = document.getElementById('cgTokenSub');
    if (cgSub && activeSession) {
      const name = activeSession.nickname || activeSession.username || 'Account';
      cgSub.textContent = `${name} · Balance: ${fmtTokens(activeSession.tokens)} token${Number(activeSession.tokens) === 1 ? '' : 's'} (cached)`;
    }
  }

  function saveSession(sess) {
    if (sess && typeof sess === 'object') {
      const k = String(sess.user_id || sess.id || sess.email || sess.username || '').trim().toLowerCase();
      const cached = k ? readUserAcctCache(k) : null;
      if (cached) {
        if (sess.tokens === undefined || sess.tokens === null || Number.isNaN(Number(sess.tokens))) {
          if (cached.tokens !== undefined) sess.tokens = Number(cached.tokens);
        }
        if (!sess.avatar_url && !sess.pfp_url && cached.avatar) {
          sess.avatar_url = cached.avatar;
          sess.pfp_url = cached.avatar;
        }
        if (!sess.username && cached.username) sess.username = cached.username;
      }
    }
    activeSession = sess;
    try {
      if (sess) localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    if (sess) {
      writeUserAcctCache({
        tokens: sess.tokens !== undefined ? Number(sess.tokens) : undefined,
        username: sess.nickname || sess.username || '',
        avatar: sess.avatar_url || sess.pfp_url || '',
      });
    }
    updateBadges();
    window.dispatchEvent(new CustomEvent('clipify:sessionChanged', { detail: { session: sess } }));
  }

  function updateTokenBalanceLocal(newBalance) {
    const val = Math.max(0, Number(newBalance || 0));
    if (!activeSession) loadSessionFromStorage();
    if (activeSession) {
      activeSession.tokens = val;
      saveSession(activeSession);
    }
    const balEl = document.getElementById('catTokenBalance');
    if (balEl) balEl.textContent = fmtTokens(val);
    const cgSub = document.getElementById('cgTokenSub');
    if (cgSub && activeSession) {
      const name = activeSession.nickname || activeSession.username || 'Account';
      cgSub.textContent = `${name} · Balance: ${fmtTokens(val)} token${val === 1 ? '' : 's'}`;
    }
    updateBadges();
  }

  function updateBadges() {
    const label = activeSession ? `${fmtTokens(activeSession.tokens)} Tokens` : 'Tokens';
    document.querySelectorAll('[data-clipify-token-label]').forEach((el) => {
      el.textContent = label;
    });
    document.querySelectorAll('[data-clipify-signin-btn]').forEach((btn) => {
      btn.style.display = activeSession ? 'none' : 'inline-flex';
    });
    document.querySelectorAll('[data-clipify-signout-btn]').forEach((btn) => {
      btn.style.display = activeSession ? 'inline-flex' : 'none';
    });
    const navBtn = document.getElementById('navLoginBtn');
    if (navBtn) {
      if (activeSession) {
        const displayName = esc(String(activeSession.nickname || activeSession.username || 'user').slice(0, 14));
        const avSrc = esc(safeAvatar(activeSession.avatar_url || activeSession.pfp_url));
        navBtn.innerHTML = `<img src="${avSrc}" alt="" style="width:18px;height:18px;border-radius:50%;object-fit:cover;"> <span>${displayName} · ${fmtTokens(activeSession.tokens)}</span>`;
      } else {
        navBtn.textContent = 'Sign In';
      }
    }
  }

  // ---- Cloudflare D1 Token API (60s TTL cache + in-flight dedupe + 503 quota resilience) ----
  async function fetchTokenBalance(opts) {
    const force = Boolean(opts && opts.force === true);
    const jwt = getJwt();
    if (!jwt) return { ok: false, status: 401, error: 'Sign in required.' };
    const uKey = getCurrentUserCacheKey();
    const now = Date.now();
    if (!force && uKey && lastTokenFetchUserId === uKey && lastTokenFetchAt > 0 && (now - lastTokenFetchAt) < TOKEN_CACHE_TTL_MS) {
      const cached = readUserAcctCache(uKey);
      const cachedTok = cached && cached.tokens !== undefined ? Number(cached.tokens) : Number(activeSession?.tokens ?? 0);
      return { ok: true, cached: true, tokens: cachedTok };
    }
    if (tokenFetchInFlight) return tokenFetchInFlight;

    tokenFetchInFlight = (async () => {
      try {
        const r = await fetch(`${API_BASE}/api/tokens`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${jwt}` },
          cache: 'no-store',
        });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401 || r.status === 403) {
          return { ok: false, status: r.status, error: 'Session expired. Please sign in again.' };
        }
        if (r.status === 503 || d.error === 'quota_limited') {
          const cached = readUserAcctCache(uKey);
          const keepTok = cached && cached.tokens !== undefined ? Number(cached.tokens) : Number(activeSession?.tokens ?? 0);
          showSyncPausedNote('Sync paused — retrying after reset');
          return { ok: false, status: 503, quotaLimited: true, cachedTokens: keepTok, error: 'Sync paused — retrying after reset' };
        }
        if (!r.ok) {
          const cached = readUserAcctCache(uKey);
          const keepTok = cached && cached.tokens !== undefined ? Number(cached.tokens) : Number(activeSession?.tokens ?? 0);
          showSyncPausedNote('Sync paused — retrying after reset');
          return { ok: false, status: r.status, cachedTokens: keepTok, error: d.error || 'Sync paused — retrying after reset' };
        }
        const tokens = Number(d.tokens ?? 0);
        lastTokenFetchAt = Date.now();
        lastTokenFetchUserId = uKey;
        updateTokenBalanceLocal(tokens);
        // Auto-flush any ad rewards queued during an earlier D1 quota cap
        let finalTokens = tokens;
        if (readPendingRewards(uKey).length > 0) {
          const flushed = await flushPendingAdRewards().catch(() => null);
          if (flushed && flushed.tokens !== null && flushed.tokens !== undefined) {
            finalTokens = Number(flushed.tokens);
          }
        }
        return { ok: true, tokens: finalTokens };
      } catch (_) {
        const cached = readUserAcctCache(uKey);
        const keepTok = cached && cached.tokens !== undefined ? Number(cached.tokens) : Number(activeSession?.tokens ?? 0);
        showSyncPausedNote('Sync paused — retrying after reset');
        return { ok: false, status: 0, cachedTokens: keepTok, error: 'Sync paused — retrying after reset' };
      }
    })();

    try {
      return await tokenFetchInFlight;
    } finally {
      tokenFetchInFlight = null;
    }
  }

  async function rewardTokens(amount = AD_REWARD_AMOUNT) {
    const jwt = getJwt();
    if (!jwt) return { ok: false, status: 401, error: 'Sign in required.' };
    const cleanAmt = Math.round((Number(amount) || AD_REWARD_AMOUNT) * 100) / 100;
    const isAdReward = cleanAmt <= AD_REWARD_AMOUNT + 0.001;
    try {
      const r = await fetch(`${API_BASE}/api/tokens/reward`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({ amount: cleanAmt }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 503 || d.error === 'quota_limited') {
        if (isAdReward) {
          const q = queuePendingAdReward(cleanAmt);
          const note = q.capped
            ? 'Reward queue full (1.0 token) — will sync after reset.'
            : 'Reward saved — will sync shortly';
          return { ok: false, queued: q.queued, capped: !!q.capped, status: 503, quotaLimited: true, message: note, error: note };
        }
        return { ok: false, status: 503, quotaLimited: true, error: 'Sync paused — retrying after reset' };
      }
      if (!r.ok || d.ok === false) {
        return { ok: false, status: r.status, error: d.error || `Could not claim reward (HTTP ${r.status}).` };
      }
      if (d.tokens !== undefined) {
        lastTokenFetchAt = Date.now();
        lastTokenFetchUserId = getCurrentUserCacheKey();
        updateTokenBalanceLocal(d.tokens);
      }
      // Also flush any previously queued ad rewards once D1 responds 200 ok
      const flushed = await flushPendingAdRewards();
      const finalBal = flushed && flushed.tokens != null
        ? Number(flushed.tokens)
        : (d.tokens !== undefined ? Number(d.tokens) : Number((await fetchTokenBalance({ force: true })).tokens ?? 0));
      return { ok: true, tokens: finalBal };
    } catch (_) {
      if (isAdReward) {
        const q = queuePendingAdReward(cleanAmt);
        const note = q.capped
          ? 'Reward queue full (1.0 token) — will sync after reset.'
          : 'Reward saved — will sync shortly';
        return { ok: false, queued: q.queued, capped: !!q.capped, status: 0, message: note, error: note };
      }
      return { ok: false, status: 0, error: 'Sync paused — retrying after reset' };
    }
  }

  async function spendTokens(amount = 1) {
    const jwt = getJwt();
    if (!jwt) return { ok: false, status: 401, error: 'Sign in required.' };
    try {
      const r = await fetch(`${API_BASE}/api/tokens/spend`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({ amount: Number(amount) || 1 }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 400) {
        return { ok: false, status: 400, insufficient: true, error: d.error || 'Insufficient tokens' };
      }
      if (r.status === 401 || r.status === 403) {
        return { ok: false, status: r.status, error: 'Session expired. Please sign in again.' };
      }
      if (!r.ok || d.ok === false) {
        return { ok: false, status: r.status, error: d.error || `Could not spend token (HTTP ${r.status}).` };
      }
      const next = Number(d.tokens ?? 0);
      updateTokenBalanceLocal(next);
      return { ok: true, tokens: next };
    } catch (_) {
      return { ok: false, status: 0, error: 'Network error while spending token.' };
    }
  }

  // ---- AdMob Rewarded Ad Bridge Callback ----
  function setAccountAdStatus(text, color) {
    const el = document.getElementById('catAdStatus');
    if (el) {
      el.textContent = text || '';
      el.style.color = color || '#a1a1aa';
    }
  }

  function setGateAdStatus(text, color) {
    const el = document.getElementById('cgAdMsg');
    if (el) {
      el.textContent = text || '';
      el.style.color = color || '#a1a1aa';
    }
  }

  function setAdButtonsBusy(busy) {
    adBusy = !!busy;
    const acctBtn = document.getElementById('catWatchAdBtn');
    const gateBtn = document.getElementById('cgWatchAdBtn');
    if (acctBtn) {
      acctBtn.disabled = !!busy;
      acctBtn.textContent = busy ? 'Loading Ad…' : `Watch Ad (+${AD_REWARD_AMOUNT} Token)`;
    }
    if (gateBtn) {
      gateBtn.disabled = !!busy;
      gateBtn.textContent = busy ? 'Loading Ad…' : 'Watch 1 Ad (Free)';
    }
  }

  window.onAdMobRewardResult = async function (purpose, rewarded, errorMsg) {
    setAdButtonsBusy(false);
    const cbExternal = adResultCallback;
    adResultCallback = null;
    if (purpose === 'token') {
      if (!rewarded) {
        const msg = errorMsg || `Ad not completed. Watch the full ad to earn +${AD_REWARD_AMOUNT} token.`;
        setAccountAdStatus(msg, '#f87171');
        if (typeof cbExternal === 'function') cbExternal({ ok: false, error: msg });
        return;
      }
      setAccountAdStatus(`Ad completed! Crediting +${AD_REWARD_AMOUNT} token…`, '#a1a1aa');
      const res = await rewardTokens(AD_REWARD_AMOUNT);
      if (res.ok) {
        setAccountAdStatus(`✓ +${AD_REWARD_AMOUNT} Token added! Balance: ${fmtTokens(res.tokens)}`, '#4ade80');
      } else if (res.queued || res.capped) {
        setAccountAdStatus(res.message || 'Reward saved — will sync shortly', '#fcd34d');
      } else {
        setAccountAdStatus(res.error || 'Could not credit token reward.', '#f87171');
      }
      if (typeof cbExternal === 'function') cbExternal(res);
      return;
    }

    if (purpose === 'generate') {
      if (!rewarded) {
        setGateAdStatus(errorMsg || 'Ad not completed. Finish the ad to generate.', '#f87171');
        return;
      }
      const cb = pendingGateCallback;
      closeClipGateModal();
      if (typeof cb === 'function') cb();
    }
  };

  // Single-use server-gated fallback when AdMob returns code 3 AND /api/ad-status reports ad_fallback_enabled: true.
  // Never spends or credits tokens in D1 and never persists an unlock across restarts.
  window.onAdMobFallbackUnlock = function (purpose, message) {
    if (purpose !== 'generate' || fallbackUnlockTimer) return;
    const cb = pendingGateCallback;
    if (typeof cb !== 'function') {
      setAdButtonsBusy(false);
      return;
    }
    const gateBtn = document.getElementById('cgWatchAdBtn');
    const spendBtn = document.getElementById('cgSpendBtn');
    if (gateBtn) {
      gateBtn.disabled = true;
      gateBtn.textContent = 'Starting…';
    }
    if (spendBtn) spendBtn.disabled = true;
    setGateAdStatus(message || 'Ads are temporarily unavailable — starting your clip free', '#4ade80');
    fallbackUnlockTimer = setTimeout(() => {
      fallbackUnlockTimer = null;
      const runCb = pendingGateCallback;
      closeClipGateModal();
      if (typeof runCb === 'function') runCb();
    }, 1100);
  };

  function runWebFallbackAd(purpose, onDone) {
    if (fallbackAdTimer) return;
    setAdButtonsBusy(true);
    let sec = 5;
    const update = (msg, col) => {
      if (purpose === 'token') setAccountAdStatus(msg, col);
      else setGateAdStatus(msg, col);
    };
    update(`Playing sponsored ad preview… ${sec}s remaining`, '#a1a1aa');
    fallbackAdTimer = setInterval(() => {
      sec -= 1;
      if (sec > 0) {
        update(`Playing sponsored ad preview… ${sec}s remaining`, '#a1a1aa');
        return;
      }
      clearInterval(fallbackAdTimer);
      fallbackAdTimer = null;
      setAdButtonsBusy(false);
      onDone();
    }, 1000);
  }

  function triggerWatchAdForToken(onComplete) {
    if (adBusy) return;
    if (!getJwt()) {
      if (window.ClipifyAuth && typeof window.ClipifyAuth.openAuthModal === 'function') {
        window.ClipifyAuth.openAuthModal({ startup: false, reason: 'Sign in with Google or Discord to earn tokens.' });
      }
      if (typeof onComplete === 'function') onComplete({ ok: false, error: 'Sign in required.' });
      return;
    }
    adResultCallback = typeof onComplete === 'function' ? onComplete : null;
    if (hasAndroidAdMob()) {
      setAdButtonsBusy(true);
      setAccountAdStatus('Loading Google AdMob rewarded ad…', '#a1a1aa');
      try {
        window.AndroidBridge.showRewardedAd('token');
      } catch (_) {
        adResultCallback = null;
        setAdButtonsBusy(false);
        setAccountAdStatus('Could not start ad right now.', '#f87171');
        if (typeof onComplete === 'function') onComplete({ ok: false, error: 'Could not start ad right now.' });
      }
      return;
    }
    runWebFallbackAd('token', () => window.onAdMobRewardResult('token', true, ''));
  }

  function triggerWatchAdToGenerate() {
    if (adBusy) return;
    if (hasAndroidAdMob()) {
      setAdButtonsBusy(true);
      setGateAdStatus('Loading Google AdMob rewarded ad…', '#a1a1aa');
      try {
        window.AndroidBridge.showRewardedAd('generate');
      } catch (_) {
        setAdButtonsBusy(false);
        setGateAdStatus('Could not start ad right now.', '#f87171');
      }
      return;
    }
    runWebFallbackAd('generate', () => window.onAdMobRewardResult('generate', true, ''));
  }

  function closeClipGateModal() {
    if (fallbackAdTimer) {
      clearInterval(fallbackAdTimer);
      fallbackAdTimer = null;
    }
    if (fallbackUnlockTimer) {
      clearTimeout(fallbackUnlockTimer);
      fallbackUnlockTimer = null;
    }
    setAdButtonsBusy(false);
    const spendBtn = document.getElementById('cgSpendBtn');
    if (spendBtn) {
      spendBtn.disabled = false;
      spendBtn.textContent = 'Spend 1 Token';
    }
    const g = document.getElementById('clipifyClipGateModal');
    if (g) g.classList.remove('open');
    pendingGateCallback = null;
  }

  function ensureBaseStyles() {
    if (document.getElementById('clipifyAcctTokenStyles')) return;
    const style = document.createElement('style');
    style.id = 'clipifyAcctTokenStyles';
    style.textContent = `
      .cat-backdrop { position: fixed; inset: 0; z-index: 2147483645 !important; display: none; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; background: rgba(0,0,0,0.86); backdrop-filter: blur(10px); }
      .cat-backdrop.open { display: flex; }
      .cat-box { width: 100%; max-width: 520px; max-height: 92dvh; overflow-y: auto; -webkit-overflow-scrolling: touch; background: #0a0a0a; border: 1px solid #262626; border-radius: 18px; padding: 22px; color: #fafafa; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 28px 80px rgba(0,0,0,0.88); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; box-sizing: border-box; }
      .cat-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; }
      .cat-close { width: 32px; height: 32px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; background: #141414; border: 1px solid #262626; color: #fafafa; cursor: pointer; font-size: 0.9rem; }
      .cat-close:hover { border-color: #ffffff; }
      .cat-card { background: #111113; border: 1px solid #262626; border-radius: 14px; padding: 14px 15px; display: flex; flex-direction: column; gap: 9px; flex-shrink: 0; box-sizing: border-box; }
      @media (max-width: 480px) { .cat-backdrop { padding: 12px; } .cat-box { padding: 16px; gap: 10px; } .cat-card { padding: 12px; gap: 8px; } }
      .cat-btn { height: 40px; padding: 0 15px; border-radius: 10px; border: 1px solid #2e2e32; background: #18181b; color: #fafafa; font-weight: 700; font-size: 0.84rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box; transition: border-color .15s ease, opacity .15s ease; }
      .cat-btn:hover:not(:disabled) { border-color: #ffffff; }
      .cat-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .cat-btn-primary { background: #ffffff; color: #000000; border-color: #ffffff; }
      .cat-stat-pill { font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,0.06); border: 1px solid #27272a; color: #d4d4d8; }
      .cat-pill-early { display: inline-flex; align-items: center; gap: 5px; border-radius: 4px; border-color: #24455d; background: #0e161d; color: #a9d5f2; font-size: 0.62rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; padding: 2px 7px; }
      .cat-conn-card { padding: 0; gap: 0; flex-shrink: 0; }
      .cat-conn-header { width: 100%; min-height: 48px; padding: 10px 14px; background: transparent; border: none; color: #fafafa; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; text-align: left; box-sizing: border-box; }
      .cat-conn-header:hover { background: rgba(255,255,255,0.03); }
      .cat-conn-left { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .cat-conn-title { font-size: 0.78rem; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #fafafa; }
      .cat-conn-sub { font-size: 0.71rem; color: #a1a1aa; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cat-conn-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
      .cat-conn-icons { display: flex; align-items: center; gap: 6px; }
      .cat-conn-ico { position: relative; width: 24px; height: 24px; border-radius: 7px; border: 1px solid #27272a; background: #18181b; display: inline-flex; align-items: center; justify-content: center; color: #e4e4e7; }
      .cat-conn-dot { position: absolute; right: -2px; bottom: -2px; width: 7px; height: 7px; border-radius: 50%; background: #52525b; border: 1.5px solid #111113; }
      .cat-conn-dot.is-on { background: #4ade80; }
      .cat-conn-chev { width: 16px; height: 16px; color: #a1a1aa; transition: transform 0.2s ease; flex-shrink: 0; }
      .cat-conn-header[aria-expanded="true"] .cat-conn-chev { transform: rotate(180deg); color: #fafafa; }
      .cat-conn-body { border-top: 1px solid #262626; padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; }
      .cat-conn-body[hidden] { display: none !important; }
      .cat-conn-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
      .cat-conn-tab { height: 34px; padding: 0 6px; border-radius: 8px; border: 1px solid #27272a; background: #09090b; color: #a1a1aa; font-size: 0.74rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cat-conn-tab.is-active { background: #fafafa; color: #09090b; border-color: #fafafa; }
      .cat-conn-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .cat-conn-field label { font-size: 0.67rem; font-weight: 700; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.04em; }
      .cat-conn-inp-wrap { display: flex; gap: 6px; align-items: center; min-width: 0; width: 100%; }
      .cat-conn-inp-wrap input { flex: 1 1 0%; min-width: 0; width: 0; height: 36px; padding: 0 10px; border-radius: 8px; background: #09090b; border: 1px solid #27272a; color: #fafafa; font-size: 0.8rem; outline: none; box-sizing: border-box; }
      .cat-conn-inp-wrap input:focus { border-color: #fafafa; }
      .cat-conn-eye { flex: 0 0 auto; height: 36px; padding: 0 9px; border-radius: 8px; border: 1px solid #27272a; background: #18181b; color: #d4d4d8; font-size: 0.71rem; font-weight: 700; cursor: pointer; }
      .cat-conn-hint { font-size: 0.71rem; color: #a1a1aa; line-height: 1.38; padding: 7px 9px; border-radius: 8px; background: #09090b; border: 1px solid #232329; }
      .cat-conn-actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
      .cat-conn-btn { height: 34px; padding: 0 10px; border-radius: 8px; border: 1px solid #3f3f46; background: #18181b; color: #fafafa; font-size: 0.73rem; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box; }
      .cat-conn-btn.is-primary { background: #fafafa; color: #09090b; border-color: #fafafa; }
      .cat-conn-btn.is-danger { border-color: #7f1d1d; background: #1f0a0a; color: #fca5a5; }
      .cat-conn-status { font-size: 0.72rem; color: #a1a1aa; min-height: 15px; line-height: 1.35; word-break: break-word; }
      .cat-conn-pill { font-size: 0.66rem; font-weight: 800; padding: 2px 7px; border-radius: 999px; border: 1px solid #27272a; background: #18181b; color: #a1a1aa; }
      .cat-conn-pill.is-on { border-color: rgba(74,222,128,0.45); color: #4ade80; background: rgba(20,83,45,0.22); }
      .cat-conn-confirm { display: inline-flex; align-items: center; gap: 5px; padding: 2px 6px; border-radius: 8px; border: 1px solid #7f1d1d; background: #190909; font-size: 0.68rem; color: #fca5a5; font-weight: 700; }
      .cat-prof-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: nowrap; }
      .cat-prof-id { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
      .cat-avatar-btn { position: relative; width: 54px; height: 54px; padding: 0; border-radius: 50%; border: 1.5px solid #3f3f46; background: #18181b; cursor: pointer; flex-shrink: 0; overflow: hidden; }
      .cat-avatar-btn:hover { border-color: #ffffff; }
      .cat-avatar-btn img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .cat-avatar-cam { position: absolute; right: 0; bottom: 0; left: 0; height: 18px; background: rgba(9,9,11,0.78); color: #fafafa; font-size: 0.56rem; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; display: flex; align-items: center; justify-content: center; }
      .cat-prof-acts { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      .cat-prof-sub { font-size: 0.72rem; color: #a1a1aa; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 2px; }
      .cat-prof-editor { margin-top: 10px; padding-top: 11px; border-top: 1px solid #262626; display: flex; flex-direction: column; gap: 10px; }
      .cat-prof-editor[hidden] { display: none !important; }
      .cat-prof-row { display: flex; align-items: center; gap: 10px; min-width: 0; flex-wrap: wrap; }
      .cat-prof-preview { width: 42px; height: 42px; border-radius: 50%; object-fit: cover; border: 1px solid #3f3f46; flex-shrink: 0; background: #18181b; }
      .cat-prof-inp { flex: 0 0 auto; min-width: 0; width: 100%; height: 38px; min-height: 38px; padding: 0 11px; border-radius: 9px; background: #09090b; border: 1px solid #27272a; color: #fafafa; font-size: 0.84rem; outline: none; box-sizing: border-box; }
      .cat-prof-inp:focus { border-color: #fafafa; }
      .cat-prof-lbl { font-size: 0.67rem; font-weight: 700; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.05em; }
      .cat-role-tags { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; margin-top: 5px; }
      .cat-role-tag { height: 16px; padding: 0 6px; gap: 4px; display: inline-flex; align-items: center; border-radius: 4px; font-size: 0.54rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; border: 1px solid #2e2e34; background: #141417; color: #d4d4d8; }
      .cat-role-dot { width: 5px; height: 5px; border-radius: 50%; background: #a1a1aa; flex-shrink: 0; }
      .cat-role-tag.is-admin { border-color: #5c262d; background: #1c1113; color: #f2b8bf; }
      .cat-role-tag.is-admin .cat-role-dot { background: #e55365; }
      .cat-role-tag.is-vip { border-color: #5a4520; background: #1b160d; color: #f0d295; }
      .cat-role-tag.is-vip .cat-role-dot { background: #e0a938; }
      .cat-role-tag.is-bug_hunter { border-color: #234d3a; background: #0e1914; color: #a3dfc0; }
      .cat-role-tag.is-bug_hunter .cat-role-dot { background: #3fb97e; }
      .cat-role-tag.is-early_access { border-color: #24455d; background: #0e161d; color: #a9d5f2; }
      .cat-role-tag.is-early_access .cat-role-dot { background: #4da8e0; }
      @media (max-width: 420px) { .cat-prof-top { flex-wrap: wrap; } .cat-prof-acts { width: 100%; justify-content: flex-end; } }
    `;
    document.head.appendChild(style);
  }

  function ensureAccountModal() {
    ensureBaseStyles();
    if (document.getElementById('clipifyAcctTokensModal')) return;

    const wrap = document.createElement('div');
    wrap.id = 'clipifyAcctTokensModal';
    wrap.className = 'cat-backdrop';
    wrap.innerHTML = `
      <div class="cat-box" role="dialog" aria-modal="true" aria-label="Clipify Account and Tokens">
        <div class="cat-head">
          <h3 id="catModalTitle" style="margin:0;font-size:1.05rem;">Account &amp; Tokens</h3>
          <button type="button" class="cat-close" id="catCloseBtn" aria-label="Close">✕</button>
        </div>
        <div class="cat-card" id="catProfileCard">
          <div class="cat-prof-top">
            <div class="cat-prof-id">
              <button type="button" class="cat-avatar-btn" id="catAvatarEditTrigger" title="Change profile picture" aria-label="Change profile picture">
                <img id="catHeroPfp" src="${TOKEN_IMG}" alt="Avatar">
                <span class="cat-avatar-cam">Edit</span>
              </button>
              <div style="min-width:0;flex:1;">
                <div id="catAcctHeroName" style="font-size:1.05rem;font-weight:800;color:#fff;word-break:break-word;line-height:1.2;">Creator</div>
                <div class="cat-prof-sub" id="catAcctSubLine">Signed In</div>
                <div class="cat-role-tags" id="catRoleTags">
                  <span class="cat-stat-pill" id="catAcctIdPill" style="display:none;"></span>
                  <span class="cat-role-tag is-early_access" id="catEarlyAccessBadge" style="display:none;"><span class="cat-role-dot"></span>Early Access</span>
                </div>
              </div>
            </div>
            <div class="cat-prof-acts">
              <button type="button" class="cat-btn" id="catEditProfileBtn" style="height:32px;padding:0 11px;font-size:0.75rem;">Edit Profile</button>
              <button type="button" class="cat-btn" id="catRefreshBtn" title="Sync account & balance" aria-label="Refresh" style="height:32px;width:32px;padding:0;font-size:0.86rem;">↻</button>
            </div>
          </div>

          <div class="cat-prof-editor" id="catProfileEditor" hidden>
            <div class="cat-prof-lbl">Profile Picture</div>
            <div class="cat-prof-row">
              <img id="catEditPfpPreview" class="cat-prof-preview" src="${TOKEN_IMG}" alt="Preview">
              <input type="file" id="catPfpFileInput" accept="image/png,image/jpeg,image/webp" hidden>
              <button type="button" class="cat-btn" id="catUploadPfpBtn" style="height:34px;padding:0 11px;font-size:0.74rem;">Upload Photo</button>
              <button type="button" class="cat-btn" id="catClearPfpBtn" style="height:34px;padding:0 10px;font-size:0.74rem;">Reset</button>
            </div>
            <input type="url" id="catEditAvatarUrl" class="cat-prof-inp" placeholder="Or paste https:// image URL…" autocomplete="off" spellcheck="false">

            <div class="cat-prof-lbl">Display Username</div>
            <input type="text" id="catEditUsernameInput" class="cat-prof-inp" maxlength="28" placeholder="3–28 chars (letters, numbers, . _ -)" autocomplete="off" spellcheck="false">

            <div style="display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" class="cat-btn" id="catCancelProfileBtn" style="height:34px;padding:0 12px;font-size:0.76rem;">Cancel</button>
              <button type="button" class="cat-btn cat-btn-primary" id="catSaveProfileBtn" style="height:34px;padding:0 14px;font-size:0.76rem;">Save Profile</button>
            </div>
            <div id="catProfileStatus" style="font-size:0.74rem;color:#a1a1aa;min-height:14px;"></div>
          </div>
        </div>
        <div class="cat-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="${TOKEN_IMG}" alt="Token" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1px solid #3f3f46;">
              <div>
                <div style="font-size:0.72rem;color:#a1a1aa;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;">Token Balance</div>
                <div style="font-size:1.95rem;line-height:1.1;font-weight:900;font-variant-numeric:tabular-nums;" id="catTokenBalance">0</div>
              </div>
            </div>
            <button type="button" class="cat-btn cat-btn-primary" id="catWatchAdBtn" style="white-space:nowrap;">Watch Ad (+0.1 Token)</button>
          </div>
          <div style="font-size:0.78rem;color:#a1a1aa;line-height:1.4;">Complete 1 short rewarded ad to earn <b style="color:#fff;">+0.1 Token</b> (10 ads = 1 token). Spend 1 token to generate instantly without waiting for an ad.</div>
          <div id="catAdStatus" style="font-size:0.78rem;color:#a1a1aa;min-height:16px;"></div>
        </div>
        <div class="cat-card">
          <div style="font-size:0.72rem;color:#a1a1aa;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;">Promo Code</div>
          <div style="display:flex;gap:8px;align-items:center;min-width:0;width:100%;">
            <input type="text" id="catPromoInput" placeholder="Enter promo code…" autocomplete="off" spellcheck="false" style="flex:1 1 0%;min-width:0;width:0;height:40px;background:#09090b;border:1px solid #27272a;border-radius:10px;padding:0 12px;color:#fafafa;font-size:0.86rem;letter-spacing:0.04em;outline:none;box-sizing:border-box;">
            <button type="button" class="cat-btn cat-btn-primary" id="catRedeemBtn" style="flex:0 0 auto;white-space:nowrap;">Redeem</button>
          </div>
          <div id="catPromoStatus" style="font-size:0.78rem;color:#a1a1aa;min-height:16px;"></div>
        </div>
        <div class="cat-card cat-conn-card" id="catConnectedCard">
          <button type="button" class="cat-conn-header" id="catConnToggle" aria-expanded="false" aria-controls="catConnBody">
            <div class="cat-conn-left">
              <span class="cat-conn-title">Connected Accounts</span>
              <span class="cat-conn-sub" id="catConnSummary">YouTube · TikTok · Instagram · 0/3 connected</span>
            </div>
            <div class="cat-conn-right">
              <div class="cat-conn-icons" aria-hidden="true">
                <span class="cat-conn-ico" title="YouTube"><svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg><span class="cat-conn-dot" id="catDotYoutube"></span></span>
                <span class="cat-conn-ico" title="TikTok"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.26 8.26 0 0 0 4.76 1.5V6.87a4.83 4.83 0 0 1-1-.18z"/></svg><span class="cat-conn-dot" id="catDotTiktok"></span></span>
                <span class="cat-conn-ico" title="Instagram"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg><span class="cat-conn-dot" id="catDotInstagram"></span></span>
              </div>
              <svg class="cat-conn-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
            </div>
          </button>
          <div class="cat-conn-body" id="catConnBody" hidden>
            <div class="cat-conn-tabs" role="tablist" aria-label="Social platforms">
              <button type="button" role="tab" class="cat-conn-tab is-active" data-conn-plat="youtube" aria-selected="true">YouTube</button>
              <button type="button" role="tab" class="cat-conn-tab" data-conn-plat="tiktok" aria-selected="false">TikTok</button>
              <button type="button" role="tab" class="cat-conn-tab" data-conn-plat="instagram" aria-selected="false">Instagram</button>
            </div>
            <div id="catConnPanel"></div>
          </div>
        </div>
        <div id="catRefreshMsg" style="font-size:0.78rem;color:#a1a1aa;min-height:14px;flex-shrink:0;"></div>
        <div id="catFooterRow" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:6px;border-top:1px solid #262626;flex-shrink:0;">
          <button type="button" class="cat-btn" id="catLogoutBtn" style="margin-left:auto;">Sign Out</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const $ = (id) => document.getElementById(id);

    function refreshUI() {
      loadSessionFromStorage();
      if (!activeSession) {
        wrap.classList.remove('open');
        updateBadges();
        return;
      }
      const name = activeSession.nickname || activeSession.username || 'Creator';
      $('catAcctHeroName').textContent = name;
      $('catHeroPfp').src = safeAvatar(activeSession.avatar_url || activeSession.pfp_url);
      $('catTokenBalance').textContent = fmtTokens(activeSession.tokens);
      const subEl = $('catAcctSubLine');
      if (subEl) {
        const emTxt = String(activeSession.email || '').trim();
        const idTxt = activeSession.user_id ? `ID: ${String(activeSession.user_id).slice(0, 10)}` : '';
        subEl.textContent = emTxt || idTxt || 'Signed In';
      }
      const roleTagsEl = $('catRoleTags');
      if (roleTagsEl) {
        const em = String(activeSession.email || '').trim().toLowerCase();
        const uid = String(activeSession.user_id || activeSession.id || '').trim().toLowerCase();
        const un = String(activeSession.username || '').trim().toLowerCase();
        const tagMap = new Map();
        const addTag = (raw) => {
          const norm = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
          if (!norm || norm === 'owner' || norm === 'normal') return;
          const lbl = ({ admin: 'Admin', vip: 'VIP', bug_hunter: 'Bug Hunter', early_access: 'Early Access' }[norm] || '');
          if (lbl && !tagMap.has(norm)) tagMap.set(norm, lbl);
        };
        if (Array.isArray(activeSession.badges)) activeSession.badges.forEach(addTag);
        if (Array.isArray(activeSession.roles)) activeSession.roles.forEach(addTag);
        if (activeSession.is_early_access === true) addTag('early_access');
        try {
          [un, em, uid].filter(Boolean).forEach((k) => {
            const bRaw = localStorage.getItem('clipify_user_badges_' + k);
            if (bRaw) {
              const arr = JSON.parse(bRaw);
              if (Array.isArray(arr)) arr.forEach(addTag);
            }
            addTag(localStorage.getItem('clipify_user_role_' + k) || '');
          });
        } catch (_) {}
        roleTagsEl.innerHTML = Array.from(tagMap.entries())
          .map(([k, lbl]) => `<span class="cat-role-tag is-${esc(k)}"><span class="cat-role-dot"></span>${esc(lbl)}</span>`)
          .join('');
        roleTagsEl.style.display = tagMap.size ? 'flex' : 'none';
      }
      const footerRow = $('catFooterRow');
      const existingAdmBtn = $('catAdminPanelBtn');
      const emAdm = String(activeSession.email || '').trim().toLowerCase();
      const isStrictOwner = (typeof window.ClipifyIsAdminUser === 'function'
        ? window.ClipifyIsAdminUser()
        : (emAdm === 'gauthamnairindia@gmail.com'));
      if (isStrictOwner) {
        if (!existingAdmBtn && footerRow) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cat-btn';
          btn.id = 'catAdminPanelBtn';
          btn.style.borderColor = '#52525b';
          btn.textContent = 'Admin Dashboard';
          btn.addEventListener('click', () => {
            wrap.classList.remove('open');
            if (typeof window.openClipifyAdminPanel === 'function') window.openClipifyAdminPanel();
          });
          footerRow.insertBefore(btn, footerRow.firstChild);
        }
      } else if (existingAdmBtn) {
        existingAdmBtn.remove();
      }
      updateBadges();
    }
    window.__clipifyAcctRefreshUI = refreshUI;

    $('catCloseBtn').addEventListener('click', () => wrap.classList.remove('open'));
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.classList.remove('open'); });
    $('catWatchAdBtn').addEventListener('click', () => triggerWatchAdForToken());

    // ---- Inline Profile Editor (Username + PFP Upload / URL) ----
    let pendingAvatarData = null;

    function toggleProfileEditor(forceOpen) {
      const ed = $('catProfileEditor');
      if (!ed) return;
      const open = typeof forceOpen === 'boolean' ? forceOpen : ed.hidden;
      ed.hidden = !open;
      const btn = $('catEditProfileBtn');
      if (btn) btn.textContent = open ? 'Close' : 'Edit Profile';
      if (open && activeSession) {
        pendingAvatarData = null;
        const curName = activeSession.nickname || activeSession.username || '';
        const curAv = activeSession.avatar_url || activeSession.pfp_url || '';
        const uInp = $('catEditUsernameInput');
        const aInp = $('catEditAvatarUrl');
        const pv = $('catEditPfpPreview');
        if (uInp) uInp.value = curName;
        if (aInp) aInp.value = /^https:\/\//i.test(curAv) ? curAv : '';
        if (pv) pv.src = safeAvatar(curAv);
        const st = $('catProfileStatus');
        if (st) st.textContent = '';
      }
    }
    $('catEditProfileBtn')?.addEventListener('click', () => toggleProfileEditor());
    $('catAvatarEditTrigger')?.addEventListener('click', () => toggleProfileEditor(true));
    $('catCancelProfileBtn')?.addEventListener('click', () => toggleProfileEditor(false));
    $('catUploadPfpBtn')?.addEventListener('click', () => $('catPfpFileInput')?.click());

    $('catPfpFileInput')?.addEventListener('change', (e) => {
      const file = e.target && e.target.files && e.target.files[0];
      if (!file) return;
      const st = $('catProfileStatus');
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
            if (dataUrl.length > 160000) dataUrl = canvas.toDataURL('image/jpeg', 0.62);
            pendingAvatarData = dataUrl;
            const pv = $('catEditPfpPreview');
            if (pv) pv.src = dataUrl;
            const aInp = $('catEditAvatarUrl');
            if (aInp) aInp.value = '';
            if (st) { st.style.color = '#a1a1aa'; st.textContent = 'Photo ready — tap Save Profile to apply.'; }
          } catch (_) {
            if (st) { st.style.color = '#fca5a5'; st.textContent = 'Could not process image.'; }
          }
        };
        img.onerror = () => { if (st) { st.style.color = '#fca5a5'; st.textContent = 'Invalid image file.'; } };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });

    $('catEditAvatarUrl')?.addEventListener('input', () => {
      const u = ($('catEditAvatarUrl')?.value || '').trim();
      if (/^https:\/\//i.test(u)) {
        pendingAvatarData = null;
        const pv = $('catEditPfpPreview');
        if (pv) pv.src = u;
      }
    });

    $('catClearPfpBtn')?.addEventListener('click', () => {
      pendingAvatarData = '';
      const aInp = $('catEditAvatarUrl');
      if (aInp) aInp.value = '';
      const pv = $('catEditPfpPreview');
      if (pv) pv.src = TOKEN_IMG;
      const st = $('catProfileStatus');
      if (st) { st.style.color = '#a1a1aa'; st.textContent = 'Reset to default — tap Save Profile to apply.'; }
    });

    $('catSaveProfileBtn')?.addEventListener('click', async () => {
      const st = $('catProfileStatus');
      const saveBtn = $('catSaveProfileBtn');
      const newName = ($('catEditUsernameInput')?.value || '').trim();
      const urlInp = ($('catEditAvatarUrl')?.value || '').trim();
      if (newName && !/^[a-zA-Z0-9._ -]{3,28}$/.test(newName)) {
        if (st) { st.style.color = '#fca5a5'; st.textContent = 'Username must be 3–28 chars (letters, numbers, spaces, . _ -).'; }
        return;
      }
      if (urlInp && !/^https:\/\//i.test(urlInp)) {
        if (st) { st.style.color = '#fca5a5'; st.textContent = 'Avatar URL must start with https://'; }
        return;
      }
      const nextAvatar = pendingAvatarData !== null
        ? pendingAvatarData
        : (urlInp || (activeSession && (activeSession.avatar_url || activeSession.pfp_url)) || '');

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
      if (st) { st.style.color = '#a1a1aa'; st.textContent = 'Updating profile…'; }

      let syncedCloud = false;
      let errMsg = '';
      const jwt = getJwt();
      if (jwt) {
        try {
          const r = await fetch(`${API_BASE}/api/me`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${jwt}`,
            },
            body: JSON.stringify({
              username: newName || (activeSession && activeSession.username) || '',
              avatar: nextAvatar,
            }),
          });
          const d = await r.json().catch(() => ({}));
          if (r.ok) {
            syncedCloud = true;
          } else if (r.status === 409) {
            errMsg = d.error || 'That username is already taken.';
          } else if (r.status === 400) {
            errMsg = d.error || 'Invalid username or avatar.';
          }
        } catch (_) {}
      }

      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Profile';
      if (errMsg) {
        if (st) { st.style.color = '#fca5a5'; st.textContent = errMsg; }
        return;
      }
      loadSessionFromStorage();
      if (activeSession) {
        if (newName) {
          activeSession.username = newName;
          activeSession.nickname = newName;
        }
        activeSession.avatar_url = nextAvatar;
        activeSession.pfp_url = nextAvatar;
        saveSession(activeSession);
        try {
          const cu = JSON.parse(localStorage.getItem('clipify_cf_user_v1') || 'null');
          if (cu && typeof cu === 'object') {
            if (newName) cu.username = newName;
            cu.avatar = nextAvatar;
            localStorage.setItem('clipify_cf_user_v1', JSON.stringify(cu));
          }
        } catch (_) {}
      }
      try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.refresh) window.ClipifyGlobalChat.refresh(); } catch (_) {}
      refreshUI();
      if (st) {
        st.style.color = '#4ade80';
        st.textContent = syncedCloud ? '✓ Profile saved & synced.' : '✓ Profile saved on this device.';
      }
      setTimeout(() => { if ($('catProfileEditor') && !$('catProfileEditor').hidden) toggleProfileEditor(false); }, 900);
    });

    async function handlePromoSubmit() {
      const inp = $('catPromoInput');
      const btn = $('catRedeemBtn');
      const statusEl = $('catPromoStatus');
      const code = (inp?.value || '').trim();
      if (!btn || !statusEl) return;
      btn.disabled = true;
      btn.textContent = 'Checking…';
      statusEl.style.color = '#a1a1aa';
      statusEl.textContent = '';
      const res = await redeemPromoCode(code);
      btn.disabled = false;
      btn.textContent = 'Redeem';
      if (res.ok) {
        statusEl.style.color = '#4ade80';
        statusEl.textContent = res.message || `+${res.amount} tokens added!`;
        if (inp) inp.value = '';
        refreshUI();
      } else {
        statusEl.style.color = '#f87171';
        statusEl.textContent = res.error || 'Invalid promo code.';
      }
    }
    $('catRedeemBtn')?.addEventListener('click', handlePromoSubmit);
    $('catPromoInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handlePromoSubmit();
      }
    });

    // ---- Compact Connected Accounts (YouTube, TikTok, Instagram) ----
    const SOCIAL_STORE_KEY = 'clipify_social_creds_v1';
    const SOCIAL_PLATFORMS = {
      youtube: {
        label: 'YouTube',
        tokenUrl: 'https://console.cloud.google.com/apis/credentials',
        hint: '1) Open Google Cloud Console and enable YouTube Data API v3. 2) Create an OAuth 2.0 Client ID & Secret (or paste OAuth Playground Access/Refresh tokens).',
        fields: [
          { key: 'client_id', label: 'Client ID', placeholder: 'xxxx.apps.googleusercontent.com', secret: false },
          { key: 'client_secret', label: 'Client Secret', placeholder: 'GOCSPX-…', secret: true },
          { key: 'access_token', label: 'Access Token (optional)', placeholder: 'ya29.…', secret: true },
          { key: 'refresh_token', label: 'Refresh Token (optional)', placeholder: '1//0g…', secret: true },
        ],
      },
      tiktok: {
        label: 'TikTok',
        tokenUrl: 'https://developers.tiktok.com/',
        hint: '1) Create an app in TikTok for Developers with Login Kit & Content Posting API. 2) Copy your Client Key, Secret, Open ID, and Access Token.',
        fields: [
          { key: 'client_key', label: 'Client Key', placeholder: 'aw…', secret: false },
          { key: 'client_secret', label: 'Client Secret', placeholder: 'Client Secret', secret: true },
          { key: 'open_id', label: 'Open ID (optional)', placeholder: '-000…', secret: false },
          { key: 'access_token', label: 'Access Token', placeholder: 'act.…', secret: true },
        ],
      },
      instagram: {
        label: 'Instagram',
        tokenUrl: 'https://developers.facebook.com/apps/',
        hint: '1) Create a Meta App and add Instagram Graph API. 2) Generate a long-lived Access Token and copy your Instagram Business User ID.',
        fields: [
          { key: 'instagram_account_id', label: 'Instagram User ID', placeholder: '178414…', secret: false },
          { key: 'access_token', label: 'Access Token (long-lived)', placeholder: 'EAAG…', secret: true },
          { key: 'app_id', label: 'Meta App ID (optional)', placeholder: 'App ID', secret: false },
          { key: 'app_secret', label: 'Meta App Secret (optional)', placeholder: 'App Secret', secret: true },
        ],
      },
    };
    let activeSocialTab = 'youtube';

    function loadSocialCreds() {
      try {
        const d = JSON.parse(localStorage.getItem(SOCIAL_STORE_KEY) || '{}');
        return (d && typeof d === 'object') ? d : {};
      } catch (_) {
        return {};
      }
    }

    function saveSocialCreds(all) {
      try { localStorage.setItem(SOCIAL_STORE_KEY, JSON.stringify(all || {})); } catch (_) {}
    }

    function isPlatformConfigured(platKey, all) {
      const rec = (all || loadSocialCreds())[platKey] || {};
      if (rec.connected === true) return true;
      if (platKey === 'youtube') return !!(rec.access_token || rec.refresh_token || (rec.client_id && rec.client_secret));
      if (platKey === 'tiktok') return !!(rec.access_token || (rec.client_key && rec.client_secret));
      return !!(rec.access_token && rec.instagram_account_id);
    }

    function updateConnectedDots() {
      const all = loadSocialCreds();
      const ytOn = isPlatformConfigured('youtube', all);
      const ttOn = isPlatformConfigured('tiktok', all);
      const igOn = isPlatformConfigured('instagram', all);
      const cnt = (ytOn ? 1 : 0) + (ttOn ? 1 : 0) + (igOn ? 1 : 0);
      $('catDotYoutube')?.classList.toggle('is-on', ytOn);
      $('catDotTiktok')?.classList.toggle('is-on', ttOn);
      $('catDotInstagram')?.classList.toggle('is-on', igOn);
      const sum = $('catConnSummary');
      if (sum) sum.textContent = `YouTube · TikTok · Instagram · ${cnt}/3 connected`;
    }

    function renderSocialPanel(platKey) {
      activeSocialTab = platKey;
      const cfg = SOCIAL_PLATFORMS[platKey] || SOCIAL_PLATFORMS.youtube;
      const all = loadSocialCreds();
      const rec = all[platKey] || {};
      const connected = isPlatformConfigured(platKey, all);
      wrap.querySelectorAll('[data-conn-plat]').forEach((t) => {
        const on = t.getAttribute('data-conn-plat') === platKey;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      const panel = $('catConnPanel');
      if (!panel) return;
      panel.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <span style="font-size:0.78rem;font-weight:800;color:#fafafa;">${esc(cfg.label)} Credentials</span>
          <span class="cat-conn-pill ${connected ? 'is-on' : ''}" id="catConnStatePill">${connected ? 'Connected' : 'Not connected'}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${cfg.fields.map((f) => `
            <div class="cat-conn-field">
              <label for="catSoc_${platKey}_${f.key}">${esc(f.label)}</label>
              <div class="cat-conn-inp-wrap">
                <input type="${f.secret ? 'password' : 'text'}" id="catSoc_${platKey}_${f.key}" data-soc-key="${esc(f.key)}" value="${esc(rec[f.key] || '')}" placeholder="${esc(f.placeholder)}" autocomplete="off" spellcheck="false">
                ${f.secret ? `<button type="button" class="cat-conn-eye" data-soc-eye="catSoc_${platKey}_${f.key}">Show</button>` : ''}
              </div>
            </div>
          `).join('')}
          <div class="cat-conn-hint">${esc(cfg.hint)}</div>
          <div class="cat-conn-actions" id="catConnActions">
            <a href="${esc(cfg.tokenUrl)}" target="_blank" rel="noopener noreferrer" class="cat-conn-btn">Get Token ↗</a>
            <button type="button" class="cat-conn-btn is-primary" id="catSocSaveBtn">Save / Connect</button>
            <button type="button" class="cat-conn-btn" id="catSocTestBtn">Test</button>
            ${connected ? '<button type="button" class="cat-conn-btn is-danger" id="catSocDiscBtn">Disconnect</button>' : ''}
          </div>
          <div class="cat-conn-status" id="catSocStatus"></div>
        </div>
      `;

      const statusEl = $('catSocStatus');
      const setSt = (txt, tone) => {
        if (!statusEl) return;
        statusEl.style.color = tone === 'ok' ? '#4ade80' : (tone === 'err' ? '#fca5a5' : (tone === 'warn' ? '#fcd34d' : '#a1a1aa'));
        statusEl.textContent = txt || '';
      };

      panel.querySelectorAll('[data-soc-eye]').forEach((eyeBtn) => {
        eyeBtn.addEventListener('click', () => {
          const inp = document.getElementById(eyeBtn.getAttribute('data-soc-eye'));
          if (!inp) return;
          const isPw = inp.type === 'password';
          inp.type = isPw ? 'text' : 'password';
          eyeBtn.textContent = isPw ? 'Hide' : 'Show';
        });
      });

      const collect = () => {
        const out = {};
        cfg.fields.forEach((f) => {
          const inp = document.getElementById(`catSoc_${platKey}_${f.key}`);
          out[f.key] = (inp?.value || '').trim();
        });
        return out;
      };

      $('catSocSaveBtn')?.addEventListener('click', async () => {
        const body = collect();
        const hasAny = Object.values(body).some(Boolean);
        if (!hasAny) { setSt(`Enter your ${cfg.label} credentials or click Get Token ↗ first.`, 'err'); return; }
        const btn = $('catSocSaveBtn');
        btn.disabled = true;
        btn.textContent = 'Saving…';
        let backendConnected = false;
        let savedRemotely = false;
        if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
          try {
            const r = await fetch(`/api/publish/oauth/${encodeURIComponent(platKey)}/credentials`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            });
            const d = await r.json().catch(() => ({}));
            if (r.ok && d.ok) {
              savedRemotely = true;
              backendConnected = !!(d.account && d.account.connected);
            }
          } catch (_) {}
        }
        const nextAll = loadSocialCreds();
        nextAll[platKey] = Object.assign({}, body, { connected: backendConnected || isPlatformConfigured(platKey, { [platKey]: body }), updated_at: Date.now() });
        saveSocialCreds(nextAll);
        updateConnectedDots();
        btn.disabled = false;
        btn.textContent = 'Save / Connect';
        renderSocialPanel(platKey);
        const st2 = $('catSocStatus');
        if (st2) {
          st2.style.color = '#4ade80';
          st2.textContent = savedRemotely
            ? (backendConnected ? `Connected ${cfg.label} account.` : `Saved ${cfg.label} credentials locally & in backend.`)
            : `Saved ${cfg.label} credentials locally on this device.`;
        }
      });

      $('catSocTestBtn')?.addEventListener('click', async () => {
        const btn = $('catSocTestBtn');
        btn.disabled = true;
        btn.textContent = 'Testing…';
        const body = collect();
        if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
          try {
            const r = await fetch(`/api/publish/oauth/${encodeURIComponent(platKey)}/verify`, { method: 'POST' });
            const d = await r.json().catch(() => ({}));
            btn.disabled = false;
            btn.textContent = 'Test';
            if (r.ok && d.ok) {
              setSt(`Verified: ${d.account_name || cfg.label}`, 'ok');
              return;
            }
            if (r.status !== 404) {
              setSt(d.error || `Could not verify ${cfg.label} token yet.`, 'warn');
              return;
            }
          } catch (_) {}
        }
        btn.disabled = false;
        btn.textContent = 'Test';
        const validLocal = isPlatformConfigured(platKey, { [platKey]: body });
        setSt(validLocal
          ? `Saved locally — required ${cfg.label} fields are present.`
          : `Missing required ${cfg.label} token/ID fields.`, validLocal ? 'ok' : 'err');
      });

      $('catSocDiscBtn')?.addEventListener('click', () => {
        const actWrap = $('catConnActions');
        if (!actWrap) return;
        const prev = actWrap.innerHTML;
        actWrap.innerHTML = `<span class="cat-conn-confirm"><span>Disconnect ${esc(cfg.label)}?</span><button type="button" class="cat-conn-btn is-danger" id="catSocDiscYes" style="height:26px;">Confirm</button><button type="button" class="cat-conn-btn" id="catSocDiscNo" style="height:26px;">Cancel</button></span>`;
        $('catSocDiscNo')?.addEventListener('click', () => { actWrap.innerHTML = prev; renderSocialPanel(platKey); });
        $('catSocDiscYes')?.addEventListener('click', async () => {
          if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
            try { await fetch(`/api/publish/oauth/${encodeURIComponent(platKey)}/disconnect`, { method: 'POST' }); } catch (_) {}
          }
          const nextAll = loadSocialCreds();
          delete nextAll[platKey];
          saveSocialCreds(nextAll);
          updateConnectedDots();
          renderSocialPanel(platKey);
          const st2 = $('catSocStatus');
          if (st2) { st2.style.color = '#a1a1aa'; st2.textContent = `Disconnected ${cfg.label}.`; }
        });
      });
    }

    $('catConnToggle')?.addEventListener('click', () => {
      const btn = $('catConnToggle');
      const body = $('catConnBody');
      if (!btn || !body) return;
      const expand = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', expand ? 'true' : 'false');
      body.hidden = !expand;
      if (expand) {
        renderSocialPanel(activeSocialTab);
        setTimeout(() => {
          try { document.getElementById('catConnectedCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
        }, 40);
      }
    });
    wrap.querySelectorAll('[data-conn-plat]').forEach((t) => {
      t.addEventListener('click', () => renderSocialPanel(t.getAttribute('data-conn-plat')));
    });
    updateConnectedDots();
    $('catRefreshBtn').addEventListener('click', async () => {
      const msg = $('catRefreshMsg');
      if (msg) { msg.style.color = '#a1a1aa'; msg.textContent = 'Syncing balance…'; }
      const tokRes = await fetchTokenBalance({ force: true });
      if (window.ClipifyAuth && typeof window.ClipifyAuth.getSession === 'function') {
        await window.ClipifyAuth.getSession();
      }
      refreshUI();
      if (msg) {
        if (tokRes.ok) {
          msg.style.color = '#4ade80';
          msg.textContent = `✓ Synced (${fmtTokens(tokRes.tokens)} token${tokRes.tokens === 1 ? '' : 's'}).`;
        } else {
          msg.style.color = '#f87171';
          msg.textContent = tokRes.error || 'Could not sync balance.';
        }
      }
    });
    $('catLogoutBtn').addEventListener('click', async () => {
      if (window.ClipifyAuth && typeof window.ClipifyAuth.signOut === 'function') {
        await window.ClipifyAuth.signOut();
      }
      saveSession(null);
      wrap.classList.remove('open');
    });

    function syncBackdropSidebarOffset() {
      const aside = document.querySelector('aside');
      if (aside && window.innerWidth >= 860) {
        const r = aside.getBoundingClientRect();
        wrap.style.paddingLeft = (r.width > 0 ? Math.ceil(r.right) + 20 : 20) + 'px';
      } else {
        wrap.style.paddingLeft = '20px';
      }
    }
    window.addEventListener('resize', syncBackdropSidebarOffset);

    window.openClipifyTokensModal = function () {
      loadSessionFromStorage();
      if (!activeSession && window.ClipifyAuth && typeof window.ClipifyAuth.openAuthModal === 'function') {
        window.ClipifyAuth.openAuthModal({ startup: false });
        return;
      }
      syncBackdropSidebarOffset();
      refreshUI();
      setAccountAdStatus('', '#a1a1aa');
      wrap.classList.add('open');
      if (hasAndroidAdMob()) {
        try { window.AndroidBridge.preloadRewardedAd(); } catch (_) {}
      }
      fetchTokenBalance();
    };
  }

  function ensureClipGateModal() {
    ensureBaseStyles();
    if (document.getElementById('clipifyClipGateModal')) return;

    const g = document.createElement('div');
    g.id = 'clipifyClipGateModal';
    g.className = 'cat-backdrop';
    g.innerHTML = `
      <div class="cat-box" style="max-width:480px;" role="dialog" aria-modal="true" aria-label="Generate with Clipify AI">
        <div class="cat-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="${TOKEN_IMG}" alt="Token" width="30" height="30" style="border-radius:50%;object-fit:cover;border:1px solid #3f3f46;">
            <div>
              <h3 style="margin:0;font-size:1.05rem;">Ready to Generate</h3>
              <div style="font-size:0.76rem;color:#a1a1aa;">Spend 1 token or watch 1 short ad to start</div>
            </div>
          </div>
          <button type="button" class="cat-close" id="cgCloseBtn" aria-label="Close">✕</button>
        </div>

        <div class="cat-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div style="font-size:0.94rem;font-weight:800;">Spend 1 Token</div>
              <div style="font-size:0.78rem;color:#a1a1aa;" id="cgTokenSub">Checking balance…</div>
            </div>
            <button type="button" class="cat-btn cat-btn-primary" id="cgSpendBtn" style="white-space:nowrap;">Spend 1 Token</button>
          </div>
          <div id="cgSpendMsg" style="font-size:0.78rem;color:#f87171;min-height:14px;display:none;"></div>
        </div>

        <div class="cat-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div style="font-size:0.94rem;font-weight:800;">Watch 1 Ad (Free)</div>
              <div style="font-size:0.78rem;color:#a1a1aa;">Watch 1 rewarded ad to generate right away</div>
            </div>
            <button type="button" class="cat-btn" id="cgWatchAdBtn" style="white-space:nowrap;">Watch 1 Ad (Free)</button>
          </div>
          <div id="cgAdMsg" style="font-size:0.78rem;color:#a1a1aa;min-height:16px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(g);

    document.getElementById('cgCloseBtn').addEventListener('click', closeClipGateModal);
    g.addEventListener('click', (e) => { if (e.target === g) closeClipGateModal(); });
    document.getElementById('cgWatchAdBtn').addEventListener('click', triggerWatchAdToGenerate);

    document.getElementById('cgSpendBtn').addEventListener('click', async () => {
      const msg = document.getElementById('cgSpendMsg');
      const btn = document.getElementById('cgSpendBtn');
      if (!getJwt()) {
        closeClipGateModal();
        if (window.ClipifyAuth && typeof window.ClipifyAuth.openAuthModal === 'function') {
          window.ClipifyAuth.openAuthModal({ startup: false });
        }
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Checking…';
      if (msg) { msg.style.display = 'none'; msg.textContent = ''; }
      const res = await spendTokens(1);
      btn.disabled = false;
      btn.textContent = 'Spend 1 Token';
      if (!res.ok) {
        if (msg) {
          msg.style.display = 'block';
          msg.textContent = res.insufficient
            ? 'Insufficient tokens. Tap "Watch 1 Ad (Free)" below to generate.'
            : (res.error || 'Could not spend token.');
        }
        return;
      }
      const cb = pendingGateCallback;
      closeClipGateModal();
      if (typeof cb === 'function') cb();
    });
  }

  window.clipifyRequireClipGate = function (onProceed) {
    loadSessionFromStorage();
    // Step 1: Must have an account before generating
    if (window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
      window.ClipifyAuth.requireAuth(() => {
        window.clipifyRequireClipGate(onProceed);
      }, 'Create or sign in to an account to generate clips with Clipify AI.');
      return;
    }

    // Step 2: Signed-in user chooses Spend 1 Token or Watch 1 Ad
    ensureClipGateModal();
    const g = document.getElementById('clipifyClipGateModal');
    const aside = document.querySelector('aside');
    if (g) {
      g.style.paddingLeft = (aside && window.innerWidth >= 860 && aside.getBoundingClientRect().width > 0)
        ? (Math.ceil(aside.getBoundingClientRect().right) + 20) + 'px'
        : '20px';
    }
    pendingGateCallback = onProceed;
    const msg = document.getElementById('cgSpendMsg');
    if (msg) { msg.style.display = 'none'; msg.textContent = ''; }
    setGateAdStatus('', '#a1a1aa');
    setAdButtonsBusy(false);
    const cgSub = document.getElementById('cgTokenSub');
    if (cgSub && activeSession) {
      const name = activeSession.nickname || activeSession.username || 'Account';
      cgSub.textContent = `${name} · Balance: ${fmtTokens(activeSession.tokens)} token${Number(activeSession.tokens) === 1 ? '' : 's'}`;
    }
    g.classList.add('open');
    if (hasAndroidAdMob()) {
      try { window.AndroidBridge.preloadRewardedAd(); } catch (_) {}
    }
    fetchTokenBalance();
  };

  window.openClipifyTokensModal = function () {
    ensureAccountModal();
    window.openClipifyTokensModal();
  };

  window.ClipifyAccount = {
    openModal: () => window.openClipifyTokensModal(),
    fetchTokenBalance,
    rewardTokens,
    spendTokens,
    redeemPromoCode,
    watchAdForToken: triggerWatchAdForToken,
  };
  window.ClipifyGetAccountSession = function () {
    loadSessionFromStorage();
    return activeSession ? Object.assign({}, activeSession) : null;
  };
  window.ClipifyAccountSpendTokens = spendTokens;

  loadSessionFromStorage();

  document.addEventListener('DOMContentLoaded', () => {
    ensureAccountModal();
    updateBadges();
    if (getJwt()) {
      fetchTokenBalance();
    }
    document.getElementById('navLoginBtn')?.addEventListener('click', window.openClipifyTokensModal);
    document.getElementById('navAccountTokensLink')?.addEventListener('click', (e) => {
      e.preventDefault();
      window.openClipifyTokensModal();
    });
    document.querySelectorAll('[data-clipify-signin-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => { e.preventDefault(); window.openClipifyTokensModal(); });
    });
    document.querySelectorAll('[data-clipify-tokens-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => { e.preventDefault(); window.openClipifyTokensModal(); });
    });
    window.addEventListener('clipify:authChanged', () => {
      loadSessionFromStorage();
      updateBadges();
      if (getJwt()) fetchTokenBalance();
      const modalEl = document.getElementById('clipifyAcctTokensModal');
      if (modalEl && modalEl.classList.contains('open') && typeof window.__clipifyAcctRefreshUI === 'function') {
        window.__clipifyAcctRefreshUI();
      }
    });
    document.querySelectorAll('[data-clipify-signout-btn]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (window.ClipifyAuth && typeof window.ClipifyAuth.signOut === 'function') await window.ClipifyAuth.signOut();
        saveSession(null);
      });
    });
  });
})();
