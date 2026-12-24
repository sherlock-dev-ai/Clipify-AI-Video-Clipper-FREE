/* Clipify AI — Sludge Clips Frontend Controller */
(function () {
  'use strict';
  if (window.__clipifySludgeInit) return;
  window.__clipifySludgeInit = true;

  const $ = (id) => document.getElementById(id);
  const DEFAULT_YT_URL = 'https://youtu.be/74voi0vlxHE?si=o9Q-barK-p-X-l0a';

  const CAPTION_DESIGNS = [
    { id: 'viral_mix', name: 'Dynamic Multi-Color (Viral Mix)', font: 'Montserrat ExtraBold', color: '#fde047', html: '<span style="color:#4ade80;">HERE</span><span style="color:#fafafa;">GIVE</span><span style="color:#fde047;">IT</span><span style="color:#f87171;">NOW</span>' },
    { id: 'yellow_punch', name: 'Viral Yellow Punch', font: 'Montserrat Black', color: '#fde047', html: '<span style="color:#fafafa;">MAKE EVERY CLIP </span><span style="color:#fde047;">VIRAL</span><span style="color:#fafafa;"> TODAY</span>' },
    { id: 'cyber_lime', name: 'Cyber Lime Green', font: 'Komika Axis / Impact', color: '#4ade80', html: '<span style="color:#fafafa;">THIS MOMENT WAS </span><span style="color:#4ade80;">INSANE</span>' },
    { id: 'hormozi_white', name: 'Hormozi Bold White', font: 'TheBoldFont', color: '#fde047', html: '<span style="color:#fafafa;">GROW YOUR AUDIENCE </span><span style="background:#09090b;color:#fde047;padding:1px 5px;border-radius:4px;">FASTER</span>' },
    { id: 'tiktok_cyan', name: 'TikTok Cyan Pop', font: 'Inter Black', color: '#22d3ee', html: '<span style="color:#fafafa;">STREAM HIGHLIGHTS </span><span style="color:#22d3ee;">PERFECTED</span>' },
    { id: 'crimson_fire', name: 'Crimson Fire', font: 'Arial Black', color: '#ef4444', html: '<span style="color:#fafafa;">HIGH INTENSITY </span><span style="color:#ef4444;">CLUTCH</span><span style="color:#fafafa;">PLAY</span>' },
    { id: 'typewriter', name: 'Typewriter Retro', font: 'Courier Prime Mono', color: '#4ade80', html: '<span style="font-family:monospace;color:#fafafa;">MINIMAL <u style="color:#4ade80;">SUBTITLES</u> ON POINT</span>' },
    { id: 'neon_lavender', name: 'Neon Lavender', font: 'Poppins Bold', color: '#e879f9', html: '<span style="color:#fafafa;">AESTHETIC</span><span style="color:#e879f9;">SHORT</span><span style="color:#fafafa;">EDIT</span>' },
  ];

  let state = {
    mainFile: null,
    mainCachedName: '',
    mainSource: '',
    mainUrl: '',
    bgName: '',
    bgDuration: 3600,
    bgTimingMode: 'random',
    bgStartSec: 0,
    bgEndSec: 45,
    splitRatio: 50,
    swapPanels: false,
    captionEnabled: true,
    captionDesignId: 'viral_mix',
    captionColor: '#fde047',
    captionOutline: '#000000',
    captionSize: 76,
    captionYPct: 52,
    overlayEnabled: false,
    overlayText: '',
    overlayColor: '#09090b',
    overlayBg: '#ffffff',
    overlaySize: 42,
    overlayYPct: 45,
    customBgs: [],
    defaultBg: null,
  };

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function appendLog(line) {
    const box = $('sludgeLog');
    if (!box) return;
    const div = document.createElement('div');
    div.textContent = line;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function renderCaptionGrid() {
    const grid = $('sludgeCaptionGrid');
    if (!grid) return;
    grid.innerHTML = '';
    CAPTION_DESIGNS.forEach((d) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sludge-cap-card' + (state.captionDesignId === d.id ? ' active' : '');
      card.innerHTML = `<div class="sludge-cap-meta"><b>${d.name}</b><span>${d.font}</span></div><div class="sludge-cap-sample">${d.html}</div>`;
      card.addEventListener('click', () => {
        state.captionDesignId = d.id;
        state.captionColor = d.color;
        renderCaptionGrid();
        renderPreviewLayout();
      });
      grid.appendChild(card);
    });
  }

  function updateTrimUI(seekVideo) {
    const dur = Math.max(10, state.bgDuration);
    state.bgStartSec = Math.max(0, Math.min(dur - 5, state.bgStartSec));
    state.bgEndSec = Math.max(state.bgStartSec + 5, Math.min(dur, state.bgEndSec));

    if ($('sludgeBgStartSlider')) $('sludgeBgStartSlider').value = String(state.bgStartSec);
    if ($('sludgeBgStartInput')) $('sludgeBgStartInput').value = String(state.bgStartSec);
    if ($('sludgeBgEndSlider')) $('sludgeBgEndSlider').value = String(state.bgEndSec);
    if ($('sludgeBgEndInput')) $('sludgeBgEndInput').value = String(state.bgEndSec);
    if ($('sludgeTimingStartLabel')) $('sludgeTimingStartLabel').textContent = fmtTime(state.bgStartSec);
    if ($('sludgeTimingEndLabel')) $('sludgeTimingEndLabel').textContent = fmtTime(state.bgEndSec);
    if ($('sludgeTimingDurLabel')) $('sludgeTimingDurLabel').textContent = `${Math.round(state.bgEndSec - state.bgStartSec)}s`;

    const fill = $('sludgeTrimFill');
    if (fill) {
      const leftPct = (state.bgStartSec / dur) * 100;
      const widthPct = Math.max(1, ((state.bgEndSec - state.bgStartSec) / dur) * 100);
      fill.style.left = leftPct + '%';
      fill.style.width = widthPct + '%';
    }

    if (seekVideo) {
      const tv = $('sludgeBgTrimmerVideo');
      if (tv && tv.src) { try { tv.currentTime = seekVideo === 'end' ? state.bgEndSec : state.bgStartSec; } catch (_) {} }
      const pv = $('sludgePreviewBg');
      if (pv && !pv.hidden) { try { pv.currentTime = state.bgStartSec; } catch (_) {} }
    }
  }

  function renderPreviewLayout() {
    const stage = $('sludgePhoneStage');
    const topPanel = $('sludgeTopPanel');
    const botPanel = $('sludgeBotPanel');
    const mainVid = $('sludgePreviewMain');
    const bgVid = $('sludgePreviewBg');
    const mainPh = $('sludgeMainPh');
    const bgPh = $('sludgeBgPh');
    if (!stage || !topPanel || !botPanel) return;

    const mainPct = state.splitRatio;
    const bgPct = 100 - mainPct;
    if (state.swapPanels) {
      topPanel.style.height = bgPct + '%';
      botPanel.style.height = mainPct + '%';
      if (bgVid && bgVid.parentElement !== topPanel) topPanel.appendChild(bgVid);
      if (bgPh && bgPh.parentElement !== topPanel) topPanel.appendChild(bgPh);
      if (mainVid && mainVid.parentElement !== botPanel) botPanel.appendChild(mainVid);
      if (mainPh && mainPh.parentElement !== botPanel) botPanel.appendChild(mainPh);
    } else {
      topPanel.style.height = mainPct + '%';
      botPanel.style.height = bgPct + '%';
      if (mainVid && mainVid.parentElement !== topPanel) topPanel.appendChild(mainVid);
      if (mainPh && mainPh.parentElement !== topPanel) topPanel.appendChild(mainPh);
      if (bgVid && bgVid.parentElement !== botPanel) botPanel.appendChild(bgVid);
      if (bgPh && bgPh.parentElement !== botPanel) botPanel.appendChild(bgPh);
    }

    const ovEl = $('sludgePreviewOverlay');
    if (ovEl) {
      const txt = state.overlayText.trim();
      ovEl.style.display = state.overlayEnabled ? 'block' : 'none';
      ovEl.textContent = txt || 'YOUR TEXT HERE';
      ovEl.style.top = state.overlayYPct + '%';
      ovEl.style.color = state.overlayColor;
      ovEl.style.background = state.overlayBg === 'transparent' ? 'transparent' : state.overlayBg;
      ovEl.style.fontSize = Math.max(11, Math.round(state.overlaySize * 0.31)) + 'px';
    }

    const capEl = $('sludgePreviewCaption');
    const capTxt = $('sludgePreviewCapText');
    if (capEl) {
      capEl.style.display = state.captionEnabled ? 'block' : 'none';
      capEl.style.top = state.captionYPct + '%';
      capEl.style.fontSize = Math.max(11, Math.round(state.captionSize * 0.28)) + 'px';
      capEl.style.color = '';
      const activeDesign = CAPTION_DESIGNS.find((x) => x.id === state.captionDesignId);
      if (activeDesign) {
        if (capTxt) capTxt.innerHTML = activeDesign.html;
        else capEl.innerHTML = activeDesign.html;
      }
    }
    if ($('sludgeCapSizeBadge')) $('sludgeCapSizeBadge').textContent = `Size: ${state.captionSize}px`;
    if ($('sludgeCaptionSizeSlider')) $('sludgeCaptionSizeSlider').value = String(state.captionSize);
    if ($('sludgeCaptionSizeLabel')) $('sludgeCaptionSizeLabel').textContent = `${state.captionSize}px`;

    if ($('sludgeSplitRatioLabel')) $('sludgeSplitRatioLabel').textContent = `${state.splitRatio}% / ${100 - state.splitRatio}%`;
  }

  async function loadSludgeState() {
    try {
      const r = await fetch('/api/sludge/state');
      const d = await r.json();
      if (!d.ok) return;
      state.defaultBg = d.default_bg;
      state.customBgs = d.custom_bgs || [];

      const sel = $('sludgeBgSelect');
      if (sel) {
        const cur = sel.value;
        sel.innerHTML = `<option value="">Default 1-Hour Gameplay (youtu.be/74voi0vlxHE)${d.default_bg.cached ? ' ✓ Cached' : ''}</option>`;
        state.customBgs.forEach((bg) => {
          const opt = document.createElement('option');
          opt.value = bg.name;
          opt.textContent = `${bg.name} (${fmtTime(bg.duration)} · ${bg.size_mb} MB)`;
          sel.appendChild(opt);
        });
        if (cur) sel.value = cur;
      }

      const stEl = $('sludgeDefaultBgStatus');
      const dlBtn = $('sludgeDownloadDefaultBtn');
      const barWrap = $('sludgeBgDlBarWrap');
      const barFill = $('sludgeBgDlBarFill');
      const ds = d.default_bg.download_state || {};
      const estMb = d.default_bg.est_size_mb || 783;

      if (stEl) {
        if (d.default_bg.cached) {
          stEl.style.color = '#4ade80';
          stEl.textContent = `✓ Downloaded (${fmtTime(d.default_bg.duration)} · ${d.default_bg.size_mb} MB)`;
          if (barWrap) barWrap.hidden = true;
          if (dlBtn) { dlBtn.disabled = false; dlBtn.textContent = 'Downloaded'; }
        } else if (ds.status === 'downloading') {
          const pct = Math.max(2, Math.min(99, Number(ds.progress) || 5));
          stEl.style.color = '#fafafa';
          stEl.textContent = ds.message || `Downloading… ${pct}%`;
          if (barWrap) barWrap.hidden = false;
          if (barFill) barFill.style.width = pct + '%';
          if (dlBtn) { dlBtn.disabled = true; dlBtn.textContent = `Downloading… ${pct}%`; }
          setTimeout(loadSludgeState, 1000);
        } else if (ds.status === 'error') {
          stEl.style.color = '#f87171';
          stEl.textContent = ds.message || 'Download failed — click Download to retry.';
          if (barWrap) barWrap.hidden = true;
          if (dlBtn) { dlBtn.disabled = false; dlBtn.textContent = 'Download'; }
        } else {
          stEl.style.color = '#a1a1aa';
          stEl.textContent = `Size: ~${estMb} MB · Not downloaded yet.`;
          if (barWrap) barWrap.hidden = true;
          if (dlBtn) { dlBtn.disabled = false; dlBtn.textContent = 'Download'; }
        }
      }
      syncBgPreviewVideo();
    } catch (_) {}
  }

  function syncBgPreviewVideo() {
    const bgVid = $('sludgePreviewBg');
    const bgPh = $('sludgeBgPh');
    const trimVid = $('sludgeBgTrimmerVideo');
    const trimEmpty = $('sludgeBgTrimEmpty');
    if (!bgVid || !bgPh) return;

    let url = '';
    let dur = 3600;
    if (state.bgName) {
      const found = state.customBgs.find((x) => x.name === state.bgName);
      if (found) { url = found.url; dur = found.duration || 60; }
    } else if (state.defaultBg && state.defaultBg.cached) {
      url = state.defaultBg.media_url;
      dur = state.defaultBg.duration || 3600;
    }

    state.bgDuration = Math.max(10, Math.floor(dur));
    if ($('sludgeBgStartSlider')) $('sludgeBgStartSlider').max = String(Math.max(5, state.bgDuration - 5));
    if ($('sludgeBgEndSlider')) $('sludgeBgEndSlider').max = String(state.bgDuration);
    if (state.bgEndSec > state.bgDuration) state.bgEndSec = state.bgDuration;

    if (url) {
      if (!bgVid.src.endsWith(url)) { bgVid.src = url; bgVid.load(); }
      bgVid.hidden = false;
      bgPh.style.display = 'none';
      if (trimVid) {
        if (!trimVid.src.endsWith(url)) { trimVid.src = url; trimVid.load(); }
        trimVid.style.display = 'block';
      }
      if (trimEmpty) trimEmpty.style.display = 'none';
    } else {
      bgVid.hidden = true;
      bgPh.style.display = 'block';
      bgPh.textContent = `1-Hour Gameplay (${state.bgTimingMode === 'random' ? 'AI Random Timing' : fmtTime(state.bgStartSec) + '–' + fmtTime(state.bgEndSec)})`;
      if (trimVid) trimVid.style.display = 'none';
      if (trimEmpty) trimEmpty.style.display = 'block';
    }
    updateTrimUI(false);
  }

  function initDragInteractions() {
    const stage = $('sludgePhoneStage');
    const divider = $('sludgeDivider');
    const ov = $('sludgePreviewOverlay');
    const cap = $('sludgePreviewCaption');
    const capHandle = $('sludgeCapResizeHandle');
    if (!stage) return;

    let dragging = null;
    let resizeStartX = 0;
    let resizeStartY = 0;
    let resizeStartSize = state.captionSize;

    function pt(e) {
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      return { x: t.clientX, y: t.clientY };
    }
    function startDrag(kind, e) {
      e.preventDefault();
      if (kind === 'cap-resize') e.stopPropagation();
      dragging = kind;
      const p = pt(e);
      resizeStartX = p.x;
      resizeStartY = p.y;
      resizeStartSize = state.captionSize;
    }
    function moveDrag(e) {
      if (!dragging) return;
      if (e.cancelable) e.preventDefault();
      const p = pt(e);
      if (dragging === 'cap-resize') {
        const delta = (p.x - resizeStartX) + (p.y - resizeStartY) * 0.5;
        state.captionSize = Math.max(32, Math.min(140, Math.round(resizeStartSize + delta * 0.6)));
        renderPreviewLayout();
        return;
      }
      const r = stage.getBoundingClientRect();
      const pct = Math.max(5, Math.min(95, Math.round(((p.y - r.top) / r.height) * 100)));
      if (dragging === 'split') {
        const ratio = state.swapPanels ? (100 - pct) : pct;
        state.splitRatio = Math.max(25, Math.min(75, ratio));
        if ($('sludgeSplitSlider')) $('sludgeSplitSlider').value = String(state.splitRatio);
      } else if (dragging === 'overlay') {
        state.overlayYPct = pct;
        if ($('sludgeOverlayYSlider')) $('sludgeOverlayYSlider').value = String(pct);
      } else if (dragging === 'caption') {
        state.captionYPct = pct;
        if ($('sludgeCaptionYSlider')) $('sludgeCaptionYSlider').value = String(pct);
      }
      renderPreviewLayout();
    }
    function endDrag() { dragging = null; }

    divider?.addEventListener('mousedown', (e) => startDrag('split', e));
    divider?.addEventListener('touchstart', (e) => startDrag('split', e), { passive: false });
    ov?.addEventListener('mousedown', (e) => startDrag('overlay', e));
    ov?.addEventListener('touchstart', (e) => startDrag('overlay', e), { passive: false });
    capHandle?.addEventListener('mousedown', (e) => startDrag('cap-resize', e));
    capHandle?.addEventListener('touchstart', (e) => startDrag('cap-resize', e), { passive: false });
    cap?.addEventListener('mousedown', (e) => { if (e.target !== capHandle) startDrag('caption', e); });
    cap?.addEventListener('touchstart', (e) => { if (e.target !== capHandle) startDrag('caption', e); }, { passive: false });
    cap?.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 4 : -4;
      state.captionSize = Math.max(32, Math.min(140, state.captionSize + step));
      renderPreviewLayout();
    }, { passive: false });

    window.addEventListener('mousemove', moveDrag);
    window.addEventListener('touchmove', moveDrag, { passive: false });
    window.addEventListener('mouseup', endDrag);
    window.addEventListener('touchend', endDrag);
    window.addEventListener('touchcancel', endDrag);
  }

  function renderSludgeCardsInto(grid, list) {
    if (!grid) return;
    if (!list.length) {
      grid.innerHTML = '<div class="empty-state">No Sludge Clips generated yet. Create your first one above!</div>';
      return;
    }
    grid.innerHTML = '';
    list.forEach((p) => {
      (p.outputs || []).forEach((o, idx) => {
        const card = document.createElement('article');
        card.className = 'panel';
        card.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:10px;background:#121215;border:1px solid #27272a;border-radius:14px;';
        card.innerHTML = `
          <div class="sludge-lazy-media" style="position:relative;width:100%;aspect-ratio:9/16;border-radius:10px;background:#000;overflow:hidden;cursor:pointer;">
            ${o.thumb
              ? `<img src="${o.thumb}" loading="lazy" decoding="async" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
              : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#52525b;font-size:1.5rem;">▶</div>`}
            <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.22);">
              <span style="width:42px;height:42px;border-radius:999px;background:rgba(255,255,255,0.9);color:#09090b;display:grid;place-items:center;font-weight:900;padding-left:2px;">▶</span>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
            <div>
              <div style="font-weight:800;font-size:0.88rem;">${p.title || p.id} #${idx + 1}</div>
              <div style="font-size:0.74rem;color:#a1a1aa;">${o.duration}s · Split ${p.config?.split_ratio || 50}% · BG @ ${fmtTime(o.bg_start || 0)}</div>
              ${o.reason ? `<div style="font-size:0.72rem;color:#d4d4d8;margin-top:4px;line-height:1.35;">${String(o.reason).replace(/</g, '&lt;')}</div>` : ''}
            </div>
            ${typeof o.score === 'number' && o.score > 0 ? `<span style="font-family:monospace;font-size:0.7rem;padding:2px 6px;border:1px solid #3f3f46;border-radius:4px;color:#fff;white-space:nowrap;">${Math.round(o.score)}/100</span>` : ''}
          </div>
          <div style="display:flex;gap:6px;">
            <a href="${o.url}" download class="sludge-btn" style="flex:1;text-decoration:none;">Download ↓</a>
            <button type="button" class="sludge-btn" data-rerender="${p.id}">Edit BG / Trim</button>
          </div>
        `;
        card.querySelector('.sludge-lazy-media')?.addEventListener('click', (e) => {
          const wrap = e.currentTarget;
          document.querySelectorAll('video').forEach((v) => { if (!v.paused) v.pause(); });
          wrap.innerHTML = `<video src="${o.url}" controls autoplay playsinline style="width:100%;height:100%;object-fit:contain;display:block;background:#000;"></video>`;
        });
        card.querySelector('[data-rerender]')?.addEventListener('click', () => openRerenderModal(p));
        grid.appendChild(card);
      });
    });
  }

  async function loadSludgeProjects() {
    const projGrid = $('sludgeProjectList');
    const bottomGrid = $('sludgeGeneratedList');
    const bottomWrap = $('sludgeGeneratedWrap');
    if (!projGrid && !bottomGrid) return;
    try {
      const r = await fetch('/api/sludge/projects');
      const d = await r.json();
      const list = d.projects || [];
      const hasOutputs = list.some((p) => (p.outputs || []).length > 0);
      if (bottomWrap) bottomWrap.hidden = !hasOutputs;
      renderSludgeCardsInto(projGrid, list);
      renderSludgeCardsInto(bottomGrid, list);
    } catch (_) {}
  }

  function openRerenderModal(proj) {
    let modal = $('sludgeRerenderModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'sludgeRerenderModal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:2147483640;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,0.82);backdrop-filter:blur(10px);';
      modal.innerHTML = `
        <div style="width:100%;max-width:540px;background:#121215;border:1px solid #3f3f46;border-radius:16px;padding:22px;color:#fafafa;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="margin:0;font-size:1.05rem;">Edit Sludge BG, Trim &amp; Captions</h3>
            <button type="button" id="srCloseBtn" class="sludge-btn">✕</button>
          </div>
          <div class="sludge-field">
            <label>Background Gameplay Video</label>
            <select id="srBgSelect" class="sludge-select"></select>
          </div>
          <div class="sludge-row">
            <div class="sludge-field">
              <label>Timing Mode</label>
              <select id="srTimingMode" class="sludge-select">
                <option value="random">AI Random Timing</option>
                <option value="manual">Exact Start Second</option>
              </select>
            </div>
            <div class="sludge-field">
              <label>Start Second (0–3600s)</label>
              <input type="number" id="srBgStart" class="sludge-input" min="0" max="3600" value="0">
            </div>
          </div>
          <div class="sludge-row">
            <div class="sludge-field">
              <label>Overlay Text</label>
              <input type="text" id="srOverlayText" class="sludge-input" placeholder="Optional banner text">
            </div>
            <div class="sludge-field">
              <label>Caption Y Position (%)</label>
              <input type="number" id="srCaptionY" class="sludge-input" min="10" max="90" value="52">
            </div>
          </div>
          <div id="srStatus" style="font-size:0.8rem;color:#a1a1aa;min-height:16px;"></div>
          <button type="button" id="srSaveBtn" class="sludge-btn primary" style="height:40px;">Re-render Sludge Clips</button>
        </div>
      `;
      document.body.appendChild(modal);
      $('srCloseBtn').addEventListener('click', () => { modal.style.display = 'none'; });
    }
    const sel = $('srBgSelect');
    sel.innerHTML = `<option value="">Default 1-Hour Gameplay</option>`;
    state.customBgs.forEach((bg) => {
      const opt = document.createElement('option');
      opt.value = bg.name;
      opt.textContent = bg.name;
      sel.appendChild(opt);
    });
    sel.value = proj.config?.bg_name || '';
    $('srTimingMode').value = proj.config?.bg_timing_mode || 'random';
    $('srBgStart').value = String(proj.config?.bg_start_sec || 0);
    $('srOverlayText').value = proj.config?.overlay_text || '';
    $('srCaptionY').value = String(proj.config?.caption_y_pct || 52);
    $('srStatus').textContent = '';
    modal.style.display = 'flex';

    $('srSaveBtn').onclick = async () => {
      $('srSaveBtn').disabled = true;
      $('srStatus').textContent = 'Re-rendering with FFmpeg…';
      try {
        const r = await fetch(`/api/sludge/projects/${encodeURIComponent(proj.id)}/rerender`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bg_name: sel.value,
            bg_timing_mode: $('srTimingMode').value,
            bg_start_sec: Number($('srBgStart').value || 0),
            overlay_text: $('srOverlayText').value,
            caption_y_pct: Number($('srCaptionY').value || 52),
          }),
        });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error || 'Re-render failed');
        modal.style.display = 'none';
        loadSludgeProjects();
      } catch (e) {
        $('srStatus').style.color = '#f87171';
        $('srStatus').textContent = e.message;
      } finally {
        $('srSaveBtn').disabled = false;
      }
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderCaptionGrid();

    async function loadImportedVideos() {
      const sel = $('sludgeImportedSelect');
      if (!sel) return;
      try {
        const r = await fetch('/api/sludge/imported-videos');
        const d = await r.json();
        if (!d.ok) return;
        const cur = sel.value;
        sel.innerHTML = '<option value="">Or pick a previously imported video…</option>';
        (d.videos || []).forEach((v) => {
          const opt = document.createElement('option');
          opt.value = v.name;
          opt.dataset.url = v.url;
          opt.dataset.source = v.source;
          opt.textContent = `${v.name} (${v.size_mb} MB)`;
          sel.appendChild(opt);
        });
        if (cur) sel.value = cur;
      } catch (_) {}
    }

    $('sludgeImportedSelect')?.addEventListener('change', () => {
      const sel = $('sludgeImportedSelect');
      const opt = sel?.selectedOptions?.[0];
      if (!opt || !opt.value) return;
      state.mainFile = null;
      state.mainCachedName = opt.value;
      state.mainSource = opt.dataset.source || '';
      state.mainUrl = opt.dataset.url || '';
      if ($('sludgeMainName')) $('sludgeMainName').textContent = `Imported: ${opt.value}`;
      const mv = $('sludgePreviewMain');
      const mph = $('sludgeMainPh');
      if (mv && state.mainUrl) { mv.src = state.mainUrl; mv.hidden = false; mv.play().catch(() => {}); }
      if (mph) mph.style.display = 'none';
      if ($('sludgeGenerateBtn')) $('sludgeGenerateBtn').disabled = false;
    });

    window.loadProExportIntoSludge = (outputUrl, filename) => {
      document.getElementById('navSludgeLink')?.click();
      state.mainFile = null;
      state.mainCachedName = filename || '';
      state.mainSource = '';
      state.mainUrl = outputUrl || '';
      if ($('sludgeMainName')) $('sludgeMainName').textContent = `From Editor: ${filename || 'edited_video.mp4'}`;
      const mv = $('sludgePreviewMain');
      const mph = $('sludgeMainPh');
      if (mv && outputUrl) { mv.src = outputUrl; mv.hidden = false; mv.play().catch(() => {}); }
      if (mph) mph.style.display = 'none';
      if ($('sludgeGenerateBtn')) $('sludgeGenerateBtn').disabled = false;
    };

    const mainDrop = $('sludgeMainDrop');
    const mainInp = $('sludgeMainInput');
    mainDrop?.addEventListener('click', (e) => {
      if (e.target.closest('.sludge-yt-row') || e.target.closest('select')) return;
      mainInp?.click();
    });
    mainInp?.addEventListener('change', () => {
      const file = mainInp.files?.[0];
      if (!file) return;
      state.mainFile = file;
      state.mainCachedName = '';
      if ($('sludgeMainName')) $('sludgeMainName').textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)`;
      if ($('sludgeMainYtStatus')) $('sludgeMainYtStatus').textContent = '';
      const mv = $('sludgePreviewMain');
      const mph = $('sludgeMainPh');
      if (mv) { mv.src = URL.createObjectURL(file); mv.hidden = false; mv.play().catch(() => {}); }
      if (mph) mph.style.display = 'none';
      if ($('sludgeGenerateBtn')) $('sludgeGenerateBtn').disabled = false;
    });

    $('sludgeMainYtBtn')?.addEventListener('click', async () => {
      const url = ($('sludgeMainYtInput')?.value || '').trim();
      if (!url) return;
      const btn = $('sludgeMainYtBtn');
      const st = $('sludgeMainYtStatus');
      btn.disabled = true;
      btn.textContent = 'Importing…';
      if (st) { st.style.color = '#fafafa'; st.textContent = 'Downloading YouTube video…'; }
      try {
        const r = await fetch('/api/sludge/main/import-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        });
        const d = await r.json();
        if (!d.ok || !d.main) throw new Error(d.error || 'Import failed');
        state.mainFile = null;
        state.mainCachedName = d.main.name;
        if ($('sludgeMainName')) $('sludgeMainName').textContent = `YT: ${d.main.name} (${fmtTime(d.main.duration)} · ${d.main.size_mb} MB)`;
        if (st) { st.style.color = '#4ade80'; st.textContent = `✓ Imported (${fmtTime(d.main.duration)} · ${d.main.size_mb} MB)`; }
        const mv = $('sludgePreviewMain');
        const mph = $('sludgeMainPh');
        if (mv) { mv.src = d.main.url; mv.hidden = false; mv.play().catch(() => {}); }
        if (mph) mph.style.display = 'none';
        if ($('sludgeGenerateBtn')) $('sludgeGenerateBtn').disabled = false;
      } catch (e) {
        if (st) { st.style.color = '#f87171'; st.textContent = e.message; }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Import YT';
      }
    });

    $('sludgeBgYtBtn')?.addEventListener('click', async () => {
      const url = ($('sludgeBgYtInput')?.value || '').trim();
      if (!url) return;
      const btn = $('sludgeBgYtBtn');
      btn.disabled = true;
      btn.textContent = 'Importing…';
      appendLog(`[${new Date().toLocaleTimeString()}] Importing gameplay from URL…`);
      try {
        const r = await fetch('/api/sludge/bg/import-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        });
        const d = await r.json();
        if (!d.ok || !d.bg) throw new Error(d.error || 'Gameplay import failed');
        state.bgName = d.bg.name;
        await loadSludgeState();
        if ($('sludgeBgSelect')) $('sludgeBgSelect').value = d.bg.name;
        syncBgPreviewVideo();
        appendLog(`[${new Date().toLocaleTimeString()}] Imported gameplay ready (${fmtTime(d.bg.duration)}).`);
      } catch (e) {
        appendLog(`[Error] ${e.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Import';
      }
    });

    $('sludgeDownloadDefaultBtn')?.addEventListener('click', async () => {
      const dlBtn = $('sludgeDownloadDefaultBtn');
      if (dlBtn) { dlBtn.disabled = true; dlBtn.textContent = 'Downloading…'; }
      if ($('sludgeBgDlBarWrap')) $('sludgeBgDlBarWrap').hidden = false;
      if ($('sludgeBgDlBarFill')) $('sludgeBgDlBarFill').style.width = '3%';
      if ($('sludgeDefaultBgStatus')) {
        $('sludgeDefaultBgStatus').style.color = '#fafafa';
        $('sludgeDefaultBgStatus').textContent = 'Connecting to YouTube & resolving 1-hour gameplay…';
      }
      appendLog(`[${new Date().toLocaleTimeString()}] Downloading 1-hour gameplay (${DEFAULT_YT_URL})…`);
      try {
        await fetch('/api/sludge/bg/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: DEFAULT_YT_URL }),
        });
      } catch (_) {}
      setTimeout(loadSludgeState, 500);
    });

    const bgUpBtn = $('sludgeBgUploadBtn');
    const bgUpInp = $('sludgeBgUploadInput');
    bgUpBtn?.addEventListener('click', () => bgUpInp?.click());
    bgUpInp?.addEventListener('change', async () => {
      const f = bgUpInp.files?.[0];
      if (!f) return;
      const fd = new FormData();
      fd.append('video', f);
      appendLog(`[${new Date().toLocaleTimeString()}] Uploading custom gameplay: ${f.name}…`);
      const r = await fetch('/api/sludge/bg/upload', { method: 'POST', body: fd });
      const d = await r.json();
      if (d.ok && d.bg) {
        state.bgName = d.bg.name;
        await loadSludgeState();
        if ($('sludgeBgSelect')) $('sludgeBgSelect').value = d.bg.name;
        syncBgPreviewVideo();
        appendLog(`[${new Date().toLocaleTimeString()}] Custom gameplay ready (${fmtTime(d.bg.duration)}).`);
      }
    });

    $('sludgeBgSelect')?.addEventListener('change', () => {
      state.bgName = $('sludgeBgSelect').value;
      syncBgPreviewVideo();
    });

    document.querySelectorAll('[data-sludge-timing]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bgTimingMode = btn.dataset.sludgeTiming;
        document.querySelectorAll('[data-sludge-timing]').forEach((b) => b.classList.toggle('active', b === btn));
        if ($('sludgeManualTimingBox')) $('sludgeManualTimingBox').style.display = state.bgTimingMode === 'manual' ? 'block' : 'none';
        syncBgPreviewVideo();
        renderPreviewLayout();
      });
    });

    $('sludgeBgStartSlider')?.addEventListener('input', () => { state.bgStartSec = Number($('sludgeBgStartSlider').value || 0); updateTrimUI('start'); });
    $('sludgeBgStartInput')?.addEventListener('input', () => { state.bgStartSec = Number($('sludgeBgStartInput').value || 0); updateTrimUI('start'); });
    $('sludgeBgEndSlider')?.addEventListener('input', () => { state.bgEndSec = Number($('sludgeBgEndSlider').value || 45); updateTrimUI('end'); });
    $('sludgeBgEndInput')?.addEventListener('input', () => { state.bgEndSec = Number($('sludgeBgEndInput').value || 45); updateTrimUI('end'); });
    $('sludgePreviewTrimBtn')?.addEventListener('click', () => {
      const tv = $('sludgeBgTrimmerVideo');
      if (tv && tv.src) { tv.currentTime = state.bgStartSec; tv.play().catch(() => {}); }
    });
    document.querySelectorAll('[data-sludge-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.sludgeJump;
        const len = Math.max(10, state.bgEndSec - state.bgStartSec);
        state.bgStartSec = val === 'rand' ? Math.floor(Math.random() * Math.max(30, state.bgDuration - len)) : Number(val);
        state.bgEndSec = Math.min(state.bgDuration, state.bgStartSec + len);
        updateTrimUI('start');
      });
    });

    $('sludgeSplitSlider')?.addEventListener('input', () => { state.splitRatio = Number($('sludgeSplitSlider').value); renderPreviewLayout(); });
    $('sludgeSwapCheck')?.addEventListener('change', () => { state.swapPanels = $('sludgeSwapCheck').checked; renderPreviewLayout(); });
    const syncSludgeDur = () => {
      const sMinEl = $('sludgeMinDur');
      const sMaxEl = $('sludgeMaxDur');
      if (!sMinEl || !sMaxEl) return;
      const mn = Math.max(10, Math.min(180, parseInt(sMinEl.value || '20', 10) || 20));
      let mx = Math.max(10, Math.min(180, parseInt(sMaxEl.value || '45', 10) || 45));
      if (mn > mx) mx = mn;
      sMinEl.value = String(mn);
      sMaxEl.value = String(mx);
    };
    $('sludgeMinDur')?.addEventListener('change', syncSludgeDur);
    $('sludgeMaxDur')?.addEventListener('change', syncSludgeDur);
    $('sludgeOverlayToggle')?.addEventListener('change', () => {
      state.overlayEnabled = $('sludgeOverlayToggle').checked;
      if ($('sludgeOverlayControls')) $('sludgeOverlayControls').hidden = !state.overlayEnabled;
      renderPreviewLayout();
    });
    $('sludgeOverlayText')?.addEventListener('input', () => { state.overlayText = $('sludgeOverlayText').value; renderPreviewLayout(); });
    $('sludgeOverlayBg')?.addEventListener('change', () => {
      const v = $('sludgeOverlayBg').value;
      const isCustom = v === 'custom';
      if ($('sludgeOverlayBgCustomWrap')) $('sludgeOverlayBgCustomWrap').hidden = !isCustom;
      state.overlayBg = isCustom ? ($('sludgeOverlayBgColor')?.value || '#2563eb') : v;
      renderPreviewLayout();
    });
    $('sludgeOverlayBgColor')?.addEventListener('input', () => {
      if ($('sludgeOverlayBg')?.value === 'custom') {
        state.overlayBg = $('sludgeOverlayBgColor').value;
        renderPreviewLayout();
      }
    });
    $('sludgeOverlayColor')?.addEventListener('input', () => { state.overlayColor = $('sludgeOverlayColor').value; renderPreviewLayout(); });
    $('sludgeOverlaySizeSlider')?.addEventListener('input', () => {
      state.overlaySize = Number($('sludgeOverlaySizeSlider').value || 42);
      if ($('sludgeOverlaySizeLabel')) $('sludgeOverlaySizeLabel').textContent = `${state.overlaySize}px`;
      renderPreviewLayout();
    });
    $('sludgeOverlayYSlider')?.addEventListener('input', () => { state.overlayYPct = Number($('sludgeOverlayYSlider').value); renderPreviewLayout(); });
    $('sludgeCaptionToggle')?.addEventListener('change', () => { state.captionEnabled = $('sludgeCaptionToggle').checked; renderPreviewLayout(); });
    $('sludgeCaptionYSlider')?.addEventListener('input', () => { state.captionYPct = Number($('sludgeCaptionYSlider').value); renderPreviewLayout(); });
    $('sludgeCaptionSizeSlider')?.addEventListener('input', () => { state.captionSize = Number($('sludgeCaptionSizeSlider').value || 76); renderPreviewLayout(); });

    $('sludgeGenerateBtn')?.addEventListener('click', async () => {
      if (!state.mainFile && !state.mainCachedName && !state.mainUrl) return;
      const run = async () => {
        const btn = $('sludgeGenerateBtn');
        btn.disabled = true;
        btn.textContent = 'Rendering Sludge Clips…';
        $('sludgeProgressPanel').hidden = false;
        $('sludgeLog').innerHTML = '';
        appendLog(`[${new Date().toLocaleTimeString()}] Preparing ${state.mainFile ? state.mainFile.name : (state.mainCachedName || 'edited video')}…`);

        const fd = new FormData();
        if (state.mainFile) fd.append('video', state.mainFile);
        else {
          if (state.mainCachedName) fd.append('main_cached_name', state.mainCachedName);
          if (state.mainSource) fd.append('main_source', state.mainSource);
          if (state.mainUrl) fd.append('main_url', state.mainUrl);
        }
        fd.append('clip_count', $('sludgeClipCount')?.value || '3');
        const sMinEl = $('sludgeMinDur');
        const sMaxEl = $('sludgeMaxDur');
        const sMin = Math.max(10, Math.min(180, parseInt(sMinEl?.value || '20', 10) || 20));
        const sMax = Math.max(sMin, Math.min(180, parseInt(sMaxEl?.value || '45', 10) || 45));
        if (sMinEl) sMinEl.value = String(sMin);
        if (sMaxEl) sMaxEl.value = String(sMax);
        fd.append('min_duration', String(sMin));
        fd.append('max_duration', String(sMax));
        fd.append('split_ratio', String(state.splitRatio));
        fd.append('swap_panels', String(state.swapPanels));
        fd.append('bg_name', state.bgName);
        fd.append('bg_timing_mode', state.bgTimingMode);
        fd.append('bg_start_sec', String(state.bgStartSec));
        fd.append('bg_end_sec', String(state.bgEndSec));
        fd.append('caption_enabled', String(state.captionEnabled));
        fd.append('caption_design_id', state.captionDesignId);
        fd.append('caption_color', state.captionColor);
        fd.append('caption_outline', state.captionOutline);
        fd.append('caption_size', String(state.captionSize));
        fd.append('caption_y_pct', String(state.captionYPct));
        fd.append('overlay_text', state.overlayEnabled ? state.overlayText.trim() : '');
        fd.append('overlay_color', state.overlayColor);
        fd.append('overlay_bg', state.overlayBg);
        fd.append('overlay_size', String(state.overlaySize));
        fd.append('overlay_y_pct', String(state.overlayYPct));

        try {
          const r = await fetch('/api/sludge/generate', { method: 'POST', body: fd });
          const d = await r.json();
          if (!d.ok) throw new Error(d.error || 'Failed to start sludge job');
          let lastLen = 0;
          const timer = setInterval(async () => {
            const sr = await fetch(`/api/sludge/status/${d.job_id}`);
            const sd = await sr.json();
            if (!sd.ok) return;
            $('sludgeProgressBar').style.width = (sd.progress || 0) + '%';
            $('sludgeProgressStage').textContent = `${sd.stage || 'Working'} (${sd.progress || 0}%)`;
            if (Array.isArray(sd.logs) && sd.logs.length > lastLen) {
              sd.logs.slice(lastLen).forEach(appendLog);
              lastLen = sd.logs.length;
            }
            if (sd.status === 'done' || sd.status === 'error') {
              clearInterval(timer);
              btn.disabled = false;
              btn.textContent = 'Generate Sludge Clips →';
              loadSludgeProjects();
            }
          }, 900);
        } catch (e) {
          appendLog(`[Error] ${e.message}`);
          btn.disabled = false;
          btn.textContent = 'Generate Sludge Clips →';
        }
      };
      if (typeof window.clipifyRequireClipGate === 'function') window.clipifyRequireClipGate(run);
      else run();
    });

    document.querySelectorAll('[data-proj-subtab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const which = tab.dataset.projSubtab;
        document.querySelectorAll('[data-proj-subtab]').forEach((t) => t.classList.toggle('active', t === tab));
        if ($('projectsStandardWrap')) $('projectsStandardWrap').style.display = which === 'standard' ? 'block' : 'none';
        if ($('projectsSludgeWrap')) $('projectsSludgeWrap').style.display = which === 'sludge' ? 'block' : 'none';
        if (which === 'sludge') loadSludgeProjects();
      });
    });

    function initSludgeTypewriter() {
      const el = $('sludgeTypewriterFocus');
      if (!el) return;
      const phrases = [
        'viral 9:16 sludge cut.',
        '1-hour gameplay split.',
        'styled captions & banners.',
        'ready-to-post Shorts.'
      ];
      let pi = 0;
      let ci = phrases[0].length;
      let deleting = true;
      setInterval(() => {
        if (document.hidden) return;
        const sec = document.getElementById('sludge');
        if (!sec || !sec.classList.contains('visible')) return;
        const word = phrases[pi];
        if (deleting) {
          ci = Math.max(0, ci - 1);
          el.textContent = word.slice(0, ci);
          if (ci === 0) { deleting = false; pi = (pi + 1) % phrases.length; }
        } else {
          ci = Math.min(word.length, ci + 1);
          el.textContent = word.slice(0, ci);
          if (ci === word.length) { deleting = true; }
        }
      }, 120);
    }

    $('sludgeRefreshGeneratedBtn')?.addEventListener('click', loadSludgeProjects);

    let sludgeHydrated = false;
    window.initSludgeLazy = () => {
      if (sludgeHydrated) return;
      sludgeHydrated = true;
      loadSludgeState();
      loadImportedVideos();
      loadSludgeProjects();
    };

    initDragInteractions();
    initSludgeTypewriter();
    renderPreviewLayout();
    const initH = (window.location.hash || '').slice(1).toLowerCase();
    if (initH === 'sludge') {
      window.initSludgeLazy();
    }
  });
})();
