/**
 * Clipify AI — CapCut-Style Pro Video Editor & Interactive Visual Cropper
 * Supports: Split, Trim, Delete Left, Delete Right, Visual Screen Crop,
 * Rotate/Flip, Speed, Audio Volume/Fade, Filters, Text Overlay & Captions.
 */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const state = {
    jobId: null,
    sourceFilename: '',
    videoUrl: '',
    duration: 0,
    playhead: 0,
    segments: [], // [{ start, end }]
    selectedSegIdx: 0,
    zoom: 1,
    crop: { enabled: false, aspect: 'free', x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
    canvasAspect: 'original',
    videoZoom: 100,
    panX: 0,
    panY: 0,
    rotate: 0,
    flipH: false,
    flipV: false,
    speed: 1.0,
    volume: 100,
    muted: false,
    fadeIn: false,
    fadeOut: false,
    filterPreset: 'original',
    effect: 'none',
    blurBg: false,
    reverse: false,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    bgMusicId: '',
    bgMusicFilename: '',
    bgMusicUrl: '',
    musicVolume: 40,
    textOverlay: { enabled: false, text: 'EPIC MOMENT', x: 50, y: 18, size: 42, color: '#ffffff' },
    captionsEnabled: false,
    undoStack: [],
    redoStack: [],
  };

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = (s % 60).toFixed(2).padStart(5, '0');
    return `${String(mins).padStart(2, '0')}:${rem}`;
  }

  function snapshot() {
    state.undoStack.push(JSON.stringify({
      segments: state.segments,
      crop: state.crop,
      rotate: state.rotate,
      flipH: state.flipH,
      flipV: state.flipV,
      speed: state.speed,
      volume: state.volume,
      muted: state.muted,
      fadeIn: state.fadeIn,
      fadeOut: state.fadeOut,
      filterPreset: state.filterPreset,
      brightness: state.brightness,
      contrast: state.contrast,
      saturation: state.saturation,
    }));
    if (state.undoStack.length > 40) state.undoStack.shift();
    state.redoStack = [];
    updateUndoRedoBtns();
  }

  function restoreSnap(jsonStr) {
    const snap = JSON.parse(jsonStr);
    Object.assign(state, snap);
    renderTimeline();
    applyLivePreviewStyles();
    renderCropBox();
    updateUndoRedoBtns();
  }

  function updateUndoRedoBtns() {
    const u = $('#proUndoBtn'), r = $('#proRedoBtn');
    if (u) u.disabled = state.undoStack.length === 0;
    if (r) r.disabled = state.redoStack.length === 0;
  }

  function setStatus(msg, pct) {
    const bar = $('#proExportStatusBox');
    const txt = $('#proExportStatusText');
    const fill = $('#proExportProgressFill');
    if (bar) bar.style.display = msg ? 'block' : 'none';
    if (txt) txt.textContent = msg || '';
    if (fill && typeof pct === 'number') fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  function loadVideoIntoEditor(url, jobId, filename) {
    const video = $('#proEditorVideo');
    const empty = $('#proEmptyStage');
    if (!video) return;
    state.jobId = jobId;
    state.sourceFilename = filename || '';
    state.videoUrl = url;
    video.src = url;
    video.style.display = 'block';
    if (empty) empty.style.display = 'none';

    const expBtn = $('#proExportBtn');
    const expCreateBtn = $('#proExportToCreateBtn');
    const expSludgeBtn = $('#proExportToSludgeBtn');
    if (expBtn) expBtn.disabled = false;
    if (expCreateBtn) expCreateBtn.disabled = false;
    if (expSludgeBtn) expSludgeBtn.disabled = false;

    video.onloadedmetadata = () => {
      state.duration = Math.max(0.5, video.duration || 10);
      state.playhead = 0;
      state.segments = [{ start: 0, end: state.duration }];
      state.selectedSegIdx = 0;
      state.undoStack = [];
      state.redoStack = [];
      updateUndoRedoBtns();
      renderTimeline();
      renderCropBox();
      applyLivePreviewStyles();
      updateTimecode();
    };
  }

  function updateTimecode() {
    const tc = $('#proTimecode');
    if (tc) tc.textContent = `${fmtTime(state.playhead)} / ${fmtTime(state.duration)}`;
  }

  function applyLivePreviewStyles() {
    const video = $('#proEditorVideo');
    if (!video) return;
    let br = state.brightness;
    let ct = state.contrast;
    let sat = state.saturation;
    let extra = '';
    if (state.filterPreset === 'bw_noir') { sat = 0; ct = Math.max(ct, 118); }
    else if (state.filterPreset === 'high_contrast') { ct = Math.max(ct, 132); }
    else if (state.filterPreset === 'vivid') { sat = Math.max(sat, 145); ct = Math.max(ct, 108); }
    else if (state.filterPreset === 'warm') { extra = ' sepia(0.18)'; }
    else if (state.filterPreset === 'cool') { extra = ' hue-rotate(12deg)'; }

    if (state.effect === 'vhs') extra += ' sepia(0.28) contrast(1.12)';
    else if (state.effect === 'glow') extra += ' brightness(1.08) saturate(1.18)';
    else if (state.effect === 'glitch') extra += ' saturate(1.35) contrast(1.22)';
    else if (state.effect === 'sharpen') ct = Math.max(ct, 110);

    video.style.filter = `brightness(${br}%) contrast(${ct}%) saturate(${sat}%)${extra}`;
    const sx = (state.flipH ? -1 : 1) * (state.videoZoom / 100);
    const sy = (state.flipV ? -1 : 1) * (state.videoZoom / 100);
    video.style.transform = `translate(${state.panX}%, ${state.panY}%) rotate(${state.rotate}deg) scale(${sx}, ${sy})`;

    const box = $('#proVideoBox');
    if (box) {
      if (state.canvasAspect && state.canvasAspect !== 'original') {
        box.classList.add('canvas-framed');
        box.style.aspectRatio = state.canvasAspect.replace(':', ' / ');
        box.style.background = state.blurBg ? 'radial-gradient(circle, rgba(35,35,55,0.95), #07070b)' : '#000';
      } else {
        box.classList.remove('canvas-framed');
        box.style.aspectRatio = '';
        box.style.background = '';
      }
      box.style.boxShadow = state.effect === 'vignette' ? 'inset 0 0 90px rgba(0,0,0,0.88)' : '';
    }
    video.playbackRate = state.speed;
    video.muted = state.muted;
    video.volume = Math.min(1, Math.max(0, state.volume / 100));

    const txtPill = $('#proTextPreviewPill');
    const txtLbl = $('#proTextPreviewLabel');
    if (txtPill) {
      if (state.textOverlay.enabled && state.textOverlay.text.trim()) {
        txtPill.style.display = 'inline-flex';
        txtPill.style.alignItems = 'center';
        if (txtLbl) txtLbl.textContent = state.textOverlay.text;
        else txtPill.textContent = state.textOverlay.text;
        txtPill.style.color = state.textOverlay.color;
        txtPill.style.fontSize = `${Math.max(12, Math.round(state.textOverlay.size * 0.42))}px`;
        txtPill.style.left = `${state.textOverlay.x}%`;
        txtPill.style.top = `${state.textOverlay.y}%`;
      } else {
        txtPill.style.display = 'none';
      }
    }
  }

  function renderCropBox() {
    const overlay = $('#proCropOverlay');
    const box = $('#proCropBox');
    const badge = $('#proCropBadge');
    const toggleBtn = $('#proToggleCropBtn');
    const video = $('#proEditorVideo');
    if (!overlay || !box) return;

    if (toggleBtn) toggleBtn.classList.toggle('active', state.crop.enabled);
    if (!state.crop.enabled || !state.duration) {
      overlay.style.display = 'none';
      overlay.classList.remove('active');
      return;
    }
    overlay.style.display = 'block';
    overlay.classList.add('active');
    box.style.left = `${state.crop.x * 100}%`;
    box.style.top = `${state.crop.y * 100}%`;
    box.style.width = `${state.crop.w * 100}%`;
    box.style.height = `${state.crop.h * 100}%`;

    if (badge && video && video.videoWidth) {
      const pxW = Math.round(video.videoWidth * state.crop.w);
      const pxH = Math.round(video.videoHeight * state.crop.h);
      badge.textContent = `Crop: ${pxW}×${pxH} (${Math.round(state.crop.w * 100)}% × ${Math.round(state.crop.h * 100)}%)`;
    }
  }

  function applyCropAspect(aspect) {
    state.crop.aspect = aspect;
    if (!state.crop.enabled) state.crop.enabled = true;
    const video = $('#proEditorVideo');
    const vw = (video && video.videoWidth) || 1920;
    const vh = (video && video.videoHeight) || 1080;
    const vidRatio = vw / vh;
    let targetRatio = null;
    if (aspect === '9:16') targetRatio = 9 / 16;
    else if (aspect === '16:9') targetRatio = 16 / 9;
    else if (aspect === '1:1') targetRatio = 1;
    else if (aspect === '4:5') targetRatio = 4 / 5;

    if (targetRatio) {
      let w = 0.7;
      let h = (w * vidRatio) / targetRatio;
      if (h > 0.9) {
        h = 0.9;
        w = (h * targetRatio) / vidRatio;
      }
      state.crop.w = Math.min(0.98, Math.max(0.1, w));
      state.crop.h = Math.min(0.98, Math.max(0.1, h));
      state.crop.x = Math.max(0, (1 - state.crop.w) / 2);
      state.crop.y = Math.max(0, (1 - state.crop.h) / 2);
    }
    renderCropBox();
  }

  function renderTimeline() {
    const inner = $('#proTimelineInner');
    const ruler = $('#proRuler');
    const track = $('#proVideoTrack');
    const overlayTrack = $('#proOverlayTrack');
    const playheadEl = $('#proPlayhead');
    if (!inner || !ruler || !track) return;

    const dur = Math.max(0.5, state.duration || 10);
    inner.style.width = `${Math.max(100, Math.round(state.zoom * 100))}%`;

    // Ruler ticks
    ruler.innerHTML = '';
    const tickCount = Math.min(24, Math.max(5, Math.round(6 * state.zoom)));
    for (let i = 0; i <= tickCount; i++) {
      const t = (i / tickCount) * dur;
      const tick = document.createElement('div');
      tick.className = 'pro-ruler-tick';
      tick.style.left = `${(i / tickCount) * 100}%`;
      tick.textContent = fmtTime(t).slice(0, 5);
      ruler.appendChild(tick);
    }

    // Segments
    track.innerHTML = '';
    state.segments.forEach((seg, idx) => {
      const el = document.createElement('div');
      el.className = `pro-clip-seg ${idx === state.selectedSegIdx ? 'selected' : ''}`;
      const leftPct = (seg.start / dur) * 100;
      const widthPct = ((seg.end - seg.start) / dur) * 100;
      el.style.left = `${leftPct}%`;
      el.style.width = `${Math.max(1, widthPct)}%`;

      const lbl = document.createElement('span');
      lbl.className = 'pro-seg-label';
      lbl.textContent = `Clip ${idx + 1} (${(seg.end - seg.start).toFixed(1)}s)`;
      el.appendChild(lbl);

      const hL = document.createElement('div');
      hL.className = 'pro-seg-handle left';
      const hR = document.createElement('div');
      hR.className = 'pro-seg-handle right';
      el.appendChild(hL);
      el.appendChild(hR);

      el.addEventListener('click', (e) => {
        if (e.target.classList.contains('pro-seg-handle')) return;
        state.selectedSegIdx = idx;
        renderTimeline();
      });

      const attachTrimDrag = (handle, side) => {
        handle.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          snapshot();
          const rect = track.getBoundingClientRect();
          const onMove = (ev) => {
            const pct = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
            const t = pct * dur;
            if (side === 'left') {
              const minS = idx > 0 ? state.segments[idx - 1].end : 0;
              seg.start = Math.max(minS, Math.min(seg.end - 0.25, t));
              seekTo(seg.start);
            } else {
              const maxE = idx < state.segments.length - 1 ? state.segments[idx + 1].start : dur;
              seg.end = Math.min(maxE, Math.max(seg.start + 0.25, t));
              seekTo(seg.end);
            }
            renderTimeline();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      };
      attachTrimDrag(hL, 'left');
      attachTrimDrag(hR, 'right');

      track.appendChild(el);
    });

    if (overlayTrack) {
      overlayTrack.innerHTML = state.textOverlay.enabled
        ? `<div style="height:100%;width:100%;background:rgba(255,255,255,0.12);border-radius:5px;display:flex;align-items:center;padding:0 10px;font-size:0.68rem;color:#fff;">T  ${state.textOverlay.text || 'Text Overlay'}${state.captionsEnabled ? '  +  Auto Multi-Color Captions' : ''}</div>`
        : (state.captionsEnabled
          ? `<div style="height:100%;width:100%;background:rgba(255,255,255,0.1);border-radius:5px;display:flex;align-items:center;padding:0 10px;font-size:0.68rem;color:#fff;">CC  Auto Multi-Color Kinetic Captions</div>`
          : `<div style="height:100%;display:flex;align-items:center;padding:0 10px;font-size:0.66rem;color:rgba(255,255,255,0.35);">Overlay / Captions Track</div>`);
    }

    if (playheadEl) {
      playheadEl.style.left = `${(state.playhead / dur) * 100}%`;
    }
  }

  function seekTo(t) {
    const video = $('#proEditorVideo');
    const dur = Math.max(0.5, state.duration || 10);
    state.playhead = Math.max(0, Math.min(dur, t));
    if (video && video.src) {
      video.currentTime = state.playhead;
    }
    const playheadEl = $('#proPlayhead');
    if (playheadEl) playheadEl.style.left = `${(state.playhead / dur) * 100}%`;
    updateTimecode();
  }

  function splitAtPlayhead() {
    const t = state.playhead;
    const idx = state.segments.findIndex((s) => t > s.start + 0.15 && t < s.end - 0.15);
    if (idx === -1) {
      alert('Move the playhead inside a clip segment to split it.');
      return;
    }
    snapshot();
    const target = state.segments[idx];
    const left = { start: target.start, end: t };
    const right = { start: t, end: target.end };
    state.segments.splice(idx, 1, left, right);
    state.selectedSegIdx = idx + 1;
    renderTimeline();
  }

  function deleteLeft() {
    const t = state.playhead;
    if (t <= 0.05) return;
    snapshot();
    const next = [];
    for (const seg of state.segments) {
      if (seg.end <= t + 0.05) continue;
      if (seg.start < t) next.push({ start: t, end: seg.end });
      else next.push({ ...seg });
    }
    if (!next.length) {
      alert('Cannot delete the entire video.');
      state.undoStack.pop();
      updateUndoRedoBtns();
      return;
    }
    state.segments = next;
    state.selectedSegIdx = 0;
    renderTimeline();
  }

  function deleteRight() {
    const t = state.playhead;
    if (t >= state.duration - 0.05) return;
    snapshot();
    const next = [];
    for (const seg of state.segments) {
      if (seg.start >= t - 0.05) continue;
      if (seg.end > t) next.push({ start: seg.start, end: t });
      else next.push({ ...seg });
    }
    if (!next.length) {
      alert('Cannot delete the entire video.');
      state.undoStack.pop();
      updateUndoRedoBtns();
      return;
    }
    state.segments = next;
    state.selectedSegIdx = Math.max(0, next.length - 1);
    renderTimeline();
  }

  function deleteSelectedSegment() {
    if (state.segments.length <= 1) {
      alert('Use Split, Delete Left, or Delete Right when only 1 clip segment exists.');
      return;
    }
    snapshot();
    state.segments.splice(state.selectedSegIdx, 1);
    state.selectedSegIdx = Math.max(0, Math.min(state.selectedSegIdx, state.segments.length - 1));
    renderTimeline();
  }

  function wireCropDragging() {
    const overlay = $('#proCropOverlay');
    const box = $('#proCropBox');
    if (!overlay || !box) return;

    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      snapshot();
      const handle = e.target.dataset.handle || 'move';
      const rect = overlay.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const orig = { ...state.crop };

      const onMove = (ev) => {
        const dx = (ev.clientX - startX) / Math.max(1, rect.width);
        const dy = (ev.clientY - startY) / Math.max(1, rect.height);
        let { x, y, w, h } = orig;

        if (handle === 'move') {
          x = Math.max(0, Math.min(1 - w, orig.x + dx));
          y = Math.max(0, Math.min(1 - h, orig.y + dy));
        } else {
          if (handle.includes('e')) w = Math.max(0.08, Math.min(1 - x, orig.w + dx));
          if (handle.includes('s')) h = Math.max(0.08, Math.min(1 - y, orig.h + dy));
          if (handle.includes('w')) {
            const nx = Math.max(0, Math.min(orig.x + orig.w - 0.08, orig.x + dx));
            w = orig.w + (orig.x - nx);
            x = nx;
          }
          if (handle.includes('n')) {
            const ny = Math.max(0, Math.min(orig.y + orig.h - 0.08, orig.y + dy));
            h = orig.h + (orig.y - ny);
            y = ny;
          }
        }
        state.crop.x = x;
        state.crop.y = y;
        state.crop.w = w;
        state.crop.h = h;
        renderCropBox();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  async function loadProjectsDropdown() {
    const sel = $('#proProjectSelect');
    if (!sel) return;
    try {
      const res = await fetch('/api/projects');
      const data = await res.json();
      const projects = data.projects || [];
      sel.innerHTML = '<option value="">Load from Projects...</option>';
      projects.slice(0, 25).forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        const firstOut = (p.outputs && p.outputs[0]) || '';
        opt.dataset.filename = firstOut || p.filename || '';
        opt.dataset.isOutput = firstOut ? '1' : '0';
        opt.textContent = `${(p.title || p.filename || p.id).slice(0, 34)} (${p.outputs?.length || 0} clips)`;
        sel.appendChild(opt);
      });
    } catch (_) {}
  }

  async function runExport(sendToCreate = false, sendToSludge = false, skipGate = false) {
    if (!state.jobId) return;
    const bypassGate = skipGate === true;
    if (!bypassGate && typeof window.clipifyRequireClipGate === 'function') {
      window.clipifyRequireClipGate(() => runExport(sendToCreate, sendToSludge, true));
      return;
    }
    if (!bypassGate && window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
      window.ClipifyAuth.requireAuth(() => runExport(sendToCreate, sendToSludge, false), 'Create or sign in to an account to export edited videos.');
      return;
    }
    const btn = $('#proExportBtn');
    const createBtn = $('#proExportToCreateBtn');
    const sludgeBtn = $('#proExportToSludgeBtn');
    const dlLink = $('#proDownloadExportBtn');
    if (btn) btn.disabled = true;
    if (createBtn) createBtn.disabled = true;
    if (sludgeBtn) sludgeBtn.disabled = true;
    if (dlLink) dlLink.style.display = 'none';
    setStatus(
      sendToCreate ? 'Rendering & exporting to Create Studio...' :
      sendToSludge ? 'Rendering & exporting to Sludge Clips...' :
      'Starting Pro Editor render...',
      6
    );

    try {
      const payload = {
        job_id: state.jobId,
        source_filename: state.sourceFilename,
        source_path: state.videoUrl || '',
        segments: state.segments,
        crop: state.crop,
        canvas_aspect: state.canvasAspect,
        video_zoom: state.videoZoom / 100,
        pan_x: state.panX / 100,
        pan_y: state.panY / 100,
        rotate: state.rotate,
        flip_h: state.flipH,
        flip_v: state.flipV,
        speed: state.speed,
        volume: state.volume,
        muted: state.muted,
        fade_in: state.fadeIn,
        fade_out: state.fadeOut,
        filter_preset: state.filterPreset,
        effect: state.effect,
        blur_bg: state.blurBg,
        reverse: state.reverse,
        brightness: state.brightness,
        contrast: state.contrast,
        saturation: state.saturation,
        bg_music_id: state.bgMusicId,
        bg_music_filename: state.bgMusicFilename,
        music_volume: state.musicVolume,
        text_overlay: state.textOverlay,
        captions_enabled: state.captionsEnabled,
        export_to_create: Boolean(sendToCreate),
      };
      const res = await fetch('/api/beta/editor/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to start export');

      const editId = data.edit_job_id;
      const poll = setInterval(async () => {
        try {
          const sr = await fetch(`/api/beta/editor/status/${editId}`, { cache: 'no-store' });
          const sd = await sr.json();
          if (!sd.ok) return;
          setStatus(sd.stage || 'Rendering...', sd.progress || 20);
          if (sd.status === 'done') {
            clearInterval(poll);
            if (btn) btn.disabled = false;
            if (createBtn) createBtn.disabled = false;
            if (sludgeBtn) sludgeBtn.disabled = false;
            setStatus(
              sendToCreate ? `Sent to Create Studio: ${sd.filename}` :
              sendToSludge ? `Sent to Sludge Clips: ${sd.filename}` :
              `Exported: ${sd.filename}`,
              100
            );
            if (dlLink && sd.output_url) {
              dlLink.href = `${sd.output_url}?download=1`;
              dlLink.download = sd.filename || 'edited_video.mp4';
              dlLink.style.display = 'inline-flex';
            }
            if (sendToCreate && sd.create_job_id && typeof window.loadProExportIntoCreate === 'function') {
              window.loadProExportIntoCreate(sd.create_job_id, sd.create_media_url, sd.filename);
            }
            if (sendToSludge && sd.output_url && typeof window.loadProExportIntoSludge === 'function') {
              window.loadProExportIntoSludge(sd.output_url, sd.filename);
            }
          } else if (sd.status === 'error') {
            clearInterval(poll);
            if (btn) btn.disabled = false;
            if (createBtn) createBtn.disabled = false;
            if (sludgeBtn) sludgeBtn.disabled = false;
            setStatus(`Export failed: ${sd.error || sd.stage}`, 0);
          }
        } catch (_) {}
      }, 900);
    } catch (err) {
      if (btn) btn.disabled = false;
      if (createBtn) createBtn.disabled = false;
      if (sludgeBtn) sludgeBtn.disabled = false;
      setStatus(`Error: ${err.message}`, 0);
    }
  }

  function init() {
    if (!$('#proEditorShell')) return;
    loadProjectsDropdown();
    wireCropDragging();

    const video = $('#proEditorVideo');
    if (video) {
      video.addEventListener('timeupdate', () => {
        state.playhead = video.currentTime;
        const dur = Math.max(0.5, state.duration || 10);
        const playheadEl = $('#proPlayhead');
        if (playheadEl) playheadEl.style.left = `${(state.playhead / dur) * 100}%`;
        updateTimecode();
      });
      video.addEventListener('play', () => {
        const b = $('#proPlayPauseBtn');
        if (b) b.textContent = '⏸ Pause';
        if (proMusicAudio && state.bgMusicUrl) {
          proMusicAudio.volume = Math.min(1, Math.max(0, state.musicVolume / 100));
          proMusicAudio.play().catch(() => {});
        }
      });
      video.addEventListener('pause', () => {
        const b = $('#proPlayPauseBtn');
        if (b) b.textContent = '▶ Play';
        if (proMusicAudio) proMusicAudio.pause();
      });
    }

    // Upload file
    const fileInput = $('#proFileInput');
    $('#proUploadBtn')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      setStatus(`Uploading ${f.name}...`, 15);
      try {
        let data;
        if (typeof window.uploadVideoResilient === 'function') {
          data = await window.uploadVideoResilient(f, (loaded, total) => {
            setStatus(`Uploading ${f.name}...`, Math.round((loaded / Math.max(1, total)) * 90));
          });
        } else {
          const fd = new FormData();
          fd.append('video', f);
          const res = await fetch('/api/upload', { method: 'POST', body: fd });
          data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Upload failed');
        }
        if (!data || !data.job_id) throw new Error((data && data.error) || 'Upload failed');
        setStatus('', 0);
        loadVideoIntoEditor(`/project-media/${encodeURIComponent(data.job_id)}/input/${encodeURIComponent(data.filename || f.name)}`, data.job_id, data.filename || f.name);
      } catch (err) {
        setStatus(`Upload failed: ${err.message}`, 0);
      }
    });

    // Load from existing project
    $('#proProjectSelect')?.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions?.[0];
      if (!opt || !opt.value) return;
      const jobId = opt.value;
      const fname = opt.dataset.filename;
      if (!fname) return;
      const url = opt.dataset.isOutput === '1'
        ? `/media/${encodeURIComponent(jobId)}/${encodeURIComponent(fname)}`
        : `/project-media/${encodeURIComponent(jobId)}/input/${encodeURIComponent(fname)}`;
      loadVideoIntoEditor(url, jobId, fname);
    });

    // Fetch YouTube link
    $('#proYtFetchBtn')?.addEventListener('click', async () => {
      const url = ($('#proYtUrlInput')?.value || '').trim();
      if (!url) return;
      setStatus('Importing YouTube video...', 12);
      try {
        const res = await fetch('/api/import-youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, platform: 'youtube', quality: parseInt($('#proYtQualitySelect')?.value || '1080', 10) || 1080 }),
        });
        const data = await res.json();
        if (!res.ok || (!data.ok && !data.job_id)) throw new Error(data.error || 'Import failed');
        const jobId = data.job_id;
        const poll = setInterval(async () => {
          try {
            const sr = await fetch(`/api/status/${jobId}`, { cache: 'no-store' });
            if (!sr.ok) return;
            const sd = await sr.json();
            setStatus(sd.stage || 'Downloading...', sd.progress || 25);
            if (sd.status === 'uploaded' || sd.status === 'ready' || sd.status === 'done') {
              clearInterval(poll);
              setStatus('', 0);
              const fname = sd.filename || 'video.mp4';
              loadVideoIntoEditor(`/project-media/${encodeURIComponent(jobId)}/input/${encodeURIComponent(fname)}`, jobId, fname);
            } else if (sd.status === 'error') {
              clearInterval(poll);
              setStatus(`Import failed: ${sd.detail || sd.error || sd.stage}`, 0);
            }
          } catch (_) {}
        }, 1000);
      } catch (err) {
        setStatus(`Import failed: ${err.message}`, 0);
      }
    });

    // Transport
    $('#proPlayPauseBtn')?.addEventListener('click', () => {
      if (!video || !video.src) return;
      if (video.paused) video.play();
      else video.pause();
    });
    $('#proStepBackBtn')?.addEventListener('click', () => seekTo(state.playhead - 1.0));
    $('#proStepFwdBtn')?.addEventListener('click', () => seekTo(state.playhead + 1.0));
    $('#proFrameBackBtn')?.addEventListener('click', () => seekTo(state.playhead - 0.04));
    $('#proFrameFwdBtn')?.addEventListener('click', () => seekTo(state.playhead + 0.04));

    // Ruler click/drag seek
    const ruler = $('#proRuler');
    if (ruler) {
      ruler.addEventListener('pointerdown', (e) => {
        const rect = ruler.getBoundingClientRect();
        const jump = (ev) => {
          const pct = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
          seekTo(pct * Math.max(0.5, state.duration));
        };
        jump(e);
        const onMove = (ev) => jump(ev);
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
    window.loadVideoIntoProEditor = loadVideoIntoEditor;

    // Timeline edit buttons
    $('#proSplitBtn')?.addEventListener('click', splitAtPlayhead);
    $('#proDeleteLeftBtn')?.addEventListener('click', deleteLeft);
    $('#proDeleteRightBtn')?.addEventListener('click', deleteRight);
    $('#proDeleteSegBtn')?.addEventListener('click', deleteSelectedSegment);
    $('#proToggleCropBtn')?.addEventListener('click', () => {
      snapshot();
      state.crop.enabled = !state.crop.enabled;
      renderCropBox();
    });
    $('#proUndoBtn')?.addEventListener('click', () => {
      if (!state.undoStack.length) return;
      state.redoStack.push(JSON.stringify({
        segments: state.segments, crop: state.crop, rotate: state.rotate,
        flipH: state.flipH, flipV: state.flipV, speed: state.speed,
        volume: state.volume, muted: state.muted, fadeIn: state.fadeIn,
        fadeOut: state.fadeOut, filterPreset: state.filterPreset,
        brightness: state.brightness, contrast: state.contrast, saturation: state.saturation,
      }));
      restoreSnap(state.undoStack.pop());
    });
    $('#proRedoBtn')?.addEventListener('click', () => {
      if (!state.redoStack.length) return;
      state.undoStack.push(JSON.stringify({
        segments: state.segments, crop: state.crop, rotate: state.rotate,
        flipH: state.flipH, flipV: state.flipV, speed: state.speed,
        volume: state.volume, muted: state.muted, fadeIn: state.fadeIn,
        fadeOut: state.fadeOut, filterPreset: state.filterPreset,
        brightness: state.brightness, contrast: state.contrast, saturation: state.saturation,
      }));
      restoreSnap(state.redoStack.pop());
    });
    $('#proResetAllBtn')?.addEventListener('click', () => {
      if (!state.duration) return;
      snapshot();
      state.segments = [{ start: 0, end: state.duration }];
      state.crop = { enabled: false, aspect: 'free', x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
      state.rotate = 0; state.flipH = false; state.flipV = false;
      state.speed = 1.0; state.volume = 100; state.muted = false;
      state.filterPreset = 'original'; state.brightness = 100; state.contrast = 100; state.saturation = 100;
      renderTimeline(); renderCropBox(); applyLivePreviewStyles();
    });
    $('#proZoomRange')?.addEventListener('input', (e) => {
      state.zoom = Math.max(1, Math.min(5, parseFloat(e.target.value) || 1));
      renderTimeline();
    });

    // Inspector Tabs
    $$('.pro-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.pro-tab-btn').forEach((b) => b.classList.remove('active'));
        $$('.pro-tab-pane').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        const target = $(`#proTab-${btn.dataset.tab}`);
        if (target) target.classList.add('active');
      });
    });

    // Crop aspect pills
    $$('.pro-aspect-pill').forEach((p) => {
      p.addEventListener('click', () => {
        snapshot();
        $$('.pro-aspect-pill').forEach((x) => x.classList.remove('active'));
        p.classList.add('active');
        if (p.dataset.aspect === 'reset') {
          state.crop = { enabled: false, aspect: 'free', x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
          renderCropBox();
        } else {
          applyCropAspect(p.dataset.aspect);
        }
      });
    });

    // Output Frame Size (Canvas Ratio) & Video Zoom/Pan
    $$('.pro-canvas-pill').forEach((p) => {
      p.addEventListener('click', () => {
        snapshot();
        $$('.pro-canvas-pill').forEach((x) => x.classList.remove('active'));
        p.classList.add('active');
        state.canvasAspect = p.dataset.canvas || 'original';
        applyLivePreviewStyles();
      });
    });

    const syncZoomUI = (val) => {
      state.videoZoom = Math.max(50, Math.min(300, Math.round(val)));
      if ($('#proVideoZoomRange')) $('#proVideoZoomRange').value = state.videoZoom;
      if ($('#proVideoZoomOut')) $('#proVideoZoomOut').textContent = `${state.videoZoom}%`;
      applyLivePreviewStyles();
    };
    $('#proVideoZoomRange')?.addEventListener('input', (e) => syncZoomUI(e.target.value));
    $('#proZoomOutBtn')?.addEventListener('click', () => { snapshot(); syncZoomUI(state.videoZoom - 10); });
    $('#proZoomInBtn')?.addEventListener('click', () => { snapshot(); syncZoomUI(state.videoZoom + 10); });
    $('#proZoomResetBtn')?.addEventListener('click', () => {
      snapshot();
      state.panX = 0; state.panY = 0;
      if ($('#proPanXRange')) $('#proPanXRange').value = 0;
      if ($('#proPanYRange')) $('#proPanYRange').value = 0;
      if ($('#proPanXOut')) $('#proPanXOut').textContent = '0%';
      if ($('#proPanYOut')) $('#proPanYOut').textContent = '0%';
      syncZoomUI(100);
    });
    $('#proPanXRange')?.addEventListener('input', (e) => {
      state.panX = parseInt(e.target.value, 10) || 0;
      if ($('#proPanXOut')) $('#proPanXOut').textContent = `${state.panX}%`;
      applyLivePreviewStyles();
    });
    $('#proPanYRange')?.addEventListener('input', (e) => {
      state.panY = parseInt(e.target.value, 10) || 0;
      if ($('#proPanYOut')) $('#proPanYOut').textContent = `${state.panY}%`;
      applyLivePreviewStyles();
    });

    // Rotate & Flip
    $('#proRotLeftBtn')?.addEventListener('click', () => { snapshot(); state.rotate = (state.rotate + 270) % 360; applyLivePreviewStyles(); });
    $('#proRotRightBtn')?.addEventListener('click', () => { snapshot(); state.rotate = (state.rotate + 90) % 360; applyLivePreviewStyles(); });
    $('#proFlipHBtn')?.addEventListener('click', () => { snapshot(); state.flipH = !state.flipH; applyLivePreviewStyles(); });
    $('#proFlipVBtn')?.addEventListener('click', () => { snapshot(); state.flipV = !state.flipV; applyLivePreviewStyles(); });

    // Speed & Audio
    $$('.pro-speed-pill').forEach((p) => {
      p.addEventListener('click', () => {
        snapshot();
        $$('.pro-speed-pill').forEach((x) => x.classList.remove('active'));
        p.classList.add('active');
        state.speed = parseFloat(p.dataset.speed) || 1.0;
        applyLivePreviewStyles();
      });
    });
    $('#proVolumeRange')?.addEventListener('input', (e) => {
      state.volume = parseInt(e.target.value, 10) || 0;
      const out = $('#proVolumeOut');
      if (out) out.textContent = `${state.volume}%`;
      applyLivePreviewStyles();
    });
    $('#proMuteToggle')?.addEventListener('change', (e) => { state.muted = e.target.checked; applyLivePreviewStyles(); });
    $('#proFadeInToggle')?.addEventListener('change', (e) => { state.fadeIn = e.target.checked; });
    $('#proFadeOutToggle')?.addEventListener('change', (e) => { state.fadeOut = e.target.checked; });

    // Filters & Adjustments
    $$('.pro-filter-pill').forEach((p) => {
      p.addEventListener('click', () => {
        snapshot();
        $$('.pro-filter-pill').forEach((x) => x.classList.remove('active'));
        p.classList.add('active');
        state.filterPreset = p.dataset.filter || 'original';
        applyLivePreviewStyles();
      });
    });
    $('#proBrightnessRange')?.addEventListener('input', (e) => {
      state.brightness = parseInt(e.target.value, 10) || 100;
      if ($('#proBrightnessOut')) $('#proBrightnessOut').textContent = `${state.brightness}%`;
      applyLivePreviewStyles();
    });
    $('#proContrastRange')?.addEventListener('input', (e) => {
      state.contrast = parseInt(e.target.value, 10) || 100;
      if ($('#proContrastOut')) $('#proContrastOut').textContent = `${state.contrast}%`;
      applyLivePreviewStyles();
    });
    $('#proSaturationRange')?.addEventListener('input', (e) => {
      state.saturation = parseInt(e.target.value, 10) || 100;
      if ($('#proSaturationOut')) $('#proSaturationOut').textContent = `${state.saturation}%`;
      applyLivePreviewStyles();
    });

    // Text & Captions + Inline Edit/Delete
    $('#proTextEnabled')?.addEventListener('change', (e) => { state.textOverlay.enabled = e.target.checked; applyLivePreviewStyles(); renderTimeline(); });
    $('#proTextInput')?.addEventListener('input', (e) => { state.textOverlay.text = e.target.value; applyLivePreviewStyles(); renderTimeline(); });
    $('#proTextColor')?.addEventListener('input', (e) => { state.textOverlay.color = e.target.value; applyLivePreviewStyles(); });
    $('#proTextSize')?.addEventListener('input', (e) => { state.textOverlay.size = parseInt(e.target.value, 10) || 42; applyLivePreviewStyles(); });
    $('#proCaptionsEnabled')?.addEventListener('change', (e) => { state.captionsEnabled = e.target.checked; renderTimeline(); });

    const editProTextInline = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      const next = window.prompt('Edit overlay text:', state.textOverlay.text || '');
      if (next !== null) {
        state.textOverlay.text = next;
        const inp = $('#proTextInput');
        if (inp) inp.value = next;
        applyLivePreviewStyles();
        renderTimeline();
      }
    };
    $('#proTextInlineEditBtn')?.addEventListener('click', editProTextInline);
    $('#proTextPreviewLabel')?.addEventListener('dblclick', editProTextInline);
    $('#proTextInlineDelBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      state.textOverlay.enabled = false;
      const tog = $('#proTextEnabled');
      if (tog) tog.checked = false;
      applyLivePreviewStyles();
      renderTimeline();
    });

    // CapCut Effects, Blur BG, Reverse & Duplicate Clip
    $$('.pro-effect-pill').forEach((p) => {
      p.addEventListener('click', () => {
        snapshot();
        $$('.pro-effect-pill').forEach((x) => x.classList.remove('active'));
        p.classList.add('active');
        state.effect = p.dataset.effect || 'none';
        applyLivePreviewStyles();
      });
    });
    $('#proBlurBgToggle')?.addEventListener('change', (e) => { state.blurBg = e.target.checked; applyLivePreviewStyles(); });
    $('#proReverseToggle')?.addEventListener('change', (e) => { state.reverse = e.target.checked; });
    $('#proDupSegBtn')?.addEventListener('click', () => {
      if (!state.segments.length) return;
      snapshot();
      const seg = state.segments[state.selectedSegIdx] || state.segments[0];
      state.segments.splice(state.selectedSegIdx + 1, 0, { start: seg.start, end: seg.end });
      state.selectedSegIdx += 1;
      renderTimeline();
    });

    // Background Music (10 built-in + Import MP3 + Volume)
    let proMusicAudio = new Audio();
    proMusicAudio.loop = true;
    const syncMusicPreviewSrc = (url) => {
      if (!url) {
        proMusicAudio.pause();
        proMusicAudio.src = '';
        return;
      }
      proMusicAudio.src = url;
      proMusicAudio.volume = Math.min(1, Math.max(0, state.musicVolume / 100));
    };
    $('#proMusicSelect')?.addEventListener('change', (e) => {
      const id = e.target.value || '';
      state.bgMusicId = id;
      state.bgMusicFilename = '';
      if ($('#proMusicFileName')) $('#proMusicFileName').textContent = '';
      state.bgMusicUrl = id ? `./static/music/${id}.mp3` : '';
      syncMusicPreviewSrc(state.bgMusicUrl);
    });
    $('#proMusicPreviewBtn')?.addEventListener('click', () => {
      const btn = $('#proMusicPreviewBtn');
      if (!state.bgMusicUrl) return;
      if (!proMusicAudio.paused) {
        proMusicAudio.pause();
        if (btn) btn.textContent = '▶';
      } else {
        proMusicAudio.volume = Math.min(1, Math.max(0, state.musicVolume / 100));
        proMusicAudio.play().catch(() => {});
        if (btn) btn.textContent = '⏹';
      }
    });
    $('#proImportMusicBtn')?.addEventListener('click', () => $('#proMusicFileInput')?.click());
    $('#proMusicFileInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      if ($('#proMusicFileName')) $('#proMusicFileName').textContent = f.name;
      state.bgMusicId = '';
      if ($('#proMusicSelect')) $('#proMusicSelect').value = '';
      state.bgMusicUrl = URL.createObjectURL(f);
      syncMusicPreviewSrc(state.bgMusicUrl);
      if (state.jobId && !String(state.jobId).startsWith('mobile_')) {
        try {
          const fd = new FormData();
          fd.append('job_id', state.jobId);
          fd.append('music', f);
          const r = await fetch('/api/beta/editor/upload-music', { method: 'POST', body: fd });
          const d = await r.json();
          if (d.ok && d.filename) state.bgMusicFilename = d.filename;
        } catch (_) {}
      }
    });
    $('#proMusicVolumeRange')?.addEventListener('input', (e) => {
      state.musicVolume = parseInt(e.target.value, 10) || 0;
      if ($('#proMusicVolumeOut')) $('#proMusicVolumeOut').textContent = `${state.musicVolume}%`;
      if (proMusicAudio) proMusicAudio.volume = Math.min(1, Math.max(0, state.musicVolume / 100));
    });

    $('#proExportBtn')?.addEventListener('click', () => runExport(false, false));
    $('#proExportToCreateBtn')?.addEventListener('click', () => runExport(true, false));
    $('#proExportToSludgeBtn')?.addEventListener('click', () => runExport(false, true));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

