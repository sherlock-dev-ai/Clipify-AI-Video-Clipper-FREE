/**
 * Clipify AI Auto Clipping Controller (v6.0.20)
 * Manages Beta Access Lock, settings, categories, scheduling, branding preview,
 * OAuth account connections, job/clip controls, and Live SSE Console.
 */
(function () {
  'use strict';

  const CONTENT_CATEGORIES = [
    'All categories',
    'Gaming',
    'GTA 5',
    'GTA RP',
    'Minecraft',
    'Fortnite',
    'Valorant',
    'Counter-Strike',
    'PUBG',
    'Podcasts',
    'Interviews',
    'Comedy',
    'Sports',
    'Tech & AI',
    'Finance',
    'Crypto',
    'Motivation',
    'Education',
    'IRL & Vlogs',
    'Anime',
    'Music',
    'Fitness',
    'News & Commentary',
    'Reaction videos',
    'Entertainment',
  ];

  const RUNTIME_STORAGE_KEY = 'clipify_autoclip_runtime_v1';
  const CUSTOM_CATS_KEY = 'clipify_autoclip_custom_cats_v1';
  const DEFAULT_RUNTIME_MINUTES = 60;

  let initialized = false;
  let betaUnlocked = false;
  let currentState = null;
  let eventSource = null;
  let consolePaused = false;
  let consoleFilter = 'ALL';
  let statePollTimer = null;
  let runtimeTickTimer = null;
  let extendMinutes = DEFAULT_RUNTIME_MINUTES;
  let spendBusy = false;
  let cachedRuntime = null;

  // Dynamic AutoClip token pricing (rounded to 2 decimal places):
  //   < 150 min  -> minutes / 60
  //   150–499    -> (minutes / 60) * 0.90  (10% off)
  //   500+       -> (minutes / 60) * 0.87  (13% off)
  function calcAutoClipTokenCost(minutes) {
    const m = Math.max(1, Math.floor(Number(minutes) || 0));
    let rate = 1.0;
    let discountPct = 0;
    if (m >= 500) {
      rate = 0.87;
      discountPct = 13;
    } else if (m >= 150) {
      rate = 0.90;
      discountPct = 10;
    }
    const cost = Math.round(((m / 60) * rate) * 100) / 100;
    return { minutes: m, cost, costFormatted: cost.toFixed(2), discountPct };
  }
  window.calcAutoClipTokenCost = calcAutoClipTokenCost;

  function formatCountdown(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function loadLocalRuntime() {
    try {
      const raw = localStorage.getItem(RUNTIME_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveLocalRuntime(rt) {
    if (!rt) return;
    cachedRuntime = Object.assign({}, rt);
    try {
      localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(cachedRuntime));
    } catch (_) {}
  }

  function getMergedRuntime(serverRt) {
    const localRt = loadLocalRuntime() || cachedRuntime || {};
    const base = serverRt && typeof serverRt === 'object' ? Object.assign({}, serverRt) : Object.assign({}, localRt);
    // Trust explicit server cooldown/expiry when no newer local extension exists
    if (serverRt && (serverRt.in_cooldown || serverRt.expired)) {
      const localPurchased = Number(localRt.purchased_minutes || 0);
      const serverPurchased = Number(serverRt.purchased_minutes || 0);
      if (localPurchased > serverPurchased && localRt.active_until && Date.parse(localRt.active_until) > Date.now()) {
        base.active_until = localRt.active_until;
        base.in_cooldown = false;
        base.expired = false;
      } else {
        cachedRuntime = Object.assign({}, base);
        return base;
      }
    }
    // Keep whichever active_until is later so extensions survive offline/refresh immediately
    if (localRt.active_until && base.active_until) {
      const lMs = Date.parse(localRt.active_until) || 0;
      const sMs = Date.parse(base.active_until) || 0;
      if (lMs > sMs) base.active_until = localRt.active_until;
    } else if (!base.active_until && localRt.active_until) {
      base.active_until = localRt.active_until;
    }
    return base;
  }

  function getAllCustomCategories() {
    const fromState = Array.isArray(currentState?.config?.custom_categories)
      ? currentState.config.custom_categories
      : [];
    let fromLocal = [];
    try {
      fromLocal = JSON.parse(localStorage.getItem(CUSTOM_CATS_KEY) || '[]');
      if (!Array.isArray(fromLocal)) fromLocal = [];
    } catch (_) {
      fromLocal = [];
    }
    return Array.from(new Set([...fromState, ...fromLocal].map((x) => String(x || '').trim()).filter(Boolean)));
  }

  function saveLocalCustomCategories(list) {
    try {
      localStorage.setItem(CUSTOM_CATS_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function getDisplayedBalance() {
    try {
      const sess = typeof window.ClipifyGetAccountSession === 'function' ? window.ClipifyGetAccountSession() : null;
      return Number(sess?.tokens ?? 0);
    } catch (_) {
      return 0;
    }
  }

  function updateTokenBalanceDisplay() {
    const balEl = $('acTokenBalanceText');
    if (balEl) {
      const v = getDisplayedBalance();
      balEl.textContent = Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : v.toFixed(2)) : '0';
    }
  }

  function renderExtensionSummary() {
    const info = calcAutoClipTokenCost(extendMinutes);
    const inp = $('acExtendMinutesInput');
    if (inp && document.activeElement !== inp) inp.value = String(info.minutes);

    const summaryEl = $('acExtendSummaryLabel');
    if (summaryEl) summaryEl.textContent = `AutoClip for ${info.minutes} minute${info.minutes === 1 ? '' : 's'}`;

    const detailEl = $('acExtendCostDetail');
    if (detailEl) {
      const rateTxt = info.discountPct === 13
        ? '13% bulk discount (0.87 tokens/hr)'
        : (info.discountPct === 10
          ? '10% discount (0.90 tokens/hr)'
          : 'Standard rate (1.00 token/hr)');
      detailEl.textContent = `Cost: ${info.costFormatted} tokens · ${rateTxt}`;
    }

    const badge = $('acDiscountBadge');
    if (badge) {
      if (info.discountPct > 0) {
        badge.textContent = `${info.discountPct}% OFF`;
        badge.style.display = 'inline-flex';
      } else {
        badge.style.display = 'none';
      }
    }

    const spendBtn = $('acBtnSpendExtend');
    if (spendBtn && !spendBusy) {
      spendBtn.textContent = `Spend ${info.costFormatted} Tokens`;
    }

    document.querySelectorAll('.ac-ext-preset').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.extMin) === info.minutes);
    });

    updateTokenBalanceDisplay();
  }

  function setExtendStatus(text, kind) {
    const el = $('acExtendStatusMsg');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.textContent = '';
      el.className = 'ac-extend-msg';
      return;
    }
    el.style.display = 'block';
    el.textContent = text;
    el.className = 'ac-extend-msg' + (kind === 'ok' ? ' is-ok' : (kind === 'err' ? ' is-err' : ''));
  }

  function renderRuntimeClock() {
    const rt = getMergedRuntime(currentState?.runtime);
    const nowMs = Date.now();
    const badge = $('acTimerStateBadge');
    const sub = $('acTimerSubText');
    const cdPill = $('acTimerCountdownPill');
    const hdrText = $('acRuntimeHeaderText');

    let remainingSec = 0;
    let isActive = false;
    let inCooldown = false;

    if (rt.active_until) {
      const endMs = Date.parse(rt.active_until);
      if (Number.isFinite(endMs)) {
        const diff = Math.floor((endMs - nowMs) / 1000);
        if (diff > 0) {
          isActive = true;
          remainingSec = diff;
        } else {
          inCooldown = true;
        }
      }
    }
    if (rt.in_cooldown || rt.expired) {
      if (!isActive) inCooldown = true;
    }

    if (isActive) {
      const formatted = formatCountdown(remainingSec);
      if (badge) { badge.textContent = 'Active Runtime'; badge.className = 'ac-timer-state-badge is-active'; }
      if (cdPill) cdPill.textContent = formatted;
      if (hdrText) hdrText.textContent = `${formatted} left`;
      if (sub) sub.textContent = `Active runtime remaining. AutoClip will stop and enter cooldown at 00:00 unless extended below.`;
    } else if (inCooldown) {
      if (badge) { badge.textContent = 'Cooldown'; badge.className = 'ac-timer-state-badge is-cooldown'; }
      if (cdPill) cdPill.textContent = '00:00';
      if (hdrText) hdrText.textContent = 'Cooldown';
      if (sub) sub.textContent = `60-minute runtime ended — AutoClip is paused in cooldown. Extend with tokens or watch an ad to resume.`;
    } else {
      if (badge) { badge.textContent = '60m Default'; badge.className = 'ac-timer-state-badge'; }
      if (cdPill) cdPill.textContent = '60:00';
      if (hdrText) hdrText.textContent = '60:00 ready';
      if (sub) sub.textContent = `Runs for 60 minutes straight by default. Enters cooldown when finished unless extended with tokens.`;
    }
    updateTokenBalanceDisplay();
  }

  function startRuntimeTicker() {
    if (runtimeTickTimer) return;
    renderRuntimeClock();
    runtimeTickTimer = setInterval(renderRuntimeClock, 1000);
  }

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function apiJson(url, opts = {}) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function refreshBetaStatus() {
    const { data } = await apiJson('/api/autoclip/beta/status');
    betaUnlocked = Boolean(data && data.unlocked);
    const root = $('autoclipRoot');
    const overlay = $('autoclipBetaOverlay');
    const discordBtn = $('acJoinDiscordBtn');

    if (discordBtn) {
      if (data && data.discord_configured && data.discord_url) {
        discordBtn.href = data.discord_url;
        discordBtn.title = 'Join Clipify AI Discord Server';
        if (!discordBtn.dataset.wired) {
          discordBtn.dataset.wired = '1';
          discordBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (typeof window.openClipifyDiscordModal === 'function') {
              window.openClipifyDiscordModal(discordBtn.href);
            } else {
              window.open(discordBtn.href, '_blank', 'noopener,noreferrer');
            }
          });
        }
      } else {
        discordBtn.removeAttribute('href');
        discordBtn.title = 'Discord invitation URL is not configured yet';
      }
    }

    if (root) root.classList.toggle('is-locked', !betaUnlocked);
    if (overlay) {
      overlay.classList.toggle('is-hidden', betaUnlocked);
      overlay.style.display = betaUnlocked ? 'none' : 'flex';
    }

    if (betaUnlocked) {
      await loadFullState();
      connectConsoleStream();
      startPolling();
    } else {
      disconnectConsoleStream();
      stopPolling();
    }
  }

  function wireBetaGate() {
    const codeInput = $('acBetaCodeInput');
    const eyeBtn = $('acBetaEyeBtn');
    const unlockBtn = $('acBetaUnlockBtn');
    const errBox = $('acBetaError');
    const revokeBtn = $('acRevokeBetaBtn');

    if (eyeBtn && codeInput) {
      eyeBtn.addEventListener('click', () => {
        const isPwd = codeInput.type === 'password';
        codeInput.type = isPwd ? 'text' : 'password';
        eyeBtn.textContent = isPwd ? 'Hide' : 'Show';
      });
    }

    async function handleUnlock() {
      const code = (codeInput?.value || '').trim();
      if (!code) {
        if (errBox) {
          errBox.textContent = 'Please enter a beta access code.';
          errBox.style.display = 'block';
        }
        return;
      }
      if (unlockBtn) {
        unlockBtn.disabled = true;
        unlockBtn.textContent = 'Validating...';
      }
      if (errBox) errBox.style.display = 'none';

      const { ok, data } = await apiJson('/api/autoclip/beta/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });

      if (unlockBtn) {
        unlockBtn.disabled = false;
        unlockBtn.textContent = 'Unlock Beta';
      }

      if (!ok || !data.unlocked) {
        if (errBox) {
          errBox.textContent = data.error || 'Invalid beta access code.';
          errBox.style.display = 'block';
        }
        return;
      }

      if (codeInput) codeInput.value = '';
      await refreshBetaStatus();
    }

    unlockBtn?.addEventListener('click', handleUnlock);
    codeInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleUnlock();
      }
    });

    revokeBtn?.addEventListener('click', async () => {
      await apiJson('/api/autoclip/beta/revoke', { method: 'POST' });
      await refreshBetaStatus();
    });
  }

  function renderCategoryPicker(selectedList) {
    const selected = new Set(Array.isArray(selectedList) ? selectedList : ['Gaming']);
    const customCats = getAllCustomCategories();
    const mergedCats = Array.from(new Set([...CONTENT_CATEGORIES, ...customCats]));
    const listWrap = $('acCatDropdownList');
    const triggerText = $('acCatTriggerText');
    const pillsWrap = $('acSelectedCatPills');
    const searchVal = ($('acCatSearchInput')?.value || '').trim().toLowerCase();

    if (triggerText) {
      triggerText.textContent = selected.size
        ? `Selected (${selected.size}): ${Array.from(selected).slice(0, 3).join(', ')}${selected.size > 3 ? '...' : ''}`
        : 'Choose content categories';
    }

    if (pillsWrap) {
      pillsWrap.innerHTML = Array.from(selected)
        .map((c) => {
          const isCustom = customCats.includes(c);
          return `<span class="ac-chip active" data-cat-rm="${esc(c)}">${isCustom ? '★ ' : ''}${esc(c)} ×</span>`;
        })
        .join('');
      pillsWrap.querySelectorAll('[data-cat-rm]').forEach((el) => {
        el.addEventListener('click', () => {
          const next = Array.from(selected).filter((x) => x !== el.dataset.catRm);
          saveConfigPatch({ categories: next.length ? next : ['Gaming'] });
        });
      });
    }

    if (listWrap) {
      const filtered = mergedCats.filter((c) => !searchVal || c.toLowerCase().includes(searchVal));
      listWrap.innerHTML = filtered
        .map((cat) => {
          const checked = selected.has(cat) ? 'checked' : '';
          const isCustom = customCats.includes(cat);
          return `
            <label class="ac-cat-option">
              <input type="checkbox" value="${esc(cat)}" ${checked}>
              <span>${isCustom ? '★ ' : ''}${esc(cat)}</span>
            </label>
          `;
        })
        .join('') || `<div style="padding:8px;color:#a1a1aa;font-size:0.76rem;">No match — add it as a custom category above.</div>`;
      listWrap.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const next = new Set(selected);
          if (cb.checked) next.add(cb.value);
          else next.delete(cb.value);
          saveConfigPatch({ categories: Array.from(next) });
        });
      });
    }
  }

  function updateScheduleSummary(sched) {
    const el = $('acScheduleSummary');
    if (!el || !sched) return;
    const presetLabels = {
      every_hour: 'Every 1 hour',
      every_3_hours: 'Every 3 hours',
      every_6_hours: 'Every 6 hours',
      every_12_hours: 'Every 12 hours',
      daily: 'Once daily',
      custom: 'Custom window',
    };
    const days = Array.isArray(sched.days) && sched.days.length ? sched.days.join(', ') : 'Every day';
    const nextStr = sched.next_run_at ? new Date(sched.next_run_at).toLocaleString() : 'Pending';
    el.textContent = `Runs ${presetLabels[sched.preset] || sched.preset} between ${sched.start_time || '09:00'}–${sched.end_time || '23:00'} on [${days}]. Next run: ${nextStr}.`;
  }

  function updateBrandingPreview(branding) {
    const wmImg = $('acPreviewWmImg');
    const txtEl = $('acPreviewTxt');
    if (!branding) return;

    if (wmImg) {
      if (branding.watermark_enabled && branding.watermark_path) {
        wmImg.src = `/api/autoclip/branding/watermark/file?t=${Date.now()}`;
        wmImg.style.display = 'block';
        wmImg.style.opacity = String(branding.watermark_opacity ?? 0.85);
        wmImg.style.width = `${Math.max(10, Math.min(40, Number(branding.watermark_size_pct || 14))) * 2}%`;
        wmImg.style.top = '';
        wmImg.style.bottom = '';
        wmImg.style.left = '';
        wmImg.style.right = '';
        wmImg.style.transform = '';
        const margin = `${Math.min(20, Math.round(Number(branding.watermark_margin || 24) / 3))}px`;
        const pos = branding.watermark_position || 'top_right';
        if (pos === 'top_left') { wmImg.style.top = margin; wmImg.style.left = margin; }
        else if (pos === 'bottom_left') { wmImg.style.bottom = margin; wmImg.style.left = margin; }
        else if (pos === 'bottom_right') { wmImg.style.bottom = margin; wmImg.style.right = margin; }
        else if (pos === 'center') { wmImg.style.top = '50%'; wmImg.style.left = '50%'; wmImg.style.transform = 'translate(-50%,-50%)'; }
        else { wmImg.style.top = margin; wmImg.style.right = margin; }
      } else {
        wmImg.style.display = 'none';
      }
    }

    if (txtEl) {
      if (branding.text_enabled && (branding.text_content || '').trim()) {
        txtEl.style.display = 'block';
        txtEl.textContent = branding.text_content;
        txtEl.style.color = branding.text_color || '#FFFFFF';
        txtEl.style.opacity = String(branding.text_opacity ?? 0.95);
        txtEl.style.fontSize = `${Math.max(9, Math.round(Number(branding.text_size || 34) * 0.35))}px`;
        txtEl.style.background = branding.text_bg_enabled ? `rgba(0,0,0,${branding.text_bg_opacity ?? 0.45})` : 'transparent';
        txtEl.style.top = '';
        txtEl.style.bottom = '';
        txtEl.style.left = '50%';
        txtEl.style.right = '';
        txtEl.style.transform = 'translateX(-50%)';
        const tp = branding.text_position || 'bottom_center';
        if (tp === 'top_center') txtEl.style.top = '16px';
        else if (tp === 'middle_center') { txtEl.style.top = '50%'; txtEl.style.transform = 'translate(-50%,-50%)'; }
        else if (tp === 'top_left') { txtEl.style.top = '16px'; txtEl.style.left = '12px'; txtEl.style.transform = 'none'; }
        else if (tp === 'bottom_right') { txtEl.style.bottom = '20px'; txtEl.style.left = ''; txtEl.style.right = '12px'; txtEl.style.transform = 'none'; }
        else txtEl.style.bottom = '22px';
      } else {
        txtEl.style.display = 'none';
      }
    }
  }

  function applyStateToUI(state) {
    if (!state || !state.ok) return;
    currentState = state;
    const cfg = state.config || {};
    const sched = state.schedule || {};
    const branding = state.branding || {};
    const acc = state.accounts || {};

    // Header pills
    const workerDot = $('acWorkerDot');
    const workerText = $('acWorkerStatusText');
    if (workerDot && workerText) {
      workerDot.className = 'ac-dot ' + (state.running ? 'is-live' : (state.phase === 'PAUSED' ? 'is-warn' : (state.phase === 'FAILED' ? 'is-err' : '')));
      workerText.textContent = state.running ? `RUNNING • ${state.phase}` : (state.phase || 'STOPPED');
    }

    const nextRunEl = $('acNextRunText');
    if (nextRunEl) {
      nextRunEl.textContent = state.next_run_at ? new Date(state.next_run_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not scheduled';
    }

    const ytStatusEl = $('acHeaderYtStatus');
    if (ytStatusEl) {
      const yt = acc.youtube || {};
      ytStatusEl.textContent = yt.connected ? `Connected (${yt.account_name || 'YouTube'})` : 'Disconnected';
    }
    const igStatusEl = $('acHeaderIgStatus');
    if (igStatusEl) {
      const ig = acc.instagram || {};
      igStatusEl.textContent = ig.connected ? `Connected (${ig.account_name || 'Instagram'})` : 'Disconnected';
    }
    const twStatusEl = $('acHeaderTwStatus');
    if (twStatusEl) {
      const tw = acc.twitch || {};
      twStatusEl.textContent = tw.connected ? `Connected (${tw.account_name || 'Twitch'})` : 'Disconnected';
    }
    const ttStatusEl = $('acHeaderTtStatus');
    if (ttStatusEl) {
      const tt = acc.tiktok || {};
      ttStatusEl.textContent = tt.connected
        ? `Connected (${tt.account_name || 'TikTok'})`
        : (tt.oauth_ready ? 'OAuth Ready' : 'Disconnected');
    }

    // Progress stepper
    const phases = ['DISCOVERING', 'DOWNLOADING', 'CLIPPING', 'RENDERING', 'PUBLISHING'];
    const curPhase = String(state.phase || '').toUpperCase();
    const curIdx = phases.indexOf(curPhase);
    document.querySelectorAll('#acProgressStrip .ac-prog-step').forEach((el, idx) => {
      el.classList.toggle('active', state.running && idx === curIdx);
      el.classList.toggle('done', (state.running && curIdx > idx) || curPhase === 'COMPLETED');
    });

    // Master switch & controls
    const masterToggle = $('acMasterEnabled');
    if (masterToggle) masterToggle.checked = Boolean(cfg.enabled);

    document.querySelectorAll('.ac-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === (cfg.mode || 'videos'));
    });
    const obsNote = $('acObsFallbackNote');
    if (obsNote) {
      obsNote.style.display = cfg.mode === 'livestreams' ? 'block' : 'none';
    }

    renderCategoryPicker(cfg.categories);

    if ($('acCustomSearch')) $('acCustomSearch').value = cfg.custom_search || '';
    if ($('acLanguageSelect')) $('acLanguageSelect').value = cfg.language || 'en';
    if ($('acRegionSelect')) $('acRegionSelect').value = cfg.region || 'US';
    if ($('acMinViewsSelect')) $('acMinViewsSelect').value = String(cfg.min_views ?? 1000);

    // Clip counts
    const clipCount = Number(cfg.clips_per_video || 3);
    document.querySelectorAll('.ac-clip-preset').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.count) === clipCount);
    });
    if ($('acCustomClipCount')) $('acCustomClipCount').value = String(clipCount);
    if ($('acMaxClipsSession')) $('acMaxClipsSession').value = String(cfg.max_clips_per_session || 10);
    if ($('acMaxVideosSession')) $('acMaxVideosSession').value = String(cfg.max_videos_per_session || 3);

    // Split screen & publishing options
    if ($('acSplitScreenToggle')) $('acSplitScreenToggle').checked = cfg.split_screen !== false;
    if ($('acSplitLayoutSelect')) $('acSplitLayoutSelect').value = cfg.split_screen_layout || 'auto';
    if ($('acPublishYoutubeToggle')) $('acPublishYoutubeToggle').checked = cfg.publish_youtube !== false;
    if ($('acPublishInstagramToggle')) $('acPublishInstagramToggle').checked = cfg.publish_instagram !== false;
    if ($('acDiscoverTwitchToggle')) $('acDiscoverTwitchToggle').checked = cfg.discover_twitch !== false;
    if ($('acPublishTikTokToggle')) $('acPublishTikTokToggle').checked = cfg.publish_tiktok !== false;
    if ($('acReviewBeforePublishToggle')) $('acReviewBeforePublishToggle').checked = Boolean(cfg.review_before_publish);
    if ($('acPrivacySelect')) $('acPrivacySelect').value = cfg.privacy || 'public';

    // Schedule
    if ($('acSchedPreset')) $('acSchedPreset').value = sched.preset || 'every_6_hours';
    if ($('acSchedStartDate')) $('acSchedStartDate').value = sched.start_date || '';
    if ($('acSchedStartTime')) $('acSchedStartTime').value = sched.start_time || '09:00';
    if ($('acSchedEndTime')) $('acSchedEndTime').value = sched.end_time || '23:00';
    const activeDays = new Set(Array.isArray(sched.days) ? sched.days : []);
    document.querySelectorAll('.ac-day-btn').forEach((b) => {
      b.classList.toggle('active', activeDays.has(b.dataset.day));
    });
    updateScheduleSummary(sched);

    // Branding
    if ($('acWmEnabled')) $('acWmEnabled').checked = Boolean(branding.watermark_enabled);
    if ($('acWmPos')) $('acWmPos').value = branding.watermark_position || 'top_right';
    if ($('acWmSize')) $('acWmSize').value = String(branding.watermark_size_pct ?? 14);
    if ($('acWmOpacity')) $('acWmOpacity').value = String(branding.watermark_opacity ?? 0.85);
    if ($('acWmMargin')) $('acWmMargin').value = String(branding.watermark_margin ?? 24);
    if ($('acTextEnabled')) $('acTextEnabled').checked = Boolean(branding.text_enabled);
    if ($('acTextContent')) $('acTextContent').value = branding.text_content || '';
    if ($('acTextSize')) $('acTextSize').value = String(branding.text_size ?? 34);
    if ($('acTextColor')) $('acTextColor').value = branding.text_color || '#FFFFFF';
    if ($('acTextPos')) $('acTextPos').value = branding.text_position || 'bottom_center';
    if ($('acTextBgEnabled')) $('acTextBgEnabled').checked = branding.text_bg_enabled !== false;
    if ($('acTextAnim')) $('acTextAnim').value = branding.text_animation || 'fade';
    updateBrandingPreview(branding);

    // Account cards
    renderAccountCards(acc);

    // Sync runtime timer state
    if (state.runtime && typeof state.runtime === 'object') {
      saveLocalRuntime(getMergedRuntime(state.runtime));
    }
    renderRuntimeClock();
    renderExtensionSummary();
  }

  function renderAccountCards(acc) {
    const yt = acc.youtube || {};
    const ig = acc.instagram || {};
    const tw = acc.twitch || {};
    const tt = acc.tiktok || {};
    const ytCard = $('acYtAccountInfo');
    const igCard = $('acIgAccountInfo');
    const twCard = $('acTwAccountInfo');
    const ttCard = $('acTtAccountInfo');
    const ytDisc = $('acBtnDisconnectYt');
    const igDisc = $('acBtnDisconnectIg');
    const twDisc = $('acBtnDisconnectTw');
    const ttDisc = $('acBtnDisconnectTt');
    const fmtAcc = (a, fallback) => {
      if (a.connected) {
        const modeTag = a.direct_linked ? ' <span style="color:#a1a1aa;font-weight:500;font-size:0.72rem;">(Direct Link)</span>' : '';
        return `<strong style="color:#4ade80;">● Connected: ${esc(a.account_name || fallback)}</strong>${modeTag}`;
      }
      if (a.oauth_ready) {
        return `<strong style="color:#facc15;">● OAuth Ready</strong> <span style="color:#a1a1aa;font-size:0.74rem;">— click Connect to finish sign-in</span>`;
      }
      return `<span style="color:#a1a1aa;">○ Not connected</span>`;
    };
    if (ytCard) ytCard.innerHTML = fmtAcc(yt, 'YouTube');
    if (ytDisc) ytDisc.style.display = yt.connected ? 'inline-block' : 'none';
    if (igCard) igCard.innerHTML = fmtAcc(ig, 'Instagram');
    if (igDisc) igDisc.style.display = ig.connected ? 'inline-block' : 'none';
    if (twCard) twCard.innerHTML = fmtAcc(tw, 'Twitch');
    if (twDisc) twDisc.style.display = tw.connected ? 'inline-block' : 'none';
    if (ttCard) ttCard.innerHTML = fmtAcc(tt, 'TikTok');
    if (ttDisc) ttDisc.style.display = tt.connected ? 'inline-block' : 'none';
  }

  async function saveConfigPatch(patch) {
    const { ok, data } = await apiJson('/api/autoclip/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: patch }),
    });
    if (ok && data.ok) applyStateToUI(data);
  }

  async function saveSchedulePatch(patch) {
    const { ok, data } = await apiJson('/api/autoclip/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schedule: patch }),
    });
    if (ok && data.ok) applyStateToUI(data);
  }

  async function saveBrandingPatch(patch) {
    const { ok, data } = await apiJson('/api/autoclip/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ branding: patch }),
    });
    if (ok && data.ok) applyStateToUI(data);
  }

  async function loadJobsAndClips() {
    if (!betaUnlocked) return;
    const [jobsRes, clipsRes] = await Promise.all([
      apiJson('/api/autoclip/jobs'),
      apiJson('/api/autoclip/clips'),
    ]);

    const jobsWrap = $('acJobsList');
    if (jobsWrap && jobsRes.ok) {
      const jobs = jobsRes.data.jobs || [];
      jobsWrap.innerHTML = jobs.length
        ? jobs
            .slice(0, 6)
            .map(
              (j) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#09090b;border:1px solid #27272a;border-radius:9px;font-size:0.79rem;gap:10px;">
            <div>
              <strong>${esc(j.id)}</strong> • <span>${esc(j.source_title || j.mode)}</span>
              ${j.error ? `<div style="color:#fca5a5;font-size:0.73rem;">${esc(j.error)}</div>` : ''}
            </div>
            <span class="ac-status-tag">${esc(j.status)} (${j.clips_created || 0}/${j.clips_requested || 0})</span>
          </div>`
            )
            .join('')
        : `<div style="color:#a1a1aa;font-size:0.8rem;">No Auto Clipping jobs recorded yet.</div>`;
    }

    const clipsWrap = $('acClipsList');
    if (clipsWrap && clipsRes.ok) {
      const clips = clipsRes.data.clips || [];
      clipsWrap.innerHTML = clips.length
        ? clips
            .slice(0, 12)
            .map((c) => {
              const canApprove = c.status === 'pending_review';
              const ytStatus = String(c.youtube_status || 'pending').toLowerCase();
              const igStatus = String(c.instagram_status || 'pending').toLowerCase();
              const ttStatus = String(c.tiktok_status || 'pending').toLowerCase();
              const ytFail = ytStatus === 'failed';
              const igFail = igStatus === 'failed';
              const ttFail = ttStatus === 'failed';
              const labelPlat = (name, st) => `${name} ${st.charAt(0).toUpperCase()}${st.slice(1)}`;
              return `
            <div class="ac-clip-item">
              <video controls preload="metadata" src="/api/autoclip/clips/${esc(c.id)}/file"></video>
              <strong style="font-size:0.84rem;">${esc(c.title || c.filename)}</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span class="ac-status-tag ${esc(ytStatus)}" title="${esc(c.youtube_error || labelPlat('YT', ytStatus))}">${esc(labelPlat('YT', ytStatus))}</span>
                <span class="ac-status-tag ${esc(igStatus)}" title="${esc(c.instagram_error || labelPlat('IG', igStatus))}">${esc(labelPlat('IG', igStatus))}</span>
                <span class="ac-status-tag ${esc(ttStatus)}" title="${esc(c.tiktok_error || labelPlat('TikTok', ttStatus))}">${esc(labelPlat('TikTok', ttStatus))}</span>
              </div>
              ${c.youtube_error ? `<small style="color:#fca5a5;">YT: ${esc(c.youtube_error)}</small>` : ''}
              ${c.instagram_error ? `<small style="color:#fca5a5;">IG: ${esc(c.instagram_error)}</small>` : ''}
              ${c.tiktok_error ? `<small style="color:#fca5a5;">TikTok: ${esc(c.tiktok_error)}</small>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;">
                ${canApprove ? `<button type="button" class="autoclip-btn-primary ac-approve-clip" data-id="${esc(c.id)}" style="padding:6px 10px;font-size:0.76rem;">Approve & Publish</button>` : ''}
                ${ytFail ? `<button type="button" class="autoclip-btn-secondary ac-retry-clip" data-id="${esc(c.id)}" data-plat="youtube" style="padding:6px 10px;font-size:0.75rem;">Retry YT</button>` : ''}
                ${igFail ? `<button type="button" class="autoclip-btn-secondary ac-retry-clip" data-id="${esc(c.id)}" data-plat="instagram" style="padding:6px 10px;font-size:0.75rem;">Retry IG</button>` : ''}
                ${ttFail ? `<button type="button" class="autoclip-btn-secondary ac-retry-clip" data-id="${esc(c.id)}" data-plat="tiktok" style="padding:6px 10px;font-size:0.75rem;">Retry TikTok</button>` : ''}
              </div>
            </div>`;
            })
            .join('')
        : `<div style="color:#a1a1aa;font-size:0.8rem;">No clips generated yet. Click "Start Now" to run discovery & clipping.</div>`;

      clipsWrap.querySelectorAll('.ac-approve-clip').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          await apiJson(`/api/autoclip/clips/${btn.dataset.id}/approve`, { method: 'POST' });
          await loadJobsAndClips();
        });
      });

      clipsWrap.querySelectorAll('.ac-retry-clip').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          await apiJson(`/api/autoclip/clips/${btn.dataset.id}/retry`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ platform: btn.dataset.plat }),
          });
          await loadJobsAndClips();
        });
      });
    }
  }

  async function loadFullState() {
    const { ok, status, data } = await apiJson('/api/autoclip/state');
    if (status === 403 || (data && data.locked)) {
      betaUnlocked = false;
      $('autoclipRoot')?.classList.add('is-locked');
      $('autoclipBetaOverlay')?.classList.remove('is-hidden');
      return;
    }
    if (ok && data.ok) {
      applyStateToUI(data);
      await loadJobsAndClips();
    }
  }

  function appendConsoleEntry(entry) {
    const box = $('acConsoleBox');
    if (!box || !entry) return;
    if (consoleFilter !== 'ALL' && entry.level !== consoleFilter) return;
    const row = document.createElement('div');
    row.className = 'ac-log-line';
    row.dataset.level = entry.level || 'INFO';
    row.innerHTML = `
      <span class="ac-log-ts">${esc(entry.timestamp)}</span>
      <span class="ac-log-lvl ${esc(entry.level)}">${esc(entry.level)}</span>
      <span class="ac-log-phase">[${esc(entry.phase)}]</span>
      <span class="ac-log-msg">${esc(entry.message)}</span>
    `;
    box.appendChild(row);
    while (box.children.length > 350) box.removeChild(box.firstChild);
    if (!consolePaused) box.scrollTop = box.scrollHeight;
  }

  function connectConsoleStream() {
    if (eventSource || !betaUnlocked) return;
    if (location.protocol === 'file:' || Boolean(window.AndroidBridge)) return;
    const box = $('acConsoleBox');
    if (box) box.innerHTML = '';
    eventSource = new EventSource('/api/autoclip/console/stream');
    eventSource.onmessage = (ev) => {
      try {
        const entry = JSON.parse(ev.data);
        appendConsoleEntry(entry);
      } catch (_) {}
    };
  }

  function disconnectConsoleStream() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  }

  function startPolling() {
    if (statePollTimer) return;
    statePollTimer = setInterval(() => {
      if (betaUnlocked && document.getElementById('autoclip')?.style.display !== 'none') {
        loadFullState();
      }
    }, 5000);
  }

  function stopPolling() {
    if (statePollTimer) {
      clearInterval(statePollTimer);
      statePollTimer = null;
    }
  }

  function wireDashboardControls() {
    // Master toggle
    $('acMasterEnabled')?.addEventListener('change', (e) => {
      saveConfigPatch({ enabled: Boolean(e.target.checked) });
    });

    // Controls: Start, Pause, Resume, Stop
    $('acBtnStartNow')?.addEventListener('click', async () => {
      const startNow = async () => {
        const { ok, data } = await apiJson('/api/autoclip/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        if (!ok && data?.cooldown) {
          setExtendStatus(data.error || 'AutoClip is in cooldown. Extend time with tokens to resume.', 'err');
        } else if (ok && data?.runtime) {
          saveLocalRuntime(data.runtime);
          renderRuntimeClock();
        }
        await loadFullState();
      };
      if (typeof window.clipifyRequireClipGate === 'function') {
        window.clipifyRequireClipGate(startNow);
        return;
      }
      if (window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
        window.ClipifyAuth.requireAuth(startNow, 'Create or sign in to an account to start Auto Clipping.');
        return;
      }
      await startNow();
    });

    // Runtime Extension Stepper, Custom Input, Presets, Spend Tokens & Watch Ad
    function applyExtendMinutes(val) {
      const parsed = Math.max(1, Math.floor(Number(val) || 1));
      extendMinutes = parsed;
      const inp = $('acExtendMinutesInput');
      if (inp) inp.value = String(parsed);
      renderExtensionSummary();
    }

    $('acExtendMinusBtn')?.addEventListener('click', () => {
      applyExtendMinutes(Math.max(30, extendMinutes - 30));
    });
    $('acExtendPlusBtn')?.addEventListener('click', () => {
      applyExtendMinutes(extendMinutes + 30);
    });
    $('acExtendMinutesInput')?.addEventListener('input', (e) => {
      const raw = Number(e.target.value);
      if (Number.isFinite(raw) && raw >= 1) {
        extendMinutes = Math.floor(raw);
        renderExtensionSummary();
      }
    });
    $('acExtendMinutesInput')?.addEventListener('blur', (e) => {
      applyExtendMinutes(e.target.value);
    });
    document.querySelectorAll('.ac-ext-preset').forEach((btn) => {
      btn.addEventListener('click', () => applyExtendMinutes(Number(btn.dataset.extMin) || 150));
    });

    $('acBtnWatchAdTokens')?.addEventListener('click', () => {
      if (window.ClipifyAccount && typeof window.ClipifyAccount.watchAdForToken === 'function') {
        setExtendStatus('Opening rewarded ad… Complete it to earn +0.1 token.', '');
        window.ClipifyAccount.watchAdForToken((res) => {
          updateTokenBalanceDisplay();
          if (res?.ok) {
            setExtendStatus(`✓ +0.1 token earned! Balance: ${Number(res.tokens ?? getDisplayedBalance()).toFixed(2).replace(/\.?0+$/, '')}`, 'ok');
          } else {
            setExtendStatus(res?.error || 'Ad was not completed.', 'err');
          }
        });
      } else if (typeof window.openClipifyTokensModal === 'function') {
        window.openClipifyTokensModal();
      }
    });

    $('acBtnSpendExtend')?.addEventListener('click', async () => {
      if (spendBusy) return;
      const info = calcAutoClipTokenCost(extendMinutes);
      if (window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
        window.ClipifyAuth.requireAuth(() => {}, 'Sign in to extend your AutoClip runtime with tokens.');
        return;
      }
      const btn = $('acBtnSpendExtend');
      spendBusy = true;
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Processing…';
      }
      setExtendStatus(`Spending ${info.costFormatted} tokens for +${info.minutes} minutes…`, '');

      try {
        let spendRes = { ok: false, error: 'Token API unavailable.' };
        if (window.ClipifyAccount && typeof window.ClipifyAccount.spendTokens === 'function') {
          spendRes = await window.ClipifyAccount.spendTokens(info.cost);
        } else {
          const jwt = localStorage.getItem('clipify_cf_jwt_v1') || '';
          const r = await fetch('https://db.projectclipzy.workers.dev/api/tokens/spend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
            body: JSON.stringify({ amount: info.cost }),
          });
          const d = await r.json().catch(() => ({}));
          if (r.status === 400) spendRes = { ok: false, insufficient: true, error: d.error || 'Insufficient tokens' };
          else if (!r.ok || d.ok === false) spendRes = { ok: false, error: d.error || `HTTP ${r.status}` };
          else spendRes = { ok: true, tokens: Number(d.tokens ?? 0) };
        }

        if (!spendRes.ok) {
          setExtendStatus(
            spendRes.insufficient
              ? `Insufficient tokens (need ${info.costFormatted}). Tap "Watch Ad for Tokens" or redeem a promo code.`
              : (spendRes.error || 'Could not spend tokens.'),
            'err'
          );
          return;
        }

        // Extend timer locally (instant persistence) and on backend SQLite
        const curRt = getMergedRuntime(currentState?.runtime);
        const nowMs = Date.now();
        const curEndMs = curRt.active_until ? (Date.parse(curRt.active_until) || 0) : 0;
        const baseMs = curEndMs > nowMs ? curEndMs : nowMs;
        const nextUntil = new Date(baseMs + info.minutes * 60 * 1000).toISOString();
        saveLocalRuntime(Object.assign({}, curRt, {
          active_until: nextUntil,
          cooldown_until: '',
          expired: false,
          in_cooldown: false,
          purchased_minutes: Number(curRt.purchased_minutes || 0) + info.minutes,
        }));

        const extRes = await apiJson('/api/autoclip/runtime/extend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ minutes: info.minutes }),
        });
        if (extRes.ok && extRes.data?.runtime) {
          saveLocalRuntime(extRes.data.runtime);
        }
        renderRuntimeClock();
        updateTokenBalanceDisplay();
        setExtendStatus(`✓ Added +${info.minutes} minutes (${info.costFormatted} tokens spent)!`, 'ok');
      } catch (err) {
        setExtendStatus(err?.message || 'Network error while extending timer.', 'err');
      } finally {
        spendBusy = false;
        if (btn) btn.disabled = false;
        renderExtensionSummary();
      }
    });

    window.addEventListener('clipify:sessionChanged', updateTokenBalanceDisplay);
    window.addEventListener('clipify:authChanged', updateTokenBalanceDisplay);
    $('acBtnPause')?.addEventListener('click', async () => {
      await apiJson('/api/autoclip/pause', { method: 'POST' });
      await loadFullState();
    });
    $('acBtnResume')?.addEventListener('click', async () => {
      await apiJson('/api/autoclip/resume', { method: 'POST' });
      await loadFullState();
    });
    $('acBtnStop')?.addEventListener('click', async () => {
      await apiJson('/api/autoclip/stop', { method: 'POST' });
      await loadFullState();
    });

    // Mode buttons
    document.querySelectorAll('.ac-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => saveConfigPatch({ mode: btn.dataset.mode }));
    });

    // Category dropdown
    const trigger = $('acCatDropdownTrigger');
    const menu = $('acCatDropdownMenu');
    trigger?.addEventListener('click', () => menu?.classList.toggle('open'));
    $('acCatSearchInput')?.addEventListener('input', () => {
      renderCategoryPicker(currentState?.config?.categories || []);
    });

    function addCustomCategory() {
      const inp = $('acCustomCatInput');
      const raw = String(inp?.value || '').trim().slice(0, 48);
      if (!raw) return;
      const customList = getAllCustomCategories();
      if (!customList.some((x) => x.toLowerCase() === raw.toLowerCase())) {
        customList.push(raw);
      }
      saveLocalCustomCategories(customList);
      const selected = new Set(Array.isArray(currentState?.config?.categories) ? currentState.config.categories : []);
      selected.add(raw);
      if (inp) inp.value = '';
      if (currentState && currentState.config) {
        currentState.config.custom_categories = customList;
        currentState.config.categories = Array.from(selected);
      }
      saveConfigPatch({ custom_categories: customList, categories: Array.from(selected) });
      renderCategoryPicker(Array.from(selected));
    }
    $('acAddCustomCatBtn')?.addEventListener('click', addCustomCategory);
    $('acCustomCatInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomCategory();
      }
    });

    $('acCustomSearch')?.addEventListener('change', (e) => saveConfigPatch({ custom_search: e.target.value }));
    $('acLanguageSelect')?.addEventListener('change', (e) => saveConfigPatch({ language: e.target.value }));
    $('acRegionSelect')?.addEventListener('change', (e) => saveConfigPatch({ region: e.target.value }));
    $('acMinViewsSelect')?.addEventListener('change', (e) => saveConfigPatch({ min_views: Number(e.target.value || 0) }));

    // Clip counts
    document.querySelectorAll('.ac-clip-preset').forEach((btn) => {
      btn.addEventListener('click', () => saveConfigPatch({ clips_per_video: Number(btn.dataset.count) }));
    });
    $('acCustomClipCount')?.addEventListener('change', (e) => saveConfigPatch({ clips_per_video: Math.max(1, Number(e.target.value || 3)) }));
    $('acMaxClipsSession')?.addEventListener('change', (e) => saveConfigPatch({ max_clips_per_session: Math.max(1, Number(e.target.value || 10)) }));
    $('acMaxVideosSession')?.addEventListener('change', (e) => saveConfigPatch({ max_videos_per_session: Math.max(1, Number(e.target.value || 3)) }));

    // Split screen & dual publish toggles
    $('acSplitScreenToggle')?.addEventListener('change', (e) => saveConfigPatch({ split_screen: Boolean(e.target.checked) }));
    $('acSplitLayoutSelect')?.addEventListener('change', (e) => saveConfigPatch({ split_screen_layout: e.target.value }));
    $('acPublishYoutubeToggle')?.addEventListener('change', (e) => saveConfigPatch({ publish_youtube: Boolean(e.target.checked), discover_youtube: Boolean(e.target.checked) }));
    $('acPublishInstagramToggle')?.addEventListener('change', (e) => saveConfigPatch({ publish_instagram: Boolean(e.target.checked) }));
    $('acDiscoverTwitchToggle')?.addEventListener('change', (e) => saveConfigPatch({ discover_twitch: Boolean(e.target.checked) }));
    $('acPublishTikTokToggle')?.addEventListener('change', (e) => saveConfigPatch({ publish_tiktok: Boolean(e.target.checked) }));
    $('acReviewBeforePublishToggle')?.addEventListener('change', (e) => saveConfigPatch({ review_before_publish: Boolean(e.target.checked) }));
    $('acPrivacySelect')?.addEventListener('change', (e) => saveConfigPatch({ privacy: e.target.value }));

    // Schedule
    $('acSchedPreset')?.addEventListener('change', (e) => saveSchedulePatch({ preset: e.target.value }));
    $('acSchedStartDate')?.addEventListener('change', (e) => saveSchedulePatch({ start_date: e.target.value }));
    $('acSchedStartTime')?.addEventListener('change', (e) => saveSchedulePatch({ start_time: e.target.value }));
    $('acSchedEndTime')?.addEventListener('change', (e) => saveSchedulePatch({ end_time: e.target.value }));
    document.querySelectorAll('.ac-day-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const curDays = new Set(currentState?.schedule?.days || []);
        if (curDays.has(btn.dataset.day)) curDays.delete(btn.dataset.day);
        else curDays.add(btn.dataset.day);
        saveSchedulePatch({ days: Array.from(curDays) });
      });
    });

    // Branding
    $('acWmFileInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const fd = new FormData();
      fd.append('file', f);
      const res = await fetch('/api/autoclip/branding/watermark', { method: 'POST', body: fd });
      if (res.ok) await loadFullState();
    });
    $('acWmEnabled')?.addEventListener('change', (e) => saveBrandingPatch({ watermark_enabled: Boolean(e.target.checked) }));
    $('acWmPos')?.addEventListener('change', (e) => saveBrandingPatch({ watermark_position: e.target.value }));
    $('acWmSize')?.addEventListener('change', (e) => saveBrandingPatch({ watermark_size_pct: Number(e.target.value) }));
    $('acWmOpacity')?.addEventListener('change', (e) => saveBrandingPatch({ watermark_opacity: Number(e.target.value) }));
    $('acWmMargin')?.addEventListener('change', (e) => saveBrandingPatch({ watermark_margin: Number(e.target.value) }));
    $('acTextEnabled')?.addEventListener('change', (e) => saveBrandingPatch({ text_enabled: Boolean(e.target.checked) }));
    $('acTextContent')?.addEventListener('change', (e) => saveBrandingPatch({ text_content: e.target.value }));
    $('acTextSize')?.addEventListener('change', (e) => saveBrandingPatch({ text_size: Number(e.target.value) }));
    $('acTextColor')?.addEventListener('change', (e) => saveBrandingPatch({ text_color: e.target.value }));
    $('acTextPos')?.addEventListener('change', (e) => saveBrandingPatch({ text_position: e.target.value }));
    $('acTextBgEnabled')?.addEventListener('change', (e) => saveBrandingPatch({ text_bg_enabled: Boolean(e.target.checked) }));
    $('acTextAnim')?.addEventListener('change', (e) => saveBrandingPatch({ text_animation: e.target.value }));

    // Copy callback URL buttons
    document.querySelectorAll('.ac-copy-callback-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = $(btn.dataset.copyTarget);
        const text = target?.textContent?.trim();
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          const orig = btn.textContent;
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = orig; }, 1600);
        } catch {}
      });
    });

    // OAuth connect / setup / verify / disconnect for YouTube, Instagram, Twitch & TikTok
    ['youtube', 'instagram', 'twitch', 'tiktok'].forEach((plat) => {
      const cap = plat === 'youtube' ? 'Yt' : (plat === 'instagram' ? 'Ig' : (plat === 'twitch' ? 'Tw' : 'Tt'));
      const drawer = $(`ac${cap}CredsDrawer`);
      const msgEl = $(`ac${cap}CredsMsg`);
      const redirEl = $(`ac${cap}RedirectUri`);
      if (redirEl) {
        const cbOrigin = (window.location.protocol === 'file:' || !window.location.origin || window.location.origin === 'null')
          ? 'http://127.0.0.1:5000'
          : window.location.origin;
        redirEl.textContent = `${cbOrigin}/api/publish/oauth/${plat}/callback`;
      }
      function showCredsMsg(text, isErr = false) {
        if (!msgEl) return;
        msgEl.textContent = text;
        msgEl.style.display = 'block';
        msgEl.style.color = isErr ? '#fca5a5' : '#4ade80';
      }

      $(`acBtnSetup${cap}`)?.addEventListener('click', () => {
        drawer?.classList.toggle('open');
      });

      $(`acBtnConnect${cap}`)?.addEventListener('click', async () => {
        const { data } = await apiJson(`/api/publish/oauth/${plat}/start`);
        if (!data.ok || !data.auth_url) {
          drawer?.classList.add('open');
          showCredsMsg(data.error || `Enter your ${plat} credentials below first.`, true);
          return;
        }
        window.open(data.auth_url, `clipify_oauth_${plat}`, 'width=560,height=680');
      });

      $(`acBtnSave${cap}Creds`)?.addEventListener('click', async () => {
        let body = {};
        if (plat === 'youtube') {
          body = {
            client_id: $(`acYtClientId`)?.value?.trim() || '',
            client_secret: $(`acYtClientSecret`)?.value?.trim() || '',
            access_token: $(`acYtAccessToken`)?.value?.trim() || '',
            refresh_token: $(`acYtRefreshToken`)?.value?.trim() || '',
          };
        } else if (plat === 'instagram') {
          body = {
            app_id: $(`acIgAppId`)?.value?.trim() || '',
            app_secret: $(`acIgAppSecret`)?.value?.trim() || '',
            access_token: $(`acIgToken`)?.value?.trim() || '',
            instagram_account_id: $(`acIgUserId`)?.value?.trim() || '',
          };
        } else if (plat === 'twitch') {
          body = {
            client_id: $(`acTwClientId`)?.value?.trim() || '',
            client_secret: $(`acTwClientSecret`)?.value?.trim() || '',
            access_token: $(`acTwAccessToken`)?.value?.trim() || '',
            display_name: $(`acTwChannelName`)?.value?.trim() || '',
          };
        } else {
          body = {
            client_key: $(`acTtClientKey`)?.value?.trim() || '',
            client_secret: $(`acTtClientSecret`)?.value?.trim() || '',
            access_token: $(`acTtAccessToken`)?.value?.trim() || '',
            open_id: $(`acTtOpenId`)?.value?.trim() || '',
          };
        }
        const { ok, data } = await apiJson(`/api/publish/oauth/${plat}/credentials`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!ok || !data.ok) {
          showCredsMsg(data.error || 'Could not save credentials.', true);
          return;
        }
        showCredsMsg(data.account?.connected ? `Connected: ${data.account.account_name || plat}` : 'Credentials saved! Launching authorization...', false);
        await loadFullState();
        if (!data.account?.connected) {
          const authRes = await apiJson(`/api/publish/oauth/${plat}/start`);
          if (authRes.data?.ok && authRes.data?.auth_url) {
            window.open(authRes.data.auth_url, `clipify_oauth_${plat}`, 'width=560,height=680');
          }
        }
      });

      $(`acBtnVerify${cap}`)?.addEventListener('click', async () => {
        const { data } = await apiJson(`/api/publish/oauth/${plat}/verify`, { method: 'POST' });
        if (data.ok) {
          showCredsMsg(`Verified: ${data.account_name || 'Connected'}`, false);
        } else {
          drawer?.classList.add('open');
          showCredsMsg(data.error || 'Not connected yet.', true);
        }
        await loadFullState();
      });

      $(`acBtnDisconnect${cap}`)?.addEventListener('click', async () => {
        await apiJson(`/api/publish/oauth/${plat}/disconnect`, { method: 'POST' });
        if (msgEl) msgEl.style.display = 'none';
        await loadFullState();
      });
    });

    window.addEventListener('message', (ev) => {
      if (ev?.data?.type === 'clipify:oauthDone' && betaUnlocked) loadFullState();
    });

    // Console actions
    $('acConsoleFilter')?.addEventListener('change', async (e) => {
      consoleFilter = e.target.value || 'ALL';
      const box = $('acConsoleBox');
      if (box) box.innerHTML = '';
      const { ok, data } = await apiJson(`/api/autoclip/console/logs?level=${encodeURIComponent(consoleFilter)}`);
      if (ok && Array.isArray(data.logs)) data.logs.forEach(appendConsoleEntry);
    });
    $('acConsolePauseBtn')?.addEventListener('click', () => {
      consolePaused = !consolePaused;
      const btn = $('acConsolePauseBtn');
      if (btn) btn.textContent = consolePaused ? 'Resume Scroll' : 'Pause Scroll';
    });
    $('acConsoleCopyBtn')?.addEventListener('click', () => {
      const box = $('acConsoleBox');
      if (box && navigator.clipboard) navigator.clipboard.writeText(box.innerText || '');
    });
    $('acConsoleDownloadBtn')?.addEventListener('click', () => {
      window.location.href = '/api/autoclip/console/download';
    });
    $('acConsoleClearBtn')?.addEventListener('click', async () => {
      await apiJson('/api/autoclip/console/clear', { method: 'POST' });
      const box = $('acConsoleBox');
      if (box) box.innerHTML = '';
    });
  }

  window.initAutoClippingView = function () {
    if (!initialized) {
      initialized = true;
      wireBetaGate();
      wireDashboardControls();
    }
    startRuntimeTicker();
    renderExtensionSummary();
    refreshBetaStatus();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      if (document.getElementById('autoclip')) window.initAutoClippingView();
    });
  } else if (document.getElementById('autoclip')) {
    window.initAutoClippingView();
  }
})();
