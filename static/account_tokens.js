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
    if (/^(https:\/\/|static\/|assets\/)/i.test(u)) return u;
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

  async function redeemPromoCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return { ok: false, error: 'Please enter a promo code.' };
    if (!getJwt()) {
      return { ok: false, needsAuth: true, error: 'Sign in first to redeem a promo code.' };
    }
    const bonus = PROMO_CODES[code];
    if (!bonus) {
      return { ok: false, invalid: true, error: 'Invalid promo code.' };
    }
    const userKey = getPromoUserKey();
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

  function saveSession(sess) {
    activeSession = sess;
    try {
      if (sess) localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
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

  // ---- Cloudflare D1 Token API ----
  async function fetchTokenBalance() {
    const jwt = getJwt();
    if (!jwt) return { ok: false, status: 401, error: 'Sign in required.' };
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
      if (!r.ok) {
        return { ok: false, status: r.status, error: d.error || `Could not fetch balance (HTTP ${r.status}).` };
      }
      const tokens = Number(d.tokens ?? 0);
      updateTokenBalanceLocal(tokens);
      return { ok: true, tokens };
    } catch (_) {
      return { ok: false, status: 0, error: 'Network error while checking token balance.' };
    }
  }

  async function rewardTokens(amount = AD_REWARD_AMOUNT) {
    const jwt = getJwt();
    if (!jwt) return { ok: false, status: 401, error: 'Sign in required.' };
    const cleanAmt = Math.round((Number(amount) || AD_REWARD_AMOUNT) * 100) / 100;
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
      if (!r.ok || d.ok === false) {
        return { ok: false, status: r.status, error: d.error || `Could not claim reward (HTTP ${r.status}).` };
      }
      if (d.tokens !== undefined) updateTokenBalanceLocal(d.tokens);
      // Always re-sync from GET /api/tokens as source of truth
      const synced = await fetchTokenBalance();
      return { ok: true, tokens: synced.ok ? synced.tokens : Number(d.tokens ?? 0) };
    } catch (_) {
      return { ok: false, status: 0, error: 'Network error while claiming token reward.' };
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
      .cat-box { width: 100%; max-width: 520px; max-height: 92vh; overflow-y: auto; background: #0a0a0a; border: 1px solid #262626; border-radius: 18px; padding: 24px; color: #fafafa; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 28px 80px rgba(0,0,0,0.88); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; box-sizing: border-box; }
      .cat-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .cat-close { width: 32px; height: 32px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; background: #141414; border: 1px solid #262626; color: #fafafa; cursor: pointer; font-size: 0.9rem; }
      .cat-close:hover { border-color: #ffffff; }
      .cat-card { background: #111113; border: 1px solid #262626; border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
      .cat-btn { height: 40px; padding: 0 15px; border-radius: 10px; border: 1px solid #2e2e32; background: #18181b; color: #fafafa; font-weight: 700; font-size: 0.84rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box; transition: border-color .15s ease, opacity .15s ease; }
      .cat-btn:hover:not(:disabled) { border-color: #ffffff; }
      .cat-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .cat-btn-primary { background: #ffffff; color: #000000; border-color: #ffffff; }
      .cat-stat-pill { font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,0.06); border: 1px solid #27272a; color: #d4d4d8; }
      .cat-pill-early { display: inline-flex; align-items: center; gap: 4px; border-color: rgba(56,189,248,0.48); background: linear-gradient(135deg, rgba(14,165,233,0.24), rgba(7,89,133,0.18)); color: #e0f2fe; box-shadow: inset 0 1px 0 rgba(224,242,254,0.22), 0 0 10px rgba(14,165,233,0.16); }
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
        <div class="cat-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
              <img id="catHeroPfp" src="${TOKEN_IMG}" alt="Avatar" style="width:50px;height:50px;border-radius:50%;object-fit:cover;border:1.5px solid #3f3f46;flex-shrink:0;">
              <div style="min-width:0;">
                <div id="catAcctHeroName" style="font-size:1.05rem;font-weight:900;color:#fff;word-break:break-word;">Creator</div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;">
                  <span class="cat-stat-pill" id="catCloudStatus">Signed In</span>
                  <span class="cat-stat-pill" id="catAcctIdPill"></span>
                  <span class="cat-stat-pill cat-pill-early" id="catEarlyAccessBadge" style="display:none;">⚡ Early Access</span>
                </div>
              </div>
            </div>
            <button type="button" class="cat-btn" id="catRefreshBtn" style="height:34px;font-size:0.78rem;">↻ Refresh</button>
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
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" id="catPromoInput" placeholder="Enter promo code…" autocomplete="off" spellcheck="false" style="flex:1;height:40px;background:#09090b;border:1px solid #27272a;border-radius:10px;padding:0 12px;color:#fafafa;font-size:0.86rem;letter-spacing:0.04em;outline:none;">
            <button type="button" class="cat-btn cat-btn-primary" id="catRedeemBtn" style="white-space:nowrap;">Redeem</button>
          </div>
          <div id="catPromoStatus" style="font-size:0.78rem;color:#a1a1aa;min-height:16px;"></div>
        </div>
        <div id="catRefreshMsg" style="font-size:0.78rem;color:#a1a1aa;min-height:14px;"></div>
        <div id="catFooterRow" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:6px;border-top:1px solid #262626;">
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
      $('catAcctIdPill').textContent = activeSession.user_id ? `ID: ${String(activeSession.user_id).slice(0, 10)}` : 'Active';
      const eaBadge = $('catEarlyAccessBadge');
      if (eaBadge) {
        const em = String(activeSession.email || '').trim().toLowerCase();
        const uid = String(activeSession.user_id || activeSession.id || '').trim().toLowerCase();
        const un = String(activeSession.username || '').trim().toLowerCase();
        const hasLocalEa = (() => {
          try {
            return [un, em, uid].filter(Boolean).some((k) => {
              const r = String(localStorage.getItem('clipify_user_role_' + k) || '').toLowerCase();
              return r === 'early_access' || r === 'earlyaccess' || r === 'early access';
            });
          } catch (_) { return false; }
        })();
        const showEa = Boolean(
          activeSession.is_early_access === true
          || (Array.isArray(activeSession.badges) && activeSession.badges.some((b) => String(b || '').trim().toLowerCase() === 'early access'))
          || hasLocalEa
        );
        eaBadge.style.display = showEa ? 'inline-flex' : 'none';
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
    $('catRefreshBtn').addEventListener('click', async () => {
      const msg = $('catRefreshMsg');
      if (msg) { msg.style.color = '#a1a1aa'; msg.textContent = 'Syncing balance…'; }
      const tokRes = await fetchTokenBalance();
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
