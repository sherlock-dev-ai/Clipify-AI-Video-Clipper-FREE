'use strict';

(function () {
  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 1. PROMOTE CLIPS BETA SECTION
  // =========================================================================
  const promoteRoot = document.getElementById('promoteRoot');
  const overlay = document.getElementById('promoteBetaOverlay');
  const dashboard = document.getElementById('promoteDashboard');
  const codeInput = document.getElementById('promoteBetaCodeInput');
  const showBtn = document.getElementById('promoteBetaShowBtn');
  const unlockBtn = document.getElementById('promoteBetaUnlockBtn');
  const discordBtn = document.getElementById('promoteDiscordBtn');
  const betaErr = document.getElementById('promoteBetaError');

  const urlInput = document.getElementById('promoteUrlInput');
  const titleInput = document.getElementById('promoteTitleInput');
  const creatorInput = document.getElementById('promoteCreatorInput');
  const submitBtn = document.getElementById('promoteSubmitBtn');
  const submitStatus = document.getElementById('promoteSubmitStatus');
  const refreshBtn = document.getElementById('promoteRefreshBtn');
  const lastUpdatedEl = document.getElementById('promoteLastUpdated');
  const countdownEl = document.getElementById('promoteSyncCountdown');
  const platformBadgeEl = document.getElementById('promotePlatformBadge');
  const statClipsEl = document.getElementById('promoteStatClips');
  const statLikesEl = document.getElementById('promoteStatLikes');
  const statCommentsEl = document.getElementById('promoteStatComments');
  const filterPillsEl = document.getElementById('promoteFilterPills');
  const searchInputEl = document.getElementById('promoteSearchInput');
  const sortSelectEl = document.getElementById('promoteSortSelect');
  const feedEl = document.getElementById('promoteClipsFeed');

  let betaUnlocked = false;
  let autoRefreshTimer = null;
  let countdownSec = 60;
  let allClips = [];
  let activePlatform = 'ALL';
  function getPromoteClientId() {
    try {
      let cid = localStorage.getItem('clipify_promote_client_id');
      if (!cid) {
        cid = 'cid_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('clipify_promote_client_id', cid);
      }
      return cid;
    } catch (_) { return 'cid_local'; }
  }
  let likedSet = new Set();
  try {
    const savedLikes = JSON.parse(localStorage.getItem('clipify_promote_liked_ids') || '[]');
    if (Array.isArray(savedLikes)) savedLikes.forEach((x) => likedSet.add(String(x)));
  } catch (_) {}

  function setLockedUI(unlocked) {
    // Promote Clips is unlocked for all users in Clipify AI 7 (no BETA gate or blur).
    betaUnlocked = true;
    if (promoteRoot) promoteRoot.classList.remove('is-locked');
    if (overlay) overlay.style.display = 'none';
    if (dashboard) {
      dashboard.style.filter = 'none';
      dashboard.style.pointerEvents = 'auto';
    }
    loadPromotedClips();
    startAutoRefresh();
  }

  async function checkPromoteBetaStatus() {
    setLockedUI(true);
  }

  if (showBtn && codeInput) {
    showBtn.addEventListener('click', () => {
      const isPass = codeInput.type === 'password';
      codeInput.type = isPass ? 'text' : 'password';
      showBtn.textContent = isPass ? 'Hide' : 'Show';
    });
  }

  if (discordBtn) {
    discordBtn.addEventListener('click', () => {
      if (typeof window.openClipifyDiscordModal === 'function') {
        window.openClipifyDiscordModal('https://discord.gg/rtzXTuC42R');
      } else {
        window.open('https://discord.gg/rtzXTuC42R', '_blank', 'noopener');
      }
    });
  }

  async function attemptUnlock() {
    if (!codeInput || !unlockBtn) return;
    const code = codeInput.value.trim();
    if (!code) {
      if (betaErr) { betaErr.textContent = 'Please enter your beta access code.'; betaErr.hidden = false; }
      return;
    }
    unlockBtn.disabled = true;
    unlockBtn.textContent = 'Validating…';
    if (betaErr) betaErr.hidden = true;
    try {
      const r = await fetch('/api/autoclip/beta/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const d = await r.json();
      if (r.ok && d.unlocked) {
        codeInput.value = '';
        setLockedUI(true);
      } else {
        if (betaErr) {
          betaErr.textContent = d.error || 'Invalid beta access code.';
          betaErr.hidden = false;
        }
      }
    } catch (err) {
      if (betaErr) {
        betaErr.textContent = 'Could not verify code right now.';
        betaErr.hidden = false;
      }
    } finally {
      unlockBtn.disabled = false;
      unlockBtn.textContent = 'Unlock Beta';
    }
  }

  if (unlockBtn) unlockBtn.addEventListener('click', attemptUnlock);
  if (codeInput) {
    codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') attemptUnlock();
    });
  }

  function formatRelTime(ts) {
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - (ts || 0));
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  function updateStats(clips) {
    const list = clips || [];
    const totalLikes = list.reduce((a, c) => a + (c.likes || 0), 0);
    const totalComments = list.reduce((a, c) => a + ((c.comments || []).length), 0);
    if (statClipsEl) statClipsEl.textContent = String(list.length);
    if (statLikesEl) statLikesEl.textContent = String(totalLikes);
    if (statCommentsEl) statCommentsEl.textContent = String(totalComments);
  }

  function applyFiltersAndRender() {
    const q = (searchInputEl?.value || '').trim().toLowerCase();
    const sortBy = sortSelectEl?.value || 'newest';
    let list = allClips.filter((c) => {
      if (activePlatform !== 'ALL' && (c.platform || '') !== activePlatform) return false;
      if (q && !(c.title || '').toLowerCase().includes(q) && !(c.creator || '').toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortBy === 'liked') {
      list = [...list].sort((a, b) => (b.likes || 0) - (a.likes || 0) || (b.created_at || 0) - (a.created_at || 0));
    } else if (sortBy === 'discussed') {
      list = [...list].sort((a, b) => ((b.comments || []).length) - ((a.comments || []).length) || (b.created_at || 0) - (a.created_at || 0));
    }
    renderClips(list);
  }

  function renderClips(clips) {
    if (!feedEl) return;
    if (!clips || !clips.length) {
      const msg = allClips.length
        ? 'No clips match your current filter.'
        : 'No clips promoted yet. Paste a YouTube Short, Instagram Reel, or TikTok clip above!';
      feedEl.innerHTML = `<div style="grid-column:1/-1;background:#121215;border:1px solid #27272a;border-radius:12px;padding:28px;text-align:center;color:#a1a1aa;">${escHtml(msg)}</div>`;
      return;
    }
    feedEl.innerHTML = clips.map((c, idx) => {
      const thumbHtml = c.thumbnail
        ? `<img src="${escHtml(c.thumbnail)}" alt="" style="width:100%;height:170px;object-fit:cover;border-radius:8px;margin-bottom:6px;border:1px solid #27272a;">`
        : '';
      const commentsHtml = (c.comments || []).map((cm) =>
        `<div style="background:#09090b;border:1px solid #27272a;border-radius:8px;padding:6px 9px;font-size:0.78rem;">
          <b style="color:#fafafa;">${escHtml(cm.author)}</b>
          <span style="color:#71717a;font-size:0.72rem;margin-left:6px;">${formatRelTime(cm.created_at)}</span>
          <div style="color:#d4d4d8;margin-top:2px;word-break:break-word;">${escHtml(cm.body)}</div>
        </div>`
      ).join('');
      const likedCls = likedSet.has(String(c.id)) ? ' liked' : '';
      return `
        <article class="promote-clip-card" data-clip-id="${c.id}" style="animation-delay:${Math.min(idx, 8) * 35}ms;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;background:#27272a;color:#fafafa;">${escHtml(c.platform)}</span>
            <small style="color:#a1a1aa;font-size:0.74rem;">${formatRelTime(c.created_at)}</small>
          </div>
          ${thumbHtml}
          <div style="font-size:0.95rem;font-weight:700;color:#fafafa;line-height:1.35;">${escHtml(c.title)}</div>
          <div style="font-size:0.78rem;color:#a1a1aa;">Posted by <b style="color:#e4e4e7;">${escHtml(c.creator)}</b></div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">
            <a href="${escHtml(c.url)}" target="_blank" rel="noopener" style="flex:1;text-align:center;padding:7px 10px;border-radius:8px;background:#fafafa;color:#09090b;font-weight:700;font-size:0.8rem;text-decoration:none;">Watch Clip ↗</a>
            <button type="button" class="promote-copy-btn" data-url="${escHtml(c.url)}" title="Copy clip URL" style="padding:7px 10px;border-radius:8px;background:#18181b;border:1px solid #27272a;color:#d4d4d8;font-size:0.78rem;font-weight:600;cursor:pointer;">Copy</button>
            <button type="button" class="promote-like-btn${likedCls}" data-id="${c.id}">♥ <span class="like-count">${c.likes || 0}</span></button>
          </div>
          <div style="margin-top:4px;padding-top:8px;border-top:1px solid #27272a;display:flex;flex-direction:column;gap:6px;">
            <div class="promote-comments-list" style="display:flex;flex-direction:column;gap:5px;max-height:140px;overflow-y:auto;">${commentsHtml}</div>
            <div style="display:flex;gap:6px;margin-top:2px;">
              <input type="text" class="promote-comment-input" placeholder="Add a comment…" maxlength="300" style="flex:1;height:32px;padding:0 9px;border-radius:7px;background:#09090b;border:1px solid #27272a;color:#fafafa;font-size:0.78rem;">
              <button type="button" class="promote-comment-send" data-id="${c.id}" style="height:32px;padding:0 11px;border-radius:7px;background:#27272a;border:none;color:#fafafa;font-size:0.78rem;font-weight:600;cursor:pointer;">Post</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  async function loadPromotedClips() {
    if (!betaUnlocked) return;
    try {
      const r = await fetch('/api/promote/clips');
      if (!r.ok) return;
      const d = await r.json();
      if (d.ok) {
        allClips = d.clips || [];
        updateStats(allClips);
        applyFiltersAndRender();
        countdownSec = 60;
        if (countdownEl) countdownEl.textContent = 'Next sync 60s';
        if (lastUpdatedEl) {
          lastUpdatedEl.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · Live beta feed`;
        }
      }
    } catch (_) {}
  }

  function startAutoRefresh() {
    if (autoRefreshTimer) return;
    countdownSec = 60;
    autoRefreshTimer = setInterval(() => {
      if (document.hidden || !betaUnlocked) return;
      countdownSec = Math.max(0, countdownSec - 1);
      if (countdownEl) countdownEl.textContent = `Next sync ${countdownSec}s`;
      if (countdownSec <= 0) {
        countdownSec = 60;
        loadPromotedClips();
      }
    }, 1000);
  }

  function stopAutoRefresh() {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
  }

  if (urlInput && platformBadgeEl) {
    urlInput.addEventListener('input', () => {
      const v = urlInput.value.trim().toLowerCase();
      if (!v) platformBadgeEl.textContent = 'Paste a clip URL to auto-detect platform';
      else if (v.includes('youtube.com') || v.includes('youtu.be')) platformBadgeEl.textContent = 'Detected: YouTube';
      else if (v.includes('instagram.com')) platformBadgeEl.textContent = 'Detected: Instagram';
      else if (v.includes('tiktok.com')) platformBadgeEl.textContent = 'Detected: TikTok';
      else if (v.includes('twitch.tv')) platformBadgeEl.textContent = 'Detected: Twitch';
      else platformBadgeEl.textContent = 'Detected: Clip Link';
    });
  }

  if (filterPillsEl) {
    filterPillsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.promote-pill');
      if (!btn) return;
      activePlatform = btn.getAttribute('data-plat') || 'ALL';
      filterPillsEl.querySelectorAll('.promote-pill').forEach((p) => p.classList.toggle('active', p === btn));
      applyFiltersAndRender();
    });
  }
  if (searchInputEl) searchInputEl.addEventListener('input', applyFiltersAndRender);
  if (sortSelectEl) sortSelectEl.addEventListener('change', applyFiltersAndRender);

  if (refreshBtn) refreshBtn.addEventListener('click', loadPromotedClips);

  if (submitBtn) {
    submitBtn.addEventListener('click', async () => {
      const url = (urlInput?.value || '').trim();
      const title = (titleInput?.value || '').trim();
      const creator = (creatorInput?.value || '').trim();
      if (!url) {
        if (submitStatus) submitStatus.textContent = 'Paste a YouTube, Instagram Reel, TikTok, or Twitch clip URL first.';
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = 'Posting…';
      if (submitStatus) submitStatus.textContent = '';
      try {
        const r = await fetch('/api/promote/clips', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, title, creator }),
        });
        const d = await r.json();
        if (r.ok && d.ok) {
          if (urlInput) urlInput.value = '';
          if (titleInput) titleInput.value = '';
          if (submitStatus) submitStatus.textContent = 'Clip promoted! Everyone in beta can now see it.';
          await loadPromotedClips();
        } else {
          if (submitStatus) submitStatus.textContent = d.error || 'Could not post clip.';
        }
      } catch (err) {
        if (submitStatus) submitStatus.textContent = 'Network error posting clip.';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Promote Clip';
      }
    });
  }

  if (feedEl) {
    feedEl.addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('.promote-copy-btn');
      if (copyBtn) {
        const u = copyBtn.getAttribute('data-url') || '';
        if (u && navigator.clipboard) {
          navigator.clipboard.writeText(u).then(() => {
            copyBtn.textContent = 'Copied!';
            setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
          }).catch(() => {});
        }
        return;
      }
      const likeBtn = e.target.closest('.promote-like-btn');
      if (likeBtn) {
        const id = likeBtn.getAttribute('data-id');
        if (likedSet.has(String(id))) return;
        try {
          const r = await fetch(`/api/promote/clips/${id}/like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id: getPromoteClientId() }),
          });
          const d = await r.json();
          if (r.ok && d.ok) {
            likedSet.add(String(id));
            try { localStorage.setItem('clipify_promote_liked_ids', JSON.stringify(Array.from(likedSet))); } catch (_) {}
            likeBtn.classList.add('liked');
            likeBtn.disabled = true;
            const span = likeBtn.querySelector('.like-count');
            if (span) span.textContent = String(d.likes);
          }
        } catch (_) {}
        return;
      }
      const cBtn = e.target.closest('.promote-comment-send');
      if (cBtn) {
        const id = cBtn.getAttribute('data-id');
        const card = cBtn.closest('article');
        const inp = card?.querySelector('.promote-comment-input');
        const body = (inp?.value || '').trim();
        if (!body) return;
        const author = (creatorInput?.value || '').trim() || 'Beta Tester';
        cBtn.disabled = true;
        try {
          const r = await fetch(`/api/promote/clips/${id}/comment`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ author, body }),
          });
          if (r.ok) {
            if (inp) inp.value = '';
            await loadPromotedClips();
          }
        } finally {
          cBtn.disabled = false;
        }
      }
    });
  }

  window.initPromoteClipsView = checkPromoteBetaStatus;
  document.getElementById('navPromoteLink')?.addEventListener('click', () => {
    checkPromoteBetaStatus();
  });
  checkPromoteBetaStatus();

  // =========================================================================
  // 2. EDITOR MEME & SOUND EFFECTS PANEL
  // =========================================================================
  const sfxSelect = document.getElementById('editorSfxSelect');
  const sfxPreviewBtn = document.getElementById('editorSfxPreviewBtn');
  const sfxUploadInp = document.getElementById('editorSfxUploadInput');
  const sfxTimeInp = document.getElementById('editorSfxTime');
  const sfxUseTimeBtn = document.getElementById('editorSfxUseTimeBtn');
  const sfxVolInp = document.getElementById('editorSfxVol');
  const sfxVolOut = document.getElementById('editorSfxVolOut');
  const sfxAddBtn = document.getElementById('editorSfxAddBtn');
  const sfxQueueEl = document.getElementById('editorSfxQueue');
  const sfxStatusEl = document.getElementById('editorSfxStatus');
  const sfxApplyBtn = document.getElementById('editorApplySfxBtn');

  let sfxItems = [];
  let sfxQueue = [];
  let previewAudio = null;

  async function loadSfxLibrary() {
    if (!sfxSelect) return;
    try {
      const r = await fetch('/api/sfx/list');
      const d = await r.json();
      if (d.ok && Array.isArray(d.sounds)) {
        sfxItems = d.sounds;
        sfxSelect.innerHTML = sfxItems.map((s) =>
          `<option value="${escHtml(s.id)}">${escHtml(s.name)}${s.kind === 'custom' ? ' (Custom)' : ''}</option>`
        ).join('');
      }
    } catch (_) {}
  }

  function renderSfxQueue() {
    if (!sfxQueueEl) return;
    if (!sfxQueue.length) {
      sfxQueueEl.innerHTML = '<small style="color:rgba(255,255,255,0.45);font-size:0.75rem;">No meme sounds queued yet.</small>';
      return;
    }
    sfxQueueEl.innerHTML = sfxQueue.map((ev, idx) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:6px 10px;font-size:0.78rem;">
        <span style="color:#fff;"><b>${escHtml(ev.label)}</b> @ ${ev.at_s.toFixed(1)}s · ${Math.round(ev.volume * 100)}%</span>
        <button type="button" data-idx="${idx}" class="sfx-remove-btn" style="background:none;border:none;color:#a1a1aa;cursor:pointer;font-size:0.85rem;">✕</button>
      </div>
    `).join('');
  }

  if (sfxVolInp && sfxVolOut) {
    sfxVolInp.addEventListener('input', () => {
      sfxVolOut.textContent = `${sfxVolInp.value}%`;
    });
  }

  if (sfxUseTimeBtn && sfxTimeInp) {
    sfxUseTimeBtn.addEventListener('click', () => {
      const v = document.getElementById('reviewVideo');
      if (v && Number.isFinite(v.currentTime)) {
        sfxTimeInp.value = v.currentTime.toFixed(1);
      }
    });
  }

  if (sfxPreviewBtn && sfxSelect) {
    sfxPreviewBtn.addEventListener('click', () => {
      const id = sfxSelect.value;
      if (!id) return;
      if (previewAudio) {
        try { previewAudio.pause(); } catch (_) {}
      }
      previewAudio = new Audio(`/api/sfx/file/${encodeURIComponent(id)}`);
      previewAudio.volume = Math.min(1, Math.max(0.05, (Number(sfxVolInp?.value || 100)) / 100));
      previewAudio.play().catch(() => {});
    });
  }

  if (sfxUploadInp) {
    sfxUploadInp.addEventListener('change', async () => {
      const file = sfxUploadInp.files?.[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('file', file);
      if (sfxStatusEl) sfxStatusEl.textContent = 'Uploading sound…';
      try {
        const r = await fetch('/api/sfx/upload', { method: 'POST', body: fd });
        const d = await r.json();
        if (r.ok && d.ok) {
          await loadSfxLibrary();
          if (sfxSelect && d.sound?.id) sfxSelect.value = d.sound.id;
          if (sfxStatusEl) sfxStatusEl.textContent = `Added "${d.sound?.name || file.name}"`;
        } else {
          if (sfxStatusEl) sfxStatusEl.textContent = d.error || 'Upload failed';
        }
      } catch (_) {
        if (sfxStatusEl) sfxStatusEl.textContent = 'Upload failed';
      }
      sfxUploadInp.value = '';
    });
  }

  if (sfxAddBtn && sfxSelect) {
    sfxAddBtn.addEventListener('click', () => {
      const id = sfxSelect.value;
      if (!id) return;
      const item = sfxItems.find((s) => s.id === id);
      const at_s = Math.max(0, parseFloat(sfxTimeInp?.value || '0') || 0);
      const volume = Math.max(0.1, Math.min(1.5, (parseFloat(sfxVolInp?.value || '100') || 100) / 100));
      sfxQueue.push({ sound: id, label: item?.name || id, at_s, volume });
      renderSfxQueue();
    });
  }

  if (sfxQueueEl) {
    sfxQueueEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.sfx-remove-btn');
      if (!btn) return;
      const idx = parseInt(btn.getAttribute('data-idx') || '-1', 10);
      if (idx >= 0 && idx < sfxQueue.length) {
        sfxQueue.splice(idx, 1);
        renderSfxQueue();
      }
    });
  }

  if (sfxApplyBtn) {
    sfxApplyBtn.addEventListener('click', async () => {
      const st = window.state || {};
      if (!st.jobId || !st.reviewFile) {
        if (sfxStatusEl) sfxStatusEl.textContent = 'Open a generated clip in the Editor first.';
        return;
      }
      if (!sfxQueue.length) {
        if (sfxStatusEl) sfxStatusEl.textContent = 'Add at least one sound to the timeline first.';
        return;
      }
      sfxApplyBtn.disabled = true;
      sfxApplyBtn.textContent = 'Mixing…';
      if (sfxStatusEl) sfxStatusEl.textContent = 'Mixing meme sounds into clip…';
      try {
        const r = await fetch('/api/editor/apply-sfx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            job_id: st.jobId,
            filename: st.reviewFile,
            events: sfxQueue.map((ev) => ({ sound: ev.sound, at_s: ev.at_s, volume: ev.volume })),
          }),
        });
        const d = await r.json();
        if (r.ok && d.ok && d.url) {
          const freshUrl = d.url + '?v=' + Date.now();
          const v = document.getElementById('reviewVideo');
          if (v) { v.src = freshUrl; v.load(); }
          sfxQueue = [];
          renderSfxQueue();
          if (sfxStatusEl) sfxStatusEl.textContent = `✓ Mixed ${d.applied_count} sound(s) into clip!`;
        } else {
          if (sfxStatusEl) sfxStatusEl.textContent = d.error || 'Failed to apply sounds.';
        }
      } catch (err) {
        if (sfxStatusEl) sfxStatusEl.textContent = 'Error applying sounds.';
      } finally {
        sfxApplyBtn.disabled = false;
        sfxApplyBtn.textContent = 'Apply Sounds to Clip';
      }
    });
  }

  loadSfxLibrary();
  renderSfxQueue();
})();
