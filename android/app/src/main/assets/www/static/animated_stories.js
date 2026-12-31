(function () {
  'use strict';
  const STORAGE_JOB_KEY = 'clipify_active_story_job_v1';
  let pollTimer = null;
  let cooldownTimer = null;
  let cooldownRemaining = 0;
  let modelsCache = null;
  let optionsCache = null;
  let currentJobId = null;
  const loadedFonts = new Set();

  const $ = (id) => document.getElementById(id);
  let lastLoggedLine = '';

  function logConsole(line) {
    const pre = $('storyLiveConsole');
    if (!pre || !line || line === lastLoggedLine) return;
    lastLoggedLine = line;
    const ts = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    pre.textContent = (pre.textContent ? pre.textContent + '\n' : '') + `[${ts}] ${line}`;
    pre.scrollTop = pre.scrollHeight;
  }

  function getStoryUserHeader() {
    try {
      const raw = localStorage.getItem('clipify_supabase_session_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.username) {
          const s = String(parsed.username).trim();
          return /^[\x20-\x7E]*$/.test(s) ? s : encodeURIComponent(s);
        }
      }
    } catch (_) {}
    return 'desktop_local';
  }

  function getLookStyle() {
    const checked = document.querySelector('input[name="storyLookStyle"]:checked');
    return checked ? checked.value : '2d';
  }

  function getCaptionConfig() {
    return {
      font: ($('storyFontSelect') && $('storyFontSelect').value) || 'poppins',
      size: Number(($('storyFontSizeRange') && $('storyFontSizeRange').value) || 46),
      color: ($('storyBaseColor') && $('storyBaseColor').value) || '#faf5eb',
      stroke_color: ($('storyStrokeColor') && $('storyStrokeColor').value) || '#000000',
      stroke_width: Number(($('storyStrokeWidthRange') && $('storyStrokeWidthRange').value) || 6),
      y: Number(($('storyPosRange') && $('storyPosRange').value) || 12),
      words: Number(($('storyWordsRange') && $('storyWordsRange').value) || 7),
      uppercase: !!($('storyUppercaseChk') && $('storyUppercaseChk').checked),
      box: !!($('storyBoxChk') && $('storyBoxChk').checked),
    };
  }

  async function ensureFontLoaded(fontKey) {
    if (!fontKey || loadedFonts.has(fontKey)) return;
    loadedFonts.add(fontKey);
    if (location.protocol === 'file:' || Boolean(window.AndroidBridge)) return;
    try {
      const f = new FontFace(`as-${fontKey}`, `url(/api/stories/fonts/${encodeURIComponent(fontKey)})`);
      await f.load();
      document.fonts.add(f);
    } catch (_) {}
  }

  async function updateCaptionPreview() {
    const c = getCaptionConfig();
    if ($('storyFontSizeVal')) $('storyFontSizeVal').textContent = `${c.size}px`;
    if ($('storyPosVal')) $('storyPosVal').textContent = `${Math.round(c.y)}%`;
    if ($('storyWordsVal')) $('storyWordsVal').textContent = `${c.words}`;
    if ($('storyStrokeWidthVal')) $('storyStrokeWidthVal').textContent = `${c.stroke_width}px`;
    if ($('storyBaseColorHex')) $('storyBaseColorHex').textContent = c.color.toUpperCase();
    if ($('storyStrokeColorHex')) $('storyStrokeColorHex').textContent = c.stroke_color.toUpperCase();

    await ensureFontLoaded(c.font);
    const mock = $('storyLiveCaptionMock');
    if (!mock) return;
    const scale = 340 / 720;
    mock.style.top = `${c.y}%`;
    mock.style.fontFamily = `"as-${c.font}", sans-serif`;
    mock.style.fontSize = `${Math.max(12, Math.round(c.size * scale))}px`;
    mock.style.color = c.color;
    mock.style.textTransform = c.uppercase ? 'uppercase' : 'none';
    mock.style.background = c.box ? 'rgba(0,0,0,0.72)' : 'rgba(255,255,255,0.04)';
    mock.style.webkitTextStroke = `${Math.max(0, c.stroke_width * scale).toFixed(1)}px ${c.stroke_color}`;
    const hi = $('storyMockHiWord');
    if (hi) hi.style.color = c.color;
    const sp = mock.querySelectorAll('span');
    sp.forEach((s) => {
      if (s.id !== 'storyResizeHandle') s.style.color = c.color;
    });
  }

  function applyMoodDefaults(mood) {
    if (!optionsCache || !optionsCache.caption_defaults) return;
    const d = optionsCache.caption_defaults[mood === 'auto' ? 'calm' : mood];
    if (!d) return;
    if ($('storyFontSelect')) $('storyFontSelect').value = d.font;
    if ($('storyFontSizeRange')) $('storyFontSizeRange').value = d.size;
    if ($('storyBaseColor')) $('storyBaseColor').value = d.color;
    if ($('storyStrokeColor')) $('storyStrokeColor').value = d.stroke_color;
    if ($('storyStrokeWidthRange')) $('storyStrokeWidthRange').value = d.stroke_width;
    if ($('storyPosRange')) $('storyPosRange').value = d.y;
    if ($('storyWordsRange')) $('storyWordsRange').value = d.words;
    updateCaptionPreview();
  }

  function setStatus(msg, meta = '', isError = false, pct = 15) {
    const box = $('storyStatusBox');
    const txt = $('storyStatusText');
    const mEl = $('storyStatusMeta');
    const fill = $('storyProgressFill');
    if (!box || !txt) return;
    if (!msg) {
      box.style.display = 'none';
      return;
    }
    box.style.display = 'block';
    box.style.borderColor = isError ? '#ef4444' : '#27272a';
    txt.style.color = isError ? '#fca5a5' : '#fafafa';
    txt.textContent = msg;
    if (mEl) mEl.textContent = meta || '';
    if (fill) {
      fill.style.width = `${Math.max(5, Math.min(100, pct))}%`;
      fill.style.background = isError ? '#ef4444' : '#fafafa';
    }
  }

  function showVideo(url, jobId, autoPlay = false) {
    const empty = $('storyEmptyPreview');
    const vid = $('storyVideoPreview');
    const dl = $('storyDownloadLink');
    const re = $('storyRestyleBtn');
    if (jobId) currentJobId = jobId;
    if (empty) empty.style.display = 'none';
    if (vid) {
      vid.hidden = false;
      vid.style.display = 'block';
      vid.preload = 'metadata';
      vid.onerror = () => {
        const msg = 'Could not play this animated story video. Try refreshing or downloading it.';
        setStatus(msg, '', true, 100);
        logConsole(`Error: ${msg}`);
      };
      vid.src = url;
      vid.load();
      if (autoPlay) {
        try {
          vid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (_) {}
        const p = vid.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    }
    if (dl) {
      dl.hidden = false;
      dl.style.display = 'inline-flex';
      dl.href = `${url}${url.includes('?') ? '&' : '?'}download=1`;
    }
    if (re) {
      re.hidden = !currentJobId;
      re.style.display = currentJobId ? 'inline-flex' : 'none';
    }
  }

  function hideVideo() {
    const empty = $('storyEmptyPreview');
    const vid = $('storyVideoPreview');
    const dl = $('storyDownloadLink');
    const re = $('storyRestyleBtn');
    if (empty) empty.style.display = 'flex';
    if (vid) {
      vid.hidden = true;
      vid.style.display = 'none';
      vid.removeAttribute('src');
    }
    if (dl) {
      dl.hidden = true;
      dl.style.display = 'none';
    }
    if (re) {
      re.hidden = true;
      re.style.display = 'none';
    }
  }

  function formatCooldown(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function applyCooldownUI(sec, vipActive) {
    cooldownRemaining = vipActive ? 0 : Math.max(0, Number(sec || 0));
    const btn = $('storyGenerateBtn');
    const wrap = $('storyCooldownWrap');
    if (cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
    if (!btn) return;
    if (cooldownRemaining <= 0) {
      btn.disabled = false;
      btn.textContent = 'Generate video';
      btn.style.background = '#fafafa';
      btn.style.color = '#09090b';
      btn.style.borderColor = '#fafafa';
      btn.style.cursor = 'pointer';
      if (wrap) wrap.style.display = 'none';
      return;
    }
    const tick = () => {
      if (cooldownRemaining <= 0) {
        clearInterval(cooldownTimer);
        cooldownTimer = null;
        applyCooldownUI(0, false);
        return;
      }
      btn.disabled = true;
      btn.textContent = `Cooldown ${formatCooldown(cooldownRemaining)}`;
      btn.style.background = '#27272a';
      btn.style.color = '#a1a1aa';
      btn.style.borderColor = '#3f3f46';
      btn.style.cursor = 'not-allowed';
      if (wrap) wrap.style.display = 'flex';
      cooldownRemaining -= 1;
    };
    tick();
    cooldownTimer = setInterval(tick, 1000);
  }

  let lastValidStoryProvider = 'ollama';

  function isStoryPremiumAuthorized() {
    if (modelsCache && typeof modelsCache.premium_authorized === 'boolean') return modelsCache.premium_authorized;
    if (modelsCache && modelsCache.vip_active) return true;
    return !!(typeof window.ClipifyIsVipActive === 'function' && window.ClipifyIsVipActive());
  }

  function syncStoryProviderOptions() {
    const provSel = $('storyProviderSelect');
    if (!provSel) return;
    const premOk = isStoryPremiumAuthorized();
    const premOpt = provSel.querySelector('option[value="premium"]');
    if (premOpt) {
      premOpt.textContent = premOk ? '★ Premium Models (VIP)' : '★ Premium Models (VIP) 🔒';
      premOpt.style.color = premOk ? '#fde68a' : '#a5b4fc';
      premOpt.style.fontWeight = '700';
    }
    provSel.style.borderColor = provSel.value === 'premium' ? 'rgba(251,191,36,0.65)' : '#27272a';
  }

  function openVipPromptFromStories() {
    const msg = 'VIP required to use Premium Models.';
    setStatus(msg, 'Get VIP', true, 10);
    logConsole(`Locked: ${msg}`);
    if (typeof window.showToast === 'function') window.showToast(msg);
    const vipNav = document.querySelector('[data-nav="vip"]');
    if (vipNav) vipNav.click();
    else if (typeof window.navigateTo === 'function') window.navigateTo('vip');
  }

  function populateModelOptions(provider) {
    const sel = $('storyModelSelect');
    if (!sel || !modelsCache) return;
    sel.innerHTML = '';
    if (provider === 'premium') {
      const vipModels = Array.isArray(modelsCache.premium_models) && modelsCache.premium_models.length
        ? modelsCache.premium_models
        : (modelsCache.available_hf_models || ['Qwen/Qwen2.5-72B-Instruct']);
      const grp = document.createElement('optgroup');
      grp.label = '★ Premium Models (VIP)';
      vipModels.forEach((m) => grp.appendChild(new Option(`★ ${m}`, m)));
      sel.appendChild(grp);
      if (modelsCache.selected_cloud_model && vipModels.includes(modelsCache.selected_cloud_model)) {
        sel.value = modelsCache.selected_cloud_model;
      }
      sel.style.borderColor = 'rgba(251,191,36,0.55)';
    } else if (provider === 'groq') {
      sel.style.borderColor = '#27272a';
      const groqModels = Array.isArray(modelsCache.available_groq_models) && modelsCache.available_groq_models.length
        ? modelsCache.available_groq_models
        : ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
      groqModels.forEach((m) => sel.add(new Option(m, m)));
      if (modelsCache.groq_model && groqModels.includes(modelsCache.groq_model)) {
        sel.value = modelsCache.groq_model;
      }
    } else if (provider === 'huggingface') {
      sel.style.borderColor = '#27272a';
      const hfModels = modelsCache.available_hf_models || ['Qwen/Qwen2.5-72B-Instruct'];
      hfModels.forEach((m) => sel.add(new Option(m, m)));
      if (modelsCache.hf_model) sel.value = modelsCache.hf_model;
    } else {
      sel.style.borderColor = '#27272a';
      const list = Array.isArray(modelsCache.ollama_models) && modelsCache.ollama_models.length
        ? modelsCache.ollama_models
        : [modelsCache.default_ollama_model || 'qwen3:4b'];
      list.forEach((m) => sel.add(new Option(m, m)));
      if (modelsCache.default_ollama_model && list.includes(modelsCache.default_ollama_model)) {
        sel.value = modelsCache.default_ollama_model;
      }
    }
  }

  async function loadOptionsAndModels() {
    try {
      const [optR, modR] = await Promise.all([
        fetch('/api/stories/options'),
        fetch('/api/stories/models', { headers: { 'X-Clipify-User': getStoryUserHeader() } }),
      ]);
      if (optR.ok) {
        optionsCache = await optR.json();
        const fontSel = $('storyFontSelect');
        if (fontSel && Array.isArray(optionsCache.fonts)) {
          fontSel.innerHTML = '';
          optionsCache.fonts.forEach((f) => fontSel.add(new Option(f.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()), f)));
        }
        applyMoodDefaults(($('storyStyleSelect') && $('storyStyleSelect').value) || 'auto');
      }
      if (modR.ok) {
        modelsCache = await modR.json();
        const voiceSel = $('storyVoiceSelect');
        if (voiceSel && Array.isArray(modelsCache.voices)) {
          voiceSel.innerHTML = '';
          modelsCache.voices.forEach((v) => voiceSel.add(new Option(v.label, v.id)));
        }
        const provSel = $('storyProviderSelect');
        if (provSel) {
          syncStoryProviderOptions();
          const premOk = isStoryPremiumAuthorized();
          const cfgProv = modelsCache.provider || 'ollama';
          if (cfgProv === 'premium' && premOk) provSel.value = 'premium';
          else if (cfgProv === 'groq' && modelsCache.groq_key_configured) provSel.value = 'groq';
          else if (cfgProv === 'huggingface' && modelsCache.hf_token_configured) provSel.value = 'huggingface';
          else provSel.value = 'ollama';
          lastValidStoryProvider = provSel.value;
          populateModelOptions(provSel.value);
          syncStoryProviderOptions();
        }
        applyCooldownUI(modelsCache.cooldown_remaining || 0, !!modelsCache.vip_active);
      }
    } catch (_) {
      logConsole("Can't reach the story server.");
    }
  }

  async function loadStoryHistory() {
    const grid = $('storyHistoryGrid');
    if (!grid) return;
    try {
      const r = await fetch('/api/stories', { headers: { 'X-Clipify-User': getStoryUserHeader() } });
      if (!r.ok) return;
      const d = await r.json();
      const items = d.stories || [];
      if (!items.length) {
        grid.innerHTML = '<div style="font-size:0.82rem;color:#71717a;">No animated stories generated yet.</div>';
        return;
      }
      grid.innerHTML = items.map((s) => {
        const titleTxt = (s.title || s.idea || 'Untitled').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const ideaSub = s.idea && s.title && s.idea.trim().toLowerCase() !== s.title.trim().toLowerCase()
          ? `"${s.idea.replace(/</g, '&lt;').replace(/>/g, '&gt;')}" · `
          : '';
        const vidUrl = String(s.video_url || '').replace(/"/g, '&quot;');
        return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 12px;background:#09090b;border:1px solid #27272a;border-radius:10px;flex-wrap:wrap;">
          <button type="button" data-play-id="${s.id}" data-play-url="${vidUrl}" aria-label="Play ${titleTxt}" style="position:relative;flex:0 0 54px;width:54px;aspect-ratio:9/16;border-radius:7px;overflow:hidden;border:1px solid #27272a;background:#000;padding:0;cursor:pointer;">
            <video muted playsinline preload="metadata" src="${vidUrl}#t=0.5" style="width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;"></video>
            <span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.28);color:#fff;font-size:0.78rem;text-shadow:0 1px 4px #000;">▶</span>
          </button>
          <div style="min-width:180px;flex:1;">
            <div style="font-size:0.9rem;font-weight:700;color:#fafafa;">${titleTxt}</div>
            <div style="font-size:0.74rem;color:#a1a1aa;margin-top:2px;">${ideaSub}${s.visual_style || s.mood || 'auto'} · ${s.scene_count || 0} scenes · ${s.file_size_mb || 0} MB</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" data-play-id="${s.id}" data-play-url="${vidUrl}" style="height:32px;padding:0 12px;background:#fafafa;color:#09090b;border:none;border-radius:7px;font-size:0.76rem;font-weight:700;cursor:pointer;">Play</button>
            <a href="${vidUrl}&download=1" download="story.mp4" style="height:32px;padding:0 10px;display:inline-flex;align-items:center;background:#121215;color:#fafafa;border:1px solid #27272a;border-radius:7px;font-size:0.76rem;text-decoration:none;">↓</a>
            <button type="button" data-del-id="${s.id}" style="height:32px;padding:0 10px;background:#121215;color:#fca5a5;border:1px solid #27272a;border-radius:7px;font-size:0.76rem;cursor:pointer;">Delete</button>
          </div>
        </div>
      `;
      }).join('');
      grid.querySelectorAll('[data-play-url]').forEach((b) => {
        b.addEventListener('click', () => showVideo(b.getAttribute('data-play-url'), b.getAttribute('data-play-id'), true));
      });
      grid.querySelectorAll('[data-del-id]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-del-id');
          await fetch(`/api/stories/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { 'X-Clipify-User': getStoryUserHeader() },
          });
          loadStoryHistory();
        });
      });
    } catch (_) {}
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function setBusy(on) {
    const gen = $('storyGenerateBtn');
    const re = $('storyRestyleBtn');
    if (gen && cooldownRemaining <= 0) gen.disabled = !!on;
    if (re) re.disabled = !!on;
  }

  function pollJob(jobId) {
    stopPolling();
    currentJobId = jobId;
    try { localStorage.setItem(STORAGE_JOB_KEY, jobId); } catch (_) {}
    setBusy(true);

    const check = async () => {
      try {
        const r = await fetch(`/api/stories/${encodeURIComponent(jobId)}`, {
          headers: { 'X-Clipify-User': getStoryUserHeader() },
        });
        if (!r.ok) {
          stopPolling();
          setBusy(false);
          return;
        }
        const j = await r.json();
        const pct = Math.round((j.progress || 0) * 100);
        if (j.status === 'done') {
          stopPolling();
          try { localStorage.removeItem(STORAGE_JOB_KEY); } catch (_) {}
          setBusy(false);
          setStatus('', '', false, 100);
          logConsole(`Done: "${j.title || 'Story'}" (${j.mood || 'auto'}, ${j.style || '2d'}).`);
          showVideo(`/api/stories/${encodeURIComponent(jobId)}/video?user=${encodeURIComponent(getStoryUserHeader())}`, jobId, false);
          loadStoryHistory();
          loadOptionsAndModels();
        } else if (j.status === 'error') {
          stopPolling();
          try { localStorage.removeItem(STORAGE_JOB_KEY); } catch (_) {}
          setBusy(false);
          setStatus(j.error || 'Story generation failed.', 'Retry', true, 100);
          logConsole(`Error: ${j.error || 'Story generation failed.'}`);
        } else if (j.status === 'rendering') {
          setStatus(`Rendering ${pct}%`, `${j.mood || ''} · ${j.style || '2d'}`, false, Math.max(12, pct));
          logConsole(`Rendering ${j.title || 'story'} (${pct}%)...`);
        } else {
          setStatus(`Status: ${j.status}`, j.model || '', false, Math.max(8, pct));
          logConsole(`Status: ${j.status}...`);
        }
      } catch (_) {}
    };
    check();
    pollTimer = setInterval(check, 2000);
  }

  async function startGenerate(skipGate = false) {
    const bypassGate = skipGate === true;
    if (!bypassGate && typeof window.clipifyRequireClipGate === 'function') {
      window.clipifyRequireClipGate(() => startGenerate(true));
      return;
    }
    if (!bypassGate && window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
      window.ClipifyAuth.requireAuth(() => startGenerate(false), 'Create or sign in to an account to generate animated stories.');
      return;
    }
    const idea = ($('storyIdeaInput') && $('storyIdeaInput').value.trim()) || '';
    if (idea.length < 3) {
      setStatus('Type at least 3 characters for your story idea.', '', true, 10);
      return;
    }
    hideVideo();
    setStatus('Starting...', '', false, 8);
    logConsole(`Submitting story ("${idea.slice(0, 40)}")...`);
    const selectedProvider = ($('storyProviderSelect') && $('storyProviderSelect').value) || 'ollama';
    const selectedModel = ($('storyModelSelect') && $('storyModelSelect').value) || undefined;
    const body = {
      idea,
      mood: ($('storyStyleSelect') && $('storyStyleSelect').value) || 'auto',
      style: getLookStyle(),
      caption: getCaptionConfig(),
      provider: selectedProvider,
      model: selectedModel,
      hf_model: (selectedProvider === 'huggingface' || selectedProvider === 'premium') ? selectedModel : undefined,
      groq_model: selectedProvider === 'groq' ? selectedModel : undefined,
      voice: ($('storyVoiceSelect') && $('storyVoiceSelect').value) || undefined,
      speed: Number(($('storySpeedSelect') && $('storySpeedSelect').value) || 0.92),
    };
    setBusy(true);
    try {
      const r = await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Clipify-User': getStoryUserHeader() },
        body: JSON.stringify(body),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.id) {
        setBusy(false);
        const msg = d.detail || d.error || 'Could not start story generation.';
        setStatus(msg, '', true, 10);
        logConsole(`Error: ${msg}`);
        return;
      }
      pollJob(d.id);
    } catch (e) {
      setBusy(false);
      setStatus(e.message || 'Network error.', '', true, 10);
      logConsole(`Error: ${e.message}`);
    }
  }

  async function startRestyle() {
    if (!currentJobId) return;
    if (window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
      window.ClipifyAuth.requireAuth(() => startRestyle(), 'Sign in with Google to restyle animated stories.');
      return;
    }
    setStatus('Re-rendering with new look & captions...', '', false, 10);
    logConsole(`Restyling ${currentJobId} (${getLookStyle()})...`);
    setBusy(true);
    try {
      const r = await fetch(`/api/stories/${encodeURIComponent(currentJobId)}/restyle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Clipify-User': getStoryUserHeader() },
        body: JSON.stringify({
          style: getLookStyle(),
          caption: getCaptionConfig(),
          voice: ($('storyVoiceSelect') && $('storyVoiceSelect').value) || undefined,
          speed: Number(($('storySpeedSelect') && $('storySpeedSelect').value) || 0.92),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.id) {
        setBusy(false);
        const msg = d.detail || d.error || 'Could not restyle story.';
        setStatus(msg, '', true, 10);
        logConsole(`Error: ${msg}`);
        return;
      }
      pollJob(d.id);
    } catch (e) {
      setBusy(false);
      setStatus(e.message || 'Network error.', '', true, 10);
    }
  }

  function bindDragPreview() {
    const box = $('storyEmptyPreview');
    const mock = $('storyLiveCaptionMock');
    const handle = $('storyResizeHandle');
    if (!box || !mock) return;
    let dragging = false;
    let resizing = false;
    let startY = 0;
    let startSize = 46;

    mock.addEventListener('pointerdown', (e) => {
      if (e.target === handle) return;
      dragging = true;
      mock.setPointerCapture(e.pointerId);
    });
    mock.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = box.getBoundingClientRect();
      const pct = Math.max(8, Math.min(80, ((e.clientY - rect.top) / rect.height) * 100));
      if ($('storyPosRange')) $('storyPosRange').value = Math.round(pct);
      updateCaptionPreview();
    });
    mock.addEventListener('pointerup', () => { dragging = false; });

    if (handle) {
      handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        resizing = true;
        startY = e.clientY;
        startSize = Number(($('storyFontSizeRange') && $('storyFontSizeRange').value) || 46);
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', (e) => {
        if (!resizing) return;
        const delta = e.clientY - startY;
        const next = Math.max(28, Math.min(96, Math.round(startSize + delta * 0.45)));
        if ($('storyFontSizeRange')) $('storyFontSizeRange').value = next;
        updateCaptionPreview();
      });
      handle.addEventListener('pointerup', () => { resizing = false; });
    }
  }

  let initialized = false;
  function initAnimatedStoriesView() {
    if (!initialized) {
      initialized = true;
      $('storyIdeaInput')?.addEventListener('input', () => {
        const len = ($('storyIdeaInput').value || '').length;
        if ($('storyCharCount')) $('storyCharCount').textContent = `${len} / 300`;
      });
      document.querySelectorAll('.story-preset-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const inp = $('storyIdeaInput');
          if (inp) {
            inp.value = chip.getAttribute('data-idea') || '';
            inp.dispatchEvent(new Event('input'));
          }
        });
      });
      $('storyProviderSelect')?.addEventListener('change', (e) => {
        const next = e.target.value;
        if (next === 'premium' && !isStoryPremiumAuthorized()) {
          e.target.value = lastValidStoryProvider || 'ollama';
          syncStoryProviderOptions();
          openVipPromptFromStories();
          return;
        }
        lastValidStoryProvider = next;
        syncStoryProviderOptions();
        populateModelOptions(next);
      });
      $('storyStyleSelect')?.addEventListener('change', (e) => applyMoodDefaults(e.target.value));
      ['storyFontSelect', 'storyFontSizeRange', 'storyPosRange', 'storyWordsRange', 'storyBaseColor', 'storyStrokeColor', 'storyStrokeWidthRange', 'storyUppercaseChk', 'storyBoxChk'].forEach((id) => {
        $(id)?.addEventListener('input', updateCaptionPreview);
        $(id)?.addEventListener('change', updateCaptionPreview);
      });
      $('storyGenerateBtn')?.addEventListener('click', startGenerate);
      $('storyRestyleBtn')?.addEventListener('click', startRestyle);
      $('storyRefreshListBtn')?.addEventListener('click', loadStoryHistory);
      $('storyClearConsoleBtn')?.addEventListener('click', () => {
        const pre = $('storyLiveConsole');
        if (pre) pre.textContent = '[Ready] Animated Stories ready.';
        lastLoggedLine = '';
      });
      $('storyUnlockVipBtn')?.addEventListener('click', () => {
        const vipNav = document.querySelector('[data-nav="vip"]');
        if (vipNav) vipNav.click();
      });
      $('storyBugHunterDiscordBtn')?.addEventListener('click', () => {
        const url = 'https://discord.gg/rtzXTuC42R';
        if (typeof window.openClipifyDiscordModal === 'function') window.openClipifyDiscordModal(url);
        else window.open(url, '_blank', 'noopener,noreferrer');
      });
      bindDragPreview();
      updateCaptionPreview();
    }
    loadOptionsAndModels();
    loadStoryHistory();
    try {
      const saved = localStorage.getItem(STORAGE_JOB_KEY);
      if (saved && !pollTimer) pollJob(saved);
    } catch (_) {}
  }

  window.initAnimatedStoriesView = initAnimatedStoriesView;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAnimatedStoriesView);
  } else {
    initAnimatedStoriesView();
  }
})();
