/* W3: AI Video Creation — Real Wan 2.1 / 2.2 / Agnes Provider Studio + Model Manager Drawer
 * Zero fakes. Shows honest GPU/VRAM/PyTorch readiness, real LLM shot planning,
 * OS-secure HF token storage (DPAPI), and resumable SSE-tracked model downloads.
 */
(function () {
  'use strict';

  const BYOK_KEY = 'clipify_aiv_byok_session_v1'; // sessionStorage only (never persistent plain text)
  const ACTIVE_JOB_KEY = 'clipify_aiv_active_job_v1';

  let catalog = null;
  let modelsState = null;
  let modelEs = null;
  let state = {
    mode: 'offline',
    shotsPlan: [],
    activeJobId: null,
    pollTimer: null,
    logs: [],
    busy: false,
  };

  const el = (id) => document.getElementById(id);
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function getApiBase() {
    const raw = (el('aivRemoteGpuInput')?.value || localStorage.getItem('clipify_aiv_pc_url_v1') || '').trim().replace(/\/+$/, '');
    // Route /api/ai-video/* calls to the paired Windows PC when running on Android (or explicit PC URL set)
    if (raw && (window.isAndroidApp || /^https?:\/\//i.test(raw))) return raw;
    return '';
  }

  function buildAuthHeaders(extra = {}) {
    const h = Object.assign({}, extra);
    const tok = (el('aivPcTokenInput')?.value || sessionStorage.getItem('clipify_aiv_pc_token_v1') || '').trim();
    if (tok && getApiBase()) h.Authorization = `Bearer ${tok}`;
    return h;
  }

  function apiFetch(path, opts = {}) {
    const base = getApiBase();
    const url = path.startsWith('http') ? path : `${base}${path}`;
    const headers = buildAuthHeaders(opts.headers || {});
    return fetch(url, Object.assign({}, opts, { headers }));
  }

  function fmtBytes(b) {
    const n = Number(b || 0);
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)} GB`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(0)} KB`;
    return `${n} B`;
  }

  function addLog(tag, msg) {
    const ts = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    state.logs.push({ ts, tag, msg: String(msg || '') });
    if (state.logs.length > 400) state.logs.splice(0, state.logs.length - 400);
    const pre = el('aivConsole');
    if (pre) {
      pre.textContent = state.logs.map((l) => `${l.ts} ${l.tag} ${l.msg}`).join('\n');
      pre.scrollTop = pre.scrollHeight;
    }
  }

  function setStatus(tag, text, pct) {
    if (el('aivStatusTag')) el('aivStatusTag').textContent = tag || '[READY]';
    if (el('aivStatusText')) el('aivStatusText').textContent = text || '';
    if (el('aivProgressFill') && typeof pct === 'number') {
      el('aivProgressFill').style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }
  }

  function renderHardwareBanner(hw) {
    const box = el('aivHwBanner');
    if (!box || !hw) return;
    if (hw.can_run_local_diffusion) {
      box.innerHTML = `<div><strong>[READY] Local GPU Ready:</strong> ${esc(hw.gpu_name)} · ${hw.vram_gb} GB VRAM · ${hw.free_disk_gb} GB free at ${esc(hw.models_dir)}</div>`;
    } else {
      const reasons = (hw.blockers || []).map(esc).join(' · ');
      box.innerHTML = `<div><strong>[LOCAL GPU LIMIT]</strong> ${esc(hw.gpu_name)} (${hw.vram_gb} GB VRAM) · ${reasons}<br><span style="color:#a3a3a3;">AI video never fakes output. Use a Remote GPU Endpoint, install CUDA PyTorch + diffusers/accelerate, or supply a Cloud Agnes BYOK key.</span></div>`;
    }
  }

  function populateModels() {
    const sel = el('aivModelSelect');
    if (!sel || !catalog) return;
    const list = state.mode === 'cloud' ? (catalog.cloud_models || []) : (catalog.offline_models || []);
    const hw = catalog.hardware || {};
    sel.innerHTML = '';
    list.forEach((m) => {
      const opt = new Option(m.label, m.id);
      if (state.mode === 'offline' && hw && !hw.cuda_available) {
        opt.title = `Needs CUDA PyTorch + ~${m.vram_gb} GB VRAM`;
      }
      sel.add(opt);
    });
    updateModelHint();
  }

  function updateModelHint() {
    const sel = el('aivModelSelect');
    const hint = el('aivModelNotes');
    const ar = (el('aivAspectSelect') && el('aivAspectSelect').value) || '9:16';
    const warn = el('aivAspectWarning');
    if (!catalog || !sel) return;
    const list = state.mode === 'cloud' ? (catalog.cloud_models || []) : (catalog.offline_models || []);
    const spec = list.find((m) => m.id === sel.value) || list[0];
    if (hint && spec) {
      const hw = catalog.hardware || {};
      let extra = '';
      if (state.mode === 'offline' && spec.vram_gb && hw.vram_gb !== undefined) {
        if (!hw.cuda_available) extra = ` — Needs CUDA PyTorch + ~${spec.vram_gb} GB VRAM (you have ${hw.vram_gb} GB, CPU-only PyTorch).`;
        else if (hw.vram_gb < spec.vram_gb) extra = ` — Needs about ${spec.vram_gb} GB VRAM, you have ${hw.vram_gb} GB.`;
      }
      hint.textContent = `${spec.notes || ''}${extra}`;
    }
    if (warn) {
      const arObj = (catalog.aspect_ratios || []).find((a) => a.id === ar);
      if (state.mode === 'cloud' && arObj && arObj.warning) {
        warn.style.display = 'block';
        warn.textContent = arObj.warning;
      } else {
        warn.style.display = 'none';
      }
    }
  }

  function updateMode() {
    el('aivModeTag') && (el('aivModeTag').textContent = state.mode === 'cloud' ? '[CLOUD]' : '[LOCAL]');
    el('aivModeOfflineBtn')?.classList.toggle('active', state.mode === 'offline');
    el('aivModeCloudBtn')?.classList.toggle('active', state.mode === 'cloud');
    if (el('aivCloudPanel')) el('aivCloudPanel').style.display = state.mode === 'cloud' ? 'flex' : 'none';
    if (el('aivRemoteGpuBox')) el('aivRemoteGpuBox').style.display = state.mode === 'offline' ? 'block' : 'none';
    populateModels();
  }

  function renderTimeline(shots) {
    const box = el('aivShotTimeline');
    if (!box) return;
    if (!shots || !shots.length) {
      box.innerHTML = `<div style="font-size:0.78rem;color:#a3a3a3;">Click <strong>Plan Shots (LLM)</strong> to expand your prompt into 3–8 shots with camera moves, or generate a single clip.</div>`;
      return;
    }
    box.innerHTML = shots.map((s) => `
      <div class="aiv-shot-card">
        <div class="aiv-shot-head">
          <span>SHOT ${s.shot}</span>
          <span>${esc(s.status || `${s.duration_sec || 4}s`)}</span>
        </div>
        <div style="color:#d4d4d8;line-height:1.35;">${esc(s.visual_prompt || s.error || '')}</div>
        <div style="font-family:monospace;font-size:0.68rem;color:#a3a3a3;">${esc(s.camera_move || '')}${s.chain_from_prev ? ' · I2V chain' : ''}</div>
      </div>
    `).join('');
  }

  async function planShots() {
    const prompt = (el('aivPromptInput') && el('aivPromptInput').value.trim()) || '';
    if (prompt.length < 3) {
      setStatus('[ERR]', 'Enter a prompt of at least 3 characters first.', 0);
      return;
    }
    const btn = el('aivPlanShotsBtn');
    const count = Number((el('aivShotCountInput') && el('aivShotCountInput').value) || 4);
    if (btn) btn.disabled = true;
    addLog('[STEP]', `Planning ${count} shots with local Ollama...`);
    try {
      const r = await apiFetch('/api/ai-video/shots/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, shot_count: count }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Could not plan shots.');
      state.shotsPlan = d.shots || [];
      renderTimeline(state.shotsPlan);
      addLog('[READY]', `Planned ${state.shotsPlan.length} shots.`);
      setStatus('[READY]', `${state.shotsPlan.length} shots ready.`, 0);
    } catch (e) {
      addLog('[ERR]', e.message);
      setStatus('[ERR]', e.message, 0);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function enhancePrompt() {
    const ta = el('aivPromptInput');
    const prompt = (ta && ta.value.trim()) || '';
    if (prompt.length < 3) {
      setStatus('[ERR]', 'Enter at least 3 characters first.', 0);
      return;
    }
    addLog('[STEP]', 'Enhancing prompt...');
    try {
      const r = await apiFetch('/api/ai-video/prompt/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspect_ratio: (el('aivAspectSelect') && el('aivAspectSelect').value) || '9:16', mode: state.mode }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Enhance failed.');
      ta.value = d.enhanced_prompt;
      if (el('aivNegativeInput') && !el('aivNegativeInput').value.trim()) el('aivNegativeInput').value = d.negative_prompt;
      addLog('[READY]', `Enhanced via ${d.source}.`);
    } catch (e) {
      addLog('[ERR]', e.message);
    }
  }

  async function submitJob(skipGate = false) {
    const bypassGate = skipGate === true;
    if (!bypassGate && typeof window.clipifyRequireClipGate === 'function') {
      window.clipifyRequireClipGate(() => submitJob(true));
      return;
    }
    if (!bypassGate && window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
      window.ClipifyAuth.requireAuth(() => submitJob(false), 'Create or sign in to an account to generate AI videos.');
      return;
    }
    const prompt = (el('aivPromptInput') && el('aivPromptInput').value.trim()) || '';
    if (prompt.length < 3) {
      setStatus('[ERR]', 'Enter a prompt of at least 3 characters.', 0);
      return;
    }
    const runnerEp = (el('aivRemoteGpuInput') && el('aivRemoteGpuInput').value.trim()) || '';
    const byok = (el('aivByokInput') && el('aivByokInput').value.trim()) || '';
    if (byok) {
      try { sessionStorage.setItem(BYOK_KEY, byok); } catch (_) {}
    }

    const payload = {
      mode: state.mode,
      model_id: (el('aivModelSelect') && el('aivModelSelect').value) || '',
      prompt,
      negative_prompt: (el('aivNegativeInput') && el('aivNegativeInput').value.trim()) || '',
      aspect_ratio: (el('aivAspectSelect') && el('aivAspectSelect').value) || '9:16',
      duration_sec: Number((el('aivDurationInput') && el('aivDurationInput').value) || 5),
      multishot: state.shotsPlan.length > 1,
      shot_count: state.shotsPlan.length > 1 ? state.shotsPlan.length : 1,
      steps: Number((el('aivStepsInput') && el('aivStepsInput').value) || 30),
      cfg: Number((el('aivCfgInput') && el('aivCfgInput').value) || 5.5),
      seed: (el('aivSeedInput') && el('aivSeedInput').value.trim()) || 'random',
      gateway_enabled: !!(el('aivGatewayChk') && el('aivGatewayChk').checked),
      gateway_url: (el('aivGatewayUrlInput') && el('aivGatewayUrlInput').value.trim()) || '',
      runner_type: runnerEp ? 'remote_gpu' : 'diffusers',
      runner_endpoint: runnerEp,
    };

    const headers = { 'Content-Type': 'application/json' };
    if (state.mode === 'cloud' && byok) headers['X-Clipify-BYOK'] = byok;

    setStatus('[QUEUE]', 'Validating hardware & submitting...', 10);
    addLog(state.mode === 'cloud' ? '[CLOUD]' : '[LOCAL]', `Submitting ${payload.model_id}...`);
    try {
      const r = await apiFetch('/api/ai-video/jobs', { method: 'POST', headers, body: JSON.stringify(payload) });
      const d = await r.json();
      if (!r.ok || !d.ok) {
        const msg = d.error || 'Cannot start AI video generation.';
        setStatus('[ERR]', msg, 0);
        addLog('[ERR]', msg);
        const prev = el('aivOutputPreview');
        if (prev) prev.innerHTML = `<div style="color:#ffffff;font-weight:700;">Cannot run on this setup</div><div style="color:#a3a3a3;">${esc(msg)}</div>`;
        return;
      }
      state.activeJobId = d.job.id;
      try { localStorage.setItem(ACTIVE_JOB_KEY, d.job.id); } catch (_) {}
      pollJob(d.job.id);
    } catch (e) {
      setStatus('[ERR]', e.message, 0);
      addLog('[ERR]', e.message);
    }
  }

  function pollJob(jobId) {
    if (state.pollTimer) clearInterval(state.pollTimer);
    if (el('aivCancelBtn')) el('aivCancelBtn').disabled = false;
    const tick = async () => {
      try {
        const r = await apiFetch(`/api/ai-video/jobs/${encodeURIComponent(jobId)}`);
        if (!r.ok) return;
        const { job } = await r.json();
        if (!job) return;
        if (Array.isArray(job.logs)) {
          state.logs = job.logs;
          const pre = el('aivConsole');
          if (pre) {
            pre.textContent = state.logs.map((l) => `${l.ts} ${l.tag} ${l.msg}`).join('\n');
            pre.scrollTop = pre.scrollHeight;
          }
        }
        const pct = Math.round((job.progress || 0) * 100);
        setStatus(job.status === 'done' ? '[READY]' : job.status === 'error' ? '[ERR]' : '[RUNNING]', job.error || `${job.status} (${pct}%)`, pct);
        if (Array.isArray(job.shots) && job.shots.length) {
          renderTimeline(job.shots.map((s) => ({
            shot: s.shot,
            status: s.status,
            visual_prompt: s.error || s.remote_job_id || 'Completed clip',
          })));
        }
        const resolvedVideoUrl = job.video_url || (job.output_path ? `/api/ai-video/jobs/${encodeURIComponent(job.id)}/video` : '');
        if (job.status === 'done' && resolvedVideoUrl) {
          const base = getApiBase();
          const absUrl = resolvedVideoUrl.startsWith('/api/') ? `${base}${resolvedVideoUrl}` : resolvedVideoUrl;
          const prev = el('aivOutputPreview');
          if (prev) prev.innerHTML = `<video controls playsinline src="${esc(absUrl)}"></video>`;
          if (el('aivDownloadBtn')) {
            el('aivDownloadBtn').disabled = false;
            el('aivDownloadBtn').dataset.url = resolvedVideoUrl.startsWith('/api/')
              ? `${absUrl}?download=1`
              : `${base}/api/ai-video/proxy-download?url=${encodeURIComponent(absUrl)}`;
          }
          if (el('aivSendToShortsBtn')) el('aivSendToShortsBtn').disabled = false;
        }
        if (['done', 'error', 'partial', 'cancelled'].includes(job.status)) {
          clearInterval(state.pollTimer);
          state.pollTimer = null;
          if (el('aivCancelBtn')) el('aivCancelBtn').disabled = true;
        }
      } catch (_) {}
    };
    tick();
    state.pollTimer = setInterval(tick, 1500);
  }

  // -------------------- Model Manager Drawer --------------------
  function renderModelsDrawer(data) {
    modelsState = data;
    const tokState = el('aivHfTokenStatus');
    const tokRm = el('aivHfTokenRemoveBtn');
    if (tokState) {
      tokState.textContent = data.token_configured
        ? `Token saved (${data.token_masked})`
        : 'No Hugging Face token configured (optional for ungated Wan repos).';
    }
    if (tokRm) tokRm.style.display = data.token_configured ? 'inline-flex' : 'none';

    const listBox = el('aivModelsList');
    if (!listBox) return;
    const hw = data.hardware || {};
    if (el('aivDrawerHwSummary')) {
      el('aivDrawerHwSummary').textContent = `${hw.gpu_name} · ${hw.vram_gb} GB VRAM · PyTorch ${hw.torch_version} · ${hw.free_disk_gb} GB free at ${data.models_dir}`;
    }
    listBox.innerHTML = (data.models || []).map((m) => {
      const statusTxt = String(m.status || 'not installed').toUpperCase();
      const progressBlock = (m.status === 'downloading' || m.status === 'paused') ? `
        <div class="aiv-progress-track"><div class="aiv-progress-fill" style="width:${m.percent || 0}%"></div></div>
        <div class="aiv-model-meta">${m.percent || 0}% · ${fmtBytes(m.bytes_done)} / ${fmtBytes(m.bytes_total)}${m.speed_bps ? ` · ${fmtBytes(m.speed_bps)}/s` : ''}${m.eta_sec ? ` · ETA ${m.eta_sec}s` : ''}${m.current_file ? ` · ${esc(m.current_file)}` : ''}</div>
      ` : '';
      let btns = '';
      if (m.status === 'downloading') {
        btns = `<button type="button" class="aiv-btn aiv-btn-sm" data-dl-act="pause" data-mid="${esc(m.id)}">Pause</button>
                <button type="button" class="aiv-btn aiv-btn-sm" data-dl-act="cancel" data-mid="${esc(m.id)}">Cancel</button>`;
      } else if (m.status === 'paused') {
        btns = `<button type="button" class="aiv-btn aiv-btn-primary aiv-btn-sm" data-dl-act="resume" data-mid="${esc(m.id)}">Resume</button>
                <button type="button" class="aiv-btn aiv-btn-sm" data-dl-act="cancel" data-mid="${esc(m.id)}">Cancel</button>`;
      } else if (m.installed) {
        btns = `<button type="button" class="aiv-btn aiv-btn-sm" data-dl-act="delete" data-mid="${esc(m.id)}">Delete</button>`;
      } else {
        btns = `<button type="button" class="aiv-btn aiv-btn-primary aiv-btn-sm" data-dl-act="download" data-mid="${esc(m.id)}">Download</button>`;
      }
      const errBlock = m.error ? `<div class="aiv-note" style="padding:7px 9px;font-size:0.74rem;">${esc(m.error)}${m.status === 'needs license' ? ` <a href="${esc(m.license_url)}" target="_blank" style="color:#fff;">Accept license ↗</a>` : ''}</div>` : '';
      return `
        <div class="aiv-model-card${m.installed ? ' installed' : ''}">
          <div class="aiv-row-between">
            <strong style="font-size:0.9rem;">${esc(m.name)}</strong>
            <span class="aiv-tag">${esc(statusTxt)}</span>
          </div>
          <div style="font-size:0.78rem;color:#d4d4d8;">${esc(m.notes)}</div>
          <div class="aiv-model-meta">${esc(m.repo)} · ${m.size_gb} GB · ~${m.vram_gb} GB VRAM · ${esc(m.modes.join('/'))} · ${esc(m.license)}</div>
          <div class="aiv-model-meta" style="color:${m.compatible ? '#fafafa' : '#a3a3a3'};">${m.compatible ? '[COMPATIBLE]' : '[HARDWARE WARN]'} ${esc(m.compat_reason)}</div>
          ${progressBlock}
          ${errBlock}
          <div class="aiv-row">${btns}</div>
        </div>
      `;
    }).join('');

    listBox.querySelectorAll('[data-dl-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-dl-act');
        const mid = btn.getAttribute('data-mid');
        if (act === 'delete') {
          if (!confirm(`Delete local files for ${mid}?`)) return;
          await fetch(`/api/ai-video/models/${encodeURIComponent(mid)}`, { method: 'DELETE' });
        } else {
          const r = await fetch(`/api/ai-video/models/${encodeURIComponent(mid)}/${act}`, { method: 'POST' });
          const d = await r.json().catch(() => ({}));
          if (!r.ok && d.error) alert(d.error);
        }
        loadModelsStatus();
      });
    });
  }

  async function loadModelsStatus() {
    try {
      const r = await fetch('/api/ai-video/models');
      if (r.ok) renderModelsDrawer(await r.json());
    } catch (_) {}
  }

  function openModelsDrawer() {
    const bd = el('aivModelsBackdrop');
    if (bd) bd.hidden = false;
    loadModelsStatus();
    if (typeof EventSource !== 'undefined' && !modelEs) {
      modelEs = new EventSource('/api/ai-video/models/events');
      modelEs.onmessage = (ev) => {
        try { renderModelsDrawer(JSON.parse(ev.data)); } catch (_) {}
      };
    }
  }

  function closeModelsDrawer() {
    const bd = el('aivModelsBackdrop');
    if (bd) bd.hidden = true;
    if (modelEs) { modelEs.close(); modelEs = null; }
  }

  function buildHtml() {
    return `
      <div id="aiVideoCreationRoot">
        <header class="aiv-header">
          <div>
            <span class="aiv-kicker">REAL VIDEO GENERATION · WAN 2.1 / 2.2 / AGNES</span>
            <h1 class="aiv-title">AI Video</h1>
            <p class="aiv-subtitle">LLM shot planning + real diffusion weights (local or remote GPU) or Cloud Agnes BYOK. Never fakes output.</p>
          </div>
          <div class="aiv-header-actions">
            <span class="aiv-tag" id="aivModeTag">[LOCAL]</span>
            <span class="aiv-tag" id="aivStatusTag">[READY]</span>
            <button type="button" class="aiv-btn" id="aivOpenModelsBtn">Models</button>
          </div>
        </header>

        <div class="aiv-hw-banner" id="aivHwBanner">Detecting GPU, VRAM &amp; runtime…</div>

        <div class="aiv-studio-grid">
          <!-- Left Zone: Prompt & Primary Controls -->
          <div class="aiv-card">
            <div class="aiv-mode-toggle" role="group" aria-label="AI Video Processing Location">
              <button type="button" class="aiv-mode-btn active" id="aivModeOfflineBtn">${window.isAndroidApp ? 'My PC (Paired)' : 'Local / Remote GPU'}</button>
              <button type="button" class="aiv-mode-btn" id="aivModeCloudBtn">Cloud (BYOK)</button>
            </div>

            <div>
              <label class="aiv-label" for="aivModelSelect">Model</label>
              <select class="aiv-select" id="aivModelSelect"></select>
              <div id="aivModelNotes" style="margin-top:6px;font-size:0.76rem;color:#a3a3a3;line-height:1.4;"></div>
            </div>

            <div id="aivCloudPanel" style="display:none;flex-direction:column;gap:10px;">
              <div id="aivCloudHonestNote" style="padding:9px 11px;border-radius:8px;border:1px solid #3f3f46;background:#0a0a0a;font-size:0.74rem;color:#d4d4d8;line-height:1.45;">
                <strong>[CLOUD STATUS]</strong> No guaranteed free unlimited Wan 2.x GPU API exists. Supply a Hugging Face Inference Provider / dedicated endpoint token or Agnes/RokoAPI BYOK key (rate-limited/billed by provider).
              </div>
              <div>
                <div class="aiv-row-between">
                  <label class="aiv-label" for="aivByokInput" style="margin:0;">Agnes / HF Cloud Key (Session Only)</label>
                  <button type="button" class="aiv-btn aiv-btn-sm" id="aivClearKeyBtn">Clear</button>
                </div>
                <input type="password" class="aiv-input" id="aivByokInput" autocomplete="off" placeholder="Enter your BYOK API key" />
              </div>
              <label class="aiv-chk"><input type="checkbox" id="aivGatewayChk" /> Custom gateway URL</label>
              <input type="url" class="aiv-input" id="aivGatewayUrlInput" placeholder="https://your-gateway.example/v1" style="display:none;" />
            </div>

            <div id="aivRemoteGpuBox" style="padding:10px 12px;border:1px solid #27272a;border-radius:10px;background:#0a0a0a;">
              <div class="aiv-row-between" style="margin-bottom:6px;">
                <label class="aiv-label" for="aivRemoteGpuInput" style="margin:0;">${window.isAndroidApp ? 'My PC Backend URL' : 'Remote GPU Endpoint (Optional)'}</label>
                <span id="aivPcConnChip" class="aiv-tag" style="font-size:0.66rem;">${window.isAndroidApp ? '[OFFLINE]' : '[LOCAL]'}</span>
              </div>
              <input type="url" class="aiv-input" id="aivRemoteGpuInput" placeholder="${window.isAndroidApp ? 'http://192.168.1.x:5000 or Tailscale URL' : 'https://your-gpu-worker.example (leave blank for local)'}" />
              <div style="display:flex;gap:8px;margin-top:8px;">
                <input type="password" class="aiv-input" id="aivPcTokenInput" autocomplete="off" placeholder="Pairing token / code (required off-localhost)" style="flex:1;" />
                <button type="button" class="aiv-btn aiv-btn-sm" id="aivTestPcBtn">Test</button>
              </div>
              <div style="font-size:0.7rem;color:#a3a3a3;margin-top:6px;line-height:1.35;">Different network? Use a private VPN like <strong>Tailscale</strong> or an authenticated HTTPS tunnel. Never expose your PC unauthenticated.</div>
            </div>

            <div>
              <div class="aiv-row-between" style="margin-bottom:5px;">
                <label class="aiv-label" for="aivPromptInput" style="margin:0;">Prompt</label>
                <button type="button" class="aiv-btn aiv-btn-sm" id="aivEnhanceBtn">Enhance</button>
              </div>
              <textarea class="aiv-textarea" id="aivPromptInput" placeholder="Describe the scene, subject motion, camera move, and lighting…"></textarea>
            </div>

            <div class="aiv-cols-2">
              <div>
                <label class="aiv-label" for="aivAspectSelect">Format</label>
                <select class="aiv-select" id="aivAspectSelect"></select>
              </div>
              <div>
                <label class="aiv-label" for="aivDurationInput">Length (sec)</label>
                <input type="number" class="aiv-input" id="aivDurationInput" min="3" max="12" value="5" />
              </div>
            </div>
            <div class="aiv-note" id="aivAspectWarning" style="display:none;"></div>

            <details class="aiv-details">
              <summary>Advanced Options</summary>
              <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px;">
                <div>
                  <label class="aiv-label" for="aivNegativeInput">Negative Prompt</label>
                  <input type="text" class="aiv-input" id="aivNegativeInput" placeholder="blurry, flicker, watermark" />
                </div>
                <div class="aiv-cols-2">
                  <div>
                    <label class="aiv-label" for="aivShotCountInput">Shot Count (3–8)</label>
                    <input type="number" class="aiv-input" id="aivShotCountInput" min="3" max="8" value="4" />
                  </div>
                  <div>
                    <label class="aiv-label" for="aivSeedInput">Seed</label>
                    <input type="text" class="aiv-input" id="aivSeedInput" value="random" />
                  </div>
                  <div>
                    <label class="aiv-label" for="aivStepsInput">Steps</label>
                    <input type="number" class="aiv-input" id="aivStepsInput" min="10" max="80" value="30" />
                  </div>
                  <div>
                    <label class="aiv-label" for="aivCfgInput">CFG</label>
                    <input type="number" class="aiv-input" id="aivCfgInput" min="1" max="15" step="0.5" value="5.5" />
                  </div>
                </div>
              </div>
            </details>

            <div class="aiv-row">
              <button type="button" class="aiv-btn" id="aivPlanShotsBtn">Plan Shots (LLM)</button>
              <button type="button" class="aiv-btn aiv-btn-primary" id="aivGenerateBtn" style="flex:1;">Generate Video</button>
              <button type="button" class="aiv-btn" id="aivCancelBtn" disabled>Cancel</button>
            </div>
            <div class="aiv-progress-track"><div class="aiv-progress-fill" id="aivProgressFill"></div></div>
            <div id="aivStatusText" style="font-family:monospace;font-size:0.74rem;color:#a3a3a3;">Ready.</div>
          </div>

          <!-- Center/Right Zone: Large 9:16 Preview + Shot Timeline + Console -->
          <div class="aiv-card">
            <div class="aiv-stage-wrap">
              <div class="aiv-preview-box" id="aivOutputPreview">
                <strong style="color:#ffffff;">9:16 AI Video Preview</strong>
                <span>Requires a real CUDA GPU + installed Wan weights, a Remote GPU endpoint, or a valid Cloud Agnes BYOK key.</span>
              </div>
              <div class="aiv-row">
                <button type="button" class="aiv-btn" id="aivDownloadBtn" disabled>Download .mp4</button>
                <button type="button" class="aiv-btn aiv-btn-primary" id="aivSendToShortsBtn" disabled>Send to Animated Stories</button>
              </div>
            </div>

            <div>
              <span class="aiv-label">Shot Timeline</span>
              <div class="aiv-timeline" id="aivShotTimeline"></div>
            </div>

            <details class="aiv-details" open>
              <summary>Live Generation Console</summary>
              <pre class="aiv-console" id="aivConsole" style="margin-top:8px;">[READY] Ready. Open Models to inspect hardware &amp; download verified Wan 2.1 / 2.2 checkpoints.</pre>
            </details>
          </div>
        </div>
      </div>

      <!-- Model Manager Drawer -->
      <div id="aivModelsBackdrop" hidden role="dialog" aria-modal="true" aria-label="AI Video Model Manager">
        <div id="aivModelsDrawer">
          <div class="aiv-row-between">
            <div>
              <span style="font-family:monospace;font-size:0.7rem;color:#a3a3a3;letter-spacing:0.08em;">MODEL MANAGER</span>
              <h2 style="margin:2px 0 0;font-size:1.3rem;">Verified Wan &amp; Agnes Models</h2>
            </div>
            <button type="button" class="aiv-btn aiv-btn-sm" id="aivCloseModelsBtn">Close</button>
          </div>

          <div class="aiv-note" id="aivDrawerHwSummary">Checking hardware…</div>

          <div style="border:1px solid #262626;border-radius:10px;padding:12px;background:#000;display:flex;flex-direction:column;gap:8px;">
            <span class="aiv-label" style="margin:0;">Hugging Face Token (OS-Encrypted)</span>
            <div style="font-size:0.76rem;color:#a3a3a3;" id="aivHfTokenStatus">Checking token…</div>
            <div class="aiv-row">
              <input type="password" class="aiv-input" id="aivHfTokenInput" placeholder="hf_…" autocomplete="off" style="flex:1;" />
              <button type="button" class="aiv-btn aiv-btn-primary aiv-btn-sm" id="aivHfTokenSaveBtn">Save &amp; Verify</button>
              <button type="button" class="aiv-btn aiv-btn-sm" id="aivHfTokenRemoveBtn" style="display:none;">Remove</button>
            </div>
          </div>

          <div class="aiv-note" style="font-size:0.74rem;">Wan 3.0 is hosted/API-only. Local repos below were verified live on huggingface.co.</div>
          <div id="aivModelsList" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>
      </div>
    `;
  }

  async function initAiVideoCreation() {
    const mount = document.getElementById('aiVideoCreationMount');
    if (!mount || mount.dataset.mounted === '1') return;
    mount.dataset.mounted = '1';
    mount.innerHTML = buildHtml();

    try {
      const sk = sessionStorage.getItem(BYOK_KEY);
      if (sk && el('aivByokInput')) el('aivByokInput').value = sk;
    } catch (_) {}

    try {
      const r = await fetch('/api/ai-video/options');
      if (r.ok) {
        catalog = await r.json();
        renderHardwareBanner(catalog.hardware);
        const arSel = el('aivAspectSelect');
        if (arSel) {
          (catalog.aspect_ratios || []).forEach((a) => arSel.add(new Option(a.label, a.id)));
          arSel.value = '9:16';
        }
      }
    } catch (_) {
      addLog('[ERR]', 'Could not load AI Video options.');
    }

    updateMode();
    renderTimeline([]);

    // Restore saved My PC pairing settings (URL only in localStorage; token in sessionStorage for safety)
    try {
      const savedUrl = localStorage.getItem('clipify_aiv_pc_url_v1') || '';
      if (savedUrl && el('aivRemoteGpuInput')) el('aivRemoteGpuInput').value = savedUrl;
      const savedTok = sessionStorage.getItem('clipify_aiv_pc_token_v1') || '';
      if (savedTok && el('aivPcTokenInput')) el('aivPcTokenInput').value = savedTok;
    } catch (_) {}
    el('aivRemoteGpuInput')?.addEventListener('change', (e) => {
      try { localStorage.setItem('clipify_aiv_pc_url_v1', (e.target.value || '').trim()); } catch (_) {}
    });
    el('aivPcTokenInput')?.addEventListener('change', (e) => {
      try { sessionStorage.setItem('clipify_aiv_pc_token_v1', (e.target.value || '').trim()); } catch (_) {}
    });
    el('aivTestPcBtn')?.addEventListener('click', async () => {
      const chip = el('aivPcConnChip');
      const base = ((el('aivRemoteGpuInput')?.value) || '').trim().replace(/\/+$/, '');
      const tok = ((el('aivPcTokenInput')?.value) || '').trim();
      if (!base) {
        if (chip) chip.textContent = window.isAndroidApp ? '[NO URL]' : '[LOCAL]';
        addLog('[ERR]', 'Enter your PC backend URL (e.g. http://192.168.1.x:5000 or Tailscale URL).');
        return;
      }
      if (chip) chip.textContent = '[CHECKING]';
      addLog('[STEP]', `Testing connection to ${base}/api/health ...`);
      try {
        localStorage.setItem('clipify_aiv_pc_url_v1', base);
        if (tok) sessionStorage.setItem('clipify_aiv_pc_token_v1', tok);
        const hdrs = tok ? { Authorization: `Bearer ${tok}` } : {};
        const r = await fetch(`${base}/api/health`, { headers: hdrs });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        if (chip) chip.textContent = '[CONNECTED]';
        addLog('[READY]', `Connected to PC backend at ${base}.`);
        setStatus('[READY]', 'My PC backend connected.', 0);
      } catch (err) {
        if (chip) chip.textContent = '[OFFLINE]';
        addLog('[ERR]', `PC connection failed: ${err.message}. Check LAN/Tailscale URL & pairing token.`);
        setStatus('[ERR]', 'PC backend offline.', 0);
      }
    });

    el('aivModeOfflineBtn')?.addEventListener('click', () => { state.mode = 'offline'; updateMode(); });
    el('aivModeCloudBtn')?.addEventListener('click', () => { state.mode = 'cloud'; updateMode(); });
    el('aivModelSelect')?.addEventListener('change', updateModelHint);
    el('aivAspectSelect')?.addEventListener('change', updateModelHint);
    el('aivGatewayChk')?.addEventListener('change', (e) => {
      if (el('aivGatewayUrlInput')) el('aivGatewayUrlInput').style.display = e.target.checked ? 'block' : 'none';
    });
    el('aivClearKeyBtn')?.addEventListener('click', () => {
      try { sessionStorage.removeItem(BYOK_KEY); } catch (_) {}
      if (el('aivByokInput')) el('aivByokInput').value = '';
    });
    el('aivEnhanceBtn')?.addEventListener('click', enhancePrompt);
    el('aivPlanShotsBtn')?.addEventListener('click', planShots);
    el('aivGenerateBtn')?.addEventListener('click', submitJob);
    el('aivCancelBtn')?.addEventListener('click', async () => {
      if (state.activeJobId) await apiFetch(`/api/ai-video/jobs/${encodeURIComponent(state.activeJobId)}/cancel`, { method: 'POST' });
    });
    el('aivDownloadBtn')?.addEventListener('click', () => {
      const u = el('aivDownloadBtn')?.dataset.url;
      if (u) window.open(u, '_blank');
    });
    el('aivSendToShortsBtn')?.addEventListener('click', async () => {
      if (!state.activeJobId) return;
      const r = await apiFetch(`/api/ai-video/jobs/${encodeURIComponent(state.activeJobId)}/send-to-shorts`, { method: 'POST' });
      if (r.ok) document.querySelector('[data-nav="stories"]')?.click();
    });

    // Model Manager drawer
    el('aivOpenModelsBtn')?.addEventListener('click', openModelsDrawer);
    el('aivCloseModelsBtn')?.addEventListener('click', closeModelsDrawer);
    el('aivModelsBackdrop')?.addEventListener('click', (e) => {
      if (e.target === el('aivModelsBackdrop')) closeModelsDrawer();
    });
    el('aivHfTokenSaveBtn')?.addEventListener('click', async () => {
      const tok = (el('aivHfTokenInput') && el('aivHfTokenInput').value.trim()) || '';
      if (!tok) return;
      const r = await fetch('/api/ai-video/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: tok }) });
      const d = await r.json();
      if (r.ok && d.ok) {
        if (el('aivHfTokenInput')) el('aivHfTokenInput').value = '';
        if (el('aivHfTokenStatus')) el('aivHfTokenStatus').textContent = `Verified as ${d.account} (${d.masked})`;
        loadModelsStatus();
      } else {
        if (el('aivHfTokenStatus')) el('aivHfTokenStatus').textContent = d.error || 'Token validation failed.';
      }
    });
    el('aivHfTokenRemoveBtn')?.addEventListener('click', async () => {
      await fetch('/api/ai-video/token', { method: 'DELETE' });
      loadModelsStatus();
    });
  }

  window.initAiVideoCreation = initAiVideoCreation;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAiVideoCreation);
  else initAiVideoCreation();
})();
