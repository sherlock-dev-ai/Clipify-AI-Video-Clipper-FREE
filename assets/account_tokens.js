/* Clipify AI - Shared Cross-Device Supabase Account & Tokens Module */
(function () {
  'use strict';
  if (window.__clipifyAccountTokensInit) return;
  window.__clipifyAccountTokensInit = true;

  const SUPABASE_URL = 'https://ssfhnidbfelpzwnmmjvu.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_IM_44J_6mPd8UeVu2gBDuQ_qYH-gm9k';
  const AD_SCRIPT_SRC = 'https://bauval.org/14/96f364afd78b355fedb88cb4d0a6bc54';
  const SESSION_KEY = 'clipify_supabase_session_v1';
  const LOCAL_CACHE_KEY = 'clipify_supabase_local_fallback_v1';

  const isApp = !!document.getElementById('navUpdateLink') || !!window.isAndroidApp || !!document.querySelector('link[href^="static/"]');
  const TOKEN_IMG = isApp ? 'static/token.jpg' : 'assets/token.jpg';

  let activeSession = null; // { username, passwordHash, tokens, ads_watched, rawPassword? }
  let adTimer = null;

  function pureJsSha256Hex(str) {
    const bytes = new TextEncoder().encode(String(str));
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(padLen);
    msg.set(bytes);
    msg[bytes.length] = 0x80;
    const view = new DataView(msg.buffer);
    view.setUint32(padLen - 4, bitLen >>> 0, false);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    const W = new Int32Array(64);
    const rr = (n, x) => (x >>> n) | (x << (32 - n));
    for (let i = 0; i < padLen; i += 64) {
      for (let t = 0; t < 16; t++) W[t] = view.getInt32(i + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const s0 = rr(7, W[t - 15]) ^ rr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
        const s1 = rr(17, W[t - 2]) ^ rr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rr(6, e) ^ rr(11, e) ^ rr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rr(2, a) ^ rr(13, a) ^ rr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str)));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return pureJsSha256Hex(str);
  }

  async function sbFetch(path, opts = {}) {
    const headers = Object.assign({
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    }, opts.headers || {});
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, Object.assign({}, opts, { headers, signal: ctrl ? ctrl.signal : undefined }));
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
      return { ok: res.ok, status: res.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: { code: 'NETWORK_ERR', message: (e && e.message) || 'Network error' } };
    } finally {
      if (tid) clearTimeout(tid);
    }
  }

  const FALLBACK_PROMOS = { CLIPIFY10: 10.0 };
  const LOCAL_PROMO_KEY = 'clipify_local_promos_v1';

  function loadLocalFallback() {
    try { return JSON.parse(localStorage.getItem(LOCAL_CACHE_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function saveLocalFallback(obj) {
    try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(obj)); } catch (_) {}
  }

  function makeStrongSuggestion(base) {
    const clean = (base || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!clean || clean.includes('-')) return '';
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let suffix = '';
    for (let i = 0; i < 15; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    return `${clean}-${suffix}`;
  }

  function validatePassword(pw) {
    const letters = (pw.match(/[a-zA-Z]/g) || []).length >= 5;
    const upper = /[A-Z]/.test(pw);
    const symbol = /[^A-Za-z0-9]/.test(pw);
    return { letters, upper, symbol, valid: letters && upper && symbol };
  }

  function fmtTokens(n) {
    const v = Number(n || 0);
    return Number.isFinite(v) ? v.toFixed(1) : '0.0';
  }

  function saveSession(sess) {
    activeSession = sess;
    try {
      if (sess) localStorage.setItem(SESSION_KEY, JSON.stringify({ username: sess.username, passwordHash: sess.passwordHash, tokens: sess.tokens, ads_watched: sess.ads_watched || 0 }));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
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
      navBtn.innerHTML = activeSession
        ? `<img src="${TOKEN_IMG}" alt="" style="width:18px;height:18px;border-radius:50%;object-fit:cover;"> <span>@${activeSession.username.slice(0, 12)} · ${fmtTokens(activeSession.tokens)}</span>`
        : 'Sign In';
    }
  }

  function downloadCredentialsTxt(username, password) {
    if (!username || !password) return;
    const content = `Username: ${username}\nPassword: ${password}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `clipify-credentials-${username}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function ensureModal() {
    if (document.getElementById('clipifyAcctTokensModal')) return;
    const style = document.createElement('style');
    style.textContent = `
      .cat-backdrop { position: fixed; inset: 0; z-index: 2147483647 !important; display: none; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; background: rgba(0,0,0,0.82); backdrop-filter: blur(12px); }
      .cat-backdrop.open { display: flex; }
      .cat-box { width: 100%; max-width: 500px; max-height: 94vh; overflow-y: auto; background: #121215; border: 1px solid #3f3f46; border-radius: 20px; padding: 28px; color: #fafafa; display: flex; flex-direction: column; gap: 18px; box-shadow: 0 28px 90px rgba(0,0,0,0.88); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; transition: max-width 0.2s ease; box-sizing: border-box; }
      .cat-box.cat-wide { width: 100%; max-width: 1060px; min-height: 82vh; padding: 32px; gap: 22px; }
      .cat-ad-stage { display: none; border: 1px solid #27272a; border-radius: 12px; overflow: hidden; background: #09090b; min-height: 220px; }
      .cat-ad-stage.show { display: block; }
      .cat-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .cat-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .cat-close { width: 34px; height: 34px; padding: 0; line-height: 1; display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; background: #18181b; border: 1px solid #27272a; color: #fafafa; cursor: pointer; font-size: 0.95rem; }
      .cat-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #09090b; padding: 4px; border-radius: 10px; border: 1px solid #27272a; }
      .cat-tab { height: 36px; border-radius: 7px; border: none; background: transparent; color: #a1a1aa; font-weight: 700; font-size: 0.84rem; cursor: pointer; }
      .cat-tab.active { background: #fafafa; color: #09090b; }
      .cat-input { height: 42px; width: 100%; padding: 0 13px; border-radius: 10px; background: #09090b; border: 1px solid #27272a; color: #fafafa; font-size: 0.88rem; outline: none; box-sizing: border-box; }
      .cat-input:focus { border-color: #fafafa; }
      .cat-btn { height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid #27272a; background: #18181b; color: #fafafa; font-weight: 700; font-size: 0.84rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
      .cat-btn:hover { border-color: #52525b; }
      .cat-btn-primary { background: #fafafa; color: #09090b; border-color: #fafafa; }
      .cat-warn { background: rgba(250,204,21,0.08); border: 1px solid rgba(250,204,21,0.28); border-radius: 10px; padding: 11px 13px; font-size: 0.8rem; color: #fde68a; line-height: 1.45; }
      .cat-suggest { display: none; align-items: center; justify-content: space-between; gap: 8px; background: #18181b; border: 1px solid #3f3f46; border-radius: 9px; padding: 8px 10px; font-size: 0.78rem; }
      .cat-suggest.show { display: flex; }
      .cat-rules { display: none; flex-direction: column; gap: 4px; font-size: 0.78rem; color: #a1a1aa; }
      .cat-rule.ok { color: #4ade80; }
      .cat-rule.bad { color: #f87171; }
      .cat-token-hero { background: linear-gradient(135deg, rgba(255,255,255,0.04), rgba(24,24,27,0.98) 60%); border: 1px solid #3f3f46; border-radius: 16px; padding: 22px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
      .cat-token-hero img { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; border: 2px solid #52525b; box-shadow: 0 0 20px rgba(255,255,255,0.08); }
      .cat-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .cat-card { background: #18181b; border: 1px solid #27272a; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; gap: 12px; }
      .cat-stat-pill { font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,0.06); border: 1px solid #27272a; color: #d4d4d8; }
      @media (max-width: 680px) { .cat-grid-2 { grid-template-columns: 1fr; } .cat-box.cat-wide { padding: 18px; } }
    `;
    document.head.appendChild(style);

    const wrap = document.createElement('div');
    wrap.id = 'clipifyAcctTokensModal';
    wrap.className = 'cat-backdrop';
    wrap.innerHTML = `
      <div class="cat-box" role="dialog" aria-modal="true">
        <div class="cat-head">
          <h3 id="catModalTitle" style="margin:0;font-size:1.05rem;">Sign In to Clipify AI</h3>
          <button type="button" class="cat-close" id="catCloseBtn">✕</button>
        </div>

        <div id="catGuestView" style="display:flex;flex-direction:column;gap:11px;">
          <div class="cat-tabs">
            <button type="button" class="cat-tab active" id="catTabLogin">Sign In</button>
            <button type="button" class="cat-tab" id="catTabRegister">Create Account</button>
          </div>
          <div class="cat-warn" id="catWarnBox" style="display:none;">
            <b>Important:</b> Save your username and password. If lost, there won't be access to your account. Create a very strong, unique username and password.
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;font-weight:700;margin-bottom:5px;">Username</label>
            <input type="text" id="catUsername" class="cat-input" placeholder="Enter your username" autocomplete="username">
            <div class="cat-suggest" id="catSuggestBox" style="margin-top:6px;">
              <span>Suggested: <code id="catSuggestText" style="color:#4ade80;font-weight:700;"></code></span>
              <button type="button" class="cat-btn" id="catUseSuggestBtn" style="height:28px;padding:0 10px;font-size:0.74rem;">Use</button>
            </div>
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;font-weight:700;margin-bottom:5px;">Password</label>
            <input type="password" id="catPassword" class="cat-input" placeholder="Enter your password" autocomplete="current-password">
            <div class="cat-rules" id="catRulesBox" style="margin-top:6px;">
              <span class="cat-rule" id="catRuleLen">○ At least 5 letters (a-z / A-Z)</span>
              <span class="cat-rule" id="catRuleUpper">○ At least 1 uppercase / CapsLock letter (A-Z)</span>
              <span class="cat-rule" id="catRuleSym">○ At least 1 symbol (!@#$%^&amp;*…)</span>
            </div>
          </div>
          <div id="catAuthMsg" style="font-size:0.8rem;min-height:18px;"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="cat-btn cat-btn-primary" id="catSubmitBtn" style="flex:1;">Sign In</button>
            <button type="button" class="cat-btn" id="catDlTxtBtn" style="display:none;">Download Username &amp; Password (.txt) ↓</button>
          </div>
        </div>

        <div id="catAccountView" style="display:none;flex-direction:column;gap:16px;">
          <div class="cat-token-hero">
            <div style="display:flex;align-items:center;gap:16px;">
              <img src="${TOKEN_IMG}" alt="Clipify Token">
              <div>
                <div style="font-size:0.74rem;color:#a1a1aa;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;">Clipify Tokens Balance</div>
                <div style="font-size:2.35rem;line-height:1.1;font-weight:900;font-variant-numeric:tabular-nums;" id="catTokenBalance">0.0</div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;">
                  <span style="font-size:0.82rem;color:#d4d4d8;font-weight:600;" id="catAcctUser">@user</span>
                  <span class="cat-stat-pill" id="catAdsWatchedPill">0 ads watched</span>
                  <span class="cat-stat-pill" id="catCloudStatus">Cloud Sync: Checking…</span>
                </div>
              </div>
            </div>
            <button type="button" class="cat-btn" id="catRefreshBtn" style="height:36px;padding:0 14px;font-size:0.8rem;white-space:nowrap;">↻ Sync Balance</button>
          </div>

          <div class="cat-grid-2">
            <div class="cat-card">
              <div>
                <div style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">Watch Ads &amp; Earn Tokens</div>
                <div style="font-size:0.84rem;color:#a1a1aa;line-height:1.45;">Start an ad below, wait for it to finish playing, then click <b style="color:#fafafa;">Claim +0.1 Token</b>. Coins are only awarded after the ad completes.</div>
              </div>
              <div class="cat-ad-stage" id="catAdStage"></div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="cat-btn cat-btn-primary" id="catWatchAdBtn" style="flex:1;height:42px;">Watch Ad (+0.1 Token)</button>
                  <button type="button" class="cat-btn cat-btn-primary" id="catClaimAdBtn" disabled style="flex:1;height:42px;display:none;">Claim +0.1 Token</button>
                </div>
                <div id="catAdStatus" style="font-size:0.8rem;color:#a1a1aa;min-height:18px;"></div>
              </div>
            </div>

            <div class="cat-card">
              <div>
                <div style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">Redeem Promo Code</div>
                <div style="font-size:0.84rem;color:#a1a1aa;line-height:1.45;">Have a Clipify creator or event code? Enter it below to claim instant bonus tokens.</div>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;gap:8px;">
                  <input type="text" id="catPromoInput" class="cat-input" placeholder="Enter promo code">
                  <button type="button" class="cat-btn cat-btn-primary" id="catRedeemBtn" style="white-space:nowrap;height:42px;">Redeem</button>
                </div>
                <div id="catPromoMsg" style="font-size:0.8rem;min-height:18px;"></div>
              </div>
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:8px;border-top:1px solid #27272a;">
            <button type="button" class="cat-btn" id="catLogoutBtn">Sign Out</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    let mode = 'login';
    const $ = (id) => document.getElementById(id);

    function refreshUI() {
      const box = wrap.querySelector('.cat-box');
      if (activeSession) {
        if (box) box.classList.add('cat-wide');
        $('catGuestView').style.display = 'none';
        $('catAccountView').style.display = 'flex';
        $('catModalTitle').textContent = 'Clipify Account & Tokens';
        $('catTokenBalance').textContent = fmtTokens(activeSession.tokens);
        $('catAcctUser').textContent = `@${activeSession.username} · Cross-device synced`;
        if ($('catAdsWatchedPill')) $('catAdsWatchedPill').textContent = `${Number(activeSession.ads_watched || 0)} ads watched`;
      } else {
        if (box) box.classList.remove('cat-wide');
        $('catGuestView').style.display = 'flex';
        $('catAccountView').style.display = 'none';
        const isReg = mode === 'register';
        $('catModalTitle').textContent = isReg ? 'Create Clipify Account' : 'Sign In to Clipify AI';
        $('catWarnBox').style.display = isReg ? 'block' : 'none';
        $('catRulesBox').style.display = isReg ? 'flex' : 'none';
        $('catDlTxtBtn').style.display = isReg ? 'inline-flex' : 'none';
        $('catUsername').placeholder = isReg ? 'e.g. walkingmonkey' : 'Enter your username';
        $('catPassword').placeholder = isReg ? 'At least 5 letters, 1 UPPERCASE, 1 symbol' : 'Enter your password';
        if (!isReg) $('catSuggestBox').classList.remove('show');
      }
      updateBadges();
    }

    function setMode(m) {
      mode = m;
      $('catTabLogin').classList.toggle('active', mode === 'login');
      $('catTabRegister').classList.toggle('active', mode === 'register');
      $('catSubmitBtn').textContent = mode === 'login' ? 'Sign In' : 'Create Account';
      $('catAuthMsg').textContent = '';
      refreshUI();
    }

    $('catCloseBtn').addEventListener('click', () => wrap.classList.remove('open'));
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.classList.remove('open'); });
    $('catTabLogin').addEventListener('click', () => setMode('login'));
    $('catTabRegister').addEventListener('click', () => setMode('register'));

    $('catUsername').addEventListener('input', () => {
      if (mode !== 'register') { $('catSuggestBox').classList.remove('show'); return; }
      const v = $('catUsername').value.trim();
      if (v.length >= 3 && !v.includes('-')) {
        $('catSuggestText').textContent = makeStrongSuggestion(v);
        $('catSuggestBox').classList.add('show');
      } else {
        $('catSuggestBox').classList.remove('show');
      }
    });
    $('catUseSuggestBtn').addEventListener('click', () => {
      const s = $('catSuggestText').textContent;
      if (s) { $('catUsername').value = s; $('catSuggestBox').classList.remove('show'); }
    });
    $('catPassword').addEventListener('input', () => {
      if (mode !== 'register') return;
      const r = validatePassword($('catPassword').value || '');
      const setR = (id, ok, txt) => {
        const el = $(id);
        el.className = 'cat-rule ' + (ok ? 'ok' : 'bad');
        el.textContent = (ok ? '✓ ' : '○ ') + txt;
      };
      setR('catRuleLen', r.letters, 'At least 5 letters (a-z / A-Z)');
      setR('catRuleUpper', r.upper, 'At least 1 uppercase / CapsLock letter (A-Z)');
      setR('catRuleSym', r.symbol, 'At least 1 symbol (!@#$%^&*…)');
    });

    $('catSubmitBtn').addEventListener('click', async () => {
      const u = $('catUsername').value.trim();
      const p = $('catPassword').value;
      const msg = $('catAuthMsg');
      if (!u || !p) { msg.style.color = '#f87171'; msg.textContent = 'Enter both username and password.'; return; }
      const pwHash = await sha256Hex(p);
      $('catSubmitBtn').disabled = true;
      msg.style.color = '#a1a1aa';
      msg.textContent = mode === 'register' ? 'Creating account…' : 'Signing in…';
      try {
        if (mode === 'register') {
          const chk = validatePassword(p);
          if (!chk.valid) { msg.style.color = '#f87171'; msg.textContent = 'Password needs 5+ letters, 1 uppercase letter, and 1 symbol.'; return; }
          const existing = await sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(u)}&select=username`);
          if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
            msg.style.color = '#f87171'; msg.textContent = 'That username is already taken.'; return;
          }
          const ins = await sbFetch('clipify_accounts', {
            method: 'POST',
            headers: { 'Prefer': 'return=representation' },
            body: JSON.stringify({ username: u, password_hash: pwHash, tokens: 0, ads_watched: 0 }),
          });
          if (ins.ok && Array.isArray(ins.data) && ins.data[0]) {
            saveSession({ username: u, passwordHash: pwHash, tokens: Number(ins.data[0].tokens || 0), ads_watched: 0, rawPassword: p });
            downloadCredentialsTxt(u, p);
            refreshUI();
            return;
          }
          if (!ins.ok && (ins.status === 0 || (ins.data && ins.data.code === 'PGRST205'))) {
            const fb = loadLocalFallback();
            if (fb[u]) { msg.style.color = '#f87171'; msg.textContent = 'Username already exists locally.'; return; }
            fb[u] = { passwordHash: pwHash, tokens: 0, ads_watched: 0 };
            saveLocalFallback(fb);
            saveSession({ username: u, passwordHash: pwHash, tokens: 0, ads_watched: 0, rawPassword: p });
            downloadCredentialsTxt(u, p);
            refreshUI();
            return;
          }
          msg.style.color = '#f87171';
          msg.textContent = (ins.data && ins.data.message) || 'Could not create account.';
        } else {
          const res = await sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(u)}&select=username,password_hash,tokens,ads_watched`);
          if (res.ok && Array.isArray(res.data)) {
            const row = res.data[0];
            if (!row || row.password_hash !== pwHash) {
              msg.style.color = '#f87171'; msg.textContent = 'Invalid username or password.'; return;
            }
            saveSession({ username: u, passwordHash: pwHash, tokens: Number(row.tokens || 0), ads_watched: Number(row.ads_watched || 0), rawPassword: p });
            refreshUI();
            return;
          }
          if (!res.ok && (res.status === 0 || (res.data && res.data.code === 'PGRST205'))) {
            const fb = loadLocalFallback();
            const row = fb[u];
            if (!row || row.passwordHash !== pwHash) {
              msg.style.color = '#f87171';
              msg.textContent = (res.data && res.data.code === 'PGRST205')
                ? 'Cloud tables not initialized yet (PGRST205). Run supabase_setup.sql in Supabase SQL Editor for cross-device login.'
                : 'Invalid username or password.';
              return;
            }
            saveSession({ username: u, passwordHash: pwHash, tokens: Number(row.tokens || 0), ads_watched: Number(row.ads_watched || 0), rawPassword: p });
            refreshUI();
            return;
          }
          msg.style.color = '#f87171';
          msg.textContent = 'Sign in failed. Check connection.';
        }
      } finally {
        $('catSubmitBtn').disabled = false;
      }
    });

    $('catDlTxtBtn').addEventListener('click', () => {
      downloadCredentialsTxt($('catUsername').value.trim(), $('catPassword').value);
    });
    $('catLogoutBtn').addEventListener('click', () => {
      saveSession(null);
      $('catUsername').value = '';
      $('catPassword').value = '';
      setMode('login');
    });

    $('catRefreshBtn').addEventListener('click', async () => {
      if (!activeSession) return;
      const res = await sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(activeSession.username)}&select=tokens,ads_watched`);
      if (res.ok && Array.isArray(res.data) && res.data[0]) {
        activeSession.tokens = Number(res.data[0].tokens || 0);
        activeSession.ads_watched = Number(res.data[0].ads_watched || 0);
        saveSession(activeSession);
        refreshUI();
      }
    });

    let adLoadedOk = false;
    let adReadyToClaim = false;

    window.addEventListener('message', (ev) => {
      if (!ev.data || ev.data.type !== 'clipify_ad_status') return;
      if (ev.data.target === 'main') {
        adLoadedOk = !!ev.data.ok;
        if (!adLoadedOk) {
          if (adTimer) { clearInterval(adTimer); adTimer = null; }
          $('catWatchAdBtn').disabled = false;
          $('catClaimAdBtn').disabled = true;
          $('catClaimAdBtn').style.display = 'none';
          $('catAdStatus').style.color = '#f87171';
          $('catAdStatus').textContent = 'Ad failed to load. Check internet connection or disable adblocker.';
        }
      }
    });

    $('catWatchAdBtn').addEventListener('click', () => {
      if (!activeSession || adTimer) return;
      const btn = $('catWatchAdBtn');
      const claimBtn = $('catClaimAdBtn');
      const st = $('catAdStatus');
      const stage = $('catAdStage');
      adLoadedOk = false;
      adReadyToClaim = false;
      btn.disabled = true;
      claimBtn.disabled = true;
      claimBtn.style.display = 'inline-flex';
      stage.classList.add('show');
      stage.innerHTML = `<div style="padding:36px 20px;text-align:center;color:#d4d4d8;font-size:0.86rem;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:190px;gap:8px;"><div style="font-weight:800;font-size:0.98rem;color:#fafafa;">Sponsored Ad Session</div><div id="catAdStageSub" style="color:#a1a1aa;">Connecting to ad network…</div></div>`;

      const old = document.getElementById('clipifyBauvalAdScript');
      if (old) old.remove();
      const s = document.createElement('script');
      s.id = 'clipifyBauvalAdScript';
      s.setAttribute('data-cfasync', 'false');
      s.src = AD_SCRIPT_SRC;
      s.onload = () => {
        adLoadedOk = true;
        const sub = document.getElementById('catAdStageSub');
        if (sub) sub.textContent = 'Sponsored ad active — wait for countdown to claim +0.1 Token.';
      };
      s.onerror = () => {
        adLoadedOk = false;
        if (adTimer) { clearInterval(adTimer); adTimer = null; }
        btn.disabled = false;
        claimBtn.disabled = true;
        claimBtn.style.display = 'none';
        const sub = document.getElementById('catAdStageSub');
        if (sub) sub.textContent = 'Ad blocked or unreachable.';
        st.style.color = '#f87171';
        st.textContent = 'Ad failed to load. Check internet connection or disable adblocker.';
      };
      document.body.appendChild(s);

      let sec = 8;
      st.style.color = '#a1a1aa';
      st.textContent = `Verifying & playing ad… Claim unlocks in ${sec}s`;
      adTimer = setInterval(() => {
        if (!adLoadedOk && sec <= 5) {
          return;
        }
        sec--;
        if (sec > 0) {
          st.textContent = `Ad playing… Claim unlocks in ${sec}s`;
          return;
        }
        clearInterval(adTimer);
        adTimer = null;
        if (!adLoadedOk) {
          st.style.color = '#f87171';
          st.textContent = 'Ad did not finish loading. Cannot claim reward.';
          btn.disabled = false;
          return;
        }
        adReadyToClaim = true;
        claimBtn.disabled = false;
        st.style.color = '#4ade80';
        st.textContent = '✓ Ad completed! Click "Claim +0.1 Token" to collect.';
      }, 1000);
    });

    $('catClaimAdBtn').addEventListener('click', async () => {
      if (!activeSession || !adReadyToClaim) return;
      adReadyToClaim = false;
      const claimBtn = $('catClaimAdBtn');
      const watchBtn = $('catWatchAdBtn');
      const st = $('catAdStatus');
      claimBtn.disabled = true;
      const nextTokens = Number((Number(activeSession.tokens || 0) + 0.1).toFixed(2));
      const nextAds = (activeSession.ads_watched || 0) + 1;
      const fb = loadLocalFallback();
      if (fb[activeSession.username]) {
        fb[activeSession.username].tokens = nextTokens;
        fb[activeSession.username].ads_watched = nextAds;
        saveLocalFallback(fb);
      }
      const uname = activeSession.username;
      activeSession.tokens = nextTokens;
      activeSession.ads_watched = nextAds;
      saveSession(activeSession);
      refreshUI();
      sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(uname)}`, {
        method: 'PATCH',
        body: JSON.stringify({ tokens: nextTokens, ads_watched: nextAds }),
      });
      st.style.color = '#4ade80';
      st.textContent = '✓ +0.1 Token claimed and synced!';
      claimBtn.style.display = 'none';
      watchBtn.disabled = false;
    });

    $('catRedeemBtn').addEventListener('click', async () => {
      if (!activeSession) return;
      const code = ($('catPromoInput').value || '').trim().toUpperCase();
      const pMsg = $('catPromoMsg');
      if (!code) { pMsg.style.color = '#f87171'; pMsg.textContent = 'Enter a promo code.'; return; }
      $('catRedeemBtn').disabled = true;
      try {
        const cRes = await sbFetch(`clipify_promo_codes?code=eq.${encodeURIComponent(code)}&select=code,reward_tokens,active,max_uses,uses`);
        if (!cRes.ok && (cRes.status === 0 || (cRes.data && cRes.data.code === 'PGRST205'))) {
          const reward = FALLBACK_PROMOS[code];
          if (!reward) { pMsg.style.color = '#f87171'; pMsg.textContent = 'Invalid or expired promo code.'; return; }
          let used = {};
          try { used = JSON.parse(localStorage.getItem(LOCAL_PROMO_KEY) || '{}') || {}; } catch (_) {}
          const key = `${activeSession.username}::${code}`;
          if (used[key]) { pMsg.style.color = '#f87171'; pMsg.textContent = 'You already redeemed this promo code.'; return; }
          used[key] = true;
          try { localStorage.setItem(LOCAL_PROMO_KEY, JSON.stringify(used)); } catch (_) {}
          const nextTokens = Number((Number(activeSession.tokens || 0) + reward).toFixed(2));
          const fb = loadLocalFallback();
          if (fb[activeSession.username]) { fb[activeSession.username].tokens = nextTokens; saveLocalFallback(fb); }
          activeSession.tokens = nextTokens;
          saveSession(activeSession);
          refreshUI();
          $('catPromoInput').value = '';
          pMsg.style.color = '#4ade80';
          pMsg.textContent = `✓ Redeemed ${code} (+${fmtTokens(reward)} Tokens)!`;
          return;
        }
        if (!cRes.ok || !Array.isArray(cRes.data) || !cRes.data[0]) {
          pMsg.style.color = '#f87171'; pMsg.textContent = 'Invalid or expired promo code.'; return;
        }
        const promo = cRes.data[0];
        if (!promo.active || (promo.uses || 0) >= (promo.max_uses || 100000)) {
          pMsg.style.color = '#f87171'; pMsg.textContent = 'This promo code is no longer active.'; return;
        }
        const redChk = await sbFetch(`clipify_promo_redemptions?username=eq.${encodeURIComponent(activeSession.username)}&code=eq.${encodeURIComponent(code)}&select=code`);
        if (redChk.ok && Array.isArray(redChk.data) && redChk.data.length > 0) {
          pMsg.style.color = '#f87171'; pMsg.textContent = 'You already redeemed this promo code.'; return;
        }
        await sbFetch('clipify_promo_redemptions', {
          method: 'POST',
          body: JSON.stringify({ username: activeSession.username, code }),
        });
        const reward = Number(promo.reward_tokens || 0);
        const nextTokens = Number((Number(activeSession.tokens || 0) + reward).toFixed(2));
        await sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(activeSession.username)}`, {
          method: 'PATCH',
          body: JSON.stringify({ tokens: nextTokens }),
        });
        await sbFetch(`clipify_promo_codes?code=eq.${encodeURIComponent(code)}`, {
          method: 'PATCH',
          body: JSON.stringify({ uses: (promo.uses || 0) + 1 }),
        });
        activeSession.tokens = nextTokens;
        saveSession(activeSession);
        refreshUI();
        $('catPromoInput').value = '';
        pMsg.style.color = '#4ade80';
        pMsg.textContent = `✓ Redeemed ${code} (+${fmtTokens(reward)} Tokens)!`;
      } finally {
        $('catRedeemBtn').disabled = false;
      }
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
      syncBackdropSidebarOffset();
      refreshUI();
      wrap.classList.add('open');
      if (activeSession && $('catCloudStatus')) {
        sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(activeSession.username)}&select=tokens`).then((r) => {
          const el = $('catCloudStatus');
          if (!el) return;
          if (r.ok) { el.textContent = 'Cloud Sync: Connected'; el.style.color = '#4ade80'; }
          else if (r.data && r.data.code === 'PGRST205') { el.textContent = 'Cloud Sync: Pending SQL setup'; el.style.color = '#a1a1aa'; }
          else { el.textContent = 'Cloud Sync: Offline (Local)'; el.style.color = '#a1a1aa'; }
        });
      }
    };
  }

  let pendingGateCallback = null;
  let gateAdTimer = null;

  function ensureClipGateModal() {
    if (document.getElementById('clipifyClipGateModal')) return;
    ensureModal();
    const g = document.createElement('div');
    g.id = 'clipifyClipGateModal';
    g.className = 'cat-backdrop';
    g.innerHTML = `
      <div class="cat-box" style="max-width:520px;" role="dialog" aria-modal="true">
        <div class="cat-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="${TOKEN_IMG}" alt="Token" width="28" height="28" style="border-radius:50%;object-fit:cover;border:1px solid #3f3f46;">
            <div>
              <h3 style="margin:0;font-size:1.05rem;">Generate Clip</h3>
              <div style="font-size:0.76rem;color:#a1a1aa;">Spend 0.1 Token or watch 1 short ad to start rendering</div>
            </div>
          </div>
          <button type="button" class="cat-close" id="cgCloseBtn">✕</button>
        </div>

        <div class="cat-card" style="gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font-size:0.92rem;font-weight:800;">Option 1 · Spend 0.1 Token</div>
              <div style="font-size:0.78rem;color:#a1a1aa;" id="cgTokenSub">Balance: 0.0 Tokens</div>
            </div>
            <button type="button" class="cat-btn cat-btn-primary" id="cgSpendBtn" style="white-space:nowrap;">Spend 0.1 Token</button>
          </div>
          <div id="cgSpendMsg" style="font-size:0.78rem;color:#f87171;min-height:14px;display:none;"></div>
        </div>

        <div class="cat-card" style="gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font-size:0.92rem;font-weight:800;">Option 2 · Watch 1 Ad (Free)</div>
              <div style="font-size:0.78rem;color:#a1a1aa;">Watch 1 short sponsored ad to unlock generation</div>
            </div>
            <button type="button" class="cat-btn" id="cgWatchAdBtn" style="white-space:nowrap;">Watch 1 Ad</button>
          </div>
          <div id="cgAdMsg" style="font-size:0.78rem;color:#a1a1aa;min-height:16px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(g);

    const closeGate = () => {
      if (gateAdTimer) { clearInterval(gateAdTimer); gateAdTimer = null; }
      g.classList.remove('open');
      pendingGateCallback = null;
    };
    document.getElementById('cgCloseBtn').addEventListener('click', closeGate);
    g.addEventListener('click', (e) => { if (e.target === g) closeGate(); });

    document.getElementById('cgSpendBtn').addEventListener('click', async () => {
      const msg = document.getElementById('cgSpendMsg');
      if (!activeSession) {
        closeGate();
        window.openClipifyTokensModal();
        return;
      }
      const cur = Number(activeSession.tokens || 0);
      if (cur < 0.1) {
        msg.style.display = 'block';
        msg.textContent = 'Not enough tokens (need 0.1). Watch 1 Ad below or redeem a promo code.';
        return;
      }
      const btn = document.getElementById('cgSpendBtn');
      btn.disabled = true;
      msg.style.display = 'none';
      const nextTokens = Number((cur - 0.1).toFixed(2));
      const fb = loadLocalFallback();
      if (fb[activeSession.username]) { fb[activeSession.username].tokens = nextTokens; saveLocalFallback(fb); }
      const uname = activeSession.username;
      activeSession.tokens = nextTokens;
      saveSession(activeSession);
      sbFetch(`clipify_accounts?username=eq.${encodeURIComponent(uname)}`, {
        method: 'PATCH',
        body: JSON.stringify({ tokens: nextTokens }),
      });
      const cb = pendingGateCallback;
      closeGate();
      btn.disabled = false;
      if (typeof cb === 'function') cb();
    });

    document.getElementById('cgWatchAdBtn').addEventListener('click', () => {
      if (gateAdTimer) return;
      const btn = document.getElementById('cgWatchAdBtn');
      const st = document.getElementById('cgAdMsg');
      btn.disabled = true;
      const old = document.getElementById('clipifyBauvalAdScriptGate');
      if (old) old.remove();
      const s = document.createElement('script');
      s.id = 'clipifyBauvalAdScriptGate';
      s.setAttribute('data-cfasync', 'false');
      s.src = AD_SCRIPT_SRC;
      document.body.appendChild(s);

      let sec = 6;
      st.style.color = '#a1a1aa';
      st.textContent = `Ad playing… generation starts in ${sec}s`;
      gateAdTimer = setInterval(() => {
        sec--;
        if (sec > 0) {
          st.textContent = `Ad playing… generation starts in ${sec}s`;
          return;
        }
        clearInterval(gateAdTimer);
        gateAdTimer = null;
        btn.disabled = false;
        const cb = pendingGateCallback;
        closeGate();
        if (typeof cb === 'function') cb();
      }, 1000);
    });
  }

  window.clipifyRequireClipGate = function (onProceed) {
    ensureClipGateModal();
    const g = document.getElementById('clipifyClipGateModal');
    const aside = document.querySelector('aside');
    if (g) g.style.paddingLeft = (aside && window.innerWidth >= 860 && aside.getBoundingClientRect().width > 0) ? (Math.ceil(aside.getBoundingClientRect().right) + 20) + 'px' : '20px';
    pendingGateCallback = onProceed;
    const sub = document.getElementById('cgTokenSub');
    const msg = document.getElementById('cgSpendMsg');
    const adMsg = document.getElementById('cgAdMsg');
    const spendBtn = document.getElementById('cgSpendBtn');
    if (msg) msg.style.display = 'none';
    if (adMsg) adMsg.textContent = '';
    if (activeSession) {
      if (sub) sub.textContent = `@${activeSession.username} · Balance: ${fmtTokens(activeSession.tokens)} Tokens`;
      if (spendBtn) spendBtn.textContent = 'Spend 0.1 Token';
    } else {
      if (sub) sub.textContent = 'Sign in to use tokens (or watch 1 ad for free)';
      if (spendBtn) spendBtn.textContent = 'Sign In to Spend';
    }
    document.getElementById('clipifyClipGateModal').classList.add('open');
  };

  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) activeSession = JSON.parse(raw);
    if (activeSession && activeSession.username === 'demo') {
      activeSession = null;
      localStorage.removeItem(SESSION_KEY);
    }
  } catch (_) {}

  window.openClipifyTokensModal = function () {
    ensureModal();
    window.openClipifyTokensModal();
  };

  document.addEventListener('DOMContentLoaded', () => {
    ensureModal();
    updateBadges();
    document.getElementById('navLoginBtn')?.addEventListener('click', window.openClipifyTokensModal);
    document.getElementById('navAccountTokensLink')?.addEventListener('click', (e) => {
      e.preventDefault();
      window.openClipifyTokensModal();
    });
    document.querySelectorAll('[data-clipify-signin-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.openClipifyTokensModal();
      });
    });
    document.querySelectorAll('[data-clipify-tokens-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.openClipifyTokensModal();
      });
    });
    document.querySelectorAll('[data-clipify-signout-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        saveSession(null);
      });
    });
  });
})();
