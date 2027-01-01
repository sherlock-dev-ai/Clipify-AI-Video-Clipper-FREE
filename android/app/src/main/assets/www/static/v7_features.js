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
  // W5: Strict Owner-Only Tabbed Admin Dashboard + Global Roles + Broadcasts + Promos
  // -------------------------------------------------------------------------
  const CF_API_BASE = 'https://db.projectclipzy.workers.dev';
  const ADMIN_PASSCODE_SALT = '16000cd48b356ddca81ce3666bac47f1';
  const ADMIN_PASSCODE_HASH = '752c7bf611b9ce86f29da4e8daca2a77625d583f4f0c969e7288c5c5726e32a9';
  const ADMIN_ROLE_MAP_KEY = 'clipify_mobile_admin_roles_v1';
  const ADMIN_NOTIFS_CACHE_KEY = 'clipify_admin_notifs_cache_v1';
  const ADMIN_PROMOS_CACHE_KEY = 'clipify_admin_promos_cache_v1';
  const USER_NOTIFS_INBOX_KEY = 'clipify_user_notifs_inbox_v1';
  const USER_NOTIF_LAST_ID_KEY = 'clipify_last_seen_notif_id_v1';
  const USER_NOTIF_LAST_AT_KEY = 'clipify_last_seen_notif_at_v1';
  const ADMIN_VALID_ROLES = ['normal', 'early_access', 'bug_hunter', 'vip', 'admin'];
  const ADMIN_SPECIAL_ROLES = ['admin', 'vip', 'bug_hunter', 'early_access'];
  const ADMIN_ROLE_PRIORITY = { admin: 4, vip: 3, bug_hunter: 2, early_access: 1, normal: 0 };
  const ADMIN_MAX_ATTEMPTS = 5;
  const ADMIN_COOLDOWN_MS = 30000;

  // Strictly in-memory lock state (NEVER persisted to storage/preferences)
  let adminUnlocked = false;
  let adminSessionPasscode = '';
  let adminFailedAttempts = 0;
  let adminCooldownUntil = 0;
  let adminCooldownTimer = null;
  let adminActiveTab = 'roles';
  let lastAdminOwnerEmail = '';
  let adminNotifsCache = [];
  let adminPromosCache = [];
  let adminRolesCache = [];
  let adminRolesSyncState = 'idle';
  let adminNotifsSyncState = 'idle';
  let adminPromosSyncState = 'idle';
  let lastLookupRecord = null;
  let adminToastTimer = null;

  function safeParseJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function safeSaveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function isValidHttpsUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return true;
    try {
      const u = new URL(s);
      return u.protocol === 'https:' && !!u.hostname;
    } catch (_) {
      return false;
    }
  }

  function getAppVersionCode() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersionCode === 'function') {
        const n = Number(window.AndroidBridge.getAppVersionCode());
        if (Number.isFinite(n) && n > 0) return n;
      }
      if (window.__clipifyMobileUpdateState && Number(window.__clipifyMobileUpdateState.current_code) > 0) {
        return Number(window.__clipifyMobileUpdateState.current_code);
      }
    } catch (_) {}
    return 72;
  }

  function getOrCreateDeviceId() {
    const KEY = 'clipify_device_id_v1';
    try {
      let id = localStorage.getItem(KEY);
      if (id && id.length >= 8) return id;
      id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(KEY, id);
      return id;
    } catch (_) {
      return 'dev_unknown';
    }
  }
  window.ClipifyGetDeviceId = getOrCreateDeviceId;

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
    return currentEmail() === ADMIN_EMAIL;
  }
  window.ClipifyIsAdminUser = isCurrentUserAdmin;

  function workerAdminHeaders(extra) {
    const jwt = safeHeaderValue(currentJwt());
    const h = {
      'Content-Type': 'application/json',
      'X-Admin-Email': ADMIN_EMAIL,
      ...(adminSessionPasscode ? { 'X-Admin-Passcode': adminSessionPasscode } : {}),
    };
    if (jwt) h.Authorization = `Bearer ${jwt}`;
    return Object.assign(h, extra || {});
  }

  function toEpochMsOrNull(val) {
    if (val == null || val === '') return null;
    if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
    const num = Number(val);
    if (Number.isFinite(num) && num > 1e11) return Math.round(num);
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }

  async function workerAdminFetch(path, opts) {
    const url = `${CF_API_BASE}${path}`;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    try {
      const r = await fetch(url, Object.assign({
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined,
      }, opts || {}, {
        headers: workerAdminHeaders((opts && opts.headers) || {}),
      }));
      const data = await r.json().catch(() => null);
      return { ok: r.ok, status: r.status, data, offline: false };
    } catch (_) {
      return { ok: false, status: 0, data: null, offline: true };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function loadLocalRolesMap() {
    const m = safeParseJson(ADMIN_ROLE_MAP_KEY, {});
    return (m && typeof m === 'object') ? m : {};
  }

  function saveLocalRolesMap(m) {
    safeSaveJson(ADMIN_ROLE_MAP_KEY, m || {});
  }

  function normalizeRoleToken(raw) {
    const v = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (v === 'earlyaccess') return 'early_access';
    if (v === 'bughunter') return 'bug_hunter';
    return v;
  }

  function normalizeRoleBadges(rec) {
    const set = new Set();
    const add = (x) => {
      const v = normalizeRoleToken(x);
      if (ADMIN_SPECIAL_ROLES.includes(v)) set.add(v);
    };
    if (Array.isArray(rec)) rec.forEach(add);
    if (rec && Array.isArray(rec.badges)) rec.badges.forEach(add);
    if (rec && Array.isArray(rec.roles)) {
      rec.roles.forEach((entry) => add(typeof entry === 'object' ? (entry.role || entry.name) : entry));
    }
    if (rec && rec.role) {
      String(rec.role).replace(/;/g, ',').split(',').forEach(add);
    }
    return Array.from(set).sort((a, b) => (ADMIN_ROLE_PRIORITY[b] || 0) - (ADMIN_ROLE_PRIORITY[a] || 0));
  }

  function syncLocalRoleKeys(key, email, badges) {
    const cleanKey = String(key || '').trim().toLowerCase();
    const cleanEm = String(email || '').trim().toLowerCase();
    const topRole = badges.length ? badges[0] : 'normal';
    const keys = [cleanKey, cleanEm].filter(Boolean);
    try {
      keys.forEach((k) => {
        if (!badges.length) {
          localStorage.removeItem('clipify_user_role_' + k);
          localStorage.removeItem('clipify_user_badges_' + k);
        } else {
          localStorage.setItem('clipify_user_role_' + k, topRole);
          localStorage.setItem('clipify_user_badges_' + k, JSON.stringify(badges));
        }
      });
    } catch (_) {}
    return topRole;
  }

  function applyVipStateToNativeAndUi(badges, targetKey) {
    const em = currentEmail();
    const uid = currentUserId();
    const uname = currentUser().toLowerCase();
    const normTarget = String(targetKey || '').trim().toLowerCase();
    const isSelf = !normTarget || [em, uid, uname].filter(Boolean).includes(normTarget);
    if (!isSelf) return;
    const isOwner = em === ADMIN_EMAIL || isAdminDiscordId(uid);
    const hasVip = isOwner || badges.includes('vip') || badges.includes('admin');
    try {
      const accts = safeParseJson('clipify_mobile_vip_accounts_v1', {});
      if (uname && accts && typeof accts === 'object') {
        accts[uname] = Object.assign({}, accts[uname] || {}, { vip_active: hasVip });
        safeSaveJson('clipify_mobile_vip_accounts_v1', accts);
      }
      if (window.AndroidBridge && typeof window.AndroidBridge.setVipAccessFlag === 'function') {
        window.AndroidBridge.setVipAccessFlag(hasVip);
      }
    } catch (_) {}
    try {
      window.dispatchEvent(new CustomEvent('clipify:rolesSynced', { detail: { badges, vip: hasVip } }));
    } catch (_) {}
  }

  // User-facing global role sync: GET /api/roles?user=...
  // In-flight Promise dedupe + 5-min per-user TTL cache (memory + localStorage) to protect Cloudflare D1 quota.
  const ROLE_CACHE_TTL_MS = 5 * 60 * 1000;
  const ROLE_CACHE_LS_KEY = 'clipify_roles_ttl_cache_v1';
  const NOTIF_POLL_TTL_MS = 5 * 60 * 1000;
  const NOTIF_POLL_LS_KEY = 'clipify_notif_last_poll_ts_v1';
  const roleSyncInFlight = new Map();
  const roleSyncMemCache = new Map();
  let notifPollInFlight = null;
  let lastNotifPollMemAt = 0;

  function readRoleCacheEntry(target) {
    const now = Date.now();
    const stripOwner = (entry) => {
      if (!entry || !entry.data) return entry;
      const d = entry.data;
      const cleanArr = (arr) => Array.isArray(arr) ? arr.filter((x) => String(x || '').trim().toLowerCase() !== 'owner') : [];
      return Object.assign({}, entry, {
        data: Object.assign({}, d, {
          badges: cleanArr(d.badges),
          roles: cleanArr(d.roles),
        }),
      });
    };
    const mem = roleSyncMemCache.get(target);
    if (mem && (now - mem.ts) < ROLE_CACHE_TTL_MS) return stripOwner(mem);
    const lsMap = safeParseJson(ROLE_CACHE_LS_KEY, {});
    const lsEntry = lsMap && typeof lsMap === 'object' ? lsMap[target] : null;
    if (lsEntry && Number.isFinite(lsEntry.ts) && (now - lsEntry.ts) < ROLE_CACHE_TTL_MS) {
      const cleaned = stripOwner(lsEntry);
      roleSyncMemCache.set(target, cleaned);
      return cleaned;
    }
    return null;
  }

  function writeRoleCacheEntry(target, data) {
    const entry = { ts: Date.now(), data };
    roleSyncMemCache.set(target, entry);
    try {
      const lsMap = safeParseJson(ROLE_CACHE_LS_KEY, {});
      const next = (lsMap && typeof lsMap === 'object') ? lsMap : {};
      next[target] = entry;
      // Cap cache size cleanly
      const keys = Object.keys(next);
      if (keys.length > 20) {
        keys.sort((a, b) => (next[a]?.ts || 0) - (next[b]?.ts || 0)).slice(0, keys.length - 20).forEach((k) => delete next[k]);
      }
      safeSaveJson(ROLE_CACHE_LS_KEY, next);
    } catch (_) {}
  }

  function seedRoleCacheFromSessionIfAvailable(target) {
    try {
      const s = currentSession();
      if (!s) return null;
      const sem = String(s.email || '').trim().toLowerCase();
      const suid = String(s.user_id || s.id || '').trim().toLowerCase();
      if (target !== sem && target !== suid) return null;
      const hasServerRoles = Array.isArray(s.roles) || Array.isArray(s.badges) || typeof s.is_early_access === 'boolean';
      if (!hasServerRoles) return null;
      const badges = normalizeRoleBadges(s);
      const isProtectedAdmin = (target === ADMIN_EMAIL || isAdminDiscordId(target) || sem === ADMIN_EMAIL);
      if (isProtectedAdmin && !badges.includes('admin')) badges.unshift('admin');
      if (s.is_early_access === true && !badges.includes('early_access')) badges.push('early_access');
      const payload = { ok: true, badges, roles: badges.slice(), is_early_access: Boolean(s.is_early_access), from_session: true };
      writeRoleCacheEntry(target, payload);
      syncLocalRoleKeys(target, sem, badges);
      applyVipStateToNativeAndUi(badges, target);
      return payload;
    } catch (_) {
      return null;
    }
  }

  async function syncUserRolesFromCloud(explicitUser, opts) {
    const options = (opts && typeof opts === 'object') ? opts : {};
    const force = options.force === true;
    const em = currentEmail();
    const uid = currentUserId();
    const uname = currentUser().toLowerCase();
    const target = String(explicitUser || em || uid || uname || '').trim().toLowerCase();
    if (!target) return { ok: false, offline: false, badges: [] };

    if (!force) {
      const cached = readRoleCacheEntry(target);
      if (cached && cached.data) return Object.assign({}, cached.data, { cached: true });
      // Avoid redundant /api/roles call when /api/me already hydrated roles & badges for this user
      if (!explicitUser) {
        const seeded = seedRoleCacheFromSessionIfAvailable(target);
        if (seeded) return Object.assign({}, seeded, { cached: true });
      }
    }

    if (roleSyncInFlight.has(target)) {
      return roleSyncInFlight.get(target);
    }

    const reqPromise = (async () => {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      try {
        const r = await fetch(`${CF_API_BASE}/api/roles?user=${encodeURIComponent(target)}`, {
          method: 'GET',
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (!r.ok) return { ok: false, status: r.status, badges: [] };
        const d = await r.json().catch(() => null);
        if (!d || typeof d !== 'object') return { ok: false, status: r.status, badges: [] };
        const badges = normalizeRoleBadges(d);
        const isProtectedAdmin = (target === ADMIN_EMAIL || isAdminDiscordId(target) || em === ADMIN_EMAIL);
        if (isProtectedAdmin && !badges.includes('admin')) badges.unshift('admin');
        if (d.is_early_access === true && !badges.includes('early_access')) badges.push('early_access');
        syncLocalRoleKeys(target, target.includes('@') ? target : em, badges);
        if (uid && uid !== target) syncLocalRoleKeys(uid, '', badges);
        if (uname && uname !== target) syncLocalRoleKeys(uname, '', badges);
        const result = { ok: true, badges, roles: badges.slice(), is_early_access: Boolean(d.is_early_access), raw: d };
        writeRoleCacheEntry(target, result);
        applyVipStateToNativeAndUi(badges, target);
        // Pure DOM re-render ONLY — NEVER call ClipifyGlobalChat.refresh() here (breaks infinite feedback loop!)
        try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.rerender) window.ClipifyGlobalChat.rerender(); } catch (_) {}
        return result;
      } catch (_) {
        return { ok: false, offline: true, badges: [] };
      } finally {
        if (timer) clearTimeout(timer);
        roleSyncInFlight.delete(target);
      }
    })();

    roleSyncInFlight.set(target, reqPromise);
    return reqPromise;
  }
  window.ClipifySyncUserRoles = syncUserRolesFromCloud;

  function getLocalPrivilegedUsers() {
    const m = loadLocalRolesMap();
    const list = [];
    const seen = new Set();
    Object.values(m).forEach((r) => {
      if (!r || typeof r !== 'object') return;
      const badges = normalizeRoleBadges(r);
      if (!badges.length) return;
      const k = String(r.user_key || r.username || r.email || '').trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      const isOwner = (k === ADMIN_EMAIL || isAdminDiscordId(k) || String(r.email || '').trim().toLowerCase() === ADMIN_EMAIL);
      list.push(Object.assign({}, r, { username: k, user_key: k, role: badges[0], badges, protected: isOwner }));
    });
    [
      { username: ADMIN_EMAIL, user_key: ADMIN_EMAIL, email: ADMIN_EMAIL, role: 'admin', badges: ['admin'], protected: true },
      { username: 'discord_686526504875982888', user_key: 'discord_686526504875982888', email: '', role: 'admin', badges: ['admin'], protected: true },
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
          if (bRaw) badges = normalizeRoleBadges({ badges: JSON.parse(bRaw) });
          if (!badges.length) {
            const r = normalizeRoleToken(localStorage.getItem('clipify_user_role_' + target) || '');
            if (ADMIN_SPECIAL_ROLES.includes(r)) badges = [r];
          }
        } catch (_) {}
      }
    }
    return {
      username: (row && (row.user_key || row.username)) || target,
      user_key: (row && (row.user_key || row.username)) || target,
      email: (row && row.email) || (target.includes('@') ? target : ''),
      role: badges.length ? badges[0] : 'normal',
      badges,
      vip_expires_at: (row && row.vip_expires_at) || null,
      protected: isOwner,
    };
  }

  function computeVipExpiryIso(duration) {
    const d = String(duration || 'lifetime').toLowerCase();
    const daysMap = { '7d': 7, '30d': 30, '90d': 90 };
    if (!daysMap[d]) return null;
    return new Date(Date.now() + daysMap[d] * 86400000).toISOString();
  }

  function formatDurationLabel(d) {
    return ({ '7d': '7d', '30d': '30d', '90d': '90d', lifetime: 'Lifetime' }[String(d || 'lifetime').toLowerCase()] || 'Lifetime');
  }

  function mutateLocalUserBadge(rawTarget, role, action, vipDuration) {
    const target = String(rawTarget || '').trim().toLowerCase();
    const tEmail = target.includes('@') ? target : '';
    const normRole = normalizeRoleToken(role || 'normal');
    const act = String(action || 'add').trim().toLowerCase();
    if (!target) return { ok: false, error: 'Enter a Gmail address or Discord ID first.' };
    const isOwner = (target === ADMIN_EMAIL || isAdminDiscordId(target));
    if (isOwner && ((act === 'revoke' && normRole === 'admin') || act === 'revoke_all')) {
      return { ok: false, error: 'Built-in Admin badge cannot be revoked.' };
    }
    if (!ADMIN_VALID_ROLES.includes(normRole) && act !== 'revoke_all') {
      return { ok: false, error: 'Invalid badge role.' };
    }
    const m = loadLocalRolesMap();
    const existing = m[target] || (tEmail ? m[tEmail] : null) || {};
    let badges = normalizeRoleBadges(existing);
    let vipExp = existing.vip_expires_at || null;
    if (act === 'revoke_all' || (act === 'set' && normRole === 'normal')) {
      badges = isOwner ? ['admin'] : [];
      vipExp = null;
    } else if (act === 'revoke') {
      badges = badges.filter((b) => b !== normRole);
      if (normRole === 'vip') vipExp = null;
      if (isOwner && !badges.includes('admin')) badges.unshift('admin');
    } else if (act === 'add') {
      if (ADMIN_SPECIAL_ROLES.includes(normRole) && !badges.includes(normRole)) badges.push(normRole);
      if (normRole === 'vip') vipExp = computeVipExpiryIso(vipDuration);
    }
    badges.sort((a, b) => (ADMIN_ROLE_PRIORITY[b] || 0) - (ADMIN_ROLE_PRIORITY[a] || 0));
    const topRole = syncLocalRoleKeys(target, tEmail, badges);
    if (!badges.length) {
      delete m[target];
      if (tEmail) delete m[tEmail];
    } else {
      m[target] = {
        username: target,
        user_key: target,
        email: tEmail,
        role: topRole,
        badges,
        vip_expires_at: vipExp,
        updated_at: Date.now(),
        updated_by: ADMIN_EMAIL,
      };
    }
    saveLocalRolesMap(m);
    applyVipStateToNativeAndUi(badges, target);
    return { ok: true, username: target, user_key: target, email: tEmail, role: topRole, badges, vip_expires_at: vipExp, protected: isOwner };
  }

  function clearAdminCooldownTimer() {
    if (adminCooldownTimer) {
      clearInterval(adminCooldownTimer);
      adminCooldownTimer = null;
    }
  }

  function clearAdminToastTimer() {
    if (adminToastTimer) {
      clearTimeout(adminToastTimer);
      adminToastTimer = null;
    }
  }

  let activeAdminSelectCleanup = null;

  function closeAdminSelectMenu() {
    if (typeof activeAdminSelectCleanup === 'function') {
      const fn = activeAdminSelectCleanup;
      activeAdminSelectCleanup = null;
      fn();
      return true;
    }
    const stray = document.getElementById('v7AdminSelectMenu');
    if (stray) { stray.remove(); return true; }
    return false;
  }

  function enhanceAdminSelects(rootEl) {
    const syncers = [];
    if (!rootEl) return () => {};
    rootEl.querySelectorAll('select').forEach((sel) => {
      if (sel.dataset.v7Enhanced === '1') return;
      sel.dataset.v7Enhanced = '1';

      const wrap = document.createElement('div');
      wrap.className = 'v7-select-wrap';
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add('v7-select-native');
      sel.tabIndex = -1;
      sel.setAttribute('aria-hidden', 'true');

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'v7-select-trigger';
      trigger.id = sel.id ? `${sel.id}__trigger` : '';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      if (sel.id) {
        const lbl = rootEl.querySelector(`label[for="${sel.id}"]`);
        if (lbl) {
          if (!lbl.id) lbl.id = `${sel.id}__label`;
          trigger.setAttribute('aria-labelledby', `${lbl.id} ${trigger.id}`);
          lbl.addEventListener('click', (ev) => {
            ev.preventDefault();
            trigger.focus();
            trigger.click();
          });
        }
      }

      const labelSpan = document.createElement('span');
      labelSpan.className = 'v7-select-trigger-label';
      const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chev.setAttribute('viewBox', '0 0 24 24');
      chev.setAttribute('fill', 'none');
      chev.setAttribute('stroke', 'currentColor');
      chev.setAttribute('stroke-width', '2.2');
      chev.setAttribute('stroke-linecap', 'round');
      chev.setAttribute('stroke-linejoin', 'round');
      chev.setAttribute('class', 'v7-select-chevron');
      chev.setAttribute('aria-hidden', 'true');
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('points', '6 9 12 15 18 9');
      chev.appendChild(poly);
      trigger.appendChild(labelSpan);
      trigger.appendChild(chev);
      wrap.appendChild(trigger);

      const syncTrigger = () => {
        const chosen = sel.options[sel.selectedIndex] || sel.options[0];
        labelSpan.textContent = chosen ? chosen.textContent.trim() : 'Select…';
        trigger.disabled = !!sel.disabled;
      };
      syncTrigger();
      sel.addEventListener('change', syncTrigger);
      syncers.push(syncTrigger);

      const openMenu = () => {
        if (sel.disabled) return;
        const alreadyOpen = trigger.classList.contains('is-open');
        closeAdminSelectMenu();
        if (alreadyOpen) return;

        const menu = document.createElement('div');
        menu.id = 'v7AdminSelectMenu';
        menu.className = 'v7-select-menu';
        menu.setAttribute('role', 'listbox');
        menu.dataset.forSelect = sel.id || '';

        Array.from(sel.options).forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'v7-select-option' + (opt.value === sel.value ? ' is-selected' : '');
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');
          btn.dataset.value = opt.value;
          if (opt.disabled) btn.disabled = true;

          const txt = document.createElement('span');
          txt.textContent = opt.textContent.trim();
          btn.appendChild(txt);
          if (opt.value === sel.value) {
            const chk = document.createElement('span');
            chk.className = 'v7-select-check';
            chk.textContent = '✓';
            btn.appendChild(chk);
          }

          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (opt.disabled) return;
            sel.value = opt.value;
            sel.dispatchEvent(new Event('input', { bubbles: true }));
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            syncers.forEach((fn) => fn());
            closeAdminSelectMenu();
            trigger.focus();
          });
          menu.appendChild(btn);
        });

        // Stop clicks/pointerdowns inside menu from ever bubbling to modal backdrop
        menu.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        menu.addEventListener('mousedown', (ev) => ev.stopPropagation());
        menu.addEventListener('click', (ev) => ev.stopPropagation());

        document.body.appendChild(menu);
        trigger.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');

        const positionMenu = () => {
          if (!trigger.isConnected) { closeAdminSelectMenu(); return; }
          const r = trigger.getBoundingClientRect();
          const vw = window.innerWidth || document.documentElement.clientWidth || 360;
          const vh = window.innerHeight || document.documentElement.clientHeight || 800;
          const width = Math.min(Math.max(r.width, 160), vw - 16);
          menu.style.width = `${Math.round(width)}px`;
          const left = Math.max(8, Math.min(r.left, vw - width - 8));
          menu.style.left = `${Math.round(left)}px`;

          const spaceBelow = vh - r.bottom - 10;
          const spaceAbove = r.top - 10;
          const naturalH = Math.min(menu.scrollHeight || 220, 260);
          if (spaceBelow < naturalH && spaceAbove > spaceBelow) {
            const maxH = Math.max(120, Math.min(260, spaceAbove));
            menu.style.maxHeight = `${Math.round(maxH)}px`;
            menu.style.top = 'auto';
            menu.style.bottom = `${Math.round(vh - r.top + 6)}px`;
          } else {
            const maxH = Math.max(120, Math.min(260, spaceBelow));
            menu.style.maxHeight = `${Math.round(maxH)}px`;
            menu.style.bottom = 'auto';
            menu.style.top = `${Math.round(r.bottom + 6)}px`;
          }
        };
        positionMenu();

        const onOutside = (ev) => {
          if (!menu.contains(ev.target) && !trigger.contains(ev.target)) {
            closeAdminSelectMenu();
          }
        };
        const onScrollOrResize = (ev) => {
          if (ev && ev.target && menu.contains(ev.target)) return;
          positionMenu();
        };
        const onKey = (ev) => {
          const items = Array.from(menu.querySelectorAll('.v7-select-option:not(:disabled)'));
          if (!items.length) return;
          const curIdx = items.indexOf(document.activeElement);
          if (ev.key === 'ArrowDown') {
            ev.preventDefault();
            items[(curIdx + 1) % items.length].focus();
          } else if (ev.key === 'ArrowUp') {
            ev.preventDefault();
            items[(curIdx - 1 + items.length) % items.length].focus();
          } else if (ev.key === 'Home') {
            ev.preventDefault();
            items[0].focus();
          } else if (ev.key === 'End') {
            ev.preventDefault();
            items[items.length - 1].focus();
          }
        };

        const bodyEl = rootEl.querySelector('.v7-admin-body');
        setTimeout(() => document.addEventListener('pointerdown', onOutside, true), 0);
        window.addEventListener('resize', onScrollOrResize);
        bodyEl?.addEventListener('scroll', onScrollOrResize, { passive: true });
        menu.addEventListener('keydown', onKey);

        activeAdminSelectCleanup = () => {
          document.removeEventListener('pointerdown', onOutside, true);
          window.removeEventListener('resize', onScrollOrResize);
          bodyEl?.removeEventListener('scroll', onScrollOrResize);
          menu.removeEventListener('keydown', onKey);
          menu.remove();
          trigger.classList.remove('is-open');
          trigger.setAttribute('aria-expanded', 'false');
        };
      };

      trigger.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openMenu();
      });
      trigger.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openMenu();
          const selOpt = document.querySelector('#v7AdminSelectMenu .v7-select-option.is-selected:not(:disabled)')
            || document.querySelector('#v7AdminSelectMenu .v7-select-option:not(:disabled)');
          selOpt?.focus();
        }
      });
    });

    return () => syncers.forEach((fn) => fn());
  }

  function lockAndCloseAdminModal() {
    closeAdminSelectMenu();
    adminUnlocked = false;
    adminSessionPasscode = '';
    clearAdminCooldownTimer();
    clearAdminToastTimer();
    const el = document.getElementById('v7AdminModal');
    if (el) el.remove();
  }

  function lockAdminKeepOpen() {
    adminUnlocked = false;
    adminSessionPasscode = '';
    clearAdminToastTimer();
    const el = document.getElementById('v7AdminModal');
    if (el) el.remove();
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
    }[normalizeRoleToken(r || 'normal')] || r);
  }

  function fmtShortDate(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return String(iso);
    }
  }

  function randomPromoCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const seg = (n) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `CLIP-${seg(4)}-${seg(4)}`;
  }

  function promoRewardSummary(p) {
    const t = String(p.reward_type || 'tokens').toLowerCase();
    const amt = Number(p.token_amount || p.tokens || 0);
    const badge = p.badge_role || p.role || '';
    const dur = p.vip_duration || 'lifetime';
    if (t === 'tokens') return `+${amt || 0} Tokens`;
    if (t === 'vip') return `VIP · ${formatDurationLabel(dur)}`;
    if (t === 'badge') return `Badge: ${roleDisplay(badge || 'early_access')}`;
    if (t === 'bundle') {
      const parts = [];
      if (amt > 0) parts.push(`+${amt} Tokens`);
      if (badge) parts.push(roleDisplay(badge) + (badge === 'vip' ? ` (${formatDurationLabel(dur)})` : ''));
      return `Bundle: ${parts.join(' + ') || 'Custom'}`;
    }
    return 'Reward';
  }

  function promoStatus(p) {
    if (p.expires_at && new Date(p.expires_at).getTime() < Date.now()) return 'expired';
    if (p.active === false || p.status === 'paused') return 'paused';
    return 'active';
  }

  function renderAdminBadgesHtml(u) {
    const badges = Array.isArray(u.badges) && u.badges.length ? u.badges : (u.role && u.role !== 'normal' ? [u.role] : []);
    if (!badges.length) return '<span style="color:#71717a;font-size:0.72rem;">Normal (no badges)</span>';
    return badges.map((b) => {
      const norm = normalizeRoleToken(b);
      if (!norm || norm === 'owner') return '';
      const canRevoke = !(u.protected && norm === 'admin');
      const expNote = (norm === 'vip' && u.vip_expires_at) ? ` · ${fmtShortDate(u.vip_expires_at)}` : '';
      return `<span class="v7-badge-pill is-${esc(norm)}">
        <span class="v7-badge-dot" aria-hidden="true"></span>
        <span>${esc(roleDisplay(norm))}${esc(expNote)}</span>
        ${canRevoke ? `<button type="button" class="v7-badge-revoke-x" data-revoke-badge="${esc(norm)}" data-revoke-user="${esc(u.username || u.user_key)}" title="Remove ${esc(roleDisplay(norm))}" aria-label="Remove ${esc(roleDisplay(norm))}">&times;</button>` : ''}
      </span>`;
    }).join('');
  }

  function attachSafeBackdropClose(backdropEl, onClose) {
    let downOnBackdrop = false;
    const markDown = (e) => { downOnBackdrop = (e.target === backdropEl); };
    backdropEl.addEventListener('pointerdown', markDown);
    backdropEl.addEventListener('mousedown', markDown);
    backdropEl.addEventListener('click', (e) => {
      if (downOnBackdrop && e.target === backdropEl) onClose();
      downOnBackdrop = false;
    });
  }

  function buildLockAdminMarkup() {
    return `
      <div class="v7-admin-lock-card" role="dialog" aria-modal="true" aria-labelledby="v7AdminTitle">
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
            <input type="password" id="v7AdminPasscodeInput" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="••••" autocomplete="off" style="flex:1;min-width:0;letter-spacing:0.3em;font-size:1.08rem;font-weight:800;text-align:center;">
            <button type="button" id="v7AdminPasscodeToggle" class="v7-admin-sec-btn" style="flex:0 0 auto;min-width:68px;height:40px;">Show</button>
          </div>
        </div>

        <button type="button" id="v7AdminUnlockBtn" class="v7-admin-primary-btn">Unlock</button>
        <div id="v7AdminLockMsg" class="v7-admin-status-msg" style="min-height:18px;"></div>
      </div>
    `;
  }

  function buildUnlockedAdminMarkup() {
    return `
      <div class="v7-admin-card" role="dialog" aria-modal="true" aria-labelledby="v7AdminTitle">
        <div class="v7-admin-sticky-top">
          <div class="v7-modal-title-row">
            <div style="min-width:0;display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <h3 id="v7AdminTitle" style="margin:0;font-size:1.02rem;color:#fafafa;">Admin Dashboard</h3>
              </div>
              <div style="font-size:0.7rem;color:#a1a1aa;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(ADMIN_EMAIL)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <button type="button" id="v7AdminLockBtn" class="v7-admin-head-btn">Lock</button>
              <button type="button" class="v7-modal-close" id="v7AdminClose" aria-label="Close">&times;</button>
            </div>
          </div>
          <div class="v7-admin-tabs" role="tablist" aria-label="Admin sections">
            <button type="button" role="tab" class="v7-admin-tab" data-admin-tab="roles" aria-selected="true">Users &amp; Badges</button>
            <button type="button" role="tab" class="v7-admin-tab" data-admin-tab="notifs" aria-selected="false">Notifications</button>
            <button type="button" role="tab" class="v7-admin-tab" data-admin-tab="promos" aria-selected="false">Promo Codes</button>
          </div>
        </div>

        <div id="v7AdminToast" class="v7-admin-toast" hidden></div>

        <div class="v7-admin-body">
          <!-- TAB 1: USERS & BADGES -->
          <section id="v7AdminTabRoles" data-admin-panel="roles" style="display:flex;flex-direction:column;gap:12px;">
            <div class="v7-admin-panel-box">
              <div class="v7-admin-label-row">
                <span class="v7-admin-section-label">Lookup &amp; Manage User</span>
                <span id="v7AdminRolesSyncPill" class="v7-admin-sync-pill">Checking…</span>
              </div>
              <div class="v7-field">
                <label for="v7AdminUsername">Email or Discord ID</label>
                <div class="v7-admin-input-row">
                  <input type="text" id="v7AdminUsername" placeholder="name@gmail.com or Discord ID" autocomplete="off">
                  <button type="button" id="v7AdminLookupBtn" class="v7-admin-sec-btn" style="flex:0 0 auto;min-width:78px;">Lookup</button>
                </div>
              </div>
              <div class="v7-field">
                <label for="v7AdminVipDuration">VIP Duration (when adding + VIP)</label>
                <select id="v7AdminVipDuration">
                  <option value="lifetime">Lifetime</option>
                  <option value="7d">7 days</option>
                  <option value="30d">30 days</option>
                  <option value="90d">90 days</option>
                </select>
              </div>
              <div class="v7-admin-quick-grid">
                <button type="button" class="v7-admin-chip-btn" data-quick-add="admin">+ Admin</button>
                <button type="button" class="v7-admin-chip-btn" data-quick-add="vip">+ VIP</button>
                <button type="button" class="v7-admin-chip-btn" data-quick-add="bug_hunter">+ Bug Hunter</button>
                <button type="button" class="v7-admin-chip-btn" data-quick-add="early_access">+ Early Access</button>
              </div>
              <div id="v7AdminRevokeAllWrap" class="v7-admin-action-row">
                <button type="button" id="v7AdminRevokeAllBtn" class="v7-admin-danger-btn">Revoke All Badges</button>
              </div>
              <div id="v7AdminLookupCard" class="v7-admin-lookup-card" hidden></div>
            </div>

            <div class="v7-admin-roles-wrap">
              <div class="v7-admin-roles-head">
                <span class="v7-admin-section-label">Assigned Users &amp; Badges</span>
                <button type="button" id="v7AdminRefreshRolesBtn" class="v7-admin-link-btn">Refresh</button>
              </div>
              <div id="v7AdminRolesList" class="v7-admin-roles-list"></div>
            </div>
          </section>

          <!-- TAB 2: WHOLE-APP NOTIFICATIONS -->
          <section id="v7AdminTabNotifs" data-admin-panel="notifs" hidden style="display:flex;flex-direction:column;gap:12px;">
            <div class="v7-admin-panel-box">
              <div class="v7-admin-label-row">
                <span class="v7-admin-section-label">Broadcast Composer</span>
                <span id="v7AdminNotifsSyncPill" class="v7-admin-sync-pill">Checking…</span>
              </div>
              <div class="v7-field">
                <div class="v7-admin-label-row">
                  <label for="v7NotifTitle">Title</label>
                  <span class="v7-admin-counter" id="v7NotifTitleCount">0/60</span>
                </div>
                <input type="text" id="v7NotifTitle" maxlength="60" placeholder="e.g. Clipify v7.1 Update Live">
              </div>
              <div class="v7-field">
                <div class="v7-admin-label-row">
                  <label for="v7NotifMessage">Message</label>
                  <span class="v7-admin-counter" id="v7NotifMsgCount">0/240</span>
                </div>
                <textarea id="v7NotifMessage" class="v7-admin-textarea" maxlength="240" placeholder="Write the broadcast shown to all Clipify users…"></textarea>
              </div>
              <div class="v7-admin-row-2">
                <div class="v7-field">
                  <label for="v7NotifType">Type</label>
                  <select id="v7NotifType">
                    <option value="info">Info</option>
                    <option value="update">Update</option>
                    <option value="promo">Promo</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div class="v7-field">
                  <label for="v7NotifPlatform">Target Platform</label>
                  <select id="v7NotifPlatform">
                    <option value="all">All</option>
                    <option value="android">Android</option>
                    <option value="desktop">Desktop</option>
                  </select>
                </div>
              </div>
              <div class="v7-admin-row-2">
                <div class="v7-field">
                  <label for="v7NotifCtaLabel">CTA Label (optional)</label>
                  <input type="text" id="v7NotifCtaLabel" maxlength="32" placeholder="e.g. Update Now">
                </div>
                <div class="v7-field">
                  <label for="v7NotifCtaUrl">CTA URL (https:// only)</label>
                  <input type="url" id="v7NotifCtaUrl" placeholder="https://github.com/...">
                </div>
              </div>
              <div class="v7-admin-row-2">
                <div class="v7-field">
                  <label for="v7NotifMinVer">Min Version Code (opt)</label>
                  <input type="number" id="v7NotifMinVer" min="1" step="1" placeholder="e.g. 70">
                </div>
                <div class="v7-field">
                  <label for="v7NotifExpires">Expiry (optional)</label>
                  <input type="datetime-local" id="v7NotifExpires">
                </div>
              </div>

              <div>
                <div class="v7-admin-section-label" style="margin-bottom:5px;">Live Preview</div>
                <div id="v7NotifPreview" class="v7-notif-preview"></div>
              </div>

              <button type="button" id="v7NotifSendBtn" class="v7-admin-primary-btn">Send Notification</button>
            </div>

            <div class="v7-admin-roles-wrap">
              <div class="v7-admin-roles-head">
                <span class="v7-admin-section-label">Sent Notifications History</span>
                <button type="button" id="v7AdminRefreshNotifsBtn" class="v7-admin-link-btn">Refresh</button>
              </div>
              <div id="v7AdminNotifsList" class="v7-admin-items-list"></div>
            </div>
          </section>

          <!-- TAB 3: PROMO CODES -->
          <section id="v7AdminTabPromos" data-admin-panel="promos" hidden style="display:flex;flex-direction:column;gap:12px;">
            <div class="v7-admin-panel-box">
              <div class="v7-admin-label-row">
                <span class="v7-admin-section-label">Create Promo Code</span>
                <span id="v7AdminPromosSyncPill" class="v7-admin-sync-pill">Checking…</span>
              </div>
              <div class="v7-field">
                <label for="v7PromoCodeInput">Code (A–Z, 0–9, _, -, 3–32 chars)</label>
                <div class="v7-admin-input-row">
                  <input type="text" id="v7PromoCodeInput" maxlength="32" placeholder="CLIP-2027-VIP" autocomplete="off" style="text-transform:uppercase;font-family:ui-monospace,SFMono-Regular,monospace;font-weight:700;">
                  <button type="button" id="v7PromoGenBtn" class="v7-admin-sec-btn" style="flex:0 0 auto;min-width:86px;">Generate</button>
                </div>
              </div>
              <div class="v7-field">
                <label for="v7PromoRewardType">Reward Type</label>
                <select id="v7PromoRewardType">
                  <option value="tokens">Tokens</option>
                  <option value="vip">VIP Access</option>
                  <option value="badge">Badge</option>
                  <option value="bundle">Bundle (Tokens + Badge/VIP)</option>
                </select>
              </div>

              <div id="v7PromoTokenGroup" class="v7-field">
                <label for="v7PromoTokenAmount">Token Amount</label>
                <input type="number" id="v7PromoTokenAmount" min="0.1" step="0.1" value="5" placeholder="e.g. 1, 5, 10, 25">
              </div>

              <div id="v7PromoBadgeGroup" class="v7-field" hidden>
                <label for="v7PromoBadgeRole">Badge Role</label>
                <select id="v7PromoBadgeRole">
                  <option value="vip">VIP</option>
                  <option value="early_access">Early Access</option>
                  <option value="bug_hunter">Bug Hunter</option>
                  <option value="admin" disabled>Admin (enable override below)</option>
                </select>
                <label class="v7-admin-toggle-row" style="margin-top:4px;">
                  <input type="checkbox" id="v7PromoAllowAdmin">
                  <span>Allow selecting <b>ADMIN</b> badge (dangerous)</span>
                </label>
                <div id="v7PromoAdminWarn" class="v7-admin-warn-box" hidden>
                  Warning: Anyone who redeems this code receives full Admin badge privileges. Double-check max uses and expiry.
                </div>
              </div>

              <div id="v7PromoVipDurGroup" class="v7-field" hidden>
                <label for="v7PromoVipDuration">VIP Duration</label>
                <select id="v7PromoVipDuration">
                  <option value="7d">7 days</option>
                  <option value="30d" selected>30 days</option>
                  <option value="90d">90 days</option>
                  <option value="lifetime">Lifetime</option>
                </select>
              </div>

              <div class="v7-admin-row-2">
                <div class="v7-field">
                  <label for="v7PromoMaxUses">Max Total Uses (blank = ∞)</label>
                  <input type="number" id="v7PromoMaxUses" min="1" step="1" placeholder="Unlimited">
                </div>
                <div class="v7-field">
                  <label for="v7PromoExpires">Expiry (optional)</label>
                  <input type="datetime-local" id="v7PromoExpires">
                </div>
              </div>

              <label class="v7-admin-toggle-row">
                <input type="checkbox" id="v7PromoOnePerUser" checked>
                <span>1 redemption per user / device</span>
              </label>

              <div class="v7-field">
                <label for="v7PromoNote">Internal Note (optional)</label>
                <input type="text" id="v7PromoNote" maxlength="100" placeholder="e.g. Discord giveaway Jan 2027">
              </div>

              <button type="button" id="v7PromoCreateBtn" class="v7-admin-primary-btn">Create Promo Code</button>
            </div>

            <div class="v7-admin-roles-wrap">
              <div class="v7-admin-roles-head">
                <span class="v7-admin-section-label">Existing Promo Codes</span>
                <button type="button" id="v7AdminRefreshPromosBtn" class="v7-admin-link-btn">Refresh</button>
              </div>
              <div id="v7AdminPromosList" class="v7-admin-items-list"></div>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function setSyncPill(pillEl, state, label) {
    if (!pillEl) return;
    pillEl.classList.remove('is-live', 'is-offline');
    if (state === 'live') pillEl.classList.add('is-live');
    if (state === 'offline') pillEl.classList.add('is-offline');
    pillEl.textContent = label;
  }

  function mountInlineConfirm(container, label, onConfirm, onCancel) {
    if (!container) return;
    const prevHtml = container.innerHTML;
    container.innerHTML = `<span class="v7-admin-inline-confirm"><span>${esc(label)}</span><button type="button" class="v7-admin-sm-btn is-danger" data-cf-yes>Confirm</button><button type="button" class="v7-admin-sm-btn" data-cf-no>Cancel</button></span>`;
    container.querySelector('[data-cf-yes]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onConfirm();
    });
    container.querySelector('[data-cf-no]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof onCancel === 'function') onCancel();
      else container.innerHTML = prevHtml;
    });
  }

  function mountUnlockedAdmin(el) {
    // Only called after passcode hash verification succeeds
    el.innerHTML = buildUnlockedAdminMarkup();
    el.querySelector('#v7AdminClose')?.addEventListener('click', lockAndCloseAdminModal);
    el.querySelector('#v7AdminLockBtn')?.addEventListener('click', lockAdminKeepOpen);

    const toastEl = el.querySelector('#v7AdminToast');
    const showToast = (msg, tone) => {
      if (!toastEl) return;
      clearAdminToastTimer();
      toastEl.hidden = false;
      toastEl.className = `v7-admin-toast ${tone === 'err' ? 'is-err' : (tone === 'warn' ? 'is-warn' : 'is-ok')}`;
      toastEl.textContent = msg;
      adminToastTimer = setTimeout(() => { if (toastEl) toastEl.hidden = true; }, 4200);
    };

    const setBusy = (btn, busy, idleText, busyText) => {
      if (!btn) return;
      btn.disabled = !!busy;
      btn.innerHTML = busy ? `<span class="v7-admin-spinner" aria-hidden="true"></span><span>${esc(busyText || 'Working…')}</span>` : esc(idleText);
    };

    // Tab switching
    const switchTab = (tabId) => {
      closeAdminSelectMenu();
      adminActiveTab = tabId;
      el.querySelectorAll('[data-admin-tab]').forEach((t) => {
        const active = t.getAttribute('data-admin-tab') === tabId;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      el.querySelectorAll('[data-admin-panel]').forEach((p) => {
        const active = p.getAttribute('data-admin-panel') === tabId;
        p.hidden = !active;
        p.style.display = active ? 'flex' : 'none';
      });
    };
    el.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-admin-tab')));
    });
    switchTab(adminActiveTab || 'roles');

    // ==================== TAB 1: USERS & BADGES ====================
    const rolesPill = el.querySelector('#v7AdminRolesSyncPill');
    const lookupCard = el.querySelector('#v7AdminLookupCard');
    const listBox = el.querySelector('#v7AdminRolesList');
    const userInput = el.querySelector('#v7AdminUsername');
    const vipDurSel = el.querySelector('#v7AdminVipDuration');
    const revokeAllWrap = el.querySelector('#v7AdminRevokeAllWrap');

    const renderRevokeAllButton = () => {
      if (!revokeAllWrap) return;
      revokeAllWrap.innerHTML = '<button type="button" id="v7AdminRevokeAllBtn" class="v7-admin-danger-btn">Revoke All Badges</button>';
      revokeAllWrap.querySelector('#v7AdminRevokeAllBtn')?.addEventListener('click', () => {
        const clean = (userInput?.value || '').trim().toLowerCase();
        if (!clean) { showToast('Enter a Gmail or Discord ID first.', 'err'); return; }
        mountInlineConfirm(revokeAllWrap, `Revoke all for ${clean}?`, () => {
          doRevokeAll(clean).finally(renderRevokeAllButton);
        }, renderRevokeAllButton);
      });
    };

    const mergeWithProtectedOwners = (rows) => {
      const list = Array.isArray(rows) ? rows.slice() : [];
      const seen = new Set();
      const out = [];
      list.forEach((r) => {
        if (!r || typeof r !== 'object') return;
        const k = String(r.user_key || r.username || r.email || '').trim().toLowerCase();
        if (!k || seen.has(k)) return;
        seen.add(k);
        const badges = normalizeRoleBadges(r);
        const isOwner = (k === ADMIN_EMAIL || isAdminDiscordId(k) || String(r.email || '').trim().toLowerCase() === ADMIN_EMAIL);
        if (isOwner && !badges.includes('admin')) badges.unshift('admin');
        if (!badges.length && !isOwner) return;
        out.push(Object.assign({}, r, { username: k, user_key: k, badges, protected: isOwner }));
      });
      [
        { username: ADMIN_EMAIL, user_key: ADMIN_EMAIL, email: ADMIN_EMAIL, role: 'admin', badges: ['admin'], protected: true },
        { username: 'discord_686526504875982888', user_key: 'discord_686526504875982888', email: '', role: 'admin', badges: ['admin'], protected: true },
      ].forEach((owner) => {
        if (!seen.has(owner.username)) out.unshift(owner);
      });
      return out;
    };

    const renderRolesList = (rows) => {
      if (!listBox) return;
      const merged = mergeWithProtectedOwners(rows);
      adminRolesCache = merged;
      listBox.innerHTML = merged.map((u) => {
        const key = String(u.user_key || u.username || '').trim().toLowerCase();
        const label = u.email && u.email !== key ? `${key} (${u.email})` : key;
        return `
          <div class="v7-admin-user-row" data-role-row="${esc(key)}">
            <div class="v7-admin-user-head">
              <b class="v7-admin-user-name">${esc(label)}</b>
              <div class="v7-admin-item-actions" data-row-revoke-wrap="${esc(key)}">
                ${u.protected
                  ? ''
                  : `<button type="button" class="v7-admin-sm-btn is-danger" data-row-revoke-all="${esc(key)}">Revoke All</button>`}
              </div>
            </div>
            <div class="v7-badge-row">${renderAdminBadgesHtml(u)}</div>
          </div>`;
      }).join('');
      bindBadgeActions(listBox);
    };

    const renderLookupCard = (rec) => {
      lastLookupRecord = rec;
      if (!lookupCard || !rec) return;
      lookupCard.hidden = false;
      const key = String(rec.user_key || rec.username || '').trim().toLowerCase();
      lookupCard.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <span style="font-size:0.73rem;color:#a1a1aa;word-break:break-word;">Active badges for <b style="color:#fafafa;">${esc(key)}</b></span>
        </div>
        <div class="v7-badge-row">${renderAdminBadgesHtml(rec)}</div>
        ${rec.hardcoded_ea_note ? '<div style="margin-top:6px;font-size:0.69rem;color:#fcd34d;">Hardcoded Early Access tester on server</div>' : ''}
      `;
      bindBadgeActions(lookupCard);
    };

    const loadRolesFromWorker = async (silent) => {
      setSyncPill(rolesPill, 'loading', 'Syncing…');
      const res = await workerAdminFetch('/api/admin/roles', { method: 'GET' });
      if (res.ok && res.data) {
        adminRolesSyncState = 'live';
        setSyncPill(rolesPill, 'live', 'Worker Live');
        const rows = Array.isArray(res.data) ? res.data : (res.data.roles || res.data.users || []);
        renderRolesList(rows);
        return;
      }
      adminRolesSyncState = 'offline';
      setSyncPill(rolesPill, 'offline', res.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
      renderRolesList(getLocalPrivilegedUsers());
      if (!silent) {
        showToast(res.status === 404
          ? 'Worker /api/admin/roles not deployed yet — showing local records.'
          : 'Offline — couldn’t sync roles from Worker.', 'warn');
      }
    };

    const doLookup = async (overrideTarget) => {
      const clean = String(overrideTarget != null ? overrideTarget : (userInput?.value || '')).trim().toLowerCase();
      if (!clean) {
        showToast('Enter a Gmail address or Discord ID first.', 'err');
        if (lookupCard) lookupCard.hidden = true;
        return;
      }
      const btn = el.querySelector('#v7AdminLookupBtn');
      setBusy(btn, true, 'Lookup', '…');
      // Prefer authenticated /api/admin/roles?user=... (includes full details), fallback to cacheable public /api/roles?user=... (NO Authorization header!)
      let r = await workerAdminFetch(`/api/admin/roles?user=${encodeURIComponent(clean)}`, { method: 'GET' });
      if (!r.ok && (r.status === 404 || r.status === 401)) {
        try {
          const pubR = await fetch(`${CF_API_BASE}/api/roles?user=${encodeURIComponent(clean)}`, { method: 'GET' });
          const pubD = await pubR.json().catch(() => null);
          r = { ok: pubR.ok, status: pubR.status, data: pubD, offline: false };
        } catch (_) {
          r = { ok: false, status: 0, data: null, offline: true };
        }
      }
      setBusy(btn, false, 'Lookup');
      if (r.ok && r.data) {
        const d = r.data;
        const badges = normalizeRoleBadges(d);
        const isProtectedAdmin = (clean === ADMIN_EMAIL || isAdminDiscordId(clean));
        if (isProtectedAdmin && !badges.includes('admin')) badges.unshift('admin');
        if (d.is_early_access === true && !badges.includes('early_access')) badges.push('early_access');
        const details = Array.isArray(d.details) ? d.details : [];
        const vipDet = details.find((x) => x && String(x.role || '').toLowerCase() === 'vip' && x.expires_at);
        renderLookupCard({
          username: d.user_key || clean,
          user_key: d.user_key || clean,
          email: clean.includes('@') ? clean : '',
          badges,
          matched_keys: Array.isArray(d.matched_keys) ? d.matched_keys : [clean],
          is_early_access: Boolean(d.is_early_access),
          vip_expires_at: vipDet ? vipDet.expires_at : (d.vip_expires_at || null),
          protected: isProtectedAdmin,
        });
        setSyncPill(rolesPill, 'live', 'Worker Live');
        showToast(badges.length ? `${clean}: ${badges.map(roleDisplay).join(', ')}` : `${clean}: Normal (no badges)`, 'ok');
        return;
      }
      const localRec = lookupLocalUserRecord(clean);
      renderLookupCard(localRec);
      if (r.offline || r.status === 404) {
        showToast(`Local lookup for ${clean} (${r.status === 404 ? 'Worker endpoint pending' : 'Offline'}).`, 'warn');
      } else if (r.status === 401 || r.status === 403) {
        showToast('Unauthorized — confirm owner Google sign-in & passcode.', 'err');
      }
    };

    const doAddBadge = async (role) => {
      const clean = (userInput?.value || '').trim().toLowerCase();
      if (!clean) { showToast('Enter a Gmail or Discord ID first.', 'err'); return; }
      const vipDur = role === 'vip' ? (vipDurSel?.value || 'lifetime') : 'lifetime';
      const vipExpIso = role === 'vip' ? computeVipExpiryIso(vipDur) : null;
      const vipExpMs = toEpochMsOrNull(vipExpIso);
      const chipBtn = el.querySelector(`[data-quick-add="${role}"]`);
      const origLabel = chipBtn ? chipBtn.textContent : '';
      if (chipBtn) { chipBtn.disabled = true; chipBtn.textContent = 'Adding…'; }

      const wRes = await workerAdminFetch('/api/admin/roles', {
        method: 'POST',
        body: JSON.stringify({
          user_key: clean,
          email: clean.includes('@') ? clean : '',
          role,
          vip_duration: vipDur,
          expires_at: vipExpMs,
        }),
      });
      if (chipBtn) { chipBtn.disabled = false; chipBtn.textContent = origLabel; }
      if (wRes.status === 401 || wRes.status === 403) {
        showToast((wRes.data && wRes.data.error) || 'Unauthorized — verify owner JWT and passcode.', 'err');
        return;
      }
      const localRes = mutateLocalUserBadge(clean, role, 'add', vipDur);
      if (!localRes.ok) { showToast(localRes.error, 'err'); return; }

      if (wRes.ok) {
        setSyncPill(rolesPill, 'live', 'Worker Live');
        const serverBadges = wRes.data ? normalizeRoleBadges(wRes.data) : localRes.badges;
        if (serverBadges.length) syncLocalRoleKeys(clean, clean.includes('@') ? clean : '', serverBadges);
        showToast(`Added ${roleDisplay(role)}${role === 'vip' ? ` (${formatDurationLabel(vipDur)})` : ''} to ${clean} globally.`, 'ok');
        await loadRolesFromWorker(true);
        renderLookupCard(Object.assign({}, localRes, { badges: serverBadges.length ? serverBadges : localRes.badges }));
      } else {
        setSyncPill(rolesPill, 'offline', wRes.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
        showToast(`Added ${roleDisplay(role)} locally (${wRes.status === 404 ? 'Worker endpoint pending' : 'Offline — couldn’t sync'}).`, 'warn');
        renderRolesList(getLocalPrivilegedUsers());
        renderLookupCard(localRes);
      }
      try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.rerender) window.ClipifyGlobalChat.rerender(); } catch (_) {}
    };

    const doRevokeBadge = async (userKey, role) => {
      const clean = String(userKey || '').trim().toLowerCase();
      if (!clean) return;
      const isOwner = (clean === ADMIN_EMAIL || isAdminDiscordId(clean));
      if (isOwner && role === 'admin') {
        showToast('Built-in Admin badge cannot be revoked.', 'err');
        return;
      }
      const q = `?user_key=${encodeURIComponent(clean)}&role=${encodeURIComponent(role)}`;
      const wRes = await workerAdminFetch(`/api/admin/roles${q}`, {
        method: 'DELETE',
        body: JSON.stringify({ user_key: clean, role }),
      });
      if (wRes.status === 401 || wRes.status === 403) {
        showToast((wRes.data && wRes.data.error) || 'Unauthorized — verify owner JWT and passcode.', 'err');
        return;
      }
      const localRes = mutateLocalUserBadge(clean, role, 'revoke');
      if (!localRes.ok) { showToast(localRes.error, 'err'); return; }

      if (wRes.ok) {
        setSyncPill(rolesPill, 'live', 'Worker Live');
        const remRoles = wRes.data && Array.isArray(wRes.data.roles)
          ? wRes.data.roles.map((x) => String(x || '').toUpperCase())
          : [];
        const stillHardcodedEa = (role === 'early_access' && remRoles.includes('EARLY_ACCESS'));
        const nextBadges = wRes.data ? normalizeRoleBadges(wRes.data) : localRes.badges;
        syncLocalRoleKeys(clean, clean.includes('@') ? clean : '', nextBadges);
        showToast(
          stillHardcodedEa
            ? `Hardcoded Early Access tester on server (${clean} keeps baseline Early Access badge).`
            : `Removed ${roleDisplay(role)} from ${clean} globally.`,
          stillHardcodedEa ? 'warn' : 'ok'
        );
        await loadRolesFromWorker(true);
        if (lastLookupRecord && String(lastLookupRecord.username || lastLookupRecord.user_key).toLowerCase() === clean) {
          renderLookupCard(Object.assign({}, localRes, { badges: nextBadges, hardcoded_ea_note: stillHardcodedEa }));
        }
      } else {
        setSyncPill(rolesPill, 'offline', wRes.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
        showToast(`Removed ${roleDisplay(role)} locally (${wRes.status === 404 ? 'Worker endpoint pending' : 'Offline — couldn’t sync'}).`, 'warn');
        renderRolesList(getLocalPrivilegedUsers());
        if (lastLookupRecord && String(lastLookupRecord.username || lastLookupRecord.user_key).toLowerCase() === clean) {
          renderLookupCard(localRes);
        }
      }
      try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.rerender) window.ClipifyGlobalChat.rerender(); } catch (_) {}
    };

    const doRevokeAll = async (userKey) => {
      const clean = String(userKey || '').trim().toLowerCase();
      if (!clean) return;
      const q = `?user_key=${encodeURIComponent(clean)}&revoke_all=1`;
      const wRes = await workerAdminFetch(`/api/admin/roles${q}`, {
        method: 'DELETE',
        body: JSON.stringify({ user_key: clean, revoke_all: true }),
      });
      if (wRes.status === 401 || wRes.status === 403) {
        showToast((wRes.data && wRes.data.error) || 'Unauthorized — verify owner JWT and passcode.', 'err');
        return;
      }
      const localRes = mutateLocalUserBadge(clean, 'normal', 'revoke_all');
      if (!localRes.ok) { showToast(localRes.error, 'err'); return; }

      if (wRes.ok) {
        setSyncPill(rolesPill, 'live', 'Worker Live');
        const remRoles = wRes.data && Array.isArray(wRes.data.roles)
          ? wRes.data.roles.map((x) => String(x || '').toUpperCase())
          : [];
        const stillHardcodedEa = remRoles.includes('EARLY_ACCESS');
        const nextBadges = wRes.data ? normalizeRoleBadges(wRes.data) : localRes.badges;
        syncLocalRoleKeys(clean, clean.includes('@') ? clean : '', nextBadges);
        showToast(
          stillHardcodedEa
            ? `Revoked removable badges; ${clean} is a Hardcoded Early Access tester on server.`
            : `Revoked all removable badges for ${clean} globally.`,
          stillHardcodedEa ? 'warn' : 'ok'
        );
        await loadRolesFromWorker(true);
        if (lastLookupRecord && String(lastLookupRecord.username || lastLookupRecord.user_key).toLowerCase() === clean) {
          renderLookupCard(Object.assign({}, localRes, { badges: nextBadges, hardcoded_ea_note: stillHardcodedEa }));
        }
      } else {
        setSyncPill(rolesPill, 'offline', wRes.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
        showToast(`Revoked all locally (${wRes.status === 404 ? 'Worker endpoint pending' : 'Offline — couldn’t sync'}).`, 'warn');
        renderRolesList(getLocalPrivilegedUsers());
        if (lastLookupRecord && String(lastLookupRecord.username || lastLookupRecord.user_key).toLowerCase() === clean) {
          renderLookupCard(localRes);
        }
      }
      try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.rerender) window.ClipifyGlobalChat.rerender(); } catch (_) {}
    };

    function bindBadgeActions(rootNode) {
      rootNode.querySelectorAll('[data-revoke-badge]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          doRevokeBadge(b.getAttribute('data-revoke-user'), b.getAttribute('data-revoke-badge'));
        });
      });
      rootNode.querySelectorAll('[data-row-revoke-all]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const u = b.getAttribute('data-row-revoke-all');
          const wrap = b.parentElement;
          mountInlineConfirm(wrap, 'Revoke all?', () => doRevokeAll(u), () => renderRolesList(adminRolesCache));
        });
      });
    }

    el.querySelector('#v7AdminLookupBtn')?.addEventListener('click', () => doLookup());
    userInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doLookup(); } });
    el.querySelector('#v7AdminRefreshRolesBtn')?.addEventListener('click', () => loadRolesFromWorker(false));
    el.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => doAddBadge(btn.getAttribute('data-quick-add')));
    });
    renderRevokeAllButton();
    renderRolesList(getLocalPrivilegedUsers());
    loadRolesFromWorker(true);

    // ==================== TAB 2: NOTIFICATIONS ====================
    const notifsPill = el.querySelector('#v7AdminNotifsSyncPill');
    const nTitle = el.querySelector('#v7NotifTitle');
    const nMsg = el.querySelector('#v7NotifMessage');
    const nType = el.querySelector('#v7NotifType');
    const nPlat = el.querySelector('#v7NotifPlatform');
    const nCtaLabel = el.querySelector('#v7NotifCtaLabel');
    const nCtaUrl = el.querySelector('#v7NotifCtaUrl');
    const nMinVer = el.querySelector('#v7NotifMinVer');
    const nExpires = el.querySelector('#v7NotifExpires');
    const nPreview = el.querySelector('#v7NotifPreview');
    const nListBox = el.querySelector('#v7AdminNotifsList');
    const nSendBtn = el.querySelector('#v7NotifSendBtn');

    const updateNotifPreview = () => {
      const t = (nTitle?.value || '').trim() || 'Broadcast Title';
      const m = (nMsg?.value || '').trim() || 'Your notification message preview will appear here.';
      const ty = (nType?.value || 'info').toUpperCase();
      const pl = (nPlat?.value || 'all').toUpperCase();
      const cl = (nCtaLabel?.value || '').trim();
      const cu = (nCtaUrl?.value || '').trim();
      el.querySelector('#v7NotifTitleCount').textContent = `${(nTitle?.value || '').length}/60`;
      el.querySelector('#v7NotifMsgCount').textContent = `${(nMsg?.value || '').length}/240`;
      if (nPreview) {
        nPreview.innerHTML = `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="v7-status-pill is-active">${esc(ty)}</span>
            <span class="v7-status-pill">${esc(pl)}</span>
            <span style="font-size:0.65rem;color:#71717a;margin-left:auto;">Preview</span>
          </div>
          <div style="font-size:0.86rem;font-weight:800;color:#fafafa;word-break:break-word;">${esc(t)}</div>
          <div style="font-size:0.78rem;color:#d4d4d8;line-height:1.35;word-break:break-word;">${esc(m)}</div>
          ${cl && cu && isValidHttpsUrl(cu) ? `<div style="margin-top:4px;"><span style="display:inline-flex;padding:4px 10px;border-radius:7px;background:#fafafa;color:#09090b;font-size:0.72rem;font-weight:800;">${esc(cl)} ↗</span></div>` : ''}
        `;
      }
    };
    [nTitle, nMsg, nType, nPlat, nCtaLabel, nCtaUrl].forEach((node) => {
      node?.addEventListener('input', updateNotifPreview);
      node?.addEventListener('change', updateNotifPreview);
    });
    updateNotifPreview();

    const saveNotifsLocal = (list) => {
      adminNotifsCache = Array.isArray(list) ? list : [];
      safeSaveJson(ADMIN_NOTIFS_CACHE_KEY, adminNotifsCache);
    };

    const renderNotifsList = (list) => {
      if (!nListBox) return;
      const rows = Array.isArray(list) ? list : [];
      if (!rows.length) {
        nListBox.innerHTML = '<div style="color:#71717a;font-size:0.76rem;padding:10px;text-align:center;border:1px dashed #27272a;border-radius:10px;">No broadcast notifications sent yet.</div>';
        return;
      }
      nListBox.innerHTML = rows.map((n) => {
        const paused = n.active === false || n.status === 'paused';
        const statusCls = paused ? 'is-paused' : 'is-active';
        return `
          <div class="v7-admin-item-card" data-notif-card="${esc(n.id)}">
            <div class="v7-admin-item-head">
              <div class="v7-admin-item-title">${esc(n.title)}</div>
              <span class="v7-status-pill ${statusCls}">${paused ? 'Paused' : 'Active'}</span>
            </div>
            <div style="font-size:0.76rem;color:#d4d4d8;line-height:1.35;word-break:break-word;">${esc(n.message)}</div>
            <div class="v7-admin-item-meta">
              <span class="v7-status-pill">${esc((n.type || 'info').toUpperCase())}</span>
              <span class="v7-status-pill">${esc((n.platform || 'all').toUpperCase())}</span>
              <span>${esc(fmtShortDate(n.created_at || n.sent_at || new Date().toISOString()))}</span>
            </div>
            <div class="v7-admin-item-actions" data-notif-actions="${esc(n.id)}">
              <button type="button" class="v7-admin-sm-btn" data-notif-toggle="${esc(n.id)}">${paused ? 'Resume' : 'Pause'}</button>
              <button type="button" class="v7-admin-sm-btn is-danger" data-notif-del="${esc(n.id)}">Delete</button>
            </div>
          </div>`;
      }).join('');

      nListBox.querySelectorAll('[data-notif-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-notif-toggle');
          const item = adminNotifsCache.find((x) => String(x.id) === String(id));
          if (!item) return;
          const nextActive = !(item.active !== false && item.status !== 'paused');
          btn.disabled = true;
          const wRes = await workerAdminFetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ active: nextActive, status: nextActive ? 'active' : 'paused' }),
          });
          item.active = nextActive;
          item.status = nextActive ? 'active' : 'paused';
          saveNotifsLocal(adminNotifsCache);
          renderNotifsList(adminNotifsCache);
          showToast(wRes.ok
            ? `${nextActive ? 'Resumed' : 'Paused'} notification globally.`
            : `${nextActive ? 'Resumed' : 'Paused'} locally (${wRes.status === 404 ? 'Worker pending' : 'Offline'}).`, wRes.ok ? 'ok' : 'warn');
        });
      });

      nListBox.querySelectorAll('[data-notif-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-notif-del');
          const wrap = btn.parentElement;
          mountInlineConfirm(wrap, 'Delete?', async () => {
            const wRes = await workerAdminFetch(`/api/admin/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
            saveNotifsLocal(adminNotifsCache.filter((x) => String(x.id) !== String(id)));
            renderNotifsList(adminNotifsCache);
            showToast(wRes.ok ? 'Notification deleted globally.' : 'Deleted locally (Worker sync pending).', wRes.ok ? 'ok' : 'warn');
          }, () => renderNotifsList(adminNotifsCache));
        });
      });
    };

    const loadNotifsFromWorker = async (silent) => {
      setSyncPill(notifsPill, 'loading', 'Syncing…');
      const res = await workerAdminFetch('/api/admin/notifications', { method: 'GET' });
      if (res.ok && res.data) {
        adminNotifsSyncState = 'live';
        setSyncPill(notifsPill, 'live', 'Worker Live');
        const rows = Array.isArray(res.data) ? res.data : (res.data.notifications || []);
        saveNotifsLocal(rows);
        renderNotifsList(adminNotifsCache);
        return;
      }
      adminNotifsSyncState = 'offline';
      setSyncPill(notifsPill, 'offline', res.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
      saveNotifsLocal(safeParseJson(ADMIN_NOTIFS_CACHE_KEY, []));
      renderNotifsList(adminNotifsCache);
      if (!silent) showToast('Offline — showing cached notification history.', 'warn');
    };

    nSendBtn?.addEventListener('click', async () => {
      const title = (nTitle?.value || '').trim();
      const message = (nMsg?.value || '').trim();
      const ctaLabel = (nCtaLabel?.value || '').trim();
      const ctaUrl = (nCtaUrl?.value || '').trim();
      if (!title || !message) {
        showToast('Title and Message are required.', 'err');
        return;
      }
      if (ctaUrl && !isValidHttpsUrl(ctaUrl)) {
        showToast('CTA URL must start with https:// (javascript: and http: are blocked).', 'err');
        return;
      }
      const payload = {
        title,
        message,
        type: nType?.value || 'info',
        platform: nPlat?.value || 'all',
        cta_label: ctaLabel || null,
        cta_url: ctaUrl || null,
        min_version_code: nMinVer?.value ? Number(nMinVer.value) : null,
        expires_at: nExpires?.value ? toEpochMsOrNull(nExpires.value) : null,
      };
      setBusy(nSendBtn, true, 'Send Notification', 'Sending…');
      const wRes = await workerAdminFetch('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setBusy(nSendBtn, false, 'Send Notification');

      const created = (wRes.ok && wRes.data && (wRes.data.notification || wRes.data)) || Object.assign({
        id: 'local_' + Date.now(),
        active: true,
        status: 'active',
        created_at: new Date().toISOString(),
      }, payload);
      saveNotifsLocal([created, ...adminNotifsCache]);
      renderNotifsList(adminNotifsCache);
      if (nTitle) nTitle.value = '';
      if (nMsg) nMsg.value = '';
      if (nCtaLabel) nCtaLabel.value = '';
      if (nCtaUrl) nCtaUrl.value = '';
      if (nMinVer) nMinVer.value = '';
      if (nExpires) nExpires.value = '';
      updateNotifPreview();
      if (wRes.ok) {
        setSyncPill(notifsPill, 'live', 'Worker Live');
        showToast('Broadcast notification sent to all Clipify devices.', 'ok');
      } else {
        setSyncPill(notifsPill, 'offline', wRes.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
        showToast(`Saved locally (${wRes.status === 404 ? 'Worker /api/admin/notifications pending' : 'Offline — couldn’t sync'}).`, 'warn');
      }
    });

    el.querySelector('#v7AdminRefreshNotifsBtn')?.addEventListener('click', () => loadNotifsFromWorker(false));
    loadNotifsFromWorker(true);

    // ==================== TAB 3: PROMO CODES ====================
    const promosPill = el.querySelector('#v7AdminPromosSyncPill');
    const pCode = el.querySelector('#v7PromoCodeInput');
    const pType = el.querySelector('#v7PromoRewardType');
    const pTokGroup = el.querySelector('#v7PromoTokenGroup');
    const pTokAmt = el.querySelector('#v7PromoTokenAmount');
    const pBadgeGroup = el.querySelector('#v7PromoBadgeGroup');
    const pBadgeRole = el.querySelector('#v7PromoBadgeRole');
    const pAllowAdmin = el.querySelector('#v7PromoAllowAdmin');
    const pAdminWarn = el.querySelector('#v7PromoAdminWarn');
    const pVipDurGroup = el.querySelector('#v7PromoVipDurGroup');
    const pVipDur = el.querySelector('#v7PromoVipDuration');
    const pMaxUses = el.querySelector('#v7PromoMaxUses');
    const pExpires = el.querySelector('#v7PromoExpires');
    const pOnePer = el.querySelector('#v7PromoOnePerUser');
    const pNote = el.querySelector('#v7PromoNote');
    const pCreateBtn = el.querySelector('#v7PromoCreateBtn');
    const pListBox = el.querySelector('#v7AdminPromosList');

    const syncAdminSelectTriggers = enhanceAdminSelects(el);

    const syncPromoRewardFields = () => {
      const rt = pType?.value || 'tokens';
      const showTok = rt === 'tokens' || rt === 'bundle';
      const showBadge = rt === 'badge' || rt === 'bundle';
      const showVipDur = rt === 'vip' || (showBadge && pBadgeRole?.value === 'vip');
      if (pTokGroup) pTokGroup.hidden = !showTok;
      if (pBadgeGroup) pBadgeGroup.hidden = !showBadge;
      if (pVipDurGroup) pVipDurGroup.hidden = !showVipDur;
      const adminOpt = pBadgeRole?.querySelector('option[value="admin"]');
      if (adminOpt) adminOpt.disabled = !pAllowAdmin?.checked;
      if (!pAllowAdmin?.checked && pBadgeRole?.value === 'admin') pBadgeRole.value = 'vip';
      if (pAdminWarn) pAdminWarn.hidden = !(showBadge && pBadgeRole?.value === 'admin');
      syncAdminSelectTriggers();
    };
    pType?.addEventListener('change', syncPromoRewardFields);
    pBadgeRole?.addEventListener('change', syncPromoRewardFields);
    pAllowAdmin?.addEventListener('change', syncPromoRewardFields);
    pCode?.addEventListener('input', () => {
      const clean = pCode.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
      if (pCode.value !== clean) pCode.value = clean;
    });
    el.querySelector('#v7PromoGenBtn')?.addEventListener('click', () => {
      if (pCode) pCode.value = randomPromoCode();
    });
    syncPromoRewardFields();

    const savePromosLocal = (list) => {
      adminPromosCache = Array.isArray(list) ? list : [];
      safeSaveJson(ADMIN_PROMOS_CACHE_KEY, adminPromosCache);
    };

    const renderPromosList = (list) => {
      if (!pListBox) return;
      const rows = Array.isArray(list) ? list : [];
      if (!rows.length) {
        pListBox.innerHTML = '<div style="color:#71717a;font-size:0.76rem;padding:10px;text-align:center;border:1px dashed #27272a;border-radius:10px;">No custom promo codes created yet.</div>';
        return;
      }
      pListBox.innerHTML = rows.map((p) => {
        const st = promoStatus(p);
        const stCls = st === 'active' ? 'is-active' : (st === 'paused' ? 'is-paused' : 'is-expired');
        const used = Number(p.used_count || 0);
        const max = p.max_uses != null && p.max_uses !== '' ? Number(p.max_uses) : null;
        return `
          <div class="v7-admin-item-card" data-promo-card="${esc(p.code)}">
            <div class="v7-admin-item-head">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                <span class="v7-admin-promo-code">${esc(p.code)}</span>
                <button type="button" class="v7-admin-sm-btn" data-promo-copy="${esc(p.code)}">Copy</button>
              </div>
              <span class="v7-status-pill ${stCls}">${esc(st)}</span>
            </div>
            <div class="v7-admin-item-meta">
              <span class="v7-status-pill">${esc(promoRewardSummary(p))}</span>
              <span>Uses: <b style="color:#fafafa;">${used} / ${max == null ? '∞' : max}</b></span>
              ${p.one_per_user !== false ? '<span>· 1/user</span>' : ''}
              ${p.expires_at ? `<span>· Exp ${esc(fmtShortDate(p.expires_at))}</span>` : ''}
            </div>
            ${p.note ? `<div style="font-size:0.71rem;color:#71717a;word-break:break-word;">${esc(p.note)}</div>` : ''}
            <div class="v7-admin-item-actions" data-promo-actions="${esc(p.code)}">
              <button type="button" class="v7-admin-sm-btn" data-promo-toggle="${esc(p.code)}">${st === 'paused' ? 'Resume' : 'Pause'}</button>
              <button type="button" class="v7-admin-sm-btn is-danger" data-promo-del="${esc(p.code)}">Delete</button>
            </div>
          </div>`;
      }).join('');

      pListBox.querySelectorAll('[data-promo-copy]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const code = btn.getAttribute('data-promo-copy');
          try { await navigator.clipboard.writeText(code); } catch (_) {}
          btn.textContent = 'Copied';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
        });
      });

      pListBox.querySelectorAll('[data-promo-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const code = btn.getAttribute('data-promo-toggle');
          const item = adminPromosCache.find((x) => String(x.code) === String(code));
          if (!item) return;
          const nextActive = promoStatus(item) === 'paused';
          btn.disabled = true;
          const wRes = await workerAdminFetch(`/api/admin/promos/${encodeURIComponent(code)}`, {
            method: 'PATCH',
            body: JSON.stringify({ active: nextActive, status: nextActive ? 'active' : 'paused' }),
          });
          item.active = nextActive;
          item.status = nextActive ? 'active' : 'paused';
          savePromosLocal(adminPromosCache);
          renderPromosList(adminPromosCache);
          showToast(wRes.ok
            ? `${nextActive ? 'Resumed' : 'Paused'} promo ${code}.`
            : `${nextActive ? 'Resumed' : 'Paused'} locally (Worker sync pending).`, wRes.ok ? 'ok' : 'warn');
        });
      });

      pListBox.querySelectorAll('[data-promo-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.getAttribute('data-promo-del');
          const wrap = btn.parentElement;
          mountInlineConfirm(wrap, `Delete ${code}?`, async () => {
            const wRes = await workerAdminFetch(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' });
            savePromosLocal(adminPromosCache.filter((x) => String(x.code) !== String(code)));
            renderPromosList(adminPromosCache);
            showToast(wRes.ok ? `Deleted promo ${code}.` : 'Deleted locally (Worker sync pending).', wRes.ok ? 'ok' : 'warn');
          }, () => renderPromosList(adminPromosCache));
        });
      });
    };

    const loadPromosFromWorker = async (silent) => {
      setSyncPill(promosPill, 'loading', 'Syncing…');
      const res = await workerAdminFetch('/api/admin/promos', { method: 'GET' });
      if (res.ok && res.data) {
        adminPromosSyncState = 'live';
        setSyncPill(promosPill, 'live', 'Worker Live');
        const rows = Array.isArray(res.data) ? res.data : (res.data.promos || []);
        savePromosLocal(rows);
        renderPromosList(adminPromosCache);
        return;
      }
      adminPromosSyncState = 'offline';
      setSyncPill(promosPill, 'offline', res.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
      savePromosLocal(safeParseJson(ADMIN_PROMOS_CACHE_KEY, []));
      renderPromosList(adminPromosCache);
      if (!silent) showToast('Offline — showing cached promo codes.', 'warn');
    };

    pCreateBtn?.addEventListener('click', async () => {
      const code = (pCode?.value || '').trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
        showToast('Code must be 3–32 characters (A–Z, 0–9, _, -).', 'err');
        return;
      }
      const rt = pType?.value || 'tokens';
      const tokenAmount = (rt === 'tokens' || rt === 'bundle') ? Number(pTokAmt?.value || 0) : 0;
      if ((rt === 'tokens' || rt === 'bundle') && (!Number.isFinite(tokenAmount) || tokenAmount <= 0)) {
        showToast('Token amount must be greater than 0.', 'err');
        return;
      }
      const badgeRole = rt === 'vip' ? 'vip' : ((rt === 'badge' || rt === 'bundle') ? (pBadgeRole?.value || 'early_access') : null);
      if (badgeRole === 'admin' && !pAllowAdmin?.checked) {
        showToast('Enable the Admin override toggle to create an ADMIN badge promo.', 'err');
        return;
      }
      const vipDuration = (rt === 'vip' || badgeRole === 'vip') ? (pVipDur?.value || '30d') : null;
      const payload = {
        code,
        reward_type: rt,
        token_amount: tokenAmount > 0 ? Math.round(tokenAmount * 100) / 100 : 0,
        badge_role: badgeRole,
        vip_duration: vipDuration,
        max_uses: pMaxUses?.value ? Number(pMaxUses.value) : null,
        one_per_user: !!pOnePer?.checked,
        expires_at: pExpires?.value ? toEpochMsOrNull(pExpires.value) : null,
        note: (pNote?.value || '').trim() || null,
        ...(badgeRole === 'admin' && pAllowAdmin?.checked ? { allow_admin_role: true } : {}),
      };
      setBusy(pCreateBtn, true, 'Create Promo Code', 'Creating…');
      const wRes = await workerAdminFetch('/api/admin/promos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setBusy(pCreateBtn, false, 'Create Promo Code');

      const created = (wRes.ok && wRes.data && (wRes.data.promo || wRes.data)) || Object.assign({
        used_count: 0,
        active: true,
        status: 'active',
        created_at: new Date().toISOString(),
      }, payload);
      savePromosLocal([created, ...adminPromosCache.filter((x) => x.code !== code)]);
      renderPromosList(adminPromosCache);
      if (pCode) pCode.value = '';
      if (pMaxUses) pMaxUses.value = '';
      if (pExpires) pExpires.value = '';
      if (pNote) pNote.value = '';
      if (wRes.ok) {
        setSyncPill(promosPill, 'live', 'Worker Live');
        showToast(`Created promo code ${code} (${promoRewardSummary(created)}).`, 'ok');
      } else {
        setSyncPill(promosPill, 'offline', wRes.status === 404 ? 'API Pending (Local)' : 'Offline (Local)');
        showToast(`Saved promo ${code} locally (${wRes.status === 404 ? 'Worker /api/admin/promos pending' : 'Offline — couldn’t sync'}).`, 'warn');
      }
    });

    el.querySelector('#v7AdminRefreshPromosBtn')?.addEventListener('click', () => loadPromosFromWorker(false));
    loadPromosFromWorker(true);
  }

  function openAdminModal() {
    // Hard guard: silently ignore any direct/programmatic call for non-owners
    if (!isCurrentUserAdmin()) {
      lockAndCloseAdminModal();
      return;
    }
    adminUnlocked = false;
    adminSessionPasscode = '';
    clearAdminCooldownTimer();
    const existing = document.getElementById('v7AdminModal');
    if (existing) existing.remove();

    const el = document.createElement('div');
    el.id = 'v7AdminModal';
    el.className = 'v7-admin-backdrop';
    el.innerHTML = buildLockAdminMarkup();
    document.body.appendChild(el);

    attachSafeBackdropClose(el, lockAndCloseAdminModal);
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
        adminSessionPasscode = pin; // memory-only, cleared on Lock/Close/account switch/reload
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

  function syncAdminVisibility(forceReason) {
    const em = currentEmail();
    const isAdmin = isCurrentUserAdmin();
    const emailChanged = (lastAdminOwnerEmail !== (isAdmin ? em : ''));
    // ONLY lock/close if owner status was lost OR signed-in email actually changed (never on same-email refreshes/polls!)
    if (!isAdmin || (forceReason === 'session' && emailChanged)) {
      if (document.getElementById('v7AdminModal') || adminUnlocked) {
        lockAndCloseAdminModal();
      }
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
  // User-Facing Broadcast Notifications (Banner + Bell Inbox History)
  // -------------------------------------------------------------------------
  function getInboxList() {
    const rows = safeParseJson(USER_NOTIFS_INBOX_KEY, []);
    return Array.isArray(rows) ? rows : [];
  }

  function updateBellDot() {
    const lastId = String(localStorage.getItem(USER_NOTIF_LAST_ID_KEY) || '');
    const inbox = getInboxList();
    const unread = inbox.filter((x) => x && String(x.id) !== lastId && !x.read).length;
    document.querySelectorAll('.v7-notif-bell-dot').forEach((dot) => {
      dot.hidden = unread <= 0;
      dot.textContent = unread > 9 ? '9+' : String(unread);
    });
  }

  function showBroadcastBanner(item) {
    if (!item || !item.title) return;
    const prev = document.getElementById('v7BroadcastBanner');
    if (prev) prev.remove();
    const ctaOk = item.cta_label && item.cta_url && isValidHttpsUrl(item.cta_url);
    const el = document.createElement('div');
    el.id = 'v7BroadcastBanner';
    el.className = 'v7-notif-banner';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="v7-status-pill is-active">${esc((item.type || 'info').toUpperCase())}</span>
          <span style="font-size:0.68rem;color:#a1a1aa;">${esc(fmtShortDate(item.created_at || new Date().toISOString()))}</span>
        </div>
        <button type="button" class="v7-modal-close" id="v7BannerClose" aria-label="Dismiss" style="width:26px;height:26px;font-size:15px;">&times;</button>
      </div>
      <div style="font-size:0.9rem;font-weight:800;color:#fafafa;word-break:break-word;">${esc(item.title)}</div>
      <div style="font-size:0.79rem;color:#d4d4d8;line-height:1.38;word-break:break-word;">${esc(item.message || '')}</div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px;">
        ${ctaOk ? `<a href="${esc(item.cta_url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:8px;background:#fafafa;color:#09090b;font-size:0.75rem;font-weight:800;text-decoration:none;">${esc(item.cta_label)} ↗</a>` : ''}
        <button type="button" id="v7BannerInboxBtn" class="v7-admin-sm-btn">View Inbox</button>
      </div>
    `;
    document.body.appendChild(el);
    const markSeen = () => {
      try {
        localStorage.setItem(USER_NOTIF_LAST_ID_KEY, String(item.id));
        localStorage.setItem(USER_NOTIF_LAST_AT_KEY, String(item.created_at || new Date().toISOString()));
      } catch (_) {}
      const list = getInboxList().map((x) => (String(x.id) === String(item.id) ? Object.assign({}, x, { read: true }) : x));
      safeSaveJson(USER_NOTIFS_INBOX_KEY, list);
      updateBellDot();
    };
    el.querySelector('#v7BannerClose')?.addEventListener('click', () => { markSeen(); el.remove(); });
    el.querySelector('#v7BannerInboxBtn')?.addEventListener('click', () => { markSeen(); el.remove(); openNotificationInbox(); });
  }

  function openNotificationInbox() {
    const prev = document.getElementById('v7NotifInboxModal');
    if (prev) prev.remove();
    const list = getInboxList().map((x) => Object.assign({}, x, { read: true }));
    safeSaveJson(USER_NOTIFS_INBOX_KEY, list);
    if (list[0]) {
      try {
        localStorage.setItem(USER_NOTIF_LAST_ID_KEY, String(list[0].id));
        localStorage.setItem(USER_NOTIF_LAST_AT_KEY, String(list[0].created_at || new Date().toISOString()));
      } catch (_) {}
    }
    updateBellDot();

    const el = document.createElement('div');
    el.id = 'v7NotifInboxModal';
    el.className = 'v7-admin-backdrop';
    el.innerHTML = `
      <div class="v7-admin-card" style="max-width:480px;" role="dialog" aria-modal="true" aria-labelledby="v7InboxTitle">
        <div class="v7-admin-sticky-top" style="padding-bottom:12px;">
          <div class="v7-modal-title-row">
            <h3 id="v7InboxTitle" style="margin:0;font-size:1rem;color:#fafafa;">Notifications</h3>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="v7-admin-head-btn" id="v7InboxRefresh">Refresh</button>
              <button type="button" class="v7-modal-close" id="v7InboxClose" aria-label="Close">&times;</button>
            </div>
          </div>
        </div>
        <div class="v7-admin-body" id="v7InboxBody">
          ${list.length ? list.map((n) => `
            <div class="v7-admin-item-card">
              <div class="v7-admin-item-head">
                <div class="v7-admin-item-title">${esc(n.title)}</div>
                <span class="v7-status-pill">${esc((n.type || 'info').toUpperCase())}</span>
              </div>
              <div style="font-size:0.78rem;color:#d4d4d8;line-height:1.38;word-break:break-word;">${esc(n.message || '')}</div>
              <div class="v7-admin-item-meta">
                <span>${esc(fmtShortDate(n.created_at || ''))}</span>
                ${n.cta_label && n.cta_url && isValidHttpsUrl(n.cta_url) ? `<a href="${esc(n.cta_url)}" target="_blank" rel="noopener noreferrer" style="color:#fafafa;font-weight:700;margin-left:auto;">${esc(n.cta_label)} ↗</a>` : ''}
              </div>
            </div>
          `).join('') : '<div style="text-align:center;color:#71717a;font-size:0.82rem;padding:24px 8px;">You’re all caught up — no announcements yet.</div>'}
        </div>
      </div>
    `;
    document.body.appendChild(el);
    attachSafeBackdropClose(el, () => el.remove());
    el.querySelector('#v7InboxClose')?.addEventListener('click', () => el.remove());
    el.querySelector('#v7InboxRefresh')?.addEventListener('click', async () => {
      await pollBroadcastNotifications(false, { force: true });
      openNotificationInbox();
    });
  }

  function ensureNotificationBellMounted() {
    if (document.getElementById('v7NotifBellBtn')) return;
    const target = document.getElementById('mobileHeaderUpdateBtn')?.parentElement
      || document.querySelector('.topbar-actions, .header-actions, .sidebar-social-row');
    if (!target) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'v7NotifBellBtn';
    btn.className = 'v7-notif-bell-btn';
    btn.title = 'Announcements & Notifications';
    btn.setAttribute('aria-label', 'Notifications');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="v7-notif-bell-dot" hidden>0</span>`;
    btn.addEventListener('click', openNotificationInbox);
    target.insertBefore(btn, target.firstChild);
    updateBellDot();
  }

  async function pollBroadcastNotifications(showBannerIfNew, opts) {
    const options = (opts && typeof opts === 'object') ? opts : {};
    const force = options.force === true;
    const now = Date.now();
    if (!force) {
      let lastTs = lastNotifPollMemAt;
      try {
        const stored = Number(localStorage.getItem(NOTIF_POLL_LS_KEY) || 0);
        if (Number.isFinite(stored) && stored > lastTs) lastTs = stored;
      } catch (_) {}
      if (lastTs > 0 && (now - lastTs) < NOTIF_POLL_TTL_MS) {
        return { ok: true, cached: true, count: getInboxList().length };
      }
    }
    if (notifPollInFlight) return notifPollInFlight;

    notifPollInFlight = (async () => {
      const plat = isMobileRuntime() ? 'android' : 'desktop';
      const ver = getAppVersionCode();
      const sinceRaw = String(localStorage.getItem(USER_NOTIF_LAST_AT_KEY) || '');
      const sinceMs = toEpochMsOrNull(sinceRaw);
      const qs = `?platform=${encodeURIComponent(plat)}&version_code=${encodeURIComponent(ver)}${sinceMs != null ? `&since=${encodeURIComponent(sinceMs)}` : ''}`;
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      try {
        const r = await fetch(`${CF_API_BASE}/api/notifications${qs}`, {
          method: 'GET',
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (!r.ok) return { ok: false, status: r.status };
        lastNotifPollMemAt = Date.now();
        try { localStorage.setItem(NOTIF_POLL_LS_KEY, String(lastNotifPollMemAt)); } catch (_) {}
        const d = await r.json().catch(() => null);
        const rows = Array.isArray(d) ? d : ((d && d.notifications) || []);
        if (!rows.length) return { ok: true, count: 0 };
        const active = rows.filter((n) => n && n.active !== false && n.status !== 'paused' && (!n.expires_at || new Date(n.expires_at).getTime() > Date.now()));
        if (!active.length) return { ok: true, count: 0 };

        const prevInbox = getInboxList();
        const prevIds = new Set(prevInbox.map((x) => String(x.id)));
        const lastId = String(localStorage.getItem(USER_NOTIF_LAST_ID_KEY) || '');
        const merged = [...active.map((n) => Object.assign({}, n, { read: String(n.id) === lastId || prevIds.has(String(n.id)) && (prevInbox.find((p) => String(p.id) === String(n.id))?.read) })), ...prevInbox.filter((p) => !active.some((a) => String(a.id) === String(p.id)))].slice(0, 40);
        safeSaveJson(USER_NOTIFS_INBOX_KEY, merged);
        updateBellDot();

        if (showBannerIfNew) {
          const newest = active.find((n) => String(n.id) !== lastId && !prevIds.has(String(n.id)));
          if (newest) showBroadcastBanner(newest);
        }
        return { ok: true, count: active.length };
      } catch (_) {
        return { ok: false, offline: true };
      } finally {
        if (timer) clearTimeout(timer);
        notifPollInFlight = null;
      }
    })();

    return notifPollInFlight;
  }

  window.ClipifyNotifications = {
    openInbox: openNotificationInbox,
    poll: pollBroadcastNotifications,
    showBanner: showBroadcastBanner,
  };

  // Android hardware Back button handler: closes only innermost open dialog cleanly
  window.handleClipifyBackPress = function () {
    if (closeAdminSelectMenu()) return true;
    const inbox = document.getElementById('v7NotifInboxModal');
    if (inbox) { inbox.remove(); return true; }
    const admin = document.getElementById('v7AdminModal');
    if (admin) { lockAndCloseAdminModal(); return true; }
    const banner = document.getElementById('v7BroadcastBanner');
    if (banner) { banner.remove(); return true; }
    const acct = document.getElementById('clipifyAcctTokensModal');
    if (acct && acct.classList.contains('open')) { acct.classList.remove('open'); return true; }
    const gate = document.getElementById('clipifyClipGateModal');
    if (gate && gate.classList.contains('open')) { gate.classList.remove('open'); return true; }
    const cd = document.getElementById('v7CooldownModal');
    if (cd && !cd.hidden) { cd.hidden = true; return true; }
    return false;
  };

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
    syncAdminVisibility('boot');
    ensureNotificationBellMounted();
    setTimeout(ensureNotificationBellMounted, 1200);

    // Track last synced user key so repeated same-email sessionChanged/authChanged polls never re-hit D1
    let lastSyncedRoleKey = currentEmail() || currentUserId() || '';
    syncUserRolesFromCloud().catch(() => {});
    setTimeout(() => pollBroadcastNotifications(true).catch(() => {}), 1800);
    setInterval(() => {
      if (!document.hidden) pollBroadcastNotifications(true).catch(() => {});
    }, NOTIF_POLL_TTL_MS);

    // Only re-lock Admin Dashboard on ACTUAL email/account change, logout, or full reload.
    // NEVER lock on visibilitychange (switching apps briefly), window.blur, window.resize, or same-email polls!
    window.addEventListener('storage', () => syncAdminVisibility('session'));
    window.addEventListener('clipify:sessionChanged', () => {
      syncAdminVisibility('session');
      const curKey = currentEmail() || currentUserId() || '';
      if (curKey && curKey !== lastSyncedRoleKey) {
        lastSyncedRoleKey = curKey;
        syncUserRolesFromCloud().catch(() => {});
      }
    });
    window.addEventListener('clipify:authChanged', () => {
      syncAdminVisibility('session');
      const curKey = currentEmail() || currentUserId() || '';
      if (curKey && curKey !== lastSyncedRoleKey) {
        lastSyncedRoleKey = curKey;
        syncUserRolesFromCloud().catch(() => {});
      }
    });
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#admin' && !isCurrentUserAdmin()) {
        try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
        lockAndCloseAdminModal();
      }
    });
    window.addEventListener('beforeunload', lockAndCloseAdminModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (closeAdminSelectMenu()) return;
        const inbox = document.getElementById('v7NotifInboxModal');
        if (inbox) { inbox.remove(); return; }
        if (document.getElementById('v7AdminModal')) lockAndCloseAdminModal();
      }
    });
    setInterval(() => {
      syncAdminVisibility('poll');
      ensureNotificationBellMounted();
    }, 2000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
