/* Clipify AI 7 — Creator Studio v7.0.0 Unified Frontend (W2, W3, W4, W5, W6) */
(function () {
  'use strict';

  const DISCORD_URL = 'https://discord.gg/rtzXTuC42R';
  const isMobileRuntime = () => !!(window.isAndroidApp || window.AndroidBridge || /Android|wv\)/i.test(navigator.userAgent || ''));

  function currentSession() {
    try {
      return JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null') || null;
    } catch (_) {
      return null;
    }
  }

  function currentUser() {
    const s = currentSession();
    if (s && s.username) return String(s.username).trim();
    return '';
  }

  function currentEmail() {
    const s = currentSession();
    if (s && s.email) return String(s.email).trim().toLowerCase();
    try {
      const cu = JSON.parse(localStorage.getItem('clipify_cf_user_v1') || 'null');
      if (cu && cu.email) return String(cu.email).trim().toLowerCase();
    } catch (_) {}
    return '';
  }

  function currentUserId() {
    const s = currentSession();
    if (s && (s.user_id || s.id)) return String(s.user_id || s.id).trim().toLowerCase();
    try {
      const cu = JSON.parse(localStorage.getItem('clipify_cf_user_v1') || 'null');
      if (cu && cu.id) return String(cu.id).trim().toLowerCase();
    } catch (_) {}
    return '';
  }

  function currentJwt() {
    try {
      if (window.ClipifyAuth && typeof window.ClipifyAuth.getToken === 'function') {
        const t = String(window.ClipifyAuth.getToken() || '').trim();
        if (t) return t;
      }
      return String(localStorage.getItem('clipify_cf_jwt_v1') || '').trim();
    } catch (_) {
      return '';
    }
  }

  const ADMIN_EMAIL = 'gauthamnairindia@gmail.com';
  const ADMIN_DISCORD_IDS = new Set(['686526504875982888', 'discord_686526504875982888']);
  const isAdminDiscordId = (raw) => ADMIN_DISCORD_IDS.has(String(raw || '').trim().toLowerCase());

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtLeft(sec) {
    const s = Math.max(0, Number(sec || 0));
    if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h left`;
    if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m left`;
    return `${Math.floor(s / 60)}m ${s % 60}s left`;
  }

  function safeHeaderValue(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    return /^[\x20-\x7E]*$/.test(s) ? s : encodeURIComponent(s);
  }

  function apiHeaders(extra) {
    const u = safeHeaderValue(currentUser());
    const em = safeHeaderValue(currentEmail());
    const uid = safeHeaderValue(currentUserId());
    const jwt = safeHeaderValue(currentJwt());
    return Object.assign({
      'Content-Type': 'application/json',
      'X-Clipify-Platform': isMobileRuntime() ? 'android' : 'windows',
      ...(u ? { 'X-Clipify-User': u } : {}),
      ...(em ? { 'X-Clipify-Email': em } : {}),
      ...(uid ? { 'X-Clipify-User-Id': uid } : {}),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    }, extra || {});
  }

  // -------------------------------------------------------------------------
  // W2: Promote Clips — Unlock (no BETA), Cloud Feed, VIP Indigo Glow, 0.2 Claim Cap 15
  // -------------------------------------------------------------------------
  function initPromoteV7() {
    const overlay = document.getElementById('promoteBetaOverlay');
    const root = document.getElementById('promoteRoot');
    const dash = document.getElementById('promoteDashboard');
    const feed = document.getElementById('promoteClipsFeed');
    const statClips = document.getElementById('promoteStatClips');
    const statLikes = document.getElementById('promoteStatLikes');
    const statComments = document.getElementById('promoteStatComments');
    const lastUpd = document.getElementById('promoteLastUpdated');
    const urlInp = document.getElementById('promoteUrlInput');
    const titleInp = document.getElementById('promoteTitleInput');
    const submitBtn = document.getElementById('promoteSubmitBtn');
    const statusEl = document.getElementById('promoteSubmitStatus');
    const refreshBtn = document.getElementById('promoteRefreshBtn');

    if (!root || !feed) return;

    // Immediately remove BETA overlay & blur
    root.classList.remove('is-locked');
    if (overlay) overlay.remove();
    if (dash) {
      dash.style.filter = 'none';
      dash.style.pointerEvents = 'auto';
    }
    // Strip BETA pill inside Promote header if present
    const hdrBeta = dash?.querySelector('.nav-beta-tag');
    if (hdrBeta) hdrBeta.remove();

    // Relabel stats cleanly for W2 economy
    const statLabels = dash?.querySelectorAll('.promote-stat-label');
    if (statLabels && statLabels.length >= 4) {
      statLabels[0].textContent = 'Active Clips (7d)';
      statLabels[1].textContent = 'Likes Claimed Cap';
      statLabels[2].textContent = 'Your Coins';
      statLabels[3].textContent = 'Promote Cost';
    }
    const costVal = dash?.querySelectorAll('.promote-stat-val')?.[3];
    if (costVal) costVal.textContent = '1.0 Coin';
    if (submitBtn) submitBtn.textContent = 'Promote (1 Coin)';

    let cachedClips = [];
    let activePlat = 'ALL';

    function renderStack() {
      const q = (document.getElementById('promoteSearchInput')?.value || '').trim().toLowerCase();
      const rows = cachedClips.filter((c) => {
        if (activePlat !== 'ALL' && c.platform !== activePlat) return false;
        if (q && !(c.title || '').toLowerCase().includes(q) && !(c.username || '').toLowerCase().includes(q)) return false;
        return true;
      });
      feed.className = 'v7-promote-stack';
      feed.removeAttribute('style');
      if (!rows.length) {
        feed.innerHTML = `<div style="grid-column:1/-1;border:1px dashed #27272a;border-radius:12px;padding:28px;text-align:center;color:#a1a1aa;font-size:0.86rem;">No active promoted clips yet. Be the first to promote a clip for 1 coin!</div>`;
        return;
      }
      feed.innerHTML = rows.map((c) => {
        const vipCls = c.is_vip ? ' is-vip-pinned' : '';
        const thumbHtml = c.thumbnail
          ? `<img class="v7-promote-thumb" src="${esc(c.thumbnail)}" alt="${esc(c.title)}" loading="lazy">`
          : `<div class="v7-promote-thumb" style="display:flex;align-items:center;justify-content:center;color:#71717a;font-size:0.8rem;font-weight:700;">${esc(c.platform || 'CLIP')}</div>`;
        return `
          <article class="v7-promote-card${vipCls}" data-clip-id="${esc(c.id)}">
            ${thumbHtml}
            <div class="v7-promote-meta-row">
              <span class="v7-promote-plat">${esc(c.platform || 'Clip')}</span>
              ${c.is_vip ? `<span class="v7-vip-pin-badge">✦ VIP PINNED 24H</span>` : ''}
              <span style="font-size:0.72rem;color:#71717a;margin-left:auto;">${esc(fmtLeft(c.time_left_sec))}</span>
            </div>
            <div style="font-weight:800;font-size:0.95rem;color:#fafafa;line-height:1.3;">${esc(c.title)}</div>
            <div class="v7-promote-user">Promoted by @${esc(c.username || c.creator || 'Creator')}</div>
            <div class="v7-claim-hint">Like the video for 0.2 coins on ${esc(c.platform || 'the platform')}</div>
            <div class="v7-promote-actions">
              <a class="v7-btn-watch" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Watch / See Video ↗</a>
              <button type="button" class="v7-btn-claim" data-claim-id="${esc(c.id)}" data-ext-url="${esc(c.url)}" ${c.claimed ? 'disabled' : ''}>
                ${c.claimed ? '✓ Claimed 0.2' : 'Like &amp; Claim +0.2'}
              </button>
            </div>
          </article>
        `;
      }).join('');

      feed.querySelectorAll('[data-claim-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const cid = btn.getAttribute('data-claim-id');
          const ext = btn.getAttribute('data-ext-url');
          if (ext) window.open(ext, '_blank', 'noopener,noreferrer');
          btn.disabled = true;
          btn.textContent = 'Claiming…';
          try {
            const r = await fetch(`/api/promote/clips/${encodeURIComponent(cid)}/claim`, {
              method: 'POST',
              headers: apiHeaders(),
              body: JSON.stringify({ username: currentUser() }),
            });
            const d = await r.json();
            if (!r.ok) {
              if (statusEl) statusEl.textContent = d.error || 'Could not claim reward.';
              btn.disabled = r.status === 409;
              btn.textContent = r.status === 409 ? '✓ Claimed 0.2' : 'Like & Claim +0.2';
              return;
            }
            if (statusEl) statusEl.textContent = `Opened video & credited +0.2 coins! Active cap: ${d.active_claims} / ${d.claim_cap}`;
            loadFeed();
          } catch (_) {
            btn.disabled = false;
            btn.textContent = 'Like & Claim +0.2';
          }
        });
      });
    }

    async function loadFeed() {
      try {
        const u = currentUser();
        const r = await fetch(`/api/promote/clips${u ? `?user=${encodeURIComponent(u)}` : ''}`, { headers: apiHeaders() });
        const d = await r.json();
        if (!d.ok) return;
        cachedClips = d.clips || [];
        if (statClips) statClips.textContent = String(cachedClips.length);
        if (statLikes) statLikes.textContent = `${d.active_claims || 0} / ${d.claim_cap || 15}`;
        if (statComments) statComments.textContent = Number(d.coins || 0).toFixed(2);
        if (lastUpd) {
          const syncNote = d.cloud_synced ? 'Cloud synced across all users' : 'Local community mode (sync pending)';
          lastUpd.textContent = `${syncNote} · Auto-expires after 7 days · VIP clips stay pinned at top for 24h`;
        }
        renderStack();
      } catch (_) {}
    }

    // Override submit button to call W2 1-coin promote route (clone removes legacy beta listener cleanly)
    if (submitBtn) {
      const freshBtn = submitBtn.cloneNode(true);
      submitBtn.parentNode.replaceChild(freshBtn, submitBtn);
      freshBtn.addEventListener('click', async () => {
        const url = (urlInp?.value || '').trim();
        const title = (titleInp?.value || '').trim();
        if (!currentUser()) {
          if (statusEl) statusEl.textContent = 'Sign in to your Clipify account first to promote a clip.';
          return;
        }
        if (!url) {
          if (statusEl) statusEl.textContent = 'Paste a YouTube, Instagram, or TikTok clip URL.';
          return;
        }
        freshBtn.disabled = true;
        freshBtn.textContent = 'Promoting…';
        try {
          const r = await fetch('/api/promote/clips', {
            method: 'POST',
            headers: apiHeaders(),
            body: JSON.stringify({ url, title, username: currentUser() }),
          });
          const d = await r.json();
          if (!r.ok) {
            if (statusEl) statusEl.textContent = d.error || 'Could not promote clip.';
          } else {
            if (urlInp) urlInp.value = '';
            if (titleInp) titleInp.value = '';
            if (statusEl) statusEl.textContent = d.is_vip
              ? `Promoted & VIP pinned to top for 24h! Balance: ${Number(d.coins).toFixed(2)} coins`
              : `Promoted for 7 days! Balance: ${Number(d.coins).toFixed(2)} coins`;
            loadFeed();
          }
        } catch (_) {
          if (statusEl) statusEl.textContent = 'Network error while promoting clip.';
        } finally {
          freshBtn.disabled = false;
          freshBtn.textContent = 'Promote (1 Coin)';
        }
      });
    }

    if (refreshBtn) refreshBtn.addEventListener('click', loadFeed);
    document.getElementById('promoteSearchInput')?.addEventListener('input', renderStack);
    document.getElementById('promoteFilterPills')?.querySelectorAll('.promote-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        activePlat = pill.getAttribute('data-plat') || 'ALL';
        document.getElementById('promoteFilterPills')?.querySelectorAll('.promote-pill').forEach((x) => x.classList.toggle('active', x === pill));
        renderStack();
      });
    });

    // Refresh when section opens & initially
    document.getElementById('navPromoteLink')?.addEventListener('click', () => setTimeout(loadFeed, 120));
    loadFeed();
  }

  // -------------------------------------------------------------------------
  // W3: Auto Clipping — Direct Social Link Bars (keeps BETA lock intact!)
  // -------------------------------------------------------------------------
  function initAutoClipDirectLinks() {
    const platforms = [
      { key: 'youtube', drawerId: 'acYtCredsDrawer', infoId: 'acYtAccountInfo', placeholder: 'Paste YouTube channel URL or @handle' },
      { key: 'instagram', drawerId: 'acIgCredsDrawer', infoId: 'acIgAccountInfo', placeholder: 'Paste Instagram profile URL or @handle' },
      { key: 'tiktok', drawerId: 'acTtCredsDrawer', infoId: 'acTtAccountInfo', placeholder: 'Paste TikTok profile URL or @handle' },
    ];
    platforms.forEach((p) => {
      const drawer = document.getElementById(p.drawerId);
      if (!drawer || drawer.dataset.v7Linked === '1') return;
      drawer.dataset.v7Linked = '1';
      // Collapse raw OAuth fields neatly so UI is clean and uncluttered
      const oauthInner = document.createElement('details');
      oauthInner.className = 'v7-oauth-details';
      const summary = document.createElement('summary');
      summary.textContent = 'Advanced OAuth API Credentials (optional)';
      oauthInner.appendChild(summary);
      while (drawer.firstChild) oauthInner.appendChild(drawer.firstChild);

      const box = document.createElement('div');
      box.className = 'v7-direct-link-box';
      box.innerHTML = `
        <div class="v7-direct-link-row">
          <input type="text" id="v7LinkInput_${p.key}" placeholder="${esc(p.placeholder)}" aria-label="${esc(p.key)} profile link">
          <button type="button" id="v7LinkBtn_${p.key}">Connect</button>
        </div>
        <div class="v7-direct-link-status" id="v7LinkStatus_${p.key}">Direct link connection — no API keys needed.</div>
      `;
      drawer.appendChild(box);
      drawer.appendChild(oauthInner);

      const btn = box.querySelector(`#v7LinkBtn_${p.key}`);
      const inp = box.querySelector(`#v7LinkInput_${p.key}`);
      const stEl = box.querySelector(`#v7LinkStatus_${p.key}`);
      const infoEl = document.getElementById(p.infoId);

      btn?.addEventListener('click', async () => {
        const val = (inp?.value || '').trim();
        btn.disabled = true;
        btn.textContent = 'Linking…';
        try {
          const r = await fetch('/api/autoclip/accounts/link', {
            method: 'POST',
            headers: apiHeaders(),
            body: JSON.stringify({ platform: p.key, url: val }),
          });
          const d = await r.json();
          if (!r.ok) {
            if (stEl) { stEl.style.color = '#f87171'; stEl.textContent = d.error || 'Could not link account.'; }
          } else {
            if (stEl) { stEl.style.color = '#4ade80'; stEl.textContent = `✓ Linked ${d.account_name}`; }
            if (infoEl) {
              infoEl.innerHTML = `<strong style="color:#4ade80;">● Connected: ${esc(d.account_name)}</strong> <a href="${esc(d.profile_url)}" target="_blank" rel="noopener" style="color:#a5b4fc;font-size:0.72rem;margin-left:6px;">Open ↗</a>`;
            }
          }
        } catch (_) {
          if (stEl) { stEl.style.color = '#f87171'; stEl.textContent = 'Network error while linking account.'; }
        } finally {
          btn.disabled = false;
          btn.textContent = 'Connect';
        }
      });
    });

    // Hydrate saved direct links ONLY when beta is unlocked (prevents 403 console noise on locked pages)
    fetch('/api/autoclip/beta/status', { headers: apiHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((st) => (st && st.unlocked ? fetch('/api/autoclip/accounts/links', { headers: apiHeaders() }) : null))
      .then((r) => (r && r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !d.links) return;
        for (const p of platforms) {
          const lk = d.links[p.key];
          if (lk && lk.connected) {
            const infoEl = document.getElementById(p.infoId);
            const inp = document.getElementById(`v7LinkInput_${p.key}`);
            const stEl = document.getElementById(`v7LinkStatus_${p.key}`);
            if (inp && lk.profile_url) inp.value = lk.profile_url;
            if (stEl) { stEl.style.color = '#4ade80'; stEl.textContent = `✓ Linked ${lk.account_name}`; }
            if (infoEl) {
              infoEl.innerHTML = `<strong style="color:#4ade80;">● Connected: ${esc(lk.account_name)}</strong>`;
            }
          }
        }
      })
      .catch(() => {});
  }

  // -------------------------------------------------------------------------
  // W4: Cooldown Modal (Countdown + Upgrade VIP + Find a bug 10x + Discord)
  // -------------------------------------------------------------------------
  let cdInterval = null;
  function ensureCooldownModal() {
    let el = document.getElementById('v7CooldownModal');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'v7CooldownModal';
    el.className = 'v7-modal-backdrop';
    el.hidden = true;
    el.innerHTML = `
      <div class="v7-modal-card" role="dialog" aria-modal="true" aria-labelledby="v7CdTitle">
        <div class="v7-modal-title-row">
          <h3 id="v7CdTitle" style="margin:0;font-size:1.05rem;">1-Hour Cooldown Reached</h3>
          <button type="button" class="v7-modal-close" id="v7CdClose" aria-label="Close">&times;</button>
        </div>
        <div style="font-family:monospace;font-size:1.6rem;font-weight:800;color:#fafafa;text-align:center;padding:10px;border:1px solid #27272a;border-radius:10px;background:#070709;" id="v7CdTimer">60:00</div>
        <p style="margin:0;font-size:0.86rem;color:#c7d2fe;background:rgba(49,46,129,0.22);border:1px solid rgba(129,140,248,0.45);padding:10px 12px;border-radius:10px;font-weight:600;text-align:center;">
          Find a bug in the app to get 10x usage
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="v7CdVipBtn" style="flex:1;min-height:42px;border-radius:9px;border:none;background:#fafafa;color:#09090b;font-weight:800;cursor:pointer;">Upgrade to VIP</button>
          <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer" style="flex:1;min-height:42px;border-radius:9px;border:1px solid #6366f1;background:rgba(99,102,241,0.18);color:#e0e7ff;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Join Discord</a>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    el.querySelector('#v7CdClose')?.addEventListener('click', () => { el.hidden = true; if (cdInterval) clearInterval(cdInterval); });
    el.querySelector('#v7CdVipBtn')?.addEventListener('click', () => {
      el.hidden = true;
      document.getElementById('navVipLink')?.click();
    });
    return el;
  }

  window.clipifyShowCooldownModal = function (info) {
    const el = ensureCooldownModal();
    let secs = Math.max(0, Number((info && info.retry_after_sec) || 3600));
    const timerEl = el.querySelector('#v7CdTimer');
    const paint = () => {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      if (timerEl) timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    paint();
    if (cdInterval) clearInterval(cdInterval);
    cdInterval = setInterval(() => {
      secs = Math.max(0, secs - 1);
      paint();
      if (secs === 0) clearInterval(cdInterval);
    }, 1000);
    el.hidden = false;
  };

  // -------------------------------------------------------------------------
  // W5: Strict Owner-Only Admin Dashboard (gauthamnairindia@gmail.com + SHA-256 passcode lock)
  // -------------------------------------------------------------------------
  const ADMIN_PASSCODE_SALT = '16000cd48b356ddca81ce3666bac47f1';
  const ADMIN_PASSCODE_HASH = '752c7bf611b9ce86f29da4e8daca2a77625d583f4f0c969e7288c5c5726e32a9';
  const ADMIN_ROLE_MAP_KEY = 'clipify_mobile_admin_roles_v1';
  const ADMIN_VALID_ROLES = ['normal', 'early_access', 'bug_hunter', 'vip', 'admin'];
  const ADMIN_SPECIAL_ROLES = ['admin', 'vip', 'bug_hunter', 'early_access'];
  const ADMIN_ROLE_PRIORITY = { admin: 4, vip: 3, bug_hunter: 2, early_access: 1, normal: 0 };
  const ADMIN_MAX_ATTEMPTS = 5;
  const ADMIN_COOLDOWN_MS = 30000;

  // Strictly in-memory lock state (NEVER persisted to storage/preferences)
  let adminUnlocked = false;
  let adminFailedAttempts = 0;
  let adminCooldownUntil = 0;
  let adminCooldownTimer = null;
  let lastAdminOwnerEmail = '';

  function pureSha256Hex(str) {
    const utf8 = unescape(encodeURIComponent(str));
    const bytes = [];
    for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
    bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const rrot = (x, n) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);
    for (let i = 0; i < bytes.length; i += 64) {
      for (let t = 0; t < 16; t++) {
        W[t] = (bytes[i + t * 4] << 24) | (bytes[i + t * 4 + 1] << 16) | (bytes[i + t * 4 + 2] << 8) | bytes[i + t * 4 + 3];
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rrot(W[t - 15], 7) ^ rrot(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        const s1 = rrot(W[t - 2], 17) ^ rrot(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0, (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + h) | 0];
    }
    return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  async function verifyAdminPasscode(pin) {
    const clean = String(pin || '').trim();
    if (!/^\d{4}$/.test(clean)) return false;
    const input = `${ADMIN_PASSCODE_SALT}:${clean}`;
    try {
      if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
        const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
        return hex === ADMIN_PASSCODE_HASH;
      }
    } catch (_) {}
    return pureSha256Hex(input) === ADMIN_PASSCODE_HASH;
  }

  function isCurrentUserAdmin() {
    // STRICT owner-only email gate (no Discord-only bypass, no username spoof, no localStorage role bypass)
    const em = currentEmail();
    return em === ADMIN_EMAIL;
  }
  window.ClipifyIsAdminUser = isCurrentUserAdmin;

  function loadLocalRolesMap() {
    try {
      const m = JSON.parse(localStorage.getItem(ADMIN_ROLE_MAP_KEY) || '{}');
      return (m && typeof m === 'object') ? m : {};
    } catch (_) {
      return {};
    }
  }

  function saveLocalRolesMap(m) {
    try { localStorage.setItem(ADMIN_ROLE_MAP_KEY, JSON.stringify(m || {})); } catch (_) {}
  }

  function normalizeRoleBadges(rec) {
    const set = new Set();
    if (rec && Array.isArray(rec.badges)) {
      rec.badges.forEach((b) => {
        const v = String(b || '').trim().toLowerCase();
        if (ADMIN_SPECIAL_ROLES.includes(v)) set.add(v);
      });
    }
    if (rec && rec.role) {
      String(rec.role).replace(/;/g, ',').split(',').forEach((p) => {
        const v = p.trim().toLowerCase();
        if (ADMIN_SPECIAL_ROLES.includes(v)) set.add(v);
      });
    }
    return Array.from(set).sort((a, b) => (ADMIN_ROLE_PRIORITY[b] || 0) - (ADMIN_ROLE_PRIORITY[a] || 0));
  }

  function syncLocalRoleKeys(key, email, badges) {
    const topRole = badges.length ? badges[0] : 'normal';
    try {
      if (!badges.length) {
        localStorage.removeItem('clipify_user_role_' + key);
        localStorage.removeItem('clipify_user_badges_' + key);
        if (email) {
          localStorage.removeItem('clipify_user_role_' + email);
          localStorage.removeItem('clipify_user_badges_' + email);
        }
      } else {
        localStorage.setItem('clipify_user_role_' + key, topRole);
        localStorage.setItem('clipify_user_badges_' + key, JSON.stringify(badges));
        if (email) {
          localStorage.setItem('clipify_user_role_' + email, topRole);
          localStorage.setItem('clipify_user_badges_' + email, JSON.stringify(badges));
        }
      }
    } catch (_) {}
    return topRole;
  }

  function getLocalPrivilegedUsers() {
    const m = loadLocalRolesMap();
    const list = [];
    const seen = new Set();
    Object.values(m).forEach((r) => {
      if (!r || typeof r !== 'object') return;
      const badges = normalizeRoleBadges(r);
      if (!badges.length) return;
      const k = String(r.username || r.email || '').trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      const isOwner = (k === ADMIN_EMAIL || isAdminDiscordId(k) || String(r.email || '').trim().toLowerCase() === ADMIN_EMAIL);
      list.push(Object.assign({}, r, { username: k, role: badges[0], badges, protected: isOwner }));
    });
    // Built-in protected OWNER entries (cannot be revoked)
    [
      { username: ADMIN_EMAIL, email: ADMIN_EMAIL, role: 'admin', badges: ['admin'], protected: true },
      { username: 'discord_686526504875982888', email: '', role: 'admin', badges: ['admin'], protected: true },
    ].forEach((owner) => {
      if (!seen.has(owner.username)) list.unshift(owner);
    });
    return list;
  }

  function lookupLocalUserRecord(rawTarget) {
    const target = String(rawTarget || '').trim().toLowerCase();
    const m = loadLocalRolesMap();
    const row = m[target] || Object.values(m).find((x) => x && String(x.email || '').trim().toLowerCase() === target);
    let badges = normalizeRoleBadges(row);
    const isOwner = (target === ADMIN_EMAIL || isAdminDiscordId(target) || String((row && row.email) || '').trim().toLowerCase() === ADMIN_EMAIL);
    if (!badges.length) {
      if (isOwner) {
        badges = ['admin'];
      } else {
        try {
          const bRaw = localStorage.getItem('clipify_user_badges_' + target);
          if (bRaw) {
            const parsed = JSON.parse(bRaw);
            if (Array.isArray(parsed)) badges = normalizeRoleBadges({ badges: parsed });
          }
          if (!badges.length) {
            const r = String(localStorage.getItem('clipify_user_role_' + target) || '').trim().toLowerCase();
            if (ADMIN_SPECIAL_ROLES.includes(r)) badges = [r];
          }
        } catch (_) {}
      }
    }
    return {
      username: (row && row.username) || target,
      email: (row && row.email) || (target.includes('@') ? target : ''),
      role: badges.length ? badges[0] : 'normal',
      badges,
      protected: isOwner,
    };
  }

  function mutateLocalUserBadge(rawTarget, role, action) {
    const target = String(rawTarget || '').trim().toLowerCase();
    const tEmail = target.includes('@') ? target : '';
    const normRole = String(role || 'normal').trim().toLowerCase();
    const act = String(action || 'add').trim().toLowerCase();
    if (!target) return { ok: false, error: 'Enter a username or Gmail address first.' };
    const isOwner = (target === ADMIN_EMAIL || isAdminDiscordId(target));
    if (isOwner && (act === 'revoke' && normRole === 'admin' || act === 'revoke_all')) {
      return { ok: false, error: 'Built-in OWNER Admin badge cannot be revoked.' };
    }
    if (!ADMIN_VALID_ROLES.includes(normRole) && act !== 'revoke_all') {
      return { ok: false, error: 'Invalid badge role.' };
    }
    const m = loadLocalRolesMap();
    const existing = m[target] || (tEmail ? m[tEmail] : null) || {};
    let badges = normalizeRoleBadges(existing);
    if (act === 'revoke_all' || (act === 'set' && normRole === 'normal')) {
      badges = isOwner ? ['admin'] : [];
    } else if (act === 'revoke') {
      badges = badges.filter((b) => b !== normRole);
      if (isOwner && !badges.includes('admin')) badges.unshift('admin');
    } else if (act === 'add') {
      if (ADMIN_SPECIAL_ROLES.includes(normRole) && !badges.includes(normRole)) badges.push(normRole);
    } else {
      badges = ADMIN_SPECIAL_ROLES.includes(normRole) ? [normRole] : [];
      if (isOwner && !badges.includes('admin')) badges.unshift('admin');
    }
    badges.sort((a, b) => (ADMIN_ROLE_PRIORITY[b] || 0) - (ADMIN_ROLE_PRIORITY[a] || 0));
    const topRole = syncLocalRoleKeys(target, tEmail, badges);
    if (!badges.length) {
      delete m[target];
      if (tEmail) delete m[tEmail];
    } else {
      m[target] = { username: target, email: tEmail, role: topRole, badges, updated_at: Date.now(), updated_by: ADMIN_EMAIL };
    }
    saveLocalRolesMap(m);
    // Optional silent background sync on desktop (never pops errors / never needs ADMIN_API_KEY)
    try {
      if (!isMobileRuntime()) {
        fetch('/api/admin/assign-role', {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({ username: target, email: tEmail, role: normRole, action: act }),
        }).catch(() => {});
      }
    } catch (_) {}
    return { ok: true, username: target, email: tEmail, role: topRole, badges, protected: isOwner };
  }

  function clearAdminCooldownTimer() {
    if (adminCooldownTimer) {
      clearInterval(adminCooldownTimer);
      adminCooldownTimer = null;
    }
  }

  function lockAndCloseAdminModal() {
    adminUnlocked = false;
    clearAdminCooldownTimer();
    const el = document.getElementById('v7AdminModal');
    if (el) el.remove();
  }

  function lockAdminKeepOpen() {
    adminUnlocked = false;
    const el = document.getElementById('v7AdminModal');
    if (el) {
      el.remove();
    }
    if (isCurrentUserAdmin()) {
      openAdminModal();
    }
  }

  function roleDisplay(r) {
    return ({
      admin: 'Admin',
      vip: 'VIP',
      bug_hunter: 'Bug Hunter',
      early_access: 'Early Access',
      normal: 'Normal',
    }[String(r || 'normal').toLowerCase()] || r);
  }

  function renderAdminBadgesHtml(u) {
    const badges = Array.isArray(u.badges) && u.badges.length ? u.badges : (u.role && u.role !== 'normal' ? [u.role] : []);
    if (!badges.length) return '<span style="color:#71717a;font-size:0.72rem;">Normal (no badges)</span>';
    return badges.map((b) => {
      const canRevoke = !(u.protected && b === 'admin');
      return `<span class="v7-badge-pill">
        <span>${esc(roleDisplay(b))}</span>
        ${canRevoke ? `<button type="button" class="v7-badge-revoke-x" data-revoke-badge="${esc(b)}" data-revoke-user="${esc(u.username)}" aria-label="Revoke ${esc(roleDisplay(b))}">&times;</button>` : ''}
      </span>`;
    }).join('');
  }

  function buildUnlockedAdminMarkup() {
    return `
      <div class="v7-modal-card v7-admin-card" role="dialog" aria-modal="true" aria-labelledby="v7AdminTitle">
        <div class="v7-modal-title-row">
          <div style="min-width:0;">
            <h3 id="v7AdminTitle" style="margin:0;font-size:1.02rem;color:#fafafa;">Admin Dashboard</h3>
            <div style="font-size:0.71rem;color:#a1a1aa;word-break:break-word;">${esc(ADMIN_EMAIL)} · Role &amp; Badge Manager</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <button type="button" id="v7AdminLockBtn" class="v7-admin-head-btn">Lock</button>
            <button type="button" class="v7-modal-close" id="v7AdminClose" aria-label="Close">&times;</button>
          </div>
        </div>

        <div class="v7-field">
          <label for="v7AdminUsername">Username or Gmail</label>
          <input type="text" id="v7AdminUsername" placeholder="Enter Gmail (name@gmail.com) or username" autocomplete="off">
        </div>

        <div>
          <div class="v7-admin-section-label">Grant / Revoke Badges</div>
          <div class="v7-admin-quick-grid">
            <button type="button" class="v7-admin-chip-btn" data-quick-add="admin">+ Admin</button>
            <button type="button" class="v7-admin-chip-btn" data-quick-add="vip">+ VIP</button>
            <button type="button" class="v7-admin-chip-btn" data-quick-add="bug_hunter">+ Bug Hunter</button>
            <button type="button" class="v7-admin-chip-btn" data-quick-add="early_access">+ Early Access</button>
          </div>
          <div class="v7-admin-action-row">
            <button type="button" id="v7AdminLookupBtn" class="v7-admin-sec-btn">Lookup Badges</button>
            <button type="button" id="v7AdminRevokeAllBtn" class="v7-admin-danger-btn">Revoke All Badges</button>
          </div>
        </div>

        <div id="v7AdminLookupCard" class="v7-admin-lookup-card" hidden></div>
        <div id="v7AdminMsg" class="v7-admin-status-msg"></div>

        <div class="v7-admin-roles-wrap">
          <div class="v7-admin-roles-head">
            <span class="v7-admin-section-label" style="margin:0;">Assigned Users &amp; Badges</span>
            <button type="button" id="v7AdminRefreshRolesBtn" class="v7-admin-link-btn">Refresh</button>
          </div>
          <div id="v7AdminRolesList" class="v7-admin-roles-list"></div>
        </div>
      </div>
    `;
  }

  function buildLockAdminMarkup() {
    return `
      <div class="v7-modal-card v7-admin-lock-card" role="dialog" aria-modal="true" aria-labelledby="v7AdminTitle">
        <div class="v7-modal-title-row">
          <div style="min-width:0;">
            <h3 id="v7AdminTitle" style="margin:0;font-size:1.02rem;color:#fafafa;">Admin Dashboard Locked</h3>
            <div style="font-size:0.72rem;color:#a1a1aa;">Enter your 4-digit passcode to continue</div>
          </div>
          <button type="button" class="v7-modal-close" id="v7AdminClose" aria-label="Close">&times;</button>
        </div>

        <div class="v7-field">
          <label for="v7AdminPasscodeInput">Passcode</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="password" id="v7AdminPasscodeInput" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="••••" autocomplete="off" style="flex:1;min-width:0;letter-spacing:0.3em;font-size:1.05rem;font-weight:700;text-align:center;">
            <button type="button" id="v7AdminPasscodeToggle" class="v7-admin-sec-btn" style="flex:0 0 auto;min-width:68px;height:40px;">Show</button>
          </div>
        </div>

        <button type="button" id="v7AdminUnlockBtn" class="v7-admin-primary-btn">Unlock</button>
        <div id="v7AdminLockMsg" class="v7-admin-status-msg" style="min-height:18px;"></div>
      </div>
    `;
  }

  function mountUnlockedAdmin(el) {
    // Only called after passcode hash verification succeeds
    el.innerHTML = buildUnlockedAdminMarkup();
    el.querySelector('#v7AdminClose')?.addEventListener('click', lockAndCloseAdminModal);
    el.querySelector('#v7AdminLockBtn')?.addEventListener('click', lockAdminKeepOpen);

    const msgEl = el.querySelector('#v7AdminMsg');
    const lookupCard = el.querySelector('#v7AdminLookupCard');
    const listBox = el.querySelector('#v7AdminRolesList');
    const userInput = el.querySelector('#v7AdminUsername');

    const setMsg = (txt, tone) => {
      if (!msgEl) return;
      msgEl.style.color = tone === 'ok' ? '#fafafa' : (tone === 'err' ? '#fca5a5' : '#a1a1aa');
      msgEl.textContent = txt || '';
    };

    const bindRevoke = (rootNode) => {
      rootNode.querySelectorAll('[data-revoke-badge]').forEach((b) => {
        b.addEventListener('click', () => {
          const u = b.getAttribute('data-revoke-user');
          const r = b.getAttribute('data-revoke-badge');
          const res = mutateLocalUserBadge(u, r, 'revoke');
          if (!res.ok) { setMsg(res.error, 'err'); return; }
          setMsg(`Revoked ${roleDisplay(r)} from ${res.username} (saved locally)`, 'ok');
          try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.refresh) window.ClipifyGlobalChat.refresh(); } catch (_) {}
          renderList();
          if (userInput && userInput.value.trim().toLowerCase() === res.username) renderLookup(res.username);
        });
      });
      rootNode.querySelectorAll('[data-revoke-all-user]').forEach((b) => {
        b.addEventListener('click', () => {
          const u = b.getAttribute('data-revoke-all-user');
          const res = mutateLocalUserBadge(u, 'normal', 'revoke_all');
          if (!res.ok) { setMsg(res.error, 'err'); return; }
          setMsg(`Revoked all removable badges for ${res.username} (saved locally)`, 'ok');
          try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.refresh) window.ClipifyGlobalChat.refresh(); } catch (_) {}
          renderList();
          if (userInput && userInput.value.trim().toLowerCase() === res.username) renderLookup(res.username);
        });
      });
    };

    const renderList = () => {
      if (!listBox) return;
      const users = getLocalPrivilegedUsers();
      listBox.innerHTML = users.map((u) => {
        const label = u.email && u.email !== u.username ? `${u.username} (${u.email})` : u.username;
        return `
          <div class="v7-admin-user-row">
            <div class="v7-admin-user-head">
              <b class="v7-admin-user-name">${esc(label)}</b>
              ${u.protected
                ? '<span class="v7-owner-tag">OWNER</span>'
                : `<button type="button" class="v7-admin-revoke-all-sm" data-revoke-all-user="${esc(u.username)}">Revoke All</button>`}
            </div>
            <div class="v7-badge-row">${renderAdminBadgesHtml(u)}</div>
          </div>`;
      }).join('');
      bindRevoke(listBox);
    };

    const renderLookup = (overrideTarget) => {
      const clean = String(overrideTarget != null ? overrideTarget : (userInput?.value || '')).trim();
      if (!clean) {
        setMsg('Enter a username or Gmail first.', 'err');
        if (lookupCard) lookupCard.hidden = true;
        return;
      }
      const d = lookupLocalUserRecord(clean);
      if (lookupCard) {
        lookupCard.hidden = false;
        lookupCard.innerHTML = `<div style="font-size:0.73rem;color:#a1a1aa;margin-bottom:5px;word-break:break-word;">Active badges for <b style="color:#fafafa;">${esc(d.username)}</b>${d.protected ? ' <span class="v7-owner-tag" style="margin-left:4px;">OWNER</span>' : ''}:</div><div class="v7-badge-row">${renderAdminBadgesHtml(d)}</div>`;
        bindRevoke(lookupCard);
      }
      setMsg(d.badges.length ? `${d.username}: ${d.badges.map(roleDisplay).join(', ')}` : `${d.username}: Normal (no badges)`, 'info');
    };

    el.querySelector('#v7AdminLookupBtn')?.addEventListener('click', () => renderLookup());
    el.querySelector('#v7AdminRefreshRolesBtn')?.addEventListener('click', renderList);
    el.querySelector('#v7AdminRevokeAllBtn')?.addEventListener('click', () => {
      const clean = (userInput?.value || '').trim();
      const res = mutateLocalUserBadge(clean, 'normal', 'revoke_all');
      if (!res.ok) { setMsg(res.error, 'err'); return; }
      setMsg(`Revoked all removable badges for ${res.username} (saved locally)`, 'ok');
      try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.refresh) window.ClipifyGlobalChat.refresh(); } catch (_) {}
      renderList();
      renderLookup(res.username);
    });
    el.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clean = (userInput?.value || '').trim();
        const role = btn.getAttribute('data-quick-add');
        const res = mutateLocalUserBadge(clean, role, 'add');
        if (!res.ok) { setMsg(res.error, 'err'); return; }
        setMsg(`Added ${roleDisplay(role)} to ${res.username} (saved locally)`, 'ok');
        try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.refresh) window.ClipifyGlobalChat.refresh(); } catch (_) {}
        renderList();
        renderLookup(res.username);
      });
    });
    renderList();
  }

  function openAdminModal() {
    // Hard guard: silently ignore any direct/programmatic call for non-owners
    if (!isCurrentUserAdmin()) {
      lockAndCloseAdminModal();
      return;
    }
    adminUnlocked = false;
    clearAdminCooldownTimer();
    const existing = document.getElementById('v7AdminModal');
    if (existing) existing.remove();

    const el = document.createElement('div');
    el.id = 'v7AdminModal';
    el.className = 'v7-modal-backdrop';
    el.innerHTML = buildLockAdminMarkup();
    document.body.appendChild(el);

    el.addEventListener('click', (e) => { if (e.target === el) lockAndCloseAdminModal(); });
    el.querySelector('#v7AdminClose')?.addEventListener('click', lockAndCloseAdminModal);

    const pinInput = el.querySelector('#v7AdminPasscodeInput');
    const toggleBtn = el.querySelector('#v7AdminPasscodeToggle');
    const unlockBtn = el.querySelector('#v7AdminUnlockBtn');
    const lockMsg = el.querySelector('#v7AdminLockMsg');

    const updateCooldownUI = () => {
      const remMs = adminCooldownUntil - Date.now();
      if (remMs > 0) {
        const secs = Math.ceil(remMs / 1000);
        if (pinInput) pinInput.disabled = true;
        if (unlockBtn) unlockBtn.disabled = true;
        if (lockMsg) {
          lockMsg.style.color = '#fca5a5';
          lockMsg.textContent = `Too many attempts. Try again in ${secs}s.`;
        }
        return true;
      }
      clearAdminCooldownTimer();
      if (pinInput) pinInput.disabled = false;
      if (unlockBtn) unlockBtn.disabled = false;
      if (lockMsg && /Too many attempts/i.test(lockMsg.textContent || '')) {
        lockMsg.textContent = '';
      }
      return false;
    };

    if (updateCooldownUI()) {
      adminCooldownTimer = setInterval(updateCooldownUI, 500);
    }

    toggleBtn?.addEventListener('click', () => {
      if (!pinInput) return;
      const isPw = pinInput.type === 'password';
      pinInput.type = isPw ? 'text' : 'password';
      toggleBtn.textContent = isPw ? 'Hide' : 'Show';
      pinInput.focus();
    });

    pinInput?.addEventListener('input', () => {
      const clean = pinInput.value.replace(/\D/g, '').slice(0, 4);
      if (pinInput.value !== clean) pinInput.value = clean;
    });

    const attemptUnlock = async () => {
      if (!isCurrentUserAdmin()) {
        lockAndCloseAdminModal();
        return;
      }
      if (updateCooldownUI()) return;
      const pin = (pinInput?.value || '').trim();
      if (pin.length !== 4) {
        if (lockMsg) { lockMsg.style.color = '#fca5a5'; lockMsg.textContent = 'Enter a 4-digit passcode.'; }
        return;
      }
      if (unlockBtn) unlockBtn.disabled = true;
      const ok = await verifyAdminPasscode(pin);
      if (!isCurrentUserAdmin()) {
        lockAndCloseAdminModal();
        return;
      }
      if (ok) {
        adminUnlocked = true;
        adminFailedAttempts = 0;
        adminCooldownUntil = 0;
        clearAdminCooldownTimer();
        mountUnlockedAdmin(el);
        return;
      }
      adminFailedAttempts += 1;
      if (pinInput) pinInput.value = '';
      if (adminFailedAttempts >= ADMIN_MAX_ATTEMPTS) {
        adminFailedAttempts = 0;
        adminCooldownUntil = Date.now() + ADMIN_COOLDOWN_MS;
        updateCooldownUI();
        clearAdminCooldownTimer();
        adminCooldownTimer = setInterval(updateCooldownUI, 500);
      } else {
        const left = ADMIN_MAX_ATTEMPTS - adminFailedAttempts;
        if (unlockBtn) unlockBtn.disabled = false;
        if (lockMsg) {
          lockMsg.style.color = '#fca5a5';
          lockMsg.textContent = `Incorrect passcode. ${left} attempt${left === 1 ? '' : 's'} remaining.`;
        }
      }
    };

    unlockBtn?.addEventListener('click', attemptUnlock);
    pinInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        attemptUnlock();
      }
    });
    setTimeout(() => { try { if (!pinInput?.disabled) pinInput?.focus(); } catch (_) {} }, 40);
  }
  window.openClipifyAdminPanel = openAdminModal;

  function syncAdminVisibility() {
    const em = currentEmail();
    const isAdmin = isCurrentUserAdmin();
    if (!isAdmin || (lastAdminOwnerEmail && lastAdminOwnerEmail !== em)) {
      lockAndCloseAdminModal();
    }
    lastAdminOwnerEmail = isAdmin ? em : '';

    const existing = document.getElementById('navAdminPanelBtn');
    if (!isAdmin) {
      if (existing) existing.remove();
      if (window.location.hash === '#admin') {
        try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
      }
      return;
    }
    if (existing) return;
    const nav = document.querySelector('aside.sidebar nav');
    if (nav) {
      const btn = document.createElement('a');
      btn.id = 'navAdminPanelBtn';
      btn.href = '#admin';
      btn.className = 'v7-admin-nav-btn';
      btn.innerHTML = '<span>Admin Dashboard</span>';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openAdminModal();
      });
      nav.appendChild(btn);
    }
  }

  // -------------------------------------------------------------------------
  // W6: Master Fix Files Button & Manifest Audit inside #updateModal
  // -------------------------------------------------------------------------
  function initMasterFixFiles() {
    const btnView = document.getElementById('btnViewRelease');
    if (!btnView || document.getElementById('btnMasterFixFiles')) return;
    const fixBtn = document.createElement('button');
    fixBtn.type = 'button';
    fixBtn.id = 'btnMasterFixFiles';
    fixBtn.className = 'quiet-btn';
    fixBtn.style.cssText = 'padding:9px 14px;border-radius:10px;border:1px solid rgba(129,140,248,0.55);background:rgba(49,46,129,0.22);color:#e0e7ff;font-size:12px;font-weight:700;cursor:pointer;';
    fixBtn.textContent = 'Master Fix Files';
    btnView.parentNode.insertBefore(fixBtn, btnView.nextSibling);

    const renderAuditResult = (box, d, noticeHtml = '') => {
      if (!d || !d.ok) {
        box.innerHTML = `<div style="color:#f87171;">Audit failed: ${esc((d && d.error) || 'Unknown error')}</div>`;
        return;
      }
      if (!d.issue_count) {
        box.innerHTML = `
          ${noticeHtml}
          <div style="color:#4ade80;font-weight:800;margin-bottom:6px;">✓ All ${d.checked_count} core files match ${esc(d.version)}</div>
          <div style="font-size:0.78rem;color:#a1a1aa;">No missing, corrupted, or outdated files detected.</div>
        `;
        return;
      }
      box.innerHTML = `
        ${noticeHtml}
        <div style="color:#fbbf24;font-weight:800;margin-bottom:6px;">Found ${d.issue_count} issue(s) across ${d.checked_count} files</div>
        <div style="font-size:0.72rem;color:#a1a1aa;margin-bottom:8px;">
          <strong>STALE</strong> = older version/size · <strong>CORRUPTED</strong> = checksum mismatch · <strong>MISSING</strong> = file not found
        </div>
        <div class="v7-audit-list">
          ${d.issues.map((it) => `
            <div class="v7-audit-item">
              <span>${esc(it.path)}</span>
              <span style="color:#f87171;text-transform:uppercase;">${esc(it.status)}</span>
            </div>
          `).join('')}
        </div>
        <button type="button" id="v7RepairRunBtn" style="margin-top:10px;width:100%;height:38px;border-radius:9px;border:none;background:#fafafa;color:#09090b;font-weight:800;cursor:pointer;">Fix / Repair ${d.issue_count} File(s)</button>
        <div id="v7RepairStatus" style="margin-top:6px;font-size:0.75rem;color:#a1a1aa;"></div>
      `;
      box.querySelector('#v7RepairRunBtn')?.addEventListener('click', async () => {
        const btn = box.querySelector('#v7RepairRunBtn');
        const st = box.querySelector('#v7RepairStatus');
        if (btn) {
          btn.disabled = true;
          btn.style.opacity = '0.65';
          btn.textContent = 'Repairing from verified release package…';
        }
        st.style.color = '#a5b4fc';
        st.textContent = 'Downloading verified release files & checking SHA-256 checksums…';
        try {
          const rr = await fetch('/api/updater/master-repair', {
            method: 'POST',
            headers: apiHeaders(),
            body: JSON.stringify({
              paths: d.issues.map((x) => x.path),
              source_mode: 'release_zip',
              expected_hashes: d.expected_hashes || {},
            }),
          });
          const rd = await rr.json();
          const postAudit = rd.audit || await (await fetch('/api/updater/master-audit', {
            method: 'POST',
            headers: apiHeaders(),
            body: JSON.stringify({}),
          })).json();
          const failedMsg = (rd.failed && rd.failed.length)
            ? `<div style="color:#f87171;font-size:0.76rem;margin-bottom:8px;">Failed: ${esc(rd.failed.map((f) => `${f.path}: ${f.error}`).join(' · '))}</div>`
            : '';
          const restartMsg = rd.restart_required
            ? `<div style="color:#fbbf24;font-size:0.76rem;margin-bottom:8px;">↻ Restart Clipify AI to activate updated Python backend files.</div>`
            : '';
          const summaryMsg = (rd.repaired && rd.repaired.length)
            ? `<div style="color:#4ade80;font-weight:700;font-size:0.8rem;margin-bottom:6px;">✓ Repaired &amp; verified ${rd.repaired.length} file(s).</div>`
            : '';
          renderAuditResult(box, postAudit, summaryMsg + restartMsg + failedMsg);
        } catch (err) {
          if (btn) {
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.textContent = `Fix / Repair ${d.issue_count} File(s)`;
          }
          st.style.color = '#f87171';
          st.textContent = `Repair failed: ${err.message || err}`;
        }
      });
    };

    fixBtn.addEventListener('click', async () => {
      const box = document.getElementById('updateModalContent');
      if (!box) return;
      box.innerHTML = `<div style="color:#a5b4fc;font-weight:700;">Auditing installed files against release manifest…</div>`;
      try {
        const r = await fetch('/api/updater/master-audit', {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({}),
        });
        const d = await r.json();
        renderAuditResult(box, d);
      } catch (e) {
        box.innerHTML = `<div style="color:#f87171;">Audit request error: ${esc(e.message)}</div>`;
      }
    });
  }

  // -------------------------------------------------------------------------
  // AI Video BETA Lock Overlay (same backend code gate as Auto Clipping)
  // -------------------------------------------------------------------------
  function initAiVideoBetaLock() {
    const section = document.getElementById('ai-video');
    if (!section || document.getElementById('v7AiVideoBetaOverlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'v7AiVideoBetaOverlay';
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="v7-aiv-beta-card" role="dialog" aria-labelledby="v7AivBetaTitle">
        <span class="autoclip-beta-badge" style="align-self:flex-start;">BETA ACCESS</span>
        <h2 id="v7AivBetaTitle" style="margin:0;font-size:1.35rem;letter-spacing:-0.02em;">CLIPIFY AI VIDEO</h2>
        <p style="margin:0;font-size:0.86rem;color:#a1a1aa;line-height:1.45;">
          Generate real multi-shot AI videos directly inside Clipify AI 7 — choose between local open-weight models or cloud adapters.
        </p>
        <ul class="v7-aiv-feat-list">
          <li><strong>Local Models (Wan 2.1 / 2.2)</strong> — open-weight T2V &amp; I2V with VRAM checks and resumable Model Manager.</li>
          <li><strong>Cloud Mode (Agnes / BYOK)</strong> — fast cloud video generation with optional custom gateway routing.</li>
          <li><strong>AI Shot-List Planner</strong> — expands one prompt into 3–8 directed shots stitched into a 9:16 MP4.</li>
          <li><strong>OS-Encrypted HF Token &amp; Live Console</strong> — secure token storage, real-time logs, copy/export &amp; retry controls.</li>
        </ul>
        <label class="autoclip-code-label" style="display:flex;flex-direction:column;gap:6px;font-size:0.78rem;color:#d4d4d8;">
          Enter code to access beta features (join Discord for code)
          <div style="display:flex;gap:6px;">
            <input type="password" id="v7AivBetaInput" class="autoclip-code-input" placeholder="Enter private beta access code" autocomplete="off" style="flex:1;height:40px;padding:0 12px;border-radius:9px;background:#060608;border:1px solid #333338;color:#fafafa;">
            <button type="button" id="v7AivBetaShow" class="autoclip-eye-btn" style="height:40px;padding:0 12px;border-radius:9px;background:#18181b;border:1px solid #333338;color:#fafafa;cursor:pointer;">Show</button>
          </div>
        </label>
        <div id="v7AivBetaErr" style="font-size:0.78rem;color:#f87171;" hidden></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="v7AivBetaUnlock" style="flex:1;min-height:42px;border-radius:9px;border:none;background:#fafafa;color:#09090b;font-weight:800;cursor:pointer;">Unlock Beta</button>
          <a href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer" style="flex:1;min-height:42px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Join Discord for Code</a>
        </div>
      </div>
    `;
    section.appendChild(overlay);

    const setState = (unlocked) => {
      section.classList.toggle('v7-aiv-locked', !unlocked);
      overlay.hidden = !!unlocked;
    };

    const syncStatus = () => {
      fetch('/api/autoclip/beta/status', { headers: apiHeaders() })
        .then((r) => (r.ok ? r.json() : { unlocked: false }))
        .then((d) => setState(!!d.unlocked))
        .catch(() => setState(false));
    };

    const inp = overlay.querySelector('#v7AivBetaInput');
    const showBtn = overlay.querySelector('#v7AivBetaShow');
    const errEl = overlay.querySelector('#v7AivBetaErr');
    const unlockBtn = overlay.querySelector('#v7AivBetaUnlock');

    showBtn?.addEventListener('click', () => {
      const isPw = inp.type === 'password';
      inp.type = isPw ? 'text' : 'password';
      showBtn.textContent = isPw ? 'Hide' : 'Show';
    });

    const doUnlock = async () => {
      const code = (inp?.value || '').trim();
      if (!code) {
        errEl.textContent = 'Please enter a beta access code.';
        errEl.hidden = false;
        return;
      }
      unlockBtn.disabled = true;
      unlockBtn.textContent = 'Validating…';
      errEl.hidden = true;
      try {
        const r = await fetch('/api/autoclip/beta/unlock', {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({ code }),
        });
        const d = await r.json();
        if (r.ok && d.unlocked) {
          inp.value = '';
          setState(true);
          // Also unlock Auto Clipping UI if open in same session
          const acBtn = document.getElementById('acBetaUnlockBtn');
          if (acBtn) document.getElementById('navAutoclipLink')?.dispatchEvent(new Event('v7-beta-unlocked'));
        } else {
          errEl.textContent = d.error || 'Invalid beta access code.';
          errEl.hidden = false;
        }
      } catch (_) {
        errEl.textContent = 'Could not verify code right now.';
        errEl.hidden = false;
      } finally {
        unlockBtn.disabled = false;
        unlockBtn.textContent = 'Unlock Beta';
      }
    };

    unlockBtn?.addEventListener('click', doUnlock);
    inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doUnlock(); });
    document.getElementById('navAiVideoLink')?.addEventListener('click', () => setTimeout(syncStatus, 80));
    syncStatus();
  }

  function boot() {
    initPromoteV7();
    initAutoClipDirectLinks();
    initAiVideoBetaLock();
    initMasterFixFiles();
    syncAdminVisibility();
    // Auto-lock and re-evaluate admin visibility on session changes, background, reload, or Escape
    window.addEventListener('storage', syncAdminVisibility);
    window.addEventListener('clipify:sessionChanged', () => {
      lockAndCloseAdminModal();
      syncAdminVisibility();
    });
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#admin' && !isCurrentUserAdmin()) {
        try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
        lockAndCloseAdminModal();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && adminUnlocked) lockAndCloseAdminModal();
    });
    window.addEventListener('pagehide', lockAndCloseAdminModal);
    window.addEventListener('beforeunload', lockAndCloseAdminModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('v7AdminModal')) lockAndCloseAdminModal();
    });
    setInterval(syncAdminVisibility, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
