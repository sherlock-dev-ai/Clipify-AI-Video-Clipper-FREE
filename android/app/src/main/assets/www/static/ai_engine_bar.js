/* Clipify AI - Unified AI Engine & Model Selector Bar + Models Hub Providers (Tasks 2 & 3)
 * Exact required order across ALL sections:
 *   1. ★ VIP Models (pinned first, locked w/ VIP modal for non-VIP)
 *   2. Local Ollama
 *   3. Hugging Face
 *   4. Groq (free cloud BYOK)
 *   5. Others (custom OpenAI-compatible APIs)
 */
(function () {
  'use strict';
  if (window.__clipifyAiEngineBarInit) return;
  window.__clipifyAiEngineBarInit = true;

  const PROVIDERS = [
    { id: 'premium', label: '★ VIP Models', short: 'VIP Models' },
    { id: 'ollama', label: 'Local Ollama', short: 'Ollama' },
    { id: 'huggingface', label: 'Hugging Face', short: 'HF' },
    { id: 'groq', label: 'Groq (Free)', short: 'Groq' },
    { id: 'others', label: 'Others', short: 'Others' },
  ];

  let cfg = {
    provider: 'ollama',
    default_provider: 'ollama',
    default_other_id: '',
    active_other_id: '',
    premium_authorized: false,
    premium_models: [],
    ollama_models: [],
    default_ollama_model: 'qwen3:4b',
    hf_model: 'Qwen/Qwen2.5-72B-Instruct',
    hf_token_configured: false,
    available_hf_models: [],
    groq_model: 'openai/gpt-oss-120b',
    groq_key_configured: false,
    groq_key_masked: '',
    available_groq_models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
    available_groq_audio_models: ['whisper-large-v3-turbo', 'whisper-large-v3'],
    other_providers: [],
  };

  let editingOtherId = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function activeAccountUser() {
    try {
      const s = JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null');
      return s && s.username ? String(s.username) : '';
    } catch (_) {
      return '';
    }
  }

  function safeHeaderUser(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    return /^[\x20-\x7E]*$/.test(s) ? s : encodeURIComponent(s);
  }

  function openVipModal() {
    if (typeof window.showToast === 'function') {
      window.showToast('VIP required to use VIP Models.');
    }
    const vipNav = document.querySelector('[data-nav="vip"]');
    if (vipNav) vipNav.click();
    else if (typeof window.navigateTo === 'function') window.navigateTo('vip');
  }

  function injectStyles() {
    if (document.getElementById('clipifyAiBarStyles')) return;
    const st = document.createElement('style');
    st.id = 'clipifyAiBarStyles';
    st.textContent = `
      .aeb-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        margin: 10px 0 14px; padding: 10px 12px; border-radius: 12px;
        background: #0d0d10; border: 1px solid #27272a; box-sizing: border-box; max-width: 100%;
      }
      .aeb-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
      .aeb-kicker { font-size: 0.66rem; font-weight: 800; letter-spacing: 0.08em; color: #71717a; text-transform: uppercase; white-space: nowrap; }
      .aeb-tabs { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; min-width: 0; }
      .aeb-tab {
        height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid #27272a;
        background: #141418; color: #a1a1aa; font-size: 0.75rem; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
        transition: border-color .15s, background .15s, color .15s;
      }
      .aeb-tab:hover { border-color: #52525b; color: #fafafa; }
      .aeb-tab.active { background: #fafafa; color: #09090b; border-color: #fafafa; }
      .aeb-tab-vip {
        border-color: rgba(250,204,21,0.45); color: #fde047;
        background: linear-gradient(135deg, rgba(250,204,21,0.10), rgba(99,102,241,0.14));
      }
      .aeb-tab-vip.active { background: linear-gradient(135deg, #fde047, #f59e0b); color: #09090b; border-color: #fde047; }
      .aeb-vip-pill { font-size: 0.62rem; font-weight: 800; padding: 1px 5px; border-radius: 5px; background: rgba(0,0,0,0.45); border: 1px solid rgba(250,204,21,0.35); color: #fde047; }
      .aeb-tab-vip.active .aeb-vip-pill { background: #09090b; color: #fde047; border-color: #09090b; }
      .aeb-right { display: flex; align-items: center; gap: 6px; flex: 1 1 200px; justify-content: flex-end; min-width: 0; }
      .aeb-select {
        height: 30px; max-width: 240px; min-width: 120px; flex: 1 1 auto; padding: 0 8px;
        border-radius: 8px; background: #09090b; border: 1px solid #27272a; color: #fafafa; font-size: 0.75rem;
      }
      .aeb-def-btn {
        height: 30px; padding: 0 9px; border-radius: 8px; border: 1px solid #27272a;
        background: #18181b; color: #d4d4d8; font-size: 0.7rem; font-weight: 700; cursor: pointer; white-space: nowrap;
      }
      .aeb-def-btn.is-default { border-color: rgba(74,222,128,0.45); color: #4ade80; background: rgba(74,222,128,0.08); }
      .mhp-wrap { display: flex; flex-direction: column; gap: 16px; margin-top: 18px; }
      .mhp-card { background: #101014; border: 1px solid #27272a; border-radius: 14px; padding: 18px; }
      .mhp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
      .mhp-head h3 { margin: 0; font-size: 0.96rem; color: #fafafa; display: flex; align-items: center; gap: 8px; }
      .mhp-badge { font-size: 0.65rem; font-weight: 800; padding: 2px 7px; border-radius: 6px; border: 1px solid #3f3f46; background: #18181b; color: #d4d4d8; }
      .mhp-sub { margin: 0 0 12px; font-size: 0.78rem; color: #a1a1aa; line-height: 1.45; }
      .mhp-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .mhp-input, .mhp-sel {
        height: 38px; padding: 0 11px; border-radius: 9px; background: #09090b;
        border: 1px solid #27272a; color: #fafafa; font-size: 0.82rem; box-sizing: border-box;
      }
      .mhp-btn {
        height: 38px; padding: 0 14px; border-radius: 9px; border: 1px solid #3f3f46;
        background: #18181b; color: #fafafa; font-size: 0.79rem; font-weight: 700; cursor: pointer; white-space: nowrap;
      }
      .mhp-btn-primary { background: #fafafa; color: #09090b; border-color: #fafafa; }
      .mhp-btn-danger { border-color: rgba(239,68,68,0.4); color: #fca5a5; }
      .mhp-msg { font-size: 0.76rem; color: #a1a1aa; margin-top: 8px; min-height: 16px; }
      .mhp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; margin-top: 12px; }
      .mhp-item { background: #09090b; border: 1px solid #27272a; border-radius: 10px; padding: 11px 12px; display: flex; flex-direction: column; gap: 6px; }
      .mhp-item-title { font-size: 0.8rem; font-weight: 700; color: #fafafa; word-break: break-all; }
      .mhp-item-meta { font-size: 0.7rem; color: #71717a; word-break: break-all; }
      .mhp-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
      .mhp-def-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      @media (max-width: 680px) {
        .aeb-bar { padding: 8px 10px; gap: 8px; }
        .aeb-right { justify-content: flex-start; width: 100%; }
        .aeb-select { max-width: 100%; }
        .aeb-tab { padding: 0 8px; font-size: 0.72rem; height: 28px; }
      }
    `;
    document.head.appendChild(st);
  }

  async function fetchConfig() {
    try {
      const user = safeHeaderUser(activeAccountUser());
      const hdrs = user ? { 'X-Clipify-User': user } : {};
      const r = await fetch('/api/models/config', { cache: 'no-store', headers: hdrs });
      const d = await r.json();
      if (d && d.ok) {
        cfg = Object.assign({}, cfg, d);
        if (cfg.provider === 'premium' && !cfg.premium_authorized) {
          cfg.provider = cfg.default_provider && cfg.default_provider !== 'premium' ? cfg.default_provider : 'ollama';
        }
      }
    } catch (_) {}
    renderAllBars();
    renderModelsHubProviders();
    syncStoryProviderSelect();
  }

  function getModelsForProvider(prov) {
    if (prov === 'premium') {
      return (cfg.premium_models || []).map((m) => ({ id: m.id || m, label: `★ ${m.label || m.id || m}` }));
    }
    if (prov === 'ollama') {
      const list = Array.isArray(cfg.ollama_models) && cfg.ollama_models.length
        ? cfg.ollama_models
        : [cfg.default_ollama_model || 'qwen3:4b'];
      return list.map((m) => ({ id: m, label: m }));
    }
    if (prov === 'huggingface') {
      const list = Array.isArray(cfg.available_hf_models) && cfg.available_hf_models.length
        ? cfg.available_hf_models
        : [{ id: 'Qwen/Qwen2.5-72B-Instruct', name: 'Qwen 2.5 72B Instruct' }];
      return list.map((m) => ({ id: m.id || m, label: m.name || m.id || m }));
    }
    if (prov === 'groq') {
      const list = Array.isArray(cfg.available_groq_models) && cfg.available_groq_models.length
        ? cfg.available_groq_models
        : ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
      return list.map((m) => ({ id: m, label: m }));
    }
    if (prov === 'others') {
      const list = Array.isArray(cfg.other_providers) ? cfg.other_providers : [];
      if (!list.length) return [{ id: '', label: 'Add custom API in Models Hub' }];
      return list.map((p) => ({ id: p.id, label: `${p.name} · ${p.model_id}` }));
    }
    return [];
  }

  function getSelectedModelValue(prov) {
    if (prov === 'premium') return (cfg.premium_models && cfg.premium_models[0] && (cfg.premium_models[0].id || cfg.premium_models[0])) || '';
    if (prov === 'ollama') return cfg.default_ollama_model || (cfg.ollama_models && cfg.ollama_models[0]) || 'qwen3:4b';
    if (prov === 'huggingface') return cfg.hf_model || 'Qwen/Qwen2.5-72B-Instruct';
    if (prov === 'groq') return cfg.groq_model || 'openai/gpt-oss-120b';
    if (prov === 'others') return cfg.active_other_id || cfg.default_other_id || (cfg.other_providers[0] && cfg.other_providers[0].id) || '';
    return '';
  }

  async function selectProvider(prov) {
    if (prov === 'premium' && !cfg.premium_authorized) {
      openVipModal();
      return;
    }
    cfg.provider = prov;
    renderAllBars();
    syncStoryProviderSelect();
    try {
      const user = activeAccountUser();
      const userHdr = safeHeaderUser(user);
      const r = await fetch('/api/models/config', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, userHdr ? { 'X-Clipify-User': userHdr } : {}),
        body: JSON.stringify({ provider: prov, username: user }),
      });
      if (r.status === 403) {
        cfg.provider = 'ollama';
        renderAllBars();
        openVipModal();
        return;
      }
      window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: { provider: prov } }));
    } catch (_) {}
  }

  async function selectModel(prov, val) {
    if (!val && prov !== 'others') return;
    const body = { provider: prov };
    if (prov === 'ollama') { cfg.default_ollama_model = val; body.ollama_model = val; }
    else if (prov === 'huggingface') { cfg.hf_model = val; body.hf_model = val; }
    else if (prov === 'groq') { cfg.groq_model = val; body.groq_model = val; }
    else if (prov === 'others') { cfg.active_other_id = val; body.active_other_id = val; }
    else return;
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: body }));
    } catch (_) {}
  }

  async function setDefaultProvider(prov, otherId) {
    if (prov === 'premium' && !cfg.premium_authorized) {
      openVipModal();
      return { ok: false, error: 'VIP required' };
    }
    try {
      const user = activeAccountUser();
      const userHdr = safeHeaderUser(user);
      const r = await fetch('/api/models/default', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, userHdr ? { 'X-Clipify-User': userHdr } : {}),
        body: JSON.stringify({ provider: prov, other_id: otherId || cfg.active_other_id || '', username: user }),
      });
      const d = await r.json();
      if (r.status === 403) {
        openVipModal();
        return d;
      }
      if (d && d.ok) {
        cfg.default_provider = d.default_provider;
        cfg.provider = d.default_provider;
        cfg.default_other_id = d.default_other_id || '';
        renderAllBars();
        renderModelsHubProviders();
        syncStoryProviderSelect();
        window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: { default_provider: d.default_provider } }));
      }
      return d;
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function renderBar(el) {
    const activeProv = cfg.provider || 'ollama';
    const isDef = activeProv === (cfg.default_provider || 'ollama');
    const models = getModelsForProvider(activeProv);
    const selVal = getSelectedModelValue(activeProv);
    el.innerHTML = `
      <div class="aeb-left">
        <span class="aeb-kicker">AI ENGINE</span>
        <div class="aeb-tabs" role="tablist">
          ${PROVIDERS.map((p) => {
            const isVip = p.id === 'premium';
            const locked = isVip && !cfg.premium_authorized;
            const cls = ['aeb-tab'];
            if (isVip) cls.push('aeb-tab-vip');
            if (activeProv === p.id && !locked) cls.push('active');
            return `<button type="button" class="${cls.join(' ')}" data-aeb-prov="${p.id}" role="tab" aria-selected="${activeProv === p.id}">
              ${esc(p.label)}${isVip ? `<span class="aeb-vip-pill">${locked ? 'VIP 🔒' : 'VIP'}</span>` : ''}
            </button>`;
          }).join('')}
        </div>
      </div>
      <div class="aeb-right">
        <select class="aeb-select" data-aeb-model aria-label="AI Model">
          ${models.map((m) => `<option value="${esc(m.id)}" ${m.id === selVal ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
        </select>
        <button type="button" class="aeb-def-btn ${isDef ? 'is-default' : ''}" data-aeb-set-default title="Use this engine by default in every section">
          ${isDef ? '✓ Default' : 'Set Default'}
        </button>
      </div>
    `;
    el.querySelectorAll('[data-aeb-prov]').forEach((btn) => {
      btn.addEventListener('click', () => selectProvider(btn.dataset.aebProv));
    });
    const sel = el.querySelector('[data-aeb-model]');
    if (sel) sel.addEventListener('change', () => selectModel(activeProv, sel.value));
    const defBtn = el.querySelector('[data-aeb-set-default]');
    if (defBtn) defBtn.addEventListener('click', () => setDefaultProvider(activeProv));
  }

  function renderAllBars() {
    document.querySelectorAll('[data-aeb-bar]').forEach(renderBar);
  }

  function mountBar(sectionKey, targetEl, insertMode) {
    if (!targetEl) return;
    if (document.querySelector(`[data-aeb-bar="${sectionKey}"]`)) return;
    const bar = document.createElement('div');
    bar.className = 'aeb-bar';
    bar.dataset.aebBar = sectionKey;
    if (insertMode === 'prepend') targetEl.prepend(bar);
    else if (insertMode === 'after') targetEl.after(bar);
    else targetEl.prepend(bar);
    renderBar(bar);
  }

  function mountSectionBars() {
    // 1. Sludge
    const sludgeHead = document.querySelector('#sludge .sludge-hero-open');
    if (sludgeHead) mountBar('sludge', sludgeHead, 'after');
    // 2. Instant Clipping
    const instantHead = document.querySelector('#instant .section-page-head');
    if (instantHead) mountBar('instant', instantHead, 'after');
    // 3. Animated Stories
    const storiesHead = document.querySelector('#stories header, #stories .stories-head, #stories .section-page-head');
    if (storiesHead) mountBar('stories', storiesHead, 'after');
    else if (document.getElementById('stories')) mountBar('stories', document.getElementById('stories'), 'prepend');
    // 4. AI Video
    const aivSec = document.getElementById('ai-video');
    if (aivSec) {
      const aivHead = aivSec.querySelector('header, .aiv-header, .section-page-head');
      if (aivHead) mountBar('ai-video', aivHead, 'after');
      else mountBar('ai-video', aivSec, 'prepend');
    }
    // 5. Auto Clipping
    const acDash = document.querySelector('#autoclip .ac-dashboard, #autoclip .ac-topbar, #autoclip');
    if (acDash) {
      const acHead = acDash.querySelector('.ac-header, header');
      if (acHead) mountBar('autoclip', acHead, 'after');
      else mountBar('autoclip', acDash, 'prepend');
    }
    // 6. Narrate (narrate.html) — place inside main workspace column so grid layout stays intact
    if (window.location.pathname.includes('/narrate') || document.getElementById('scriptPrompt')) {
      const nMain = document.querySelector('main.main, main');
      const nScriptCard = document.getElementById('scriptPrompt')?.closest('.card, section, div.panel');
      const nHead = nMain && nMain.querySelector('header');
      if (nScriptCard) {
        mountBar('narrate', nScriptCard, 'prepend');
      } else if (nHead) {
        mountBar('narrate', nHead, 'after');
        const b = document.querySelector('[data-aeb-bar="narrate"]');
        if (b) b.style.gridColumn = '1 / -1';
      } else if (nMain) {
        mountBar('narrate', nMain, 'prepend');
      }
    }
    // 7. Live Studio (live.html)
    if (window.location.pathname.includes('/live') || document.querySelector('.live-main')) {
      const lMain = document.querySelector('.live-main, main');
      const lHead = lMain && lMain.querySelector('header.topbar, header');
      if (lHead) mountBar('live', lHead, 'after');
      else if (lMain) mountBar('live', lMain, 'prepend');
    }
  }

  function syncStoryProviderSelect() {
    const sel = document.getElementById('storyProviderSelect');
    if (!sel) return;
    const wanted = cfg.provider || 'ollama';
    const hasOpt = Array.from(sel.options).some((o) => o.value === wanted);
    if (hasOpt && sel.value !== wanted) sel.value = wanted;
    const premOpt = sel.querySelector('option[value="premium"]');
    if (premOpt) {
      premOpt.textContent = cfg.premium_authorized ? '★ VIP Models' : '★ VIP Models 🔒';
    }
  }

  function renderModelsHubProviders() {
    const mount = document.getElementById('modelHubProvidersMount');
    if (!mount) return;
    const defProv = cfg.default_provider || 'ollama';
    const groqList = Array.isArray(cfg.available_groq_models) ? cfg.available_groq_models : [];
    const groqAudio = Array.isArray(cfg.available_groq_audio_models) ? cfg.available_groq_audio_models : [];
    const others = Array.isArray(cfg.other_providers) ? cfg.other_providers : [];

    mount.innerHTML = `
      <div class="mhp-wrap">
        <!-- Default AI Engine Picker -->
        <div class="mhp-card">
          <div class="mhp-head">
            <h3>Default AI Engine <span class="mhp-badge">ACTIVE: ${esc(defProv.toUpperCase())}</span></h3>
          </div>
          <p class="mhp-sub">Every section (Create, Narrate, Sludge, Live, Animated Stories, AI Video, Auto Clipping, Instant Clipping) loads this engine automatically.</p>
          <div class="mhp-def-row">
            ${['ollama', 'huggingface', 'groq', 'others'].map((pid) => {
              const labelMap = { ollama: 'Local Ollama', huggingface: 'Hugging Face', groq: 'Groq (Free)', others: 'Others' };
              const active = defProv === pid;
              return `<button type="button" class="mhp-btn ${active ? 'mhp-btn-primary' : ''}" data-mhp-def="${pid}">${active ? '✓ ' : ''}${labelMap[pid]}${active ? ' (Default)' : ' · Set Default'}</button>`;
            }).join('')}
          </div>
        </div>

        <!-- Groq Cloud (Free) Card -->
        <div class="mhp-card">
          <div class="mhp-head">
            <h3>⚡ Groq Cloud <span class="mhp-badge">FREE CLOUD · NO CARD</span></h3>
            <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer" style="color:#d4d4d8;font-size:0.78rem;text-decoration:underline;">Get free gsk_ key ↗</a>
          </div>
          <p class="mhp-sub">Blazing fast OpenAI-compatible inference at api.groq.com/openai/v1. Audio models: ${esc(groqAudio.join(', '))}.</p>
          <div class="mhp-row">
            <input type="password" id="mhpGroqKey" class="mhp-input" style="flex:1;min-width:190px;" placeholder="gsk_xxxxxxxxxxxxxxxxxxxx" value="${esc(cfg.groq_key_masked || '')}" autocomplete="new-password">
            <button type="button" id="mhpGroqSaveBtn" class="mhp-btn mhp-btn-primary">Verify &amp; Save</button>
          </div>
          <div id="mhpGroqMsg" class="mhp-msg">${cfg.groq_key_configured ? '✓ Groq key configured' : 'Enter a gsk_ key to enable live Groq models.'}</div>
          <div class="mhp-grid">
            ${groqList.slice(0, 6).map((m) => `
              <div class="mhp-item">
                <div class="mhp-item-title">${esc(m)}</div>
                <div class="mhp-item-meta">Groq Cloud (Free Tier)</div>
                <button type="button" class="mhp-btn" style="height:30px;font-size:0.72rem;" data-mhp-use-groq="${esc(m)}">${cfg.groq_model === m && cfg.provider === 'groq' ? '✓ Active' : 'Use Model'}</button>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Others: Custom OpenAI-Compatible API Manager -->
        <div class="mhp-card">
          <div class="mhp-head">
            <h3>⚙ Others · Custom APIs <span class="mhp-badge">OPENAI-COMPATIBLE</span></h3>
          </div>
          <p class="mhp-sub">Add any custom free or paid OpenAI-compatible endpoint (OpenRouter, DeepSeek, Together, LM Studio, vLLM, etc.). Keys are masked and never logged.</p>
          <div class="mhp-form-grid">
            <input type="text" id="mhpOtherName" class="mhp-input" placeholder="Provider Name (e.g. OpenRouter)">
            <input type="url" id="mhpOtherUrl" class="mhp-input" placeholder="Base URL (https://api.example.com/v1)">
            <input type="text" id="mhpOtherModel" class="mhp-input" placeholder="Model ID (e.g. gpt-4o-mini)">
            <input type="password" id="mhpOtherKey" class="mhp-input" placeholder="API Key (masked, optional)" autocomplete="new-password">
          </div>
          <div class="mhp-row" style="margin-top:10px;">
            <button type="button" id="mhpOtherSaveBtn" class="mhp-btn mhp-btn-primary">${editingOtherId ? 'Update Provider' : '+ Add Provider'}</button>
            <button type="button" id="mhpOtherTestBtn" class="mhp-btn">Test Connection</button>
            ${editingOtherId ? '<button type="button" id="mhpOtherCancelBtn" class="mhp-btn">Cancel Edit</button>' : ''}
          </div>
          <div id="mhpOtherMsg" class="mhp-msg"></div>
          <div class="mhp-grid">
            ${others.length ? others.map((p) => `
              <div class="mhp-item">
                <div class="mhp-item-title">${esc(p.name)}</div>
                <div class="mhp-item-meta">${esc(p.model_id)}</div>
                <div class="mhp-item-meta">${esc(p.base_url)}${p.api_key_masked ? ' · ' + esc(p.api_key_masked) : ''}</div>
                <div class="mhp-row" style="margin-top:4px;gap:5px;">
                  <button type="button" class="mhp-btn" style="height:28px;padding:0 9px;font-size:0.7rem;" data-mhp-other-use="${esc(p.id)}">Use</button>
                  <button type="button" class="mhp-btn" style="height:28px;padding:0 9px;font-size:0.7rem;" data-mhp-other-test="${esc(p.id)}">Test</button>
                  <button type="button" class="mhp-btn" style="height:28px;padding:0 9px;font-size:0.7rem;" data-mhp-other-edit="${esc(p.id)}">Edit</button>
                  <button type="button" class="mhp-btn mhp-btn-danger" style="height:28px;padding:0 9px;font-size:0.7rem;" data-mhp-other-del="${esc(p.id)}">Delete</button>
                </div>
              </div>
            `).join('') : '<div style="font-size:0.78rem;color:#71717a;">No custom providers added yet.</div>'}
          </div>
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-mhp-def]').forEach((btn) => {
      btn.addEventListener('click', () => setDefaultProvider(btn.dataset.mhpDef));
    });

    const groqBtn = document.getElementById('mhpGroqSaveBtn');
    const groqMsg = document.getElementById('mhpGroqMsg');
    if (groqBtn) {
      groqBtn.addEventListener('click', async () => {
        const api_key = (document.getElementById('mhpGroqKey') || {}).value?.trim() || '';
        groqBtn.disabled = true;
        if (groqMsg) groqMsg.textContent = 'Validating Groq key…';
        try {
          const r = await fetch('/api/models/groq/verify', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ api_key }),
          });
          const d = await r.json();
          if (groqMsg) groqMsg.textContent = d.ok ? `✓ ${d.message}` : `✗ ${d.error || 'Failed'} (HTTP ${r.status})`;
          if (d.ok) await fetchConfig();
        } catch (e) {
          if (groqMsg) groqMsg.textContent = `✗ Network error: ${e.message}`;
        } finally { groqBtn.disabled = false; }
      });
    }

    mount.querySelectorAll('[data-mhp-use-groq]').forEach((b) => {
      b.addEventListener('click', async () => {
        await selectModel('groq', b.dataset.mhpUseGroq);
        await selectProvider('groq');
        renderModelsHubProviders();
      });
    });

    const otherMsg = document.getElementById('mhpOtherMsg');
    const saveOtherBtn = document.getElementById('mhpOtherSaveBtn');
    if (saveOtherBtn) {
      saveOtherBtn.addEventListener('click', async () => {
        const payload = {
          id: editingOtherId || undefined,
          name: (document.getElementById('mhpOtherName') || {}).value?.trim() || '',
          base_url: (document.getElementById('mhpOtherUrl') || {}).value?.trim() || '',
          model_id: (document.getElementById('mhpOtherModel') || {}).value?.trim() || '',
          api_key: (document.getElementById('mhpOtherKey') || {}).value?.trim() || '',
        };
        try {
          const r = await fetch('/api/models/others', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
          });
          const d = await r.json();
          if (d.ok) {
            editingOtherId = '';
            if (otherMsg) otherMsg.textContent = '✓ Custom provider saved.';
            await fetchConfig();
            window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: { provider: 'others' } }));
          } else if (otherMsg) {
            otherMsg.textContent = `✗ ${d.error || 'Save failed'}`;
          }
        } catch (e) {
          if (otherMsg) otherMsg.textContent = `✗ Network error: ${e.message}`;
        }
      });
    }

    const cancelBtn = document.getElementById('mhpOtherCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', () => { editingOtherId = ''; renderModelsHubProviders(); });

    const testOtherBtn = document.getElementById('mhpOtherTestBtn');
    if (testOtherBtn) {
      testOtherBtn.addEventListener('click', async () => {
        if (otherMsg) otherMsg.textContent = 'Testing connection…';
        try {
          const r = await fetch('/api/models/others/test', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: editingOtherId || undefined,
              base_url: (document.getElementById('mhpOtherUrl') || {}).value?.trim() || '',
              model_id: (document.getElementById('mhpOtherModel') || {}).value?.trim() || '',
              api_key: (document.getElementById('mhpOtherKey') || {}).value?.trim() || '',
            }),
          });
          const d = await r.json();
          if (otherMsg) otherMsg.textContent = d.ok ? `✓ ${d.message}` : `✗ ${d.error || 'Failed'} (HTTP ${r.status})`;
        } catch (e) {
          if (otherMsg) otherMsg.textContent = `✗ Network error: ${e.message}`;
        }
      });
    }

    mount.querySelectorAll('[data-mhp-other-use]').forEach((b) => {
      b.addEventListener('click', async () => {
        await selectModel('others', b.dataset.mhpOtherUse);
        await selectProvider('others');
      });
    });

    mount.querySelectorAll('[data-mhp-other-test]').forEach((b) => {
      b.addEventListener('click', async () => {
        if (otherMsg) otherMsg.textContent = 'Testing connection…';
        const r = await fetch('/api/models/others/test', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: b.dataset.mhpOtherTest }),
        });
        const d = await r.json();
        if (otherMsg) otherMsg.textContent = d.ok ? `✓ ${d.message}` : `✗ ${d.error || 'Failed'} (HTTP ${r.status})`;
      });
    });

    mount.querySelectorAll('[data-mhp-other-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = (cfg.other_providers || []).find((p) => p.id === b.dataset.mhpOtherEdit);
        if (!item) return;
        editingOtherId = item.id;
        renderModelsHubProviders();
        document.getElementById('mhpOtherName').value = item.name || '';
        document.getElementById('mhpOtherUrl').value = item.base_url || '';
        document.getElementById('mhpOtherModel').value = item.model_id || '';
        document.getElementById('mhpOtherKey').value = item.api_key_masked || '';
      });
    });

    mount.querySelectorAll('[data-mhp-other-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        await fetch(`/api/models/others/${encodeURIComponent(b.dataset.mhpOtherDel)}`, { method: 'DELETE' });
        await fetchConfig();
        window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', {}));
      });
    });
  }

  function init() {
    injectStyles();
    mountSectionBars();
    fetchConfig();
    window.addEventListener('clipify:aiConfigChanged', () => {
      clearTimeout(window.__aebDebounce);
      window.__aebDebounce = setTimeout(fetchConfig, 120);
    });
    window.addEventListener('clipify:sessionChanged', () => fetchConfig());
    // Re-attempt mounting if lazy sections appear later
    setTimeout(mountSectionBars, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
