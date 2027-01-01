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
  // W5: Windows-Only Admin Panel (strictly hidden on Android & non-sherlock.fy + password lock)
  // -------------------------------------------------------------------------
  let adminSessionPassword = '';

  function lockAndCloseAdminModal() {
    adminSessionPassword = '';
    const el = document.getElementById('v7AdminModal');
    if (el) {
      el.hidden = true;
      const pw = el.querySelector('#v7AdminPasswordInput');
      if (pw) pw.value = '';
      const lockView = el.querySelector('#v7AdminLockView');
      const bodyView = el.querySelector('#v7AdminBodyView');
      if (lockView) lockView.style.display = 'block';
      if (bodyView) bodyView.style.display = 'none';
      const lockMsg = el.querySelector('#v7AdminLockMsg');
      if (lockMsg) lockMsg.textContent = '';
    }
  }

  function adminHeaders(extra) {
    const pw = safeHeaderValue(adminSessionPassword);
    return apiHeaders(Object.assign(
      pw ? { 'X-Clipify-Admin-Password': pw } : {},
      extra || {}
    ));
  }

  function isCurrentUserAdmin() {
    const em = currentEmail();
    const uid = currentUserId();
    const u = currentUser().toLowerCase();
    if (isAdminDiscordId(uid) || em === ADMIN_EMAIL || u === ADMIN_EMAIL || isAdminDiscordId(u)) return true;
    try {
      if (em && String(localStorage.getItem('clipify_user_role_' + em) || '').toLowerCase() === 'admin') return true;
      if (uid && String(localStorage.getItem('clipify_user_role_' + uid) || '').toLowerCase() === 'admin') return true;
      if (u && String(localStorage.getItem('clipify_user_role_' + u) || '').toLowerCase() === 'admin') return true;
    } catch (_) {}
    return false;
  }
  window.ClipifyIsAdminUser = isCurrentUserAdmin;

  function ensureAdminModal() {
    let el = document.getElementById('v7AdminModal');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'v7AdminModal';
    el.className = 'v7-modal-backdrop';
    el.hidden = true;
    el.innerHTML = `
      <div class="v7-modal-card" role="dialog" aria-modal="true" aria-labelledby="v7AdminTitle">
        <div class="v7-modal-title-row">
          <div>
            <h3 id="v7AdminTitle" style="margin:0;font-size:1.05rem;">🔒 Admin Panel</h3>
            <div style="font-size:0.72rem;color:#a1a1aa;">gauthamnairindia@gmail.com · Discord ID 686526504875982888 · Role Manager</div>
          </div>
          <button type="button" class="v7-modal-close" id="v7AdminClose" aria-label="Close">&times;</button>
        </div>

        <div id="v7AdminLockView">
          <div class="v7-field">
            <label for="v7AdminPasswordInput">Admin Password</label>
            <input type="password" id="v7AdminPasswordInput" placeholder="Enter admin password" autocomplete="off">
          </div>
          <button type="button" id="v7AdminUnlockBtn" style="width:100%;height:40px;margin-top:8px;border-radius:9px;border:none;background:#fafafa;color:#09090b;font-weight:800;cursor:pointer;">Unlock Admin Panel</button>
          <div id="v7AdminLockMsg" style="font-size:0.8rem;min-height:18px;margin-top:6px;color:#fca5a5;"></div>
        </div>

        <div id="v7AdminBodyView" style="display:none;">
          <div class="v7-field">
            <label for="v7AdminUsername">Username or Gmail</label>
            <input type="text" id="v7AdminUsername" placeholder="Enter Gmail (name@gmail.com) or username">
          </div>
          <div style="margin-bottom:10px;">
            <div style="font-size:0.72rem;font-weight:700;color:#a1a1aa;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">Grant / Revoke Badges</div>
            <div id="v7AdminBadgeButtons" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button type="button" data-quick-add="admin" style="height:34px;border-radius:8px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;font-size:0.74rem;font-weight:700;cursor:pointer;">+ Admin</button>
              <button type="button" data-quick-add="vip" style="height:34px;border-radius:8px;border:1px solid #3f3f46;background:#18181b;color:#fde68a;font-size:0.74rem;font-weight:700;cursor:pointer;">+ VIP</button>
              <button type="button" data-quick-add="bug_hunter" style="height:34px;border-radius:8px;border:1px solid #3f3f46;background:#18181b;color:#86efac;font-size:0.74rem;font-weight:700;cursor:pointer;">+ Bug Hunter</button>
              <button type="button" data-quick-add="early_access" style="height:34px;border-radius:8px;border:1px solid #3f3f46;background:#18181b;color:#a5b4fc;font-size:0.74rem;font-weight:700;cursor:pointer;">+ Early Access</button>
            </div>
            <div style="display:flex;gap:6px;margin-top:6px;">
              <button type="button" id="v7AdminLookupBtn" style="flex:1;height:36px;padding:0 12px;border-radius:8px;border:1px solid #3f3f46;background:#09090b;color:#fafafa;font-weight:700;font-size:0.76rem;cursor:pointer;">Lookup Badges</button>
              <button type="button" id="v7AdminRevokeAllBtn" style="flex:1;height:36px;padding:0 12px;border-radius:8px;border:1px solid #7f1d1d;background:#1f0a0a;color:#fca5a5;font-weight:700;font-size:0.76rem;cursor:pointer;">Revoke All Badges</button>
            </div>
          </div>
          <div id="v7AdminLookupCard" style="display:none;margin-bottom:8px;padding:8px 10px;border:1px solid #27272a;border-radius:9px;background:#09090b;"></div>
          <div class="v7-field" style="display:none;">
            <label for="v7AdminRole">Role</label>
            <select id="v7AdminRole">
              <option value="admin">Admin</option>
              <option value="vip">VIP</option>
              <option value="bug_hunter">Bug Hunter</option>
              <option value="early_access">Early Access</option>
              <option value="normal">Normal</option>
            </select>
          </div>
          <div id="v7AdminMsg" style="font-size:0.78rem;min-height:18px;margin-top:4px;color:#a1a1aa;"></div>
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid #27272a;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <span style="font-size:0.74rem;font-weight:700;color:#a1a1aa;text-transform:uppercase;letter-spacing:0.06em;">Assigned Users &amp; Badges</span>
              <button type="button" id="v7AdminRefreshRolesBtn" style="background:none;border:none;color:#a5b4fc;font-size:0.72rem;cursor:pointer;">Refresh</button>
            </div>
            <div id="v7AdminRolesList" style="max-height:190px;overflow-y:auto;font-size:0.78rem;color:#d4d4d8;">Loading…</div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    el.querySelector('#v7AdminClose')?.addEventListener('click', lockAndCloseAdminModal);

    const roleDisplay = (r) => ({
      admin: 'Admin',
      vip: 'VIP',
      bug_hunter: 'Bug Hunter',
      early_access: 'Early Access',
      normal: 'Normal',
    }[String(r || 'normal').toLowerCase()] || r);

    const mutateBadge = async (target, role, action) => {
      const clean = String(target || '').trim();
      if (!clean) {
        msg.style.color = '#f87171';
        msg.textContent = 'Enter a username or Gmail address first.';
        return;
      }
      const isEmail = clean.includes('@');
      const r = await fetch('/api/admin/assign-role', {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({ username: clean, email: isEmail ? clean.toLowerCase() : '', role, action }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { msg.style.color = '#f87171'; msg.textContent = d.error || 'Badge update failed.'; return; }
      try {
        const key = String(d.username || clean).trim().toLowerCase();
        if (!d.role || d.role === 'normal') localStorage.removeItem('clipify_user_role_' + key);
        else localStorage.setItem('clipify_user_role_' + key, d.role);
        if (Array.isArray(d.badges)) {
          if (!d.badges.length) localStorage.removeItem('clipify_user_badges_' + key);
          else localStorage.setItem('clipify_user_badges_' + key, JSON.stringify(d.badges));
        }
      } catch (_) {}
      msg.style.color = '#4ade80';
      const actionTxt = action === 'revoke_all' ? 'Revoked all badges' : (action === 'revoke' ? `Revoked ${roleDisplay(role)}` : `Added ${roleDisplay(role)}`);
      msg.textContent = `✓ ${actionTxt} for ${d.username || clean} (${d.cloud_synced ? 'cloud synced' : 'saved locally'})`;
      try { if (window.ClipifyGlobalChat && window.ClipifyGlobalChat.refresh) window.ClipifyGlobalChat.refresh(); } catch (_) {}
      loadPrivilegedList();
      if (el._renderLookup) el._renderLookup(clean);
    };

    const renderUserBadgesHtml = (u) => {
      const badges = Array.isArray(u.badges) && u.badges.length ? u.badges : (u.role && u.role !== 'normal' ? [u.role] : []);
      if (!badges.length) return '<span style="color:#71717a;font-size:0.7rem;">Normal (no badges)</span>';
      return badges.map((b) => {
        const canRevoke = !u.protected;
        return `<span style="display:inline-flex;align-items:center;gap:4px;background:#18181b;border:1px solid #3f3f46;color:#fafafa;border-radius:999px;padding:2px 8px;font-size:0.68rem;font-weight:700;margin:2px 4px 2px 0;">
          ${esc(roleDisplay(b))}
          ${canRevoke ? `<button type="button" data-revoke-badge="${esc(b)}" data-revoke-user="${esc(u.username)}" title="Revoke ${esc(roleDisplay(b))}" style="background:none;border:none;color:#fca5a5;font-size:0.75rem;line-height:1;padding:0;cursor:pointer;">×</button>` : ''}
        </span>`;
      }).join('');
    };

    const bindRevokeHandlers = (rootNode) => {
      rootNode.querySelectorAll('[data-revoke-badge]').forEach((b) => {
        b.addEventListener('click', () => {
          mutateBadge(b.getAttribute('data-revoke-user'), b.getAttribute('data-revoke-badge'), 'revoke');
        });
      });
      rootNode.querySelectorAll('[data-revoke-all-user]').forEach((b) => {
        b.addEventListener('click', () => {
          mutateBadge(b.getAttribute('data-revoke-all-user'), 'normal', 'revoke_all');
        });
      });
    };

    const loadPrivilegedList = async () => {
      const box = el.querySelector('#v7AdminRolesList');
      if (!box) return;
      const r = await fetch('/api/admin/roles', { headers: adminHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(d.users) || !d.users.length) {
        box.textContent = 'No assigned special roles yet.';
        return;
      }
      box.innerHTML = d.users.map((u) => {
        const label = u.email && u.email !== u.username ? `${u.username} (${u.email})` : u.username;
        return `
        <div style="display:flex;flex-direction:column;gap:4px;padding:7px 0;border-bottom:1px solid #18181b;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <b style="min-width:0;overflow:hidden;text-overflow:ellipsis;color:#fafafa;">${esc(label)}</b>
            ${u.protected
              ? '<span style="font-size:0.65rem;color:#71717a;font-weight:700;">OWNER</span>'
              : `<button type="button" data-revoke-all-user="${esc(u.username)}" style="background:#18181b;color:#fca5a5;border:1px solid #3f3f46;border-radius:6px;padding:2px 8px;font-size:0.68rem;cursor:pointer;flex-shrink:0;">Revoke All</button>`}
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;">${renderUserBadgesHtml(u)}</div>
        </div>`;
      }).join('');
      bindRevokeHandlers(box);
    };
    el._loadRoles = loadPrivilegedList;

    const doUnlock = async (skipPw) => {
      const pw = skipPw ? '' : (el.querySelector('#v7AdminPasswordInput')?.value || '').trim();
      const lMsg = el.querySelector('#v7AdminLockMsg');
      if (!skipPw && !pw) { if (lMsg) lMsg.textContent = 'Enter the admin password.'; return; }
      const r = await fetch('/api/admin/unlock', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ password: pw, email: currentEmail(), user_id: currentUserId() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        adminSessionPassword = '';
        if (lMsg) lMsg.textContent = d.error || 'Incorrect password.';
        return;
      }
      adminSessionPassword = pw;
      el.querySelector('#v7AdminLockView').style.display = 'none';
      el.querySelector('#v7AdminBodyView').style.display = 'block';
      if (lMsg) lMsg.textContent = '';
      loadPrivilegedList();
    };
    el._doUnlock = doUnlock;
    el.querySelector('#v7AdminUnlockBtn')?.addEventListener('click', () => doUnlock(false));
    el.querySelector('#v7AdminPasswordInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); doUnlock(false); }
    });
    el.querySelector('#v7AdminRefreshRolesBtn')?.addEventListener('click', loadPrivilegedList);

    const msg = el.querySelector('#v7AdminMsg');
    const lookupCard = el.querySelector('#v7AdminLookupCard');
    const renderLookup = async (target) => {
      const clean = String(target || el.querySelector('#v7AdminUsername')?.value || '').trim();
      if (!clean) { msg.style.color = '#f87171'; msg.textContent = 'Enter a username or Gmail first.'; return; }
      const r = await fetch(`/api/admin/user-role?username=${encodeURIComponent(clean)}`, { headers: adminHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { msg.style.color = '#f87171'; msg.textContent = d.error || 'Lookup failed.'; return; }
      if (lookupCard) {
        lookupCard.style.display = 'block';
        lookupCard.innerHTML = `<div style="font-size:0.74rem;color:#a1a1aa;margin-bottom:4px;">Active badges for <b style="color:#fafafa;">${esc(d.username || clean)}</b>:</div><div style="display:flex;flex-wrap:wrap;align-items:center;">${renderUserBadgesHtml(d)}</div>`;
        bindRevokeHandlers(lookupCard);
      }
      msg.style.color = '#a5b4fc';
      msg.textContent = `${d.username || clean}: ${Array.isArray(d.badges) && d.badges.length ? d.badges.map(roleDisplay).join(', ') : roleDisplay(d.role)}`;
    };
    el._renderLookup = renderLookup;

    el.querySelector('#v7AdminLookupBtn')?.addEventListener('click', () => renderLookup());
    el.querySelector('#v7AdminRevokeAllBtn')?.addEventListener('click', () => {
      mutateBadge(el.querySelector('#v7AdminUsername')?.value || '', 'normal', 'revoke_all');
    });
    el.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mutateBadge(el.querySelector('#v7AdminUsername')?.value || '', btn.getAttribute('data-quick-add'), 'add');
      });
    });
    return el;
  }

  function openAdminModal() {
    lockAndCloseAdminModal();
    const modal = ensureAdminModal();
    modal.hidden = false;
    const uLow = currentUser().toLowerCase();
    if ((isAdminDiscordId(currentUserId()) || currentEmail() === ADMIN_EMAIL || uLow === ADMIN_EMAIL || isAdminDiscordId(uLow)) && typeof modal._doUnlock === 'function') {
      modal._doUnlock(true);
    }
  }
  window.openClipifyAdminPanel = openAdminModal;

  function syncAdminVisibility() {
    const existing = document.getElementById('navAdminPanelBtn');
    const isAdmin = isCurrentUserAdmin();
    if (!isAdmin) {
      if (existing) existing.remove();
      lockAndCloseAdminModal();
      return;
    }
    if (existing) return;
    const nav = document.querySelector('aside.sidebar nav');
    if (nav) {
      const btn = document.createElement('a');
      btn.id = 'navAdminPanelBtn';
      btn.href = '#admin';
      btn.className = 'v7-admin-nav-btn';
      btn.innerHTML = '<span>🔒 Admin Panel</span>';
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
    // Re-evaluate admin visibility whenever account session updates
    window.addEventListener('storage', syncAdminVisibility);
    setInterval(syncAdminVisibility, 1800);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
