const state = window.state = { jobId: null, mode: 'viral', source: null, logoFile: null, logoPath: null, logoServerPath: null, es: null, model: null, modelsAvailable: false, font: 'Montserrat Extra Bold', outputs: [], currentOutputIndex: 0, drag: null, reviewFile: null, editorLogoFile: null, editorLogoPath: null, youtubePoll: null, sourcePreviewUrl: null };
const $ = s => document.querySelector(s); const $$ = s => [...document.querySelectorAll(s)];

async function safeJson(response, fallbackMsg = 'Server response error') {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (err) {
    let msg = fallbackMsg;
    try {
      const doc = new DOMParser().parseFromString(text, 'text/html');
      msg = doc.querySelector('title, h1, p')?.textContent?.trim() || fallbackMsg;
    } catch (_) { }
    throw new Error(msg);
  }
}
const editorDownloads = () => ['#reviewDownload', '#reviewDownloadMain'].map($).filter(Boolean);
const editorApplyButtons = () => ['#applyEditorBranding', '#applyEditorBrandingMain'].map($).filter(Boolean);
window.resolveClipMediaUrl = function resolveClipMediaUrl(jobId, file) {
  const f = String(file || '');
  if (f.startsWith('file://') || f.startsWith('http://') || f.startsWith('https://')) return f;
  if (f.startsWith('/storage/') || f.startsWith('/sdcard/')) return 'file://' + f;
  const rel = `/media/${jobId}/${encodeURIComponent(f)}`;
  if (window.AndroidBridge || window.location.protocol === 'file:') {
    return (window.CLIPPY_DESKTOP_HOST || 'http://127.0.0.1:5000') + rel;
  }
  return rel;
};

const reviewPlayer = window.ClipifyReviewPlayer?.attach($('#reviewVideo'), $('#reviewVideoStatus'), $('#reviewVideoSpinner'), $('#reviewVideoStatusText'));
const input = $('#videoInput'), drop = $('#dropzone'), create = $('#createBtn'), chip = $('#fileChip'), nameEl = $('#fileName'), sizeEl = $('#fileSize'), progressPanel = $('#progressPanel'), results = $('#results'), grid = $('#resultGrid'), log = $('#log'), modelSelect = $('#modelSelect'), refreshModelsBtn = $('#refreshModelsBtn'), scanModelsBtn = $('#scanModelsBtn'), fontSelect = $('#fontSelect'), minDuration = $('#minDuration'), maxDuration = $('#maxDuration'), youtubeUrl = $('#youtubeUrl'), youtubeImport = $('#youtubeImport'), youtubeStatus = $('#youtubeStatus');

$('#openDownloadedVideosBtn')?.addEventListener('click', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  try {
    const r = await fetch('/api/open-downloaded-videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ open_folder: false })
    });
    const d = await r.json();
    let modal = document.getElementById('downloadedVideosModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'downloadedVideosModal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:2147483640;background:rgba(0,0,0,0.78);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;';
      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
      document.body.appendChild(modal);
    }
    const items = Array.isArray(d.files) ? d.files : [];
    modal.innerHTML = `
      <div style="width:min(880px,95vw);max-height:84vh;background:#0b0d12;border:1px solid rgba(255,255,255,0.12);border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:14px;color:#fff;box-shadow:0 28px 80px rgba(0,0,0,0.85);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <strong style="font-size:1.08rem;letter-spacing:-0.02em;">Previously Imported Videos</strong>
            <div style="font-size:0.76rem;color:rgba(255,255,255,0.52);margin-top:2px;">Hover any video to preview · click to load into Create</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" id="openDlFolderExplorerBtn" class="ghost" style="padding:6px 12px;font-size:0.78rem;${window.AndroidBridge ? 'display:none;' : ''}">📁 Open Folder</button>
            <button type="button" id="closeDlModalBtn" class="ghost" style="padding:6px 11px;">✕</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;overflow-y:auto;max-height:64vh;padding-right:4px;">
          ${items.length ? items.map((f, idx) => `
            <div class="dl-video-card" data-idx="${idx}" style="position:relative;border-radius:12px;overflow:hidden;background:#050608;border:1px solid rgba(255,255,255,0.1);cursor:pointer;transition:transform 0.16s ease,border-color 0.16s ease;">
              <div style="position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden;">
                ${f.thumb_url ? `<img src="${f.thumb_url}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none'">` : `<video class="dl-preview-vid" muted loop playsinline preload="none" src="${f.media_url || `/api/downloads-media/${encodeURIComponent(f.display_name)}`}" style="width:100%;height:100%;object-fit:cover;display:block;"></video>`}
                <div class="dl-play-badge" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.22);pointer-events:none;transition:opacity 0.15s ease;">
                  <span style="width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,0.9);color:#09090b;display:grid;place-items:center;font-size:0.85rem;font-weight:800;padding-left:2px;">▶</span>
                </div>
                <span style="position:absolute;top:8px;right:8px;padding:2px 7px;border-radius:6px;background:rgba(0,0,0,0.72);color:#e4e4e7;font-size:0.7rem;font-weight:600;">${f.size_mb} MB${f.caption_count ? ` · ${f.caption_count} caps` : ''}</span>
              </div>
              <div style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div style="font-size:0.8rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;" title="${f.name}">${f.name}</div>
                <span style="font-size:0.74rem;font-weight:700;color:#ffffff;background:rgba(255,255,255,0.12);padding:4px 9px;border-radius:6px;flex-shrink:0;">Use →</span>
              </div>
            </div>
          `).join('') : '<div style="grid-column:1/-1;padding:28px;text-align:center;color:rgba(255,255,255,0.5);font-size:0.86rem;">No previously imported videos found yet.</div>'}
        </div>
      </div>
    `;
    modal.querySelector('#closeDlModalBtn')?.addEventListener('click', () => modal.remove());
    modal.querySelector('#openDlFolderExplorerBtn')?.addEventListener('click', async () => {
      try {
        await fetch('/api/open-downloaded-videos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ open_folder: true })
        });
      } catch (_) {}
    });
    modal.querySelectorAll('.dl-video-card').forEach(card => {
      const vid = card.querySelector('.dl-preview-vid');
      const badge = card.querySelector('.dl-play-badge');
      card.addEventListener('mouseenter', () => {
        card.style.borderColor = 'rgba(255,255,255,0.55)';
        card.style.transform = 'translateY(-2px)';
        if (badge) badge.style.opacity = '0';
        if (vid) {
          vid.play().catch(() => {});
        }
      });
      card.addEventListener('mouseleave', () => {
        card.style.borderColor = 'rgba(255,255,255,0.1)';
        card.style.transform = '';
        if (badge) badge.style.opacity = '1';
        if (vid) vid.pause();
      });
      card.addEventListener('click', () => {
        const f = items[Number(card.dataset.idx)];
        if (!f || !f.job_id) return;
        if (window.AndroidBridge && window.AndroidBridge.selectImportedVideo && f.path) {
          try {
            const res = JSON.parse(window.AndroidBridge.selectImportedVideo(f.path) || '{}');
            if (!res.ok) {
              alert(res.error || 'Could not load imported video.');
              return;
            }
            window._lastAndroidUri = res.file_uri || ('file://' + res.path);
            state.jobId = f.job_id;
            state.filename = res.name || f.name;
            if (nameEl) nameEl.textContent = res.name || f.name;
            if (sizeEl) sizeEl.textContent = `${res.size_mb || f.size_mb} MB${res.caption_count ? ` · ${res.caption_count} captions ready` : ''}`;
            if (chip) chip.hidden = false;
            if (create) create.disabled = false;
            if (typeof setPreviewVideo === 'function') {
              setPreviewVideo(res.media_url || f.media_url || res.file_uri, res.name || f.name);
            }
            if (typeof toast === 'function') toast(`Loaded "${res.name || f.name}"`);
            modal.remove();
            return;
          } catch (_) {}
        }
        state.jobId = f.job_id;
        state.filename = f.name;
        if (nameEl) nameEl.textContent = f.name;
        if (sizeEl) sizeEl.textContent = `${f.size_mb} MB`;
        if (chip) chip.hidden = false;
        if (create) create.disabled = false;
        const vidSrc = f.media_url || `/api/downloads-media/${encodeURIComponent(f.display_name)}`;
        if (typeof setPreviewVideo === 'function') {
          setPreviewVideo(vidSrc, f.name);
        }
        modal.remove();
      });
    });
  } catch (_) {}
});
drop?.addEventListener('click', (e) => {
  if (e.target.closest('#openDownloadedVideosBtn')) return;
  if (input) input.click();
});
const positions = ['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right', 'custom'];

function startTypewriter() {
  const lead = $('#typewriterLead');
  const focus = $('#typewriterFocus');
  if (!lead || !focus) return;
  const leadText = 'From long-form video to a ';
  const phrases = [
    'Short worth watching.',
    'viral TikTok hook.',
    'high-retention 9:16 cut.',
    'trending YouTube Short.'
  ];
  let phraseIdx = 0;
  let focusText = phrases[phraseIdx];
  let index = 0;
  let phase = 'typingLead';

  // Clear initially so typing starts from scratch cleanly without ghost text
  lead.textContent = '';
  focus.textContent = '';

  const tick = () => {
    if (phase === 'typingLead') {
      lead.textContent = leadText.slice(0, ++index);
      if (index >= leadText.length) {
        index = 0;
        phase = 'typingFocus';
        return setTimeout(tick, 180);
      }
      return setTimeout(tick, 48);
    }
    if (phase === 'typingFocus') {
      focus.textContent = focusText.slice(0, ++index);
      if (index >= focusText.length) {
        phase = 'pause';
        return setTimeout(tick, 2400);
      }
      return setTimeout(tick, 58);
    }
    if (phase === 'pause') {
      phase = 'erasingFocus';
      index = focusText.length;
      return tick();
    }
    if (phase === 'erasingFocus') {
      focus.textContent = focusText.slice(0, --index);
      if (index <= 0) {
        phraseIdx = (phraseIdx + 1) % phrases.length;
        focusText = phrases[phraseIdx];
        index = 0;
        phase = 'typingFocus';
        return setTimeout(tick, 350);
      }
      return setTimeout(tick, 32);
    }
  };
  setTimeout(tick, 350);
}

startTypewriter();

modelSelect?.addEventListener('change', () => { state.model = modelSelect.value });

refreshModelsBtn?.addEventListener('click', async () => {
  try {
    if (refreshModelsBtn) {
      refreshModelsBtn.disabled = true;
      refreshModelsBtn.textContent = '…';
    }
    // Deep PC scan & auto-recover unmounted or offline Ollama models
    try {
      await fetch('/api/models/scan', { method: 'POST', cache: 'no-store' });
    } catch (_) {}
    await loadOptions();
    if (window.refreshModelHub) {
      await window.refreshModelHub();
    }
  } finally {
    if (refreshModelsBtn) {
      refreshModelsBtn.disabled = false;
      refreshModelsBtn.textContent = '↻';
    }
  }
});

scanModelsBtn?.addEventListener('click', async () => {
  if (scanModelsBtn) {
    scanModelsBtn.disabled = true;
    scanModelsBtn.textContent = '🔍 Searching PC…';
  }
  try {
    const res = await fetch('/api/models/scan', { method: 'POST' });
    const data = await safeJson(res, 'PC scan failed.');
    if (data.ok && data.models && data.models.length) {
      await loadOptions();
      if (scanModelsBtn) scanModelsBtn.style.display = 'none';
    } else {
      alert(data.error || 'No Ollama models found during PC scan. Please make sure models were downloaded.');
    }
  } catch (err) {
    alert('PC scan failed: ' + err.message);
  } finally {
    if (scanModelsBtn) {
      scanModelsBtn.disabled = false;
      scanModelsBtn.textContent = '🔍 Search PC';
    }
  }
});

async function refreshModelOptions() {
  if (refreshModelsBtn) {
    refreshModelsBtn.disabled = true;
    refreshModelsBtn.textContent = '…';
  }

  try {
    await loadOptions();
  } finally {
    if (refreshModelsBtn) {
      refreshModelsBtn.disabled = false;
      refreshModelsBtn.textContent = '↻';
    }
  }
}

function formatBytes(n) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < 3) { n /= 1024; i++ }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`
}

function setFile(file) {
  state.jobId = null;
  state.source = file;
  nameEl.textContent = file.name;
  sizeEl.textContent = formatBytes(file.size);
  chip.hidden = false;
  create.disabled = false;
  if (youtubeStatus) youtubeStatus.textContent = '';
  const url = URL.createObjectURL(file);
  const preview = $('#sourcePreview');
  // Assigning src is not enough: the element was hidden while the file was
  // being read, and Chromium leaves a blob-backed <video> parked in
  // NETWORK_LOADING (readyState 0) so the preview box stays empty. load()
  // restarts the fetch and lets the poster render.
  if (state.sourcePreviewUrl) URL.revokeObjectURL(state.sourcePreviewUrl);
  state.sourcePreviewUrl = url;
  preview.src = url;
  preview.load();
  preview.hidden = false;
  $('.preview-placeholder').style.display = 'none';
  $('#previewMeta').textContent = `${file.name} · ${formatBytes(file.size)}`
}

input?.addEventListener('change', e => e.target.files[0] && setFile(e.target.files[0]));

['dragenter', 'dragover'].forEach(x => drop?.addEventListener(x, e => {
  e.preventDefault();
  drop.classList.add('drag')
}));

['dragleave', 'drop'].forEach(x => drop?.addEventListener(x, e => {
  e.preventDefault();
  drop.classList.remove('drag')
}));

drop?.addEventListener('drop', e => {
  const f = e.dataTransfer.files[0];
  if (f && (f.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v|ts|flv)$/i.test(f.name))) {
    setFile(f);
  }
});

let createSourcePlatform = 'youtube';
(function initCreatePlatformSwitcher() {
  const grp = $('#createSourcePlatformGroup');
  if (!grp) return;
  const meta = {
    youtube: { title: 'Paste a YouTube link', ph: 'https://www.youtube.com/watch?v=…' },
    twitch: { title: 'Paste a Twitch link', ph: 'https://www.twitch.tv/videos/…' },
    kick: { title: 'Paste a Kick link', ph: 'https://kick.com/video/…' }
  };
  const setPlat = (plat) => {
    createSourcePlatform = plat || 'youtube';
    grp.querySelectorAll('.source-plat-pill').forEach(b => b.classList.toggle('active', b.dataset.platform === createSourcePlatform));
    const m = meta[createSourcePlatform] || meta.youtube;
    if ($('#sourceLinkTitle')) $('#sourceLinkTitle').textContent = m.title;
    if (youtubeUrl) youtubeUrl.placeholder = m.ph;
  };
  grp.querySelectorAll('.source-plat-pill').forEach(btn => {
    btn.addEventListener('click', () => setPlat(btn.dataset.platform));
  });
  youtubeUrl?.addEventListener('input', () => {
    const v = (youtubeUrl.value || '').toLowerCase();
    if (v.includes('twitch.tv')) setPlat('twitch');
    else if (v.includes('kick.com')) setPlat('kick');
    else if (v.includes('youtube.com') || v.includes('youtu.be')) setPlat('youtube');
  });
})();

async function importYouTube() {
  sanitizeYouTubeInput(youtubeUrl);
  const url = youtubeUrl.value.trim();

  if (!url || (url.includes('@') && !url.includes('youtube.com') && !url.includes('youtu.be') && !url.includes('twitch.tv') && !url.includes('kick.com'))) {
    youtubeUrl.value = '';
    youtubeStatus.textContent = `Paste a valid ${createSourcePlatform.charAt(0).toUpperCase() + createSourcePlatform.slice(1)} video link first.`;
    return;
  }

  const platLabel = createSourcePlatform.charAt(0).toUpperCase() + createSourcePlatform.slice(1);
  youtubeImport.disabled = true;
  youtubeImport.textContent = 'Connecting…';
  youtubeStatus.textContent = `Connecting to ${platLabel}…`;

  const track = $('#youtubeProgress');
  const bar = $('#youtubeProgressBar');

  if (track) track.hidden = false;
  if (track) track.querySelector('.youtube-progress-track')?.classList.remove('indeterminate');
  if (bar) bar.style.width = '0%';

  try {
    const qualityVal = parseInt($('#youtubeQuality')?.value || '4320', 10) || 4320;
    const r = await fetch('/api/import-youtube', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, platform: createSourcePlatform, quality: qualityVal })
    });

    const d = await safeJson(r, 'Could not start YouTube import.');

    if (!r.ok) throw Error(d.error || 'Could not start YouTube import.');

    state.jobId = d.job_id || state.jobId;
    state.source = null;
    chip.hidden = true;
    create.disabled = true;

    youtubeImport.textContent = 'Downloading…';

    await waitForYouTubeDownload(d.job_id);

  } catch (error) {

    if (state.youtubePoll) clearInterval(state.youtubePoll);
    state.youtubePoll = null;

    youtubeStatus.textContent = error.message;
    youtubeImport.disabled = false;
    youtubeImport.textContent = 'Import video';

    if (track) track.hidden = true;
  }
}

async function waitForYouTubeDownload(jobId) {

  const track = $('#youtubeProgress');
  const bar = $('#youtubeProgressBar');

  let finished = false;
  let pollInFlight = false;
  let statusFetchFailedAt = 0;
  const progressTrack = track?.querySelector('.youtube-progress-track');

  const tick = async () => {
    if (finished || pollInFlight) return;
    pollInFlight = true;

    try {

      let r;
      let d;
      try {
        r = await fetch(`/api/status/${jobId}`, { cache: 'no-store' });
        d = await safeJson(r, 'Could not read YouTube download status.');
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        if (!statusFetchFailedAt) statusFetchFailedAt = Date.now();
        if (Date.now() - statusFetchFailedAt < 60_000) {
          youtubeStatus.textContent = 'Connection interrupted; reconnecting to download status…';
          return;
        }
        throw new Error('Could not reconnect to Clipify after 60 seconds. The download may still be running; check the job before retrying.');
      }
      statusFetchFailedAt = 0;

      if (!r.ok) throw Error(d.error || 'Could not read YouTube download status.');

      const pct = Math.max(
        0,
        Math.min(100, Number(d.progress) || 0)
      );

      if (progressTrack) progressTrack.classList.toggle('indeterminate', Boolean(d.progress_indeterminate));
      if (bar) bar.style.width = d.progress_indeterminate ? '' : pct + '%';

      youtubeStatus.textContent =
        `${d.progress_indeterminate ? '…' : `${pct}%`} · ${d.detail || d.stage || 'Downloading video…'}`;

      if (d.status === 'uploaded') {

        finished = true;

        if (state.youtubePoll) clearInterval(state.youtubePoll);
        state.youtubePoll = null;

        state.jobId = jobId;
        state.source = {
          name: d.filename,
          size: 0,
          origin: 'youtube',
          jobId: jobId
        };

        nameEl.textContent = d.filename;
        sizeEl.textContent = 'Downloaded locally';
        chip.hidden = false;

        // Immediately show the downloaded YouTube video in the main preview frame
        const mediaUrl = `/project-media/${encodeURIComponent(jobId)}/input/${encodeURIComponent(d.filename)}`;
        const preview = $('#sourcePreview');
        if (preview) {
          preview.src = mediaUrl;
          preview.load();
          preview.hidden = false;
        }
        const placeholder = $('.preview-placeholder');
        if (placeholder) placeholder.style.display = 'none';
        const meta = $('#previewMeta');
        if (meta) meta.textContent = `${d.filename} · Downloaded from YouTube`;

        youtubeStatus.textContent =
          '100% · Download complete. Video ready.';

        youtubeImport.disabled = false;
        youtubeImport.textContent = 'Import video';

        // Keep Beta Testing Lab in sync with downloaded YouTube video
        if (typeof betaState !== 'undefined') {
          betaState.jobId = jobId;
          betaState.sourceFile = null;
          betaState.downloading = false;
          const bDrop = $('#betaDropZone');
          const bInfo = $('#betaSourceInfo');
          const bName = $('#betaSourceName');
          const bMeta = $('#betaSourceMeta');
          const bRun = $('#betaRunPipelineBtn');
          if (bDrop) bDrop.style.display = 'none';
          if (bInfo) bInfo.style.display = 'flex';
          if (bName) bName.textContent = d.filename;
          if (bMeta) bMeta.textContent = `Project ${jobId} · Ready to Clip`;
          if (bRun) { bRun.disabled = false; bRun.textContent = '⚡ Run Beta AI Pipeline'; }
          const bVideo = $('#betaResultVideo');
          const bPlaceholder = $('#betaPlaceholder');
          if (bVideo) {
            bVideo.src = mediaUrl;
            bVideo.load();
            bVideo.style.display = 'block';
            if (bPlaceholder) bPlaceholder.style.display = 'none';
            bVideo.onloadedmetadata = () => {
              const dur = Math.round(bVideo.duration || 0);
              const scrubber = $('#betaScrubberTimeline');
              if (scrubber) scrubber.style.display = 'block';
              const bEnd = $('#betaTextEnd');
              if (bEnd) bEnd.value = dur.toFixed(1);
            };
          }
        }

        if (!state.modelsAvailable) {
          try { await loadOptions(); } catch { }
        }

        create.disabled = false;

        if (track) track.hidden = true;

      } else if (d.status === 'error') {

        finished = true;

        if (state.youtubePoll) clearInterval(state.youtubePoll);
        state.youtubePoll = null;

        throw Error(
          d.error ||
          d.detail ||
          'YouTube download failed.'
        );
      }

    } catch (error) {

      if (state.youtubePoll) clearInterval(state.youtubePoll);
      state.youtubePoll = null;

      youtubeImport.disabled = false;
      youtubeImport.textContent = 'Import video';
      youtubeStatus.textContent = error.message;

      if (track) track.hidden = true;
      if (progressTrack) progressTrack.classList.remove('indeterminate');

      state.jobId = null;
      state.source = null;
      create.disabled = true;
    } finally {
      pollInFlight = false;
    }

    if (finished) return;
  };

  await tick();

  if (finished) return;

  state.youtubePoll = setInterval(tick, 1000);
}

youtubeImport?.addEventListener(
  'click',
  importYouTube
);

youtubeUrl?.addEventListener(
  'keydown',
  event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      importYouTube();
    }
  }
);

youtubeUrl?.addEventListener(
  'paste',
  event => {
    setTimeout(() => {
      const val = (youtubeUrl.value || '').trim();
      if (val.includes('youtube.com/') || val.includes('youtu.be/')) {
        importYouTube();
      }
    }, 50);
  }
);

// Prevent browser password/email autofill from injecting credentials into YouTube link inputs
function sanitizeYouTubeInput(inputEl) {
  if (!inputEl) return;
  const v = (inputEl.value || '').trim();
  if (v && v.includes('@') && !v.includes('youtube.com') && !v.includes('youtu.be')) {
    inputEl.value = '';
  }
}

['DOMContentLoaded', 'load'].forEach(ev => {
  window.addEventListener(ev, () => {
    [10, 80, 200, 500, 1000, 2000].forEach(delay => {
      setTimeout(() => {
        sanitizeYouTubeInput(youtubeUrl);
        const betaYt = $('#betaYtUrl');
        if (betaYt) sanitizeYouTubeInput(betaYt);
      }, delay);
    });
  });
});

[youtubeUrl, $('#betaYtUrl')].forEach(el => {
  if (!el) return;
  ['input', 'change', 'focus', 'animationstart'].forEach(ev => {
    el.addEventListener(ev, () => sanitizeYouTubeInput(el));
  });
});

$$('.mode-card').forEach(btn =>
  btn.addEventListener('click', () => {
    $$('.mode-card').forEach(x =>
      x.classList.remove('selected')
    );

    btn.classList.add('selected');
    state.mode = btn.dataset.mode;
  })
);

function syncDuration() {

  let min = Math.max(5, Math.min(180, +minDuration.value || 25));
  let max = Math.max(5, Math.min(180, +maxDuration.value || 60));

  if (min > max) {
    max = min;
    maxDuration.value = max;
  }

  $('#durationNote').textContent =
    `Selected: ${min}–${max} seconds (max 180s). Qwen can refine boundaries inside candidates.`;
}

minDuration?.addEventListener('change', syncDuration);
maxDuration?.addEventListener('change', syncDuration);
if (minDuration && maxDuration) syncDuration();

function syncRange(id, out, callback) {

  const el = $('#' + id);
  const o = $('#' + out);
  if (!el || !o) return;

  const f = () => {
    o.textContent = el.value + '%';
    if (callback) callback();
    else updatePreview();
  };

  el.addEventListener('input', f);
  f();
}

syncRange('logoSize', 'logoSizeOut');
syncRange('logoOpacity', 'logoOpacityOut');
syncRange('editorLogoSize', 'editorLogoSizeOut', editorPreviewUpdate);
syncRange('editorLogoOpacity', 'editorLogoOpacityOut', editorPreviewUpdate);
syncRange('textBgOpacity', 'textBgOpacityOut');

function updateUpscaleQualityBadge() {
  const sel = $('#upscaleQuality');
  const badge = $('#upscaleQualityBadge');
  if (!sel || !badge) return;
  const val = sel.value;
  if (val === 'ultra') {
    badge.textContent = 'Ultra HD (Crisp)';
    badge.style.background = '#a855f7';
    badge.style.color = '#ffffff';
  } else if (val === 'high') {
    badge.textContent = 'High (Recommended)';
    badge.style.background = '#4ade80';
    badge.style.color = '#041527';
  } else if (val === 'balanced') {
    badge.textContent = 'Balanced (1080p)';
    badge.style.background = '#38bdf8';
    badge.style.color = '#041527';
  } else if (val === 'fast') {
    badge.textContent = 'Fast (Compact)';
    badge.style.background = '#fbbf24';
    badge.style.color = '#041527';
  }
  const editorSel = $('#editorUpscaleQuality');
  if (editorSel && editorSel.value !== val) {
    editorSel.value = val;
  }
}
$('#upscaleQuality')?.addEventListener('change', updateUpscaleQualityBadge);
$('#editorUpscaleQuality')?.addEventListener('change', () => {
  const editorSel = $('#editorUpscaleQuality');
  const sel = $('#upscaleQuality');
  if (editorSel && sel) {
    sel.value = editorSel.value;
    updateUpscaleQualityBadge();
  }
});
if ($('#upscaleQuality')) updateUpscaleQualityBadge();

[
  'logoEnabled',
  'textEnabled',
  'textBgEnabled',
  'logoBgRemove',
  'logoBgColor',
  'logoBgSimilarity',
  'logoPosition',
  'logoMargin',
  'textPosition',
  'textSize',
  'textMargin',
  'textColor',
  'textBgColor',
  'overlayText'
].forEach(id =>
  $('#' + id)?.addEventListener(
    'input',
    () => {
      if (
        id === 'logoPosition' &&
        $('#logoPosition').value !== 'custom'
      ) { }

      if (
        id === 'textPosition' &&
        $('#textPosition').value !== 'custom'
      ) { }

      updatePreview();
    }
  )
);

function hexAlpha(hex, p) {
  return hex +
    Math.round(p * 2.55)
      .toString(16)
      .padStart(2, '0')
}

function applyPresetPosition(el, pos, m) {

  el.style.left = '';
  el.style.right = '';
  el.style.top = '';
  el.style.bottom = '';
  el.style.transform = '';

  if (pos.includes('left'))
    el.style.left = m + 'px';

  if (pos.includes('right'))
    el.style.right = m + 'px';

  if (
    pos.includes('center') &&
    !pos.startsWith('center-')
  ) {
    el.style.left = '50%';
    el.style.transform = 'translateX(-50%)';
  }

  if (pos.startsWith('top'))
    el.style.top = m + 'px';

  if (pos.startsWith('bottom'))
    el.style.bottom = m + 'px';

  if (pos === 'center') {
    el.style.top = '50%';
    el.style.transform = 'translate(-50%,-50%)';
  }

  if (
    pos === 'center-left' ||
    pos === 'center-right'
  ) {
    el.style.top = '50%';
    el.style.transform = 'translateY(-50%)';
  }
}

function setCustomFromCenter(el, x, y) {

  const frame = $('#previewFrame');
  const r = frame.getBoundingClientRect();
  const er = el.getBoundingClientRect();

  const px = Math.max(
    0,
    Math.min(
      100,
      ((x - r.left - er.width / 2) /
        (r.width - er.width)) * 100
    )
  );

  const py = Math.max(
    0,
    Math.min(
      100,
      ((y - r.top - er.height / 2) /
        (r.height - er.height)) * 100
    )
  );

  return [px, py];
}

function applyCustom(el, x, y) {

  el.style.left = x + '%';
  el.style.top = y + '%';
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.transform = `translate(-${x}%, -${y}%)`;

  el.dataset.x = x;
  el.dataset.y = y;
}

function updatePreview() {

  const logo = $('#previewLogo');
  const txt = $('#previewText');
  if (!logo || !txt) return;

  const isLogoEnabled = $('#logoEnabled')?.checked;
  logo.style.display = isLogoEnabled ? 'flex' : 'none';

  const logoOpacity = (+($('#logoOpacity')?.value ?? 80));
  logo.style.opacity = logoOpacity / 100;
  if ($('#logoOpacityOut')) {
    $('#logoOpacityOut').textContent = logoOpacity + '%';
  }

  const logoSize = (+($('#logoSize')?.value ?? 8));
  const logoWidthPx = Math.max(16, Math.round(220 * logoSize / 20));
  logo.style.width = logoWidthPx + 'px';
  logo.style.height = 'auto';

  const posVal = $('#logoPosition')?.value || 'top-right';
  const marginVal = +($('#logoMargin')?.value ?? 40);

  if (posVal === 'custom') {
    applyCustom(
      logo,
      +logo.dataset.x || 92,
      +logo.dataset.y || 8
    );
  } else {
    applyPresetPosition(
      logo,
      posVal,
      marginVal
    );
  }

  const logoImg = $('#previewLogoImg');
  const placeholder = $('#previewLogoPlaceholder');

  if (state.logoPath) {
    if (logoImg) {
      const targetSrc = (state.logoPath.startsWith('data:') || state.logoPath.startsWith('blob:'))
        ? state.logoPath
        : state.logoPath + (state.logoPath.includes('?') ? '&' : '?') + 'v=' + Date.now();
      if (logoImg.getAttribute('src') !== targetSrc) {
        logoImg.src = targetSrc;
      }
      logoImg.style.display = 'block';
      logoImg.onerror = () => {
        logoImg.style.display = 'none';
        if (placeholder) placeholder.style.display = isLogoEnabled ? 'inline-flex' : 'none';
      };
      logoImg.onload = () => {
        logoImg.style.display = 'block';
        if (placeholder) placeholder.style.display = 'none';
      };
    }
    if (placeholder) placeholder.style.display = 'none';
  } else {
    if (logoImg) {
      logoImg.removeAttribute('src');
      logoImg.style.display = 'none';
    }
    if (placeholder) placeholder.style.display = isLogoEnabled ? 'inline-flex' : 'none';
  }

  const isTxtOn = Boolean($('#textEnabled')?.checked);
  txt.style.display = isTxtOn ? 'block' : 'none';

  const previewContent = txt.querySelector('.editor-text-content');
  const previewVal = ($('#overlayText')?.value || '').trim() || 'Your text';
  if (previewContent) {
    previewContent.textContent = previewVal;
  } else {
    txt.textContent = previewVal;
  }

  const chosenFont = $('#textFont')?.value || 'Montserrat Extra Bold';
  txt.style.fontFamily = `'${chosenFont}', sans-serif`;

  const pFrame = txt.closest('.preview-frame, .editor-preview-frame');
  const pFrameWidth = (pFrame && pFrame.clientWidth > 0) ? pFrame.clientWidth : 320;
  const pSizePct = Math.max(2, Math.min(25, +(+$('#textSize')?.value || 6)));
  // Proportional font size matching video ratio (1080p width): fs = round(1080 * size / 100)
  const pPreviewFs = Math.max(10, Math.round(pFrameWidth * (pSizePct / 100)));
  txt.style.fontSize = pPreviewFs + 'px';

  const pBadge = txt.querySelector('.ctrl-size-badge');
  if (pBadge) pBadge.textContent = pSizePct + '%';

  txt.style.color =
    $('#textColor')?.value || '#FFFFFF';

  txt.style.background =
    $('#textBgEnabled')?.checked
      ? hexAlpha(
        $('#textBgColor')?.value || '#000000',
        +($('#textBgOpacity')?.value || 65)
      )
      : 'transparent';

  if ($('#textPosition')?.value === 'custom') {

    applyCustom(
      txt,
      +txt.dataset.x || 50,
      +txt.dataset.y || 75
    );

  } else {

    applyPresetPosition(
      txt,
      $('#textPosition')?.value || 'bottom-center',
      +($('#textMargin')?.value || 110)
    );
  }

  const wm = $('#previewWatermark');
  if (wm) {
    const wmEnabled = $('#watermarkTextEnabled')?.checked || false;
    const wmText = ($('#watermarkTextInput')?.value || '').trim();
    if (wmEnabled && wmText) {
      wm.style.display = 'block';
      wm.textContent = wmText;
      const opacity = (+($('#watermarkTextOpacity')?.value || 35)) / 100;
      const angle = +($('#watermarkTextAngle')?.value || -20);
      const sizePct = +($('#watermarkTextSize')?.value || 6);
      const color = $('#watermarkTextColor')?.value || '#FFFFFF';
      const pos = $('#watermarkTextPosition')?.value || 'center';
      wm.style.opacity = opacity;
      wm.style.color = color;
      wm.style.fontSize = Math.max(12, Math.round(280 * (sizePct / 100))) + 'px';
      wm.style.transform = `rotate(${angle}deg)`;

      if (pos === 'custom') {
        const xPct = +($('#watermarkTextX')?.value || 50);
        const yPct = +($('#watermarkTextY')?.value || 50);
        applyCustom(wm, xPct, yPct);
      } else {
        applyPresetPosition(wm, pos, 40);
      }
    } else {
      wm.style.display = 'none';
    }
  }
}

function beginDrag(el, e) {

  if (
    e.button !== undefined &&
    e.button !== 0
  ) return;

  if (
    !el ||
    getComputedStyle(el).display === 'none'
  ) return;

  if (
    e.target.closest?.('.ctrl-btn-size') ||
    e.target.closest?.('.overlay-resize-handle')
  ) return;

  e.preventDefault();

  const frame =
    el.closest(
      '.preview-frame,.editor-preview-frame'
    );

  if (!frame) return;

  const r = frame.getBoundingClientRect();
  const er = el.getBoundingClientRect();

  state.drag = {
    el,
    frame,
    startX: e.clientX,
    startY: e.clientY,
    startLeft: er.left - r.left,
    startTop: er.top - r.top,
    frameW: r.width,
    frameH: r.height
  };

  el.classList.add('dragging');

  try {
    el.setPointerCapture?.(e.pointerId)
  } catch { }
}

function dragMove(e) {

  if (!state.drag) return;

  const d = state.drag;
  const er = d.el.getBoundingClientRect();

  const maxLeft = Math.max(0, d.frameW - er.width);
  const maxTop = Math.max(0, d.frameH - er.height);

  const x = Math.max(0, Math.min(maxLeft, d.startLeft + (e.clientX - d.startX)));
  const y = Math.max(0, Math.min(maxTop, d.startTop + (e.clientY - d.startY)));

  const px = maxLeft > 0 ? Math.round((x / maxLeft) * 100) : 50;
  const py = maxTop > 0 ? Math.round((y / maxTop) * 100) : 75;

  applyCustom(d.el, px, py);

  if (d.el.id.includes('Logo')) {

    if ($('#logoPosition'))
      $('#logoPosition').value = 'custom';

    if ($('#editorLogoPosition'))
      $('#editorLogoPosition').value = 'custom';

    if ($('#editorLogoEnabled'))
      $('#editorLogoEnabled').checked = true;

  } else if (d.el.id === 'previewWatermark') {

    if ($('#watermarkTextPosition'))
      $('#watermarkTextPosition').value = 'custom';
    if ($('#watermarkCustomCoords'))
      $('#watermarkCustomCoords').style.display = 'grid';
    if ($('#watermarkTextX'))
      $('#watermarkTextX').value = px;
    if ($('#watermarkTextY'))
      $('#watermarkTextY').value = py;
    if ($('#watermarkTextXOut'))
      $('#watermarkTextXOut').textContent = `${px}%`;
    if ($('#watermarkTextYOut'))
      $('#watermarkTextYOut').textContent = `${py}%`;

  } else {

    if ($('#textPosition'))
      $('#textPosition').value = 'custom';

    if ($('#editorTextEnabled'))
      $('#editorTextEnabled').checked = true;
  }
}

function endDrag() {

  if (!state.drag) return;

  state.drag.el.classList.remove('dragging');
  state.drag = null;
}

[
  'previewLogo',
  'previewText',
  'previewWatermark',
  'editorLogo',
  'editorText'
].forEach(id => {

  $('#' + id)?.addEventListener(
    'pointerdown',
    e => beginDrag($('#' + id), e)
  );

});

document.addEventListener(
  'pointermove',
  dragMove
);

document.addEventListener(
  'pointerup',
  endDrag
);

document.addEventListener(
  'pointercancel',
  endDrag
);

$('#textFont')?.addEventListener('change', updatePreview);

function editorPreviewUpdate() {

  const logo = $('#editorLogo');
  const txt = $('#editorText');

  if (!logo || !txt) return;

  const isLogoEnabled = $('#editorLogoEnabled')?.checked;
  logo.style.display = isLogoEnabled ? 'flex' : 'none';

  const logoOpacity = (+($('#editorLogoOpacity')?.value ?? 80));
  logo.style.opacity = logoOpacity / 100;
  if ($('#editorLogoOpacityOut')) {
    $('#editorLogoOpacityOut').textContent = logoOpacity + '%';
  }

  const logoSize = (+($('#editorLogoSize')?.value ?? 8));
  const logoWidthPx = Math.max(16, Math.round(220 * logoSize / 20));
  logo.style.width = logoWidthPx + 'px';
  logo.style.height = 'auto';
  if ($('#editorLogoSizeOut')) {
    $('#editorLogoSizeOut').textContent = logoSize + '%';
  }

  const posVal = $('#editorLogoPosition')?.value || 'custom';
  const marginVal = +($('#editorLogoMargin')?.value ?? 40);

  if (posVal === 'custom') {
    applyCustom(
      logo,
      +logo.dataset.x || 92,
      +logo.dataset.y || 8
    );
  } else {
    applyPresetPosition(
      logo,
      posVal,
      marginVal
    );
  }

  const img = $('#editorLogoImg');
  const placeholder = $('#editorLogoPlaceholder');

  if (state.editorLogoPath) {
    if (img) {
      const targetSrc = (state.editorLogoPath.startsWith('data:') || state.editorLogoPath.startsWith('blob:'))
        ? state.editorLogoPath
        : state.editorLogoPath + (state.editorLogoPath.includes('?') ? '&' : '?') + 'v=' + Date.now();
      if (img.getAttribute('src') !== targetSrc) {
        img.src = targetSrc;
      }
      img.style.display = 'block';
      img.onerror = () => {
        img.style.display = 'none';
        if (placeholder) placeholder.style.display = isLogoEnabled ? 'inline-flex' : 'none';
      };
      img.onload = () => {
        img.style.display = 'block';
        if (placeholder) placeholder.style.display = 'none';
      };
    }
    if (placeholder) placeholder.style.display = 'none';
  } else {
    if (img) {
      img.removeAttribute('src');
      img.style.display = 'none';
    }
    if (placeholder) placeholder.style.display = isLogoEnabled ? 'inline-flex' : 'none';
  }

  const capToggleVal = $('#editorCaptionsToggle') ? $('#editorCaptionsToggle').checked : true;
  const isEditorTxtOn =
    capToggleVal &&
    $('#editorTextEnabled')?.checked &&
      ($('#editorTextValue')?.value.trim() || 'Your text')
      ? 'block'
      : 'none';
  txt.style.display = isEditorTxtOn;

  const fontVal = $('#editorTextFont')?.value;
  if (fontVal) {
    txt.style.fontFamily = fontVal;
  }

  const editorContent = txt.querySelector('.editor-text-content');
  const editorVal = $('#editorTextValue')?.value || 'Your text';
  if (editorContent) {
    editorContent.textContent = editorVal;
  } else {
    txt.textContent = editorVal;
  }

  const eFrame = txt.closest('.editor-preview-frame, .preview-frame');
  const eFrameWidth = (eFrame && eFrame.clientWidth > 0) ? eFrame.clientWidth : 320;
  const eSizePct = Math.max(2, Math.min(25, +($('#editorTextSize')?.value || 6)));
  // Proportional font size matching video ratio (1080p width): fs = round(1080 * size / 100)
  const ePreviewFs = Math.max(10, Math.round(eFrameWidth * (eSizePct / 100)));
  txt.style.fontSize = ePreviewFs + 'px';

  const eBadge = txt.querySelector('.ctrl-size-badge');
  if (eBadge) eBadge.textContent = eSizePct + '%';
  const capValBadge = $('#editorCapSizeValBadge');
  if (capValBadge) capValBadge.textContent = eSizePct + '%';

  txt.style.color =
    $('#editorTextColor')?.value || '#FFFFFF';

  txt.style.background =
    $('#editorTextBg')?.checked
      ? hexAlpha(
        $('#editorTextBgColor')?.value || '#000000',
        +($('#editorTextBgOpacity')?.value || 65)
      )
      : 'transparent';

  const bgOut = $('#editorTextBgOpacityOut');
  if (bgOut)
    bgOut.textContent = (+($('#editorTextBgOpacity')?.value || 65)) + '%';

  if (txt.dataset.x) {

    applyCustom(
      txt,
      +txt.dataset.x,
      +txt.dataset.y
    );
  }
}

[
  'editorLogoEnabled',
  'editorLogoPosition',
  'editorLogoMargin',
  'editorTextEnabled',
  'editorTextValue',
  'editorLogoSize',
  'editorLogoOpacity',
  'editorTextSize',
  'editorTextColor',
  'editorTextBg',
  'editorTextBgColor',
  'editorTextBgOpacity',
  'editorTextFont',
  'editorCaptionsToggle'
].forEach(id => {
  $('#' + id)?.addEventListener('input', editorPreviewUpdate);
  $('#' + id)?.addEventListener('change', editorPreviewUpdate);
});

function setupOverlayTextInteractions() {
  function attachResizeHandle(handleId, sizeInputId, isBeta, onUpdate) {
    const handle = $('#' + handleId);
    const sizeInput = $('#' + sizeInputId);
    if (!handle || !sizeInput) return;

    let isResizing = false;
    let startX = 0;
    let startY = 0;
    let startVal = 0;

    const onDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isResizing = true;
      startX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
      startY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
      startVal = +sizeInput.value || (isBeta ? 42 : 6);
      document.body.style.cursor = 'nwse-resize';
      try { handle.setPointerCapture?.(e.pointerId); } catch {}
    };

    const onMove = (e) => {
      if (!isResizing) return;
      const clientX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
      const clientY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
      const delta = (clientX - startX) + (clientY - startY);
      if (isBeta) {
        const change = Math.round(delta / 4);
        const newVal = Math.max(16, Math.min(96, startVal + change));
        if (newVal !== +sizeInput.value) {
          sizeInput.value = newVal;
          sizeInput.dispatchEvent(new Event('input', { bubbles: true }));
          sizeInput.dispatchEvent(new Event('change', { bubbles: true }));
          if (onUpdate) onUpdate();
        }
      } else {
        const change = Math.round(delta / 12);
        const newVal = Math.max(2, Math.min(25, startVal + change));
        if (newVal !== +sizeInput.value) {
          sizeInput.value = newVal;
          sizeInput.dispatchEvent(new Event('input', { bubbles: true }));
          sizeInput.dispatchEvent(new Event('change', { bubbles: true }));
          if (onUpdate) onUpdate();
        }
      }
    };

    const onUp = () => {
      if (isResizing) {
        isResizing = false;
        document.body.style.cursor = '';
      }
    };

    handle.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function attachButtons(decId, incId, sizeInputId, isBeta, onUpdate) {
    const decBtn = $('#' + decId);
    const incBtn = $('#' + incId);
    const sizeInput = $('#' + sizeInputId);
    if (!sizeInput) return;

    const step = isBeta ? 2 : 1;
    const min = isBeta ? 16 : 2;
    const max = isBeta ? 96 : 25;

    if (decBtn) {
      decBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = +sizeInput.value || (isBeta ? 42 : 6);
        const newVal = Math.max(min, Math.min(max, cur - step));
        sizeInput.value = newVal;
        sizeInput.dispatchEvent(new Event('input', { bubbles: true }));
        sizeInput.dispatchEvent(new Event('change', { bubbles: true }));
        if (onUpdate) onUpdate();
      });
      decBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    if (incBtn) {
      incBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = +sizeInput.value || (isBeta ? 42 : 6);
        const newVal = Math.max(min, Math.min(max, cur + step));
        sizeInput.value = newVal;
        sizeInput.dispatchEvent(new Event('input', { bubbles: true }));
        sizeInput.dispatchEvent(new Event('change', { bubbles: true }));
        if (onUpdate) onUpdate();
      });
      incBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
  }

  function attachWheel(overlayId, sizeInputId, isBeta, onUpdate) {
    const el = $('#' + overlayId);
    const sizeInput = $('#' + sizeInputId);
    if (!el || !sizeInput) return;

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = isBeta ? 2 : 1;
      const min = isBeta ? 16 : 2;
      const max = isBeta ? 96 : 25;
      const cur = +sizeInput.value || (isBeta ? 42 : 6);
      const dir = e.deltaY < 0 ? 1 : -1;
      const newVal = Math.max(min, Math.min(max, cur + (dir * step)));
      if (newVal !== cur) {
        sizeInput.value = newVal;
        sizeInput.dispatchEvent(new Event('input', { bubbles: true }));
        sizeInput.dispatchEvent(new Event('change', { bubbles: true }));
        if (onUpdate) onUpdate();
      }
    }, { passive: false });
  }

  // Preview overlay (Create panel)
  attachButtons('previewTextSizeDec', 'previewTextSizeInc', 'textSize', false, updatePreview);
  attachResizeHandle('previewTextResizeHandle', 'textSize', false, updatePreview);
  attachWheel('previewText', 'textSize', false, updatePreview);

  // Editor overlay
  attachButtons('editorTextSizeDec', 'editorTextSizeInc', 'editorTextSize', false, editorPreviewUpdate);
  attachResizeHandle('editorTextResizeHandle', 'editorTextSize', false, editorPreviewUpdate);
  attachWheel('editorText', 'editorTextSize', false, editorPreviewUpdate);

  // Beta Lab overlay
  attachButtons('betaTextSizeDec', 'betaTextSizeInc', 'betaTextSize', true, () => {
    if (typeof syncTextOverlayStyles === 'function') syncTextOverlayStyles();
  });
  attachResizeHandle('betaTextResizeHandle', 'betaTextSize', true, () => {
    if (typeof syncTextOverlayStyles === 'function') syncTextOverlayStyles();
  });
  attachWheel('betaTextDragOverlay', 'betaTextSize', true, () => {
    if (typeof syncTextOverlayStyles === 'function') syncTextOverlayStyles();
  });

  // Inline Edit & Delete text overlay directly in preview
  function wirePreviewTextActions(editBtnId, delBtnId, contentId, inputId, toggleId, onUpdate) {
    const editBtn = document.getElementById(editBtnId);
    const delBtn = document.getElementById(delBtnId);
    const contentEl = document.getElementById(contentId);
    const openInline = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      const inp = document.getElementById(inputId);
      const cur = inp ? inp.value : (contentEl ? contentEl.textContent : '');
      const next = window.prompt('Edit overlay text:', cur || '');
      if (next !== null) {
        if (inp) {
          inp.value = next;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (contentEl) contentEl.textContent = next || 'Your text';
        if (typeof onUpdate === 'function') onUpdate();
      }
    };
    if (editBtn) {
      ['pointerdown', 'mousedown', 'touchstart'].forEach(ev => editBtn.addEventListener(ev, e => e.stopPropagation()));
      editBtn.addEventListener('click', openInline);
    }
    if (contentEl) contentEl.addEventListener('dblclick', openInline);
    if (delBtn) {
      ['pointerdown', 'mousedown', 'touchstart'].forEach(ev => delBtn.addEventListener(ev, e => e.stopPropagation()));
      delBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tog = document.getElementById(toggleId);
        if (tog) {
          tog.checked = false;
          tog.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (typeof onUpdate === 'function') onUpdate();
      });
    }
  }
  wirePreviewTextActions('previewTextEditBtn', 'previewTextDelBtn', 'previewTextContent', 'overlayText', 'textEnabled', updatePreview);
  wirePreviewTextActions('betaTextEditBtn', 'betaTextDeleteBtn', 'betaTextDragContent', 'betaTextInput', 'betaTextEnabled', () => {
    if (typeof syncTextOverlayStyles === 'function') syncTextOverlayStyles();
  });

  // ResizeObserver for aspect-ratio responsive scaling
  try {
    const ro = new ResizeObserver(() => {
      if (typeof updatePreview === 'function') updatePreview();
      if (typeof editorPreviewUpdate === 'function') editorPreviewUpdate();
      if (typeof syncTextOverlayStyles === 'function') syncTextOverlayStyles();
    });
    ['previewFrame', 'editorPreviewFrame', 'betaPreviewFrame'].forEach(id => {
      const el = $('#' + id);
      if (el) ro.observe(el);
    });
  } catch {}
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupOverlayTextInteractions);
} else {
  setupOverlayTextInteractions();
}

$('#editorLogoInput')?.addEventListener(
  'change',
  e => {
    const file = e.target.files[0];
    if (!file) return;

    state.editorLogoFile = file;

    const reader = new FileReader();
    reader.onload = ev => {
      state.editorLogoPath = ev.target.result;
      $('#editorLogoEnabled').checked = true;
      editorPreviewUpdate();
    };
    reader.readAsDataURL(file);
  }
);

$('#editorClearLogo')?.addEventListener(
  'click',
  () => {
    state.editorLogoFile = null;
    state.editorLogoPath = null;

    if ($('#editorLogoInput'))
      $('#editorLogoInput').value = '';

    $('#editorLogoEnabled').checked = false;

    const img = $('#editorLogoImg');
    if (img) {
      img.removeAttribute('src');
      img.style.display = 'none';
    }

    editorPreviewUpdate();
  }
);

$('#logoInput')?.addEventListener(
  'change',
  e => {
    const file = e.target.files[0];
    if (!file) return;

    state.logoFile = file;

    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target.result;
      state.logoPath = dataUrl;
      $('#logoPath').value = file.name;
      $('#logoEnabled').checked = true;

      const thumb = $('#logoPreviewThumb') || $('.logo-preview');
      if (thumb) {
        thumb.innerHTML = `<img src="${dataUrl}" style="width:100%;height:100%;object-fit:contain;border-radius:14px;">`;
      }

      updatePreview();
    };
    reader.readAsDataURL(file);
  }
);

$('#clearLogo')?.addEventListener(
  'click',
  () => {
    state.logoFile = null;
    state.logoPath = null;
    state.logoServerPath = null;

    if ($('#logoInput'))
      $('#logoInput').value = '';

    if ($('#logoPath'))
      $('#logoPath').value = '';

    $('#logoEnabled').checked = false;

    const thumb = $('#logoPreviewThumb') || $('.logo-preview');
    if (thumb) thumb.textContent = 'C';

    const img = $('#previewLogoImg');
    if (img) {
      img.removeAttribute('src');
      img.style.display = 'none';
    }

    updatePreview();
  }
);

function addLog(message) {

  if (!log) return;

  const line =
    document.createElement('div');

  line.textContent = message;

  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

function escapeHtml(value) {

  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function loadOptions() {

  if (refreshModelsBtn) {
    refreshModelsBtn.disabled = false;
    refreshModelsBtn.textContent = '↻';
  }

  try {

    const r = await fetch(
      '/api/health',
      { cache: 'no-store' }
    );

    const d = await r.json();

    let aiCfg = {};
    try {
      const cfgRes = await fetch('/api/models/config', { cache: 'no-store' });
      if (cfgRes.ok) aiCfg = await cfgRes.json();
    } catch (_) {}

    if (aiCfg && aiCfg.provider === 'groq') {
      const gModel = aiCfg.groq_model || 'openai/gpt-oss-120b';
      const gList = Array.isArray(aiCfg.available_groq_models) && aiCfg.available_groq_models.length
        ? aiCfg.available_groq_models
        : ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
      state.modelsAvailable = true;
      state.model = gModel;
      modelSelect.disabled = false;
      create.disabled = !state.source;
      if (scanModelsBtn) scanModelsBtn.style.display = 'none';
      modelSelect.innerHTML = gList.map(m => `<option value="${escapeHtml(m)}">⚡ ${escapeHtml(m)} (Groq Free)</option>`).join('');
      modelSelect.value = gModel;
      $('#healthDot')?.classList.add('online');
      if ($('#healthText')) $('#healthText').textContent = `Groq Cloud: ${gModel}`;
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Groq Cloud (Free)';
      modelRetries = MODEL_RETRY_LIMIT;
      if (modelRetryTimer) { clearTimeout(modelRetryTimer); modelRetryTimer = null; }
      return;
    }

    if (aiCfg && aiCfg.provider === 'premium' && aiCfg.premium_authorized) {
      const pModels = Array.isArray(aiCfg.premium_models) && aiCfg.premium_models.length
        ? aiCfg.premium_models
        : [{ id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen 2.5 72B Instruct' }];
      const pId = pModels[0].id || pModels[0];
      state.modelsAvailable = true;
      state.model = pId;
      modelSelect.disabled = false;
      create.disabled = !state.source;
      if (scanModelsBtn) scanModelsBtn.style.display = 'none';
      modelSelect.innerHTML = `<optgroup label="★ Premium Models (VIP)">` + pModels.map(m => `<option value="${escapeHtml(m.id || m)}">★ ${escapeHtml(m.label || m.id || m)}</option>`).join('') + `</optgroup>`;
      $('#healthDot')?.classList.add('online');
      if ($('#healthText')) $('#healthText').textContent = `Premium VIP: ${pId}`;
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Premium Models (VIP)';
      modelRetries = MODEL_RETRY_LIMIT;
      if (modelRetryTimer) { clearTimeout(modelRetryTimer); modelRetryTimer = null; }
      return;
    }

    if (aiCfg && aiCfg.provider === 'huggingface') {
      const hfModel = aiCfg.hf_model || 'Qwen/Qwen2.5-7B-Instruct';
      state.modelsAvailable = true;
      state.model = hfModel;
      modelSelect.disabled = false;
      create.disabled = !state.source;
      if (scanModelsBtn) scanModelsBtn.style.display = 'none';
      modelSelect.innerHTML = `<option value="${escapeHtml(hfModel)}">☁️ ${escapeHtml(hfModel)} (Hugging Face Cloud)</option>`;
      modelSelect.value = hfModel;
      $('#healthDot')?.classList.add('online');
      if ($('#healthText')) $('#healthText').textContent = `Cloud AI: ${hfModel}`;
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Cloud AI (Hugging Face)';
      modelRetries = MODEL_RETRY_LIMIT;
      if (modelRetryTimer) { clearTimeout(modelRetryTimer); modelRetryTimer = null; }
      return;
    }

    let models = d.models || [];

    if (!models.length) {
      try {
        const scanRes = await fetch('/api/models/scan', { method: 'POST', cache: 'no-store' });
        if (scanRes.ok) {
          const scanData = await scanRes.json();
          if (scanData.ok && scanData.models && scanData.models.length) {
            models = scanData.models;
            d.default_model = scanData.default || models[0];
          }
        }
      } catch (_) {}
    }

    modelSelect.innerHTML = '';

    if (models.length) {

      models.forEach(model => {
        const option =
          document.createElement('option');

        option.value = model;
        option.textContent = model;

        modelSelect.appendChild(option);
      });

      state.modelsAvailable = true;
      modelSelect.disabled = false;

      state.model =
        d.default_model ||
        d.model ||
        models[0];

      modelSelect.value = state.model;

      if (window.refreshModelHub) {
        window.refreshModelHub();
      }

      create.disabled = !state.source;

      $('#healthDot')?.classList.add('online');

      // Models are up: stop any pending retry loop.
      modelRetries = MODEL_RETRY_LIMIT;
      if (modelRetryTimer) {
        clearTimeout(modelRetryTimer);
        modelRetryTimer = null;
      }

      if ($('#healthText'))
        $('#healthText').textContent =
          `${models.length} local model${models.length === 1 ? '' : 's'} ready`;

      if ($('#statusPill'))
        $('#statusPill').innerHTML =
          '<span></span> Local AI ready';

      if (scanModelsBtn) scanModelsBtn.style.display = 'none';

    } else {
      let aiCfg = {};
      try {
        const cfgRes = await fetch('/api/models/config', { cache: 'no-store' });
        if (cfgRes.ok) aiCfg = await cfgRes.json();
      } catch (_) {}

      if (aiCfg && aiCfg.provider === 'groq') {
      const gModel = aiCfg.groq_model || 'openai/gpt-oss-120b';
      const gList = Array.isArray(aiCfg.available_groq_models) && aiCfg.available_groq_models.length
        ? aiCfg.available_groq_models
        : ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
      state.modelsAvailable = true;
      state.model = gModel;
      modelSelect.disabled = false;
      create.disabled = !state.source;
      if (scanModelsBtn) scanModelsBtn.style.display = 'none';
      modelSelect.innerHTML = gList.map(m => `<option value="${escapeHtml(m)}">⚡ ${escapeHtml(m)} (Groq Free)</option>`).join('');
      modelSelect.value = gModel;
      $('#healthDot')?.classList.add('online');
      if ($('#healthText')) $('#healthText').textContent = `Groq Cloud: ${gModel}`;
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Groq Cloud (Free)';
      modelRetries = MODEL_RETRY_LIMIT;
      if (modelRetryTimer) { clearTimeout(modelRetryTimer); modelRetryTimer = null; }
      return;
    }

    if (aiCfg && aiCfg.provider === 'premium' && aiCfg.premium_authorized) {
      const pModels = Array.isArray(aiCfg.premium_models) && aiCfg.premium_models.length
        ? aiCfg.premium_models
        : [{ id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen 2.5 72B Instruct' }];
      const pId = pModels[0].id || pModels[0];
      state.modelsAvailable = true;
      state.model = pId;
      modelSelect.disabled = false;
      create.disabled = !state.source;
      if (scanModelsBtn) scanModelsBtn.style.display = 'none';
      modelSelect.innerHTML = `<optgroup label="★ Premium Models (VIP)">` + pModels.map(m => `<option value="${escapeHtml(m.id || m)}">★ ${escapeHtml(m.label || m.id || m)}</option>`).join('') + `</optgroup>`;
      $('#healthDot')?.classList.add('online');
      if ($('#healthText')) $('#healthText').textContent = `Premium VIP: ${pId}`;
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Premium Models (VIP)';
      modelRetries = MODEL_RETRY_LIMIT;
      if (modelRetryTimer) { clearTimeout(modelRetryTimer); modelRetryTimer = null; }
      return;
    }

    if (aiCfg && aiCfg.provider === 'huggingface') {
        const hfModel = aiCfg.hf_model || 'Qwen/Qwen2.5-7B-Instruct';
        state.modelsAvailable = true;
        state.model = hfModel;
        modelSelect.disabled = false;
        create.disabled = !state.source;
        if (scanModelsBtn) scanModelsBtn.style.display = 'none';
        modelSelect.innerHTML = `<option value="${escapeHtml(hfModel)}">☁️ ${escapeHtml(hfModel)} (Hugging Face Cloud)</option>`;
        modelSelect.value = hfModel;
        $('#healthDot')?.classList.add('online');
        if ($('#healthText')) $('#healthText').textContent = `Cloud AI: ${hfModel}`;
        if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Cloud AI (Hugging Face)';
        modelRetries = MODEL_RETRY_LIMIT;
        if (modelRetryTimer) { clearTimeout(modelRetryTimer); modelRetryTimer = null; }
      } else {
        state.modelsAvailable = false;
        state.model = '';
        modelSelect.disabled = false;
        create.disabled = !state.source;

        if (scanModelsBtn) scanModelsBtn.style.display = 'inline-flex';

        modelSelect.innerHTML =
          '<option value="">⚡ Built-in Heuristic AI (No Ollama needed)</option>';

        if ($('#healthText'))
          $('#healthText').textContent =
            'Built-in Heuristic AI (Ollama offline)';

        if ($('#statusPill'))
          $('#statusPill').innerHTML =
            '<span></span> Heuristic Mode';

        _scheduleModelRetry();
      }
    }

  } catch (error) {

    console.error(
      '[Health] failed:',
      error
    );

    state.modelsAvailable = false;
    state.model = '';
    modelSelect.disabled = false;
    create.disabled = !state.source;

    if (scanModelsBtn) scanModelsBtn.style.display = 'inline-flex';

    modelSelect.innerHTML =
      '<option value="">⚡ Built-in Heuristic AI (No Ollama needed)</option>';

    if ($('#healthText'))
      $('#healthText').textContent =
        'Built-in Heuristic AI';

    if ($('#statusPill'))
      $('#statusPill').innerHTML =
        '<span></span> Heuristic Mode';

    _scheduleModelRetry();
  }
}

// Ollama usually needs a few seconds to answer on a cold start, and a single
// check at page load would otherwise leave Generate permanently disabled until
// the user happened to find the refresh button.
const MODEL_RETRY_LIMIT = 8;
window.loadHealth = typeof loadHealth === 'function' ? loadHealth : (typeof loadOptions === 'function' ? loadOptions : () => {});
let modelRetries = 0;
let modelRetryTimer = null;

function _scheduleModelRetry() {
  if (modelRetries >= MODEL_RETRY_LIMIT) return;
  if (modelRetryTimer) clearTimeout(modelRetryTimer);
  const delay = Math.min(1000 * (modelRetries + 1), 8000);
  modelRetryTimer = setTimeout(async () => {
    modelRetryTimer = null;
    modelRetries += 1;
    await loadOptions();
  }, delay);
}

function selectedBranding() {

  return {
    logo_enabled:
      $('#logoEnabled')?.checked || false,

    logo_path:
      state.logoServerPath ||
      state.logoPath ||
      $('#logoPath')?.value ||
      '',

    logo_position:
      $('#logoPosition')?.value ||
      'top-right',

    logo_size:
      +($('#logoSize')?.value || 8),

    logo_opacity:
      +($('#logoOpacity')?.value || 80),

    logo_margin:
      +($('#logoMargin')?.value || 40),

    logo_x:
      +($('#previewLogo')?.dataset?.x || 92) || 92,

    logo_y:
      +($('#previewLogo')?.dataset?.y || 8) || 8,

    logo_bg_remove:
      $('#logoBgRemove')?.checked || false,

    logo_bg_color:
      $('#logoBgColor')?.value || '#9B5CFF',

    logo_bg_similarity:
      +($('#logoBgSimilarity')?.value || 0.22) || 0.22,

    text_enabled:
      $('#textEnabled')?.checked || false,

    text:
      $('#overlayText')?.value || '',

    text_position:
      $('#textPosition')?.value ||
      'bottom-center',

    text_size:
      +($('#textSize')?.value || 6) || 6,

    text_color:
      $('#textColor')?.value ||
      '#FFFFFF',

    text_font:
      $('#textFont')?.value ||
      'Montserrat Extra Bold',

    text_bg_enabled:
      $('#textBgEnabled')?.checked ?? true,

    text_bg_color:
      $('#textBgColor')?.value ||
      '#000000',

    text_bg_opacity:
      +($('#textBgOpacity')?.value || 65) || 65,

    text_margin:
      +($('#textMargin')?.value || 110) || 110,

    text_x:
      +($('#previewText')?.dataset?.x || 50) || 50,

    text_y:
      +($('#previewText')?.dataset?.y || 75) || 75,

    watermark_text_enabled:
      $('#watermarkTextEnabled')?.checked || false,

    watermark_text:
      $('#watermarkTextInput')?.value || '',

    watermark_text_position:
      $('#watermarkTextPosition')?.value || 'center',

    watermark_text_size:
      +($('#watermarkTextSize')?.value || 6) || 6,

    watermark_text_opacity:
      +($('#watermarkTextOpacity')?.value || 35) || 35,

    watermark_text_angle:
      +($('#watermarkTextAngle')?.value || -20) || -20,

    watermark_text_color:
      $('#watermarkTextColor')?.value || '#FFFFFF',

    watermark_text_x:
      +($('#watermarkTextX')?.value || 50) || 50,

    watermark_text_y:
      +($('#watermarkTextY')?.value || 50) || 50,

    premium_captions:
      ($('#betaPremiumCaptions')?.checked ?? $('#premiumCaptionsToggle')?.checked ?? true),

    situational_cues:
      ($('#betaSituationalCues')?.checked ?? $('#situationalCuesToggle')?.checked ?? true),

    caption_preset:
      $('#betaCaptionPreset')?.value || $('#captionPresetSelect')?.value || 'center_seam',

    caption_accent:
      $('#betaCaptionAccent')?.value || $('#captionAccentSelect')?.value || 'dynamic'
  };
}

async function uploadVideoResilient(file, onProgress) {
  const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MB ArrayBuffer chunks (avoids Chromium >4GB Blob handle & keep-alive issues)
  if (!file || file.size <= 24 * 1024 * 1024) {
    const uploadForm = new FormData();
    uploadForm.append('video', file);
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0 && onProgress) onProgress(e.loaded, e.total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { resolve(JSON.parse(xhr.responseText)); } catch (err) { reject(err); }
        } else {
          try {
            const res = JSON.parse(xhr.responseText);
            reject(new Error(res.error || `Upload failed (${xhr.status})`));
          } catch { reject(new Error(`Upload failed with status ${xhr.status}`)); }
        }
      };
      xhr.onerror = () => reject(new Error('Network error uploading video.'));
      xhr.send(uploadForm);
    });
  }

  let jobId = '';
  let offset = 0;
  const total = file.size;
  while (offset < total) {
    const end = Math.min(total, offset + CHUNK_SIZE);
    const slice = file.slice(offset, end);
    const isLast = end >= total ? '1' : '0';
    let lastErr = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        const bodyBuf = await slice.arrayBuffer();
        const qs = new URLSearchParams({
          filename: file.name || 'video.mp4',
          offset: String(offset),
          is_last: isLast
        });
        if (jobId) qs.set('job_id', jobId);
        const resp = await fetch(`/api/upload-chunk?${qs.toString()}`, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: bodyBuf
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data.error) {
          throw new Error(data.error || `Chunk upload failed (${resp.status})`);
        }
        if (data.job_id) jobId = data.job_id;
        offset = end;
        if (onProgress) onProgress(offset, total);
        if (isLast === '1') return data;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        await new Promise(r => setTimeout(r, Math.min(4000, 500 * (attempt + 1))));
      }
    }
    if (lastErr) throw lastErr;
  }
  return { ok: true, job_id: jobId, filename: file.name };
}

async function start() {
  if (state.starting || create.disabled) return;
  state.starting = true;
  const origBtnHtml = create.innerHTML;

  // Adopt from betaState if user uploaded or imported video there
  if (!state.source && !state.jobId && typeof betaState !== 'undefined' && betaState.jobId) {
    state.jobId = betaState.jobId;
    state.source = { name: 'Video Project', size: 0, origin: 'youtube', jobId: betaState.jobId };
  } else if (!state.source && typeof betaState !== 'undefined' && betaState.sourceFile) {
    state.source = betaState.sourceFile;
  }

  create.disabled = true;
  create.innerHTML = '<span class="spinner-inline"></span> <span>Preparing Video…</span>';

  // If YouTube link is pasted in either tab, auto-import if not loaded yet
  if (!state.source && !state.jobId) {
    const rawUrl = (youtubeUrl?.value || $('#betaYtUrl')?.value || '').trim();
    if (rawUrl.includes('youtube.com/') || rawUrl.includes('youtu.be/')) {
      addLog('[YouTube] Importing video link before generating…');
      create.innerHTML = '<span class="spinner-inline"></span> <span>Importing YouTube Video…</span>';
      if (youtubeUrl) youtubeUrl.value = rawUrl;
      await importYouTube();
      if (!state.source && !state.jobId) {
        state.starting = false;
        create.disabled = false;
        create.innerHTML = origBtnHtml;
        return;
      }
    }
  }

  if (!state.source && !state.jobId) {
    state.starting = false;
    create.disabled = false;
    create.innerHTML = origBtnHtml;
    alert('Please upload a video or paste a YouTube link to generate Shorts.');
    if (drop) {
      drop.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return;
  }

  if (!state.modelsAvailable) {
    try { await loadOptions(); } catch { }
    if (!state.modelsAvailable) {
      addLog('[AI] Ollama offline: Using built-in candidate & audio density heuristics.');
      state.model = '';
    }
  }

  try {
    if (!state.jobId) {
      if (state.source && state.source.origin === 'youtube' && state.source.jobId) {
        state.jobId = state.source.jobId;
      } else if (state.source && (state.source.origin === 'android_native' || state.source.uri || window.AndroidBridge)) {
        state.jobId = state.source.jobId || ('mobile_job_' + Date.now());
        state.source.jobId = state.jobId;
        addLog('[Mobile] Processing local video: ' + (state.source?.name || 'native'));
      } else if (state.source instanceof File) {
        if (window.AndroidBridge && !window.CLIPPY_DESKTOP_CONNECTED) {
          state.jobId = 'mobile_job_' + Date.now();
          state.source.jobId = state.jobId;
          addLog('[Mobile] Video ready: ' + (state.source?.name || ''));
        } else {
        // Immediate visual feedback for long video uploads
        progressPanel.hidden = false;
        results.hidden = true;
        progressPanel.dataset.state = 'running';
        progressPanel.dataset.progress = '0';
        $('#progressTitle').textContent = 'Uploading Source Video…';
        $('#progressStatus').textContent = 'UPLOADING';
        $('#progressBar').style.width = '0%';
        $('#progressPercent').textContent = '0%';
        $('#stageIcon').textContent = '↑';
        $('#stageText').textContent = 'Transferring video file to Clipify AI workspace…';
        $('#subStage').textContent = `${state.source.name} (${formatBytes(state.source.size)})`;
        addLog(`[Upload] Uploading ${state.source.name} (${formatBytes(state.source.size)})…`);

        const uploadData = await uploadVideoResilient(state.source, (loaded, total) => {
          const pct = Math.min(99, Math.round((loaded / Math.max(1, total)) * 100));
          $('#progressBar').style.width = pct + '%';
          $('#progressPercent').textContent = pct + '%';
          $('#subStage').textContent = `${formatBytes(loaded)} / ${formatBytes(total)} (${pct}%)`;
          create.innerHTML = `<span class="spinner-inline"></span> <span>Uploading (${pct}%)…</span>`;
        });

        state.jobId = uploadData.job_id;
        addLog(`[Upload] Video ready as project ${state.jobId}`);
        }
      } else {
        throw Error('Could not find video project. Please re-select or re-import the video.');
      }
    }

    if (state.logoFile) {
      const logoForm = new FormData();
      logoForm.append('logo', state.logoFile);
      const logoResponse = await fetch(`/api/upload-logo/${state.jobId}`, { method: 'POST', body: logoForm });
      const logoData = await safeJson(logoResponse, 'Could not upload the logo.');
      if (!logoResponse.ok) throw Error(logoData.error || 'Could not upload the logo.');
      state.logoServerPath = logoData.path;
    }

  } catch (error) {
    addLog(`[Error] ${error.message}`);
    alert(error.message);
    create.disabled = false;
    create.innerHTML = origBtnHtml;
    return;
  }

  const form = new FormData();
  form.append('job_id', state.jobId);

  form.append(
    'mode',
    state.mode
  );

  form.append(
    'clips',
    $('#clips').value
  );

  form.append(
    'model',
    modelSelect.value
  );

  form.append(
    'font',
    fontSelect.value
  );

  form.append(
    'min_duration',
    minDuration.value
  );

  form.append(
    'max_duration',
    maxDuration.value
  );

  form.append(
    'trim_start',
    $('#betaTextStart')?.value || '0'
  );

  form.append(
    'trim_end',
    $('#betaTextEnd')?.value || '0'
  );

  form.append(
    'split_screen',
    ($('#splitScreenToggle')?.checked || $('#gamingSplitToggle')?.checked) ? '1' : '0'
  );

  form.append(
    'gaming_split',
    $('#gamingSplitToggle')?.checked ? '1' : '0'
  );

  form.append(
    'fast_whisper',
    $('#fastWhisperToggle')?.checked ? '1' : '0'
  );

  form.append(
    'use_existing_transcription',
    $('#useExistingTranscriptToggle')?.checked ? '1' : '0'
  );

  form.append(
    'premium_captions',
    ($('#betaPremiumCaptions')?.checked ?? $('#premiumCaptionsToggle')?.checked ?? true) ? '1' : '0'
  );

  form.append(
    'situational_cues',
    ($('#betaSituationalCues')?.checked ?? $('#situationalCuesToggle')?.checked ?? true) ? '1' : '0'
  );

  form.append(
    'caption_preset',
    $('#betaCaptionPreset')?.value || $('#captionPresetSelect')?.value || 'center_seam'
  );

  const selectedCapAccent = $('#betaCaptionAccent')?.value || $('#captionAccentSelect')?.value || 'dynamic';
  form.set('caption_accent', selectedCapAccent);

  const minW = Math.max(1, Math.min(8, parseInt($('#captionMinWords')?.value || 2, 10) || 2));
  const maxW = Math.max(minW, Math.min(12, parseInt($('#captionMaxWords')?.value || 4, 10) || 4));
  form.append('caption_min_words', String(minW));
  form.append('caption_max_words', String(maxW));
  if ($('#betaSplitRatio')?.value) {
    form.append('split_ratio', $('#betaSplitRatio').value);
  }
  const swapVal = ($('#createSwapSplitToggle')?.checked || window._clipifySwapSplit) ? '1' : '0';
  form.append('swap_split', swapVal);
  form.append('whole_gameplay', $('#wholeGameplayToggle')?.checked ? '1' : '0');
  if (($('#betaCaptionsToggle') && !$('#betaCaptionsToggle').checked) || ($('#createCaptionsToggle') && !$('#createCaptionsToggle').checked)) {
    form.append('disable_captions', '1');
    form.append('captions_enabled', '0');
  }
  const activeCreateLayout = $('#betaLayout')?.value || '';
  if (activeCreateLayout === 'blur_fill') {
    form.append('layout', 'blur_fill');
    form.set('split_screen', '0');
    form.set('gaming_split', '0');
  }

  form.append(
    'upscale_quality',
    $('#upscaleQuality')?.value || 'high'
  );

  const selectedCreateLang = $('#createLanguageSelect')?.value || 'auto';
  const selectedCaptionLang = $('#createCaptionLanguageSelect')?.value || 'en';
  form.append('language', selectedCreateLang);
  form.append('caption_language', selectedCaptionLang);

  form.append(
    'branding',
    JSON.stringify(selectedBranding())
  );

  if (window.captionPlaygroundState) {
    if (window.captionPlaygroundState.yPercent) {
      form.append('caption_y_pct', String(window.captionPlaygroundState.yPercent));
      form.append('caption_preset', 'custom');
      const marginV = Math.round(1920 * (100 - window.captionPlaygroundState.yPercent) / 100);
      form.append('caption_margin_v', String(marginV));
    }
    if (window.captionPlaygroundState.fontSize) {
      form.append('caption_font_size', String(window.captionPlaygroundState.fontSize));
    }
    if (window.captionPlaygroundState.styleId && !$('#betaCaptionAccent')?.dataset.userChanged && !$('#captionAccentSelect')?.dataset.userChanged) {
      form.set('caption_accent', window.captionPlaygroundState.styleId);
    } else if ($('#betaCaptionAccent')?.value || $('#captionAccentSelect')?.value) {
      form.set('caption_accent', $('#betaCaptionAccent')?.value || $('#captionAccentSelect')?.value || 'dynamic');
    }
  }

  const selectedFont = $('#fontSelect')?.value || 'Montserrat Extra Bold';
  if (selectedFont === 'none') {
    form.append('disable_captions', '1');
    form.append('captions_enabled', '0');
  }

  create.disabled = true;
  progressPanel.hidden = false;
  results.hidden = true;

  progressPanel.dataset.state = 'running';
  progressPanel.dataset.progress = '0';
  progressPanel.setAttribute('role', 'region');
  progressPanel.setAttribute('aria-live', 'polite');
  $('#progressTitle').textContent = 'Processing locally';
  $('#progressStatus').textContent = 'LIVE';
  $('#progressBar').style.width = '0%';
  $('#progressBar').setAttribute('aria-valuenow', '0');
  $('#progressPercent').textContent = '0%';
  $('#stageIcon').textContent = '\u25cc';
  $('#stageText').textContent = 'Preparing\u2026';
  $('#subStage').textContent = 'Clipify AI is working locally';
  renderPipelineSteps(0, false);

  addLog('[Start] Starting Clipify AI…');

  try {

    const r = await fetch(
      '/api/start',
      {
        method: 'POST',
        body: form
      }
    );

    const d = await safeJson(r, 'Could not start the job.');

    if (!r.ok)
      throw Error(
        d.error ||
        'Could not start the job.'
      );

    state.jobId = d.job_id;

    addLog(
      `[Start] Job ${state.jobId}`
    );

    await watchJob(state.jobId);

  } catch (error) {

    addLog(
      `[Error] ${error.message}`
    );

    alert(error.message);

    create.disabled = false;
    create.innerHTML = '<span>Generate Shorts</span><b>→</b>';
  } finally {
    state.starting = false;
  }
}

function renderPipelineSteps(progress, failed = false) {
  const helper = window.ClipifyPipelineStatus;
  if (!helper) return;
  const marks = { complete: '\u2713', active: '\u2026', failed: '!', pending: '\u00b7' };
  helper.stepStates(progress, failed).forEach(step => {
    const node = document.querySelector('[data-step="' + step.name + '"]');
    if (!node) return;
    node.dataset.state = step.state;
    const indicator = node.querySelector('.step-indicator');
    if (indicator) indicator.textContent = marks[step.state] || '';
  });
}

function setPipelineFailure(message) {
  state.running = false;
  state.starting = false;
  if (typeof create !== 'undefined' && create) {
    create.disabled = false;
    create.textContent = 'Generate Shorts';
  }
  if (progressPanel.dataset.state === 'error' || progressPanel.dataset.state === 'complete') return;
  const pct = Math.max(0, Math.min(100, Number(progressPanel.dataset.progress) || 0));
  const detail = window.ClipifyPipelineStatus
    ? window.ClipifyPipelineStatus.cleanFailure(message)
    : String(message || 'The pipeline stopped before a Short was created.').trim();
  progressPanel.dataset.state = 'error';
  progressPanel.setAttribute('role', 'alert');
  progressPanel.setAttribute('aria-live', 'assertive');
  $('#progressTitle').textContent = 'Processing failed';
  $('#progressPercent').textContent = pct ? ('Stopped at ' + pct + '%') : 'Stopped';
  $('#progressBar').setAttribute('aria-valuenow', String(pct));
  $('#stageIcon').textContent = '!';
  $('#stageText').textContent = 'No Short was created';
  $('#subStage').textContent = detail;
  $('#progressStatus').textContent = 'FAILED';
  renderPipelineSteps(pct, true);
}

function setPipelineComplete() {
  updateProgress({
    progress: 100,
    stage: 'Shorts ready',
    detail: 'Your finished Shorts are ready to review.'
  });
  progressPanel.dataset.state = 'complete';
  progressPanel.setAttribute('role', 'status');
  progressPanel.setAttribute('aria-live', 'polite');
  $('#progressTitle').textContent = 'Processing complete';
  $('#progressStatus').textContent = 'DONE';
  $('#stageIcon').textContent = '\u2713';
}

function updateProgress(d) {
  if (progressPanel.dataset.state === 'error' || progressPanel.dataset.state === 'complete') return;
  const pct = Math.max(0, Math.min(100, Number(d.progress) || 0));
  progressPanel.dataset.state = 'running';
  progressPanel.dataset.progress = String(pct);
  const bar = $('#progressBar');
  if (bar) {
    bar.style.width = pct + '%';
    bar.setAttribute('aria-valuenow', String(pct));
  }
  if ($('#progressPercent')) $('#progressPercent').textContent = String(pct) + '%';
  if ($('#progressTitle')) $('#progressTitle').textContent = 'Processing locally';
  if ($('#progressStatus')) $('#progressStatus').textContent = 'LIVE';
  if ($('#stageText')) $('#stageText').textContent = d.stage || 'Working...';
  if ($('#subStage')) $('#subStage').textContent = d.detail || '';
  if ($('#stageIcon')) $('#stageIcon').textContent = pct >= 100 ? '\u2713' : '\u2726';
  renderPipelineSteps(pct, false);
}

async function watchJob(jobId) {
  if (state.es) {
    try { state.es.close() } catch { }
  }
  let terminal = false;
  let stream = null;
  try {
    stream = new EventSource('/api/events/' + jobId);
    state.es = stream;
  } catch (err) {
    console.warn('[SSE] EventSource init failed, using polling fallback:', err);
  }

  // Dual-track resilient status polling fallback:
  // If EventSource drops, hangs, or runs in a restricted mobile WebView without SSE,
  // this polling loop queries /api/status/:id every 800ms to drive progress smoothly to 100%.
  const _seenPollLogs = new Set();
  const pollInterval = setInterval(async () => {
    if (terminal) {
      clearInterval(pollInterval);
      return;
    }
    try {
      const res = await fetch(`/api/status/${jobId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const d = await res.json();
      if (terminal) return;

      if (d && typeof d.progress === 'number') {
        updateProgress(d);
      }
      if (d && Array.isArray(d.events)) {
        d.events.forEach(evt => {
          if (evt && evt.kind === 'log' && evt.message && !_seenPollLogs.has(evt.message)) {
            _seenPollLogs.add(evt.message);
            addLog(evt.message);
          }
        });
      } else if (d && Array.isArray(d.logs)) {
        d.logs.forEach(msg => {
          if (msg && !_seenPollLogs.has(msg)) {
            _seenPollLogs.add(msg);
            addLog(msg);
          }
        });
      }

      if (d && (d.status === 'done' || d.status === 'complete')) {
        terminal = true;
        clearInterval(pollInterval);
        if (state.es) {
          try { state.es.close(); } catch (_) {}
          state.es = null;
        }
        setPipelineComplete();
        loadJobResult(jobId);
      } else if (d && (d.status === 'error' || d.status === 'failed')) {
        terminal = true;
        clearInterval(pollInterval);
        if (state.es) {
          try { state.es.close(); } catch (_) {}
          state.es = null;
        }
        const detail = d.detail || d.message || d.error || 'The pipeline stopped before a Short was created.';
        addLog('[Error] ' + detail);
        setPipelineFailure(detail);
        create.disabled = false;
        create.innerHTML = '<span>Generate Shorts</span><b>→</b>';
      }
    } catch (_) {}
  }, 800);

  if (stream) {
    stream.onmessage = event => {
      try {
        const d = JSON.parse(event.data);
        const failed = d.kind === 'error' || (d.kind === 'status' && d.status === 'error');
        const succeeded = (d.kind === 'complete' && d.pipeline === true) || d.kind === 'done' || (d.kind === 'status' && d.status === 'done');

        if (d.kind === 'log') {
          addLog(d.message);
          return;
        }
        if (failed) {
          const detail = d.detail || d.message || d.error || 'The pipeline stopped before a Short was created.';
          addLog('[Error] ' + detail);
          setPipelineFailure(detail);
          terminal = true;
          clearInterval(pollInterval);
          stream.close();
          if (state.es === stream) state.es = null;
          create.disabled = false;
          create.innerHTML = '<span>Generate Shorts</span><b>→</b>';
          return;
        }
        if (succeeded) {
          setPipelineComplete();
          terminal = true;
          clearInterval(pollInterval);
          stream.close();
          if (state.es === stream) state.es = null;
          loadJobResult(jobId);
          return;
        }
        if (d.kind === 'progress' || d.kind === 'status') updateProgress(d);
      } catch (error) {
        console.error('[SSE]', error);
      }
    };

    stream.onerror = () => {
      // SSE connection closed/errored: Close SSE handle, but DO NOT abort the job!
      // The pollInterval loop continues to poll /api/status/:id seamlessly.
      if (stream) {
        try { stream.close(); } catch (_) {}
        if (state.es === stream) state.es = null;
        stream = null;
      }
    };
  }
}

async function loadJobResult(jobId) {

  try {

    const r = await fetch(
      `/api/status/${jobId}`,
      { cache: 'no-store' }
    );

    const d = await r.json();

    if (!r.ok)
      throw Error(
        d.error ||
        'Could not load job result.'
      );

    const outputs =
      d.outputs ||
      d.output_files ||
      [];

    await loadResults(outputs, jobId);

    if (outputs.length) {

      await selectReview(jobId, outputs[0]);

      // Present all generated clips in the results view
      $('#results')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

      addLog(
        `[Done] ${outputs.length} Short(s) ready.`
      );

      // Automatically show Share & Publish options once clipping completes
      setTimeout(() => {
        if (window.openPublishModal) {
          window.openPublishModal(jobId, outputs[0]);
        }
      }, 700);

    } else {
      const errDetail = d.detail || d.error || 'No Short clips were produced. Check that the local AI/WhisperX runtime is available.';
      addLog('[Error] ' + errDetail);
      setPipelineFailure(errDetail);
      create.disabled = false;
      create.innerHTML = '<span>Generate Shorts</span><b>→</b>';
    }

  } catch (error) {

    addLog(
      `[Error] ${error.message}`
    );

    create.disabled = false;
    create.innerHTML = '<span>Generate Shorts</span><b>→</b>';
  }
}

async function fetchMetadata(job, file) {

  try {

    const r = await fetch(
      `/api/metadata/${job}/${encodeURIComponent(file)}`,
      { cache: 'no-store' }
    );

    if (!r.ok) return null;

    return await r.json();

  } catch {

    return null;
  }
}

function metadataMarkup(m) {

  if (!m) return '';

  const title =
    escapeHtml(m.title || '');

  const description =
    escapeHtml(m.description || '');

  const hashes =
    escapeHtml(
      (m.hashtags || []).join(' ')
    );

  const tags =
    escapeHtml(
      (m.tags || []).join(', ')
    );

  return `
    <div class="metadata-title">${title}</div>
    <div class="metadata-description">${description}</div>
    <div class="metadata-label">Hashtags</div>
    <div class="metadata-hashes">${hashes}</div>
    <div class="metadata-label">Tags</div>
    <small>${tags}</small>
    <div class="metadata-copy-actions">
      <button class="ghost" type="button" data-copy-field="title">Copy Title</button>
      <button class="ghost" type="button" data-copy-field="description">Copy Description</button>
      <button class="ghost" type="button" data-copy-field="hashtags">Copy Hashtags</button>
      <button class="ghost" type="button" data-copy-field="tags">Copy Tags</button>
    </div>
  `;
}

async function copyMetadataValue(value, button) {

  if (!value) return;

  try {

    if (navigator.clipboard?.writeText) {

      await navigator.clipboard.writeText(value);

    } else {

      const area =
        document.createElement('textarea');

      area.value = value;
      area.style.position = 'fixed';
      area.style.opacity = '0';

      document.body.appendChild(area);

      area.select();

      document.execCommand('copy');

      area.remove();
    }

    const label = button.textContent;

    button.textContent = 'Copied';

    setTimeout(
      () => button.textContent = label,
      1200
    );

  } catch (error) {

    console.error(
      '[Metadata] copy failed:',
      error
    );
  }
}

function bindMetadataCopyButtons(container, m) {

  const values = {
    title: String(m.title || ''),
    description: String(m.description || ''),
    hashtags: (m.hashtags || []).join(' '),
    tags: (m.tags || []).join(', ')
  };

  container
    .querySelectorAll('[data-copy-field]')
    .forEach(button =>
      button.addEventListener(
        'click',
        () => {
          copyMetadataValue(
            values[button.dataset.copyField],
            button
          );
        }
      )
    );
}

function renderOutputCarousel() {
  const featured = $('#featuredResult');
  if (!featured) return;
  if (!state.outputs.length) {
    featured.hidden = true;
    return;
  }
  if (typeof window.loadBetaOutputs === 'function' && state.jobId) {
    window.loadBetaOutputs(state.jobId);
  }

  const total = state.outputs.length;
  const currentFile = state.outputs[state.currentOutputIndex] || state.outputs[0];
  const src = resolveClipMediaUrl(state.jobId, currentFile);
  const title = currentFile.replace(/\.mp4$/i, '');

  featured.hidden = false;
  featured.classList.remove('featured-pop');
  void featured.offsetWidth;
  featured.classList.add('featured-pop');

  featured.innerHTML = `
    <div class="featured-carousel-shell">
      <button class="carousel-nav prev" type="button" aria-label="Previous clip" ${state.currentOutputIndex === 0 ? 'disabled' : ''}>‹</button>
      <div class="featured-video-shell">
        <video id="featuredVideo" controls playsinline preload="metadata" muted autoplay loop src="${src}?v=${Date.now()}"></video>
        <div class="featured-badge">${state.currentOutputIndex + 1} / ${total} · FINISHED SHORT</div>
      </div>
      <button class="carousel-nav next" type="button" aria-label="Next clip" ${state.currentOutputIndex === total - 1 ? 'disabled' : ''}>›</button>
    </div>
    <div class="featured-copy">
      <div class="featured-meta-row">
        <span class="kicker">JUST GENERATED</span>
        <span class="carousel-index">${state.currentOutputIndex + 1} / ${total}</span>
      </div>
      <h3 id="featuredTitle">${escapeHtml(title)}</h3>
      <p id="featuredMeta">1080 × 1920 · finished captions · optional branding</p>
      <p id="featuredDescription" style="margin:6px 0 10px;font-size:0.84rem;line-height:1.45;color:rgba(255,255,255,0.72);display:none;"></p>
      <div class="featured-dots" aria-label="Select clip">
        ${state.outputs.map((_, index) => `<button class="dot ${index === state.currentOutputIndex ? 'active' : ''}" type="button" aria-label="Go to clip ${index + 1}" data-index="${index}"></button>`).join('')}
      </div>
      <div class="featured-actions">
        <button class="primary" id="featuredReview" type="button"><span>✏️ Edit in Studio</span><b>→</b></button>
        <button class="secondary" id="featuredPublish" type="button" style="background:rgba(215,187,148,0.18);border:1px solid rgba(215,187,148,0.4);color:var(--text);border-radius:10px;padding:9px 18px;font-weight:600;cursor:pointer;"><span>🚀 Share / Publish</span></button>
        <a class="ghost" id="featuredDownload" href="${src}" download="${currentFile}">Download ↓</a>
        <button class="ghost" id="featuredNew" type="button">＋ New</button>
      </div>
    </div>
  `;

  const featuredVideo = $('#featuredVideo');
  const featuredReview = $('#featuredReview');
  const featuredDownload = $('#featuredDownload');

  if (featuredVideo) {
    featuredVideo.muted = true;
    featuredVideo.autoplay = true;
    featuredVideo.loop = true;
    featuredVideo.load();
    featuredVideo.play().catch(() => { });
  }

  featuredReview?.addEventListener('click', () => selectReview(state.jobId, currentFile));
  featured.querySelector('#featuredPublish')?.addEventListener('click', () => {
    if (window.openPublishModal) {
      window.openPublishModal(state.jobId, currentFile);
    }
  });
  featured.querySelector('#featuredNew')?.addEventListener('click', () => {
    $('#newBtn')?.click();
  });
  featuredDownload?.addEventListener('click', (event) => {
    event.preventDefault();
    window.location.href = `${src}?download=1`;
  });

  featured.querySelector('.carousel-nav.prev')?.addEventListener('click', () => {
    if (state.currentOutputIndex > 0) {
      state.currentOutputIndex -= 1;
      renderOutputCarousel();
    }
  });

  featured.querySelector('.carousel-nav.next')?.addEventListener('click', () => {
    if (state.currentOutputIndex < state.outputs.length - 1) {
      state.currentOutputIndex += 1;
      renderOutputCarousel();
    }
  });

  featured.querySelectorAll('.featured-dots .dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      state.currentOutputIndex = Number(dot.dataset.index || 0);
      renderOutputCarousel();
    });
  });

  featured.querySelector('.featured-video-shell')?.addEventListener('dblclick', () => selectReview(state.jobId, currentFile));

  const reviewFile = currentFile;
  const renderedJob = state.jobId;
  fetchMetadata(renderedJob, reviewFile).then((m) => {
    if (state.jobId !== renderedJob || state.outputs[state.currentOutputIndex] !== reviewFile) return;
    const titleEl = $('#featuredTitle');
    if (titleEl && m?.title) titleEl.textContent = m.title;
    const descEl = $('#featuredDescription');
    if (descEl && (m?.description || (Array.isArray(m?.hashtags) && m.hashtags.length))) {
      const tagsText = Array.isArray(m?.hashtags) && m.hashtags.length ? ` ${m.hashtags.join(' ')}` : '';
      descEl.textContent = `${m.description || ''}${tagsText}`.trim();
      descEl.style.display = 'block';
    }
    const metaEl = $('#featuredMeta');
    const selection = m?.selection || {};
    let timePrefix = '';
    if (m?.duration) {
      const dur = Math.round(m.duration);
      const dm = Math.floor(dur / 60);
      const ds = String(dur % 60).padStart(2, '0');
      timePrefix = `⏱️ ${dm}:${ds} (${dur}s) · `;
    }
    if (metaEl && selection.method === 'qwen' && selection.decision === 'reject') {
      metaEl.textContent = `${timePrefix}1080 × 1920 · Qwen (${selection.model || 'local model'}) rejected this clip · recovery used`;
    } else if (metaEl && selection.method === 'qwen' && selection.decision === 'keep') {
      metaEl.textContent = `${timePrefix}1080 × 1920 · Qwen (${selection.model || 'local model'}) selected this clip`;
    } else if (metaEl && selection.method === 'deterministic_fallback') {
      metaEl.textContent = `${timePrefix}1080 × 1920 · deterministic fallback · Qwen score unavailable`;
    } else if (metaEl) {
      metaEl.textContent = `${timePrefix}1080 × 1920 · finished captions · local render`;
    }
  });
}

async function loadResults(outputs, jobId = state.jobId) {

  state.jobId = jobId || state.jobId;
  state.outputs = outputs || [];
  state.currentOutputIndex = 0;

  grid.innerHTML = '';

  renderOutputCarousel();

  for (let i = 0; i < state.outputs.length; i++) {
    const file = state.outputs[i];
    const src = `/media/${state.jobId}/${encodeURIComponent(file)}`;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'result-thumb';
    card.dataset.index = String(i);
    card.innerHTML = `
      <video muted playsinline preload="metadata" src="${src}"></video>
      <span>${i + 1}</span>
    `;
    card.addEventListener('click', () => {
      state.currentOutputIndex = i;
      renderOutputCarousel();
    });
    grid.appendChild(card);
  }

  results.hidden = !state.outputs.length;

  if (state.outputs.length) {
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => $('#featuredVideo')?.focus({ preventScroll: true }), 450);
  }

  updateEditorClipSwitcher();
  create.disabled = false;
  create.innerHTML = '<span>Generate Shorts</span><b>→</b>';
  if (progressPanel) progressPanel.hidden = true;
  if (state.outputs.length && typeof loadProjects === 'function') {
    loadProjects().catch(() => {});
  }
}

function updateEditorClipSwitcher() {
  const switcher = $('#editorClipSwitcher');
  if (!switcher) return;
  if (!state.outputs || state.outputs.length <= 1) {
    switcher.hidden = true;
    switcher.innerHTML = '';
    return;
  }
  switcher.hidden = false;
  switcher.innerHTML = state.outputs.map((out, idx) => {
    const active = (out === state.reviewFile || (!state.reviewFile && idx === 0));
    return `<button type="button" class="editor-short-pill ${active ? 'active' : ''}" data-file="${out}" style="background:${active ? 'rgba(215,187,148,0.28)' : 'rgba(255,255,255,0.06)'};border:1px solid ${active ? 'var(--warm,#d6b388)' : 'rgba(190,176,159,0.3)'};color:var(--text);padding:6px 12px;border-radius:8px;font-size:0.8rem;font-weight:600;cursor:pointer;">Short #${idx + 1}</button>`;
  }).join('');
  switcher.querySelectorAll('button').forEach((btn, idx) => {
    const f = btn.dataset.file;
    if (f && state.jobId) {
      fetchMetadata(state.jobId, f).then((m) => {
        if (m && m.title) {
          const shortLabel = m.title.length > 34 ? m.title.slice(0, 33) + '…' : m.title;
          btn.textContent = shortLabel;
          btn.title = m.title;
        }
      });
    }
    btn.addEventListener('click', () => {
      if (f) selectReview(state.jobId, f);
    });
  });
}

function updateEditorFramingPreview() {
  const panX = +$('#editorPanX')?.value || 0;
  const panY = +$('#editorPanY')?.value || 0;
  const zoom = (+$('#editorZoom')?.value || 100) / 100;
  if ($('#editorPanXOut')) $('#editorPanXOut').textContent = (panX >= 0 ? `+${panX}%` : `${panX}%`);
  if ($('#editorPanYOut')) $('#editorPanYOut').textContent = (panY >= 0 ? `+${panY}%` : `${panY}%`);
  if ($('#editorZoomOut')) $('#editorZoomOut').textContent = `${zoom.toFixed(1)}x`;

  const video = $('#reviewVideo');
  if (video) {
    if (panX === 0 && panY === 0 && zoom === 1) {
      video.style.transform = 'none';
    } else {
      video.style.transform = `scale(${zoom}) translate(${panX * 0.3}%, ${panY * 0.3}%)`;
      video.style.transformOrigin = 'center center';
    }
  }
}

async function selectReview(job, file) {

  state.jobId = job;
  state.reviewFile = file;

  const src = typeof resolveClipMediaUrl === 'function'
    ? resolveClipMediaUrl(job, file)
    : `/media/${job}/${encodeURIComponent(file)}`;

  $('#reviewTitle').textContent = file;

  $('#reviewMeta').textContent =
    '1080 × 1920 · local render · post-render branding available';

  // Reset framing preview controls to automatic defaults
  if ($('#editorPanX')) $('#editorPanX').value = 0;
  if ($('#editorPanY')) $('#editorPanY').value = 0;
  if ($('#editorZoom')) $('#editorZoom').value = 100;
  if ($('#editorSplitRatio')) $('#editorSplitRatio').value = 50;
  updateEditorFramingPreview();
  updateEditorClipSwitcher();

  // The editor renders its primary actions twice (panel + footer). Both copies
  // must be wired, otherwise the visible one stays a dead href="#".
  editorDownloads().forEach(a => { a.href = src; a.hidden = false; });

  editorApplyButtons().forEach(b => b.disabled = false);

  const editorImg = $('#editorLogoImg');
  if (editorImg) {
    editorImg.removeAttribute('src');
    editorImg.style.display = 'none';
  }
  const editorPlaceholder = $('#editorLogoPlaceholder');
  if (editorPlaceholder) editorPlaceholder.style.display = 'none';

  state.editorLogoFile = null;
  state.editorLogoPath = null;

  if ($('#editorLogoEnabled')) $('#editorLogoEnabled').checked = false;
  if ($('#editorLogoPosition')) $('#editorLogoPosition').value = 'top-right';
  if ($('#editorLogoMargin')) $('#editorLogoMargin').value = 40;
  if ($('#editorLogoSize')) $('#editorLogoSize').value = 8;
  if ($('#editorLogoSizeOut')) $('#editorLogoSizeOut').textContent = '8%';
  if ($('#editorLogoOpacity')) $('#editorLogoOpacity').value = 80;
  if ($('#editorLogoOpacityOut')) $('#editorLogoOpacityOut').textContent = '80%';
  if ($('#editorLogo')) {
    $('#editorLogo').dataset.x = '92';
    $('#editorLogo').dataset.y = '8';
  }

  // Check if job already has a saved logo on server
  try {
    const testImg = new Image();
    testImg.onload = () => {
      state.editorLogoPath = `/api/logo/${job}`;
      if ($('#editorLogoEnabled')) $('#editorLogoEnabled').checked = true;
      editorPreviewUpdate();
    };
    testImg.src = `/api/logo/${job}?t=${Date.now()}`;
  } catch {}

  if ($('#editorTextEnabled')) $('#editorTextEnabled').checked = false;
  $('#editorTextValue').value = '';

  $('#editorLogo').dataset.x = '92';
  $('#editorLogo').dataset.y = '8';

  $('#editorText').dataset.x = '50';
  $('#editorText').dataset.y = '75';

  const m =
    await fetchMetadata(
      job,
      file
    );

  const meta =
    $('#editorMetadata');

  if (m) {

    meta.hidden = false;

    const selectionNote = $('#editorSelectionNote');
    const selection = m.selection || {};
    if (selectionNote) {
      selectionNote.hidden = true;
      selectionNote.textContent = '';
      selectionNote.dataset.decision = '';
      if (selection.method === 'qwen' && selection.decision === 'reject') {
        selectionNote.textContent = `Qwen (${selection.model || 'local model'}) marked this clip reject. It was retained by the older recovery policy after boundary and duration validation.`;
        selectionNote.dataset.decision = 'reject';
        selectionNote.hidden = false;
      } else if (selection.method === 'qwen' && selection.decision === 'keep') {
        selectionNote.textContent = `Selected by Qwen (${selection.model || 'local model'}); decision: keep.`;
        selectionNote.dataset.decision = 'keep';
        selectionNote.hidden = false;
      } else if (selection.method === 'deterministic_fallback') {
        selectionNote.textContent = 'Selected by deterministic fallback because no usable Qwen score was available.';
        selectionNote.dataset.decision = 'fallback';
        selectionNote.hidden = false;
      }
    }

    $('#reviewTitle').textContent =
      m.title || file;

    $('#editorMetaDescription').textContent =
      m.description ||
      m.title ||
      '';

    $('#editorMetaHashtags').textContent =
      (m.hashtags || []).join(' ');

    $('#editorMetaTags').textContent =
      'Tags: ' +
      (m.tags || []).join(', ');

  } else {

    meta.hidden = true;
  }

  navigateTo('editor');
  // Let the editor section become visible before asking Chromium to fetch media.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  $('#reviewEmpty').hidden = true;
  if (reviewPlayer) {
    reviewPlayer.load(src);
  } else {
    const video = $('#reviewVideo');
    video.hidden = false;
    video.src = src;
    video.load();
  }
  editorPreviewUpdate();
  if (typeof loadEditorCaptions === 'function') {
    loadEditorCaptions(state.jobId, state.reviewFile);
  }
}

let editorCaptionSegments = [];

function renderEditorCaptionsList() {
  const listEl = $('#editorCaptionsList');
  if (!listEl) return;
  if (!editorCaptionSegments.length) {
    listEl.innerHTML = '<small style="color:rgba(255,255,255,0.5);">No captions found for this clip. Click ＋ Line to add one.</small>';
    return;
  }
  listEl.innerHTML = '';
  editorCaptionSegments.forEach((seg, idx) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;background:#0d1117;border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:6px 8px;';

    const seekBtn = document.createElement('button');
    seekBtn.type = 'button';
    seekBtn.className = 'ghost';
    seekBtn.style.cssText = 'padding:3px 7px;font-size:0.72rem;white-space:nowrap;flex-shrink:0;';
    seekBtn.textContent = `▶ ${Number(seg.start || 0).toFixed(1)}s`;
    seekBtn.title = 'Jump video to this caption';
    seekBtn.onclick = () => {
      const v = $('#reviewVideo');
      if (v) { v.currentTime = Number(seg.start || 0); v.play?.().catch(() => {}); }
    };

    const textInp = document.createElement('input');
    textInp.type = 'text';
    textInp.value = seg.text || '';
    textInp.style.cssText = 'flex:1;min-width:0;height:30px;padding:0 8px;border-radius:6px;background:#161b22;border:1px solid rgba(255,255,255,0.14);color:#fff;font-size:0.8rem;';
    textInp.oninput = (e) => { editorCaptionSegments[idx].text = e.target.value; };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ghost';
    delBtn.style.cssText = 'padding:3px 7px;font-size:0.74rem;color:#fca5a5;flex-shrink:0;';
    delBtn.textContent = '✕';
    delBtn.onclick = () => {
      editorCaptionSegments.splice(idx, 1);
      renderEditorCaptionsList();
    };

    row.dataset.capIdx = String(idx);
    row.appendChild(seekBtn);
    row.appendChild(textInp);
    row.appendChild(delBtn);
    listEl.appendChild(row);
  });
  if (typeof syncEditorLiveCaptionOverlay === 'function') syncEditorLiveCaptionOverlay();
}

function syncEditorLiveCaptionOverlay() {
  const v = $('#reviewVideo');
  if (!v) return;
  const t = Number(v.currentTime || 0);
  const activeIdx = editorCaptionSegments.findIndex(s => t >= s.start && t <= s.end);
  document.querySelectorAll('#editorCaptionsList > div[data-cap-idx]').forEach(row => {
    row.classList.toggle('editor-caption-row-active', Number(row.dataset.capIdx) === activeIdx);
  });
}

(function bindEditorCaptionHighlight() {
  const v = $('#reviewVideo');
  if (v) {
    v.addEventListener('timeupdate', syncEditorLiveCaptionOverlay);
    v.addEventListener('seeked', syncEditorLiveCaptionOverlay);
    v.addEventListener('loadeddata', syncEditorLiveCaptionOverlay);
  }
})();

function syncEditorLiveCaptionOverlay() {
  const v = $('#reviewVideo');
  if (!v) return;
  const t = Number(v.currentTime || 0);
  const activeIdx = editorCaptionSegments.findIndex(s => t >= s.start && t <= s.end);
  document.querySelectorAll('#editorCaptionsList > div[data-cap-idx]').forEach(row => {
    row.classList.toggle('editor-caption-row-active', Number(row.dataset.capIdx) === activeIdx);
  });
}

(function bindEditorCaptionHighlight() {
  const v = $('#reviewVideo');
  if (v) {
    v.addEventListener('timeupdate', syncEditorLiveCaptionOverlay);
    v.addEventListener('seeked', syncEditorLiveCaptionOverlay);
    v.addEventListener('loadeddata', syncEditorLiveCaptionOverlay);
  }
})();

async function loadEditorCaptions(jobId, filename) {
  const statusEl = $('#editorCaptionsStatus');
  const listEl = $('#editorCaptionsList');
  if (!jobId || !filename || !listEl) return;
  if (statusEl) statusEl.textContent = 'Loading captions...';
  try {
    const r = await fetch(`/api/captions/${encodeURIComponent(jobId)}/${encodeURIComponent(filename)}`);
    const d = await r.json();
    if (d.ok && Array.isArray(d.segments)) {
      editorCaptionSegments = d.segments.map(s => ({ start: Number(s.start || 0), end: Number(s.end || 1), text: String(s.text || '') }));
      renderEditorCaptionsList();
      if (statusEl) statusEl.textContent = `${editorCaptionSegments.length} line(s) loaded`;
    } else {
      editorCaptionSegments = [];
      renderEditorCaptionsList();
      if (statusEl) statusEl.textContent = d.error || 'No captions found';
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = 'Could not load captions';
  }
}

$('#editorLoadCaptionsBtn')?.addEventListener('click', () => {
  if (state.jobId && state.reviewFile) loadEditorCaptions(state.jobId, state.reviewFile);
});

$('#editorAddCaptionBtn')?.addEventListener('click', () => {
  const v = $('#reviewVideo');
  const cur = v ? Number(v.currentTime || 0) : 0;
  editorCaptionSegments.push({ start: Number(cur.toFixed(2)), end: Number((cur + 2.0).toFixed(2)), text: 'New caption' });
  editorCaptionSegments.sort((a, b) => a.start - b.start);
  renderEditorCaptionsList();
});

$('#editorApplyCaptionsBtn')?.addEventListener('click', async () => {
  if (!state.jobId || !state.reviewFile) return;
  const btn = $('#editorApplyCaptionsBtn');
  const statusEl = $('#editorCaptionsStatus');
  if (btn) btn.disabled = true;
  if (statusEl) statusEl.textContent = 'Re-burning captions...';
  try {
    const r = await fetch(`/api/captions/${encodeURIComponent(state.jobId)}/${encodeURIComponent(state.reviewFile)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ segments: editorCaptionSegments }),
    });
    const d = await r.json();
    if (d.ok && d.url) {
      if (statusEl) statusEl.textContent = '✓ Captions updated!';
      if (reviewPlayer) reviewPlayer.load(d.url);
      else {
        const v = $('#reviewVideo');
        if (v) { v.src = d.url; v.load(); }
      }
      editorDownloads().forEach(a => { a.href = d.url; });
    } else {
      if (statusEl) statusEl.textContent = d.error || 'Failed to update captions';
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = 'Error saving captions';
  } finally {
    if (btn) btn.disabled = false;
  }
});

async function applyEditorBranding() {

  if (
    !state.jobId ||
    !state.reviewFile
  ) return;

  const b = {

    logo_enabled:
      $('#editorLogoEnabled')?.checked || false,

    logo_path:
      state.editorLogoPath || '',

    logo_position:
      $('#editorLogoPosition')?.value || 'custom',

    logo_size:
      +($('#editorLogoSize')?.value || 8),

    logo_opacity:
      +($('#editorLogoOpacity')?.value || 80),

    logo_margin:
      +($('#editorLogoMargin')?.value || 40),

    logo_x:
      +$('#editorLogo').dataset.x || 92,

    logo_y:
      +$('#editorLogo').dataset.y || 8,

    logo_bg_remove:
      $('#editorLogoBgRemove').checked,

    logo_bg_color:
      $('#editorLogoBgColor').value,

    logo_bg_similarity:
      .22,

    logo_bg_blend:
      .05,

    text_enabled:
      ($('#editorCaptionsToggle') ? $('#editorCaptionsToggle').checked : true) && $('#editorTextEnabled').checked,

    text:
      $('#editorTextValue').value,

    text_position:
      'custom',

    text_size:
      +$('#editorTextSize').value,

    text_color:
      $('#editorTextColor').value,

    text_bg_enabled:
      $('#editorTextBg').checked,

    text_bg_color:
      $('#editorTextBgColor').value,

    text_bg_opacity:
      +$('#editorTextBgOpacity').value,

    text_margin:
      110,

    text_x:
      +$('#editorText').dataset.x || 50,

    text_y:
      +$('#editorText').dataset.y || 75,

    framing: {
      pan_x: +$('#editorPanX')?.value || 0,
      pan_y: +$('#editorPanY')?.value || 0,
      zoom: (+$('#editorZoom')?.value || 100) / 100,
      split_ratio: +$('#editorSplitRatio')?.value || 50
    },
    upscale_quality: $('#editorUpscaleQuality')?.value || $('#upscaleQuality')?.value || 'high'
  };

  try {

    editorApplyButtons().forEach(b => {
      b.disabled = true;
      const span = b.querySelector('span');
      if (span) span.textContent = 'Rendering…';
    });

    if (state.editorLogoFile) {

      const fd = new FormData();

      fd.append(
        'logo',
        state.editorLogoFile
      );

      const ur =
        await fetch(
          '/api/upload-logo/' + state.jobId,
          {
            method: 'POST',
            body: fd
          }
        );

      const ud =
        await ur.json();

      if (!ur.ok)
        throw Error(
          ud.error ||
          'Logo upload failed'
        );

      b.logo_path = ud.path;
      if (!state.editorLogoPath || !state.editorLogoPath.startsWith('data:')) {
        state.editorLogoPath = ud.url || `/api/logo/${state.jobId}`;
      }
    }

    const r =
      await fetch(
        '/api/apply-branding/' + state.jobId,
        {
          method: 'POST',
          headers: {
            'Content-Type':
              'application/json'
          },
          body: JSON.stringify({
            filename: state.reviewFile,
            branding: b,
            font: $('#editorTextFont')?.value || fontSelect?.value || 'Arial'
          })
        }
      );

    const d =
      await r.json();

    if (!r.ok)
      throw Error(
        d.error ||
        'Branding render failed'
      );

    state.reviewFile = d.filename;

    const src =
      d.url +
      '?v=' +
      Date.now();

    if (reviewPlayer) reviewPlayer.load(src);
    else { $('#reviewVideo').src = src; $('#reviewVideo').load(); }

    editorDownloads().forEach(a => a.href = d.url);

    $('#reviewTitle').textContent =
      d.filename;

    addLog(
      '[Editor] ' +
      d.filename +
      ' created'
    );

    const m =
      await fetchMetadata(
        state.jobId,
        state.reviewFile
      );

    if (m) {

      $('#editorMetadata').hidden = false;

      $('#editorMetaDescription').textContent =
        m.description ||
        m.title ||
        '';

      $('#editorMetaHashtags').textContent =
        (m.hashtags || []).join(' ');

      $('#editorMetaTags').textContent =
        'Tags: ' +
        (m.tags || []).join(', ');
    }

    loadProjects();

  } catch (e) {

    alert(e.message);

  } finally {

    editorApplyButtons().forEach(b => {
      b.disabled = false;
      const span = b.querySelector('span');
      if (span) span.textContent = 'Apply to Finished Short';
    });
  }
}

editorApplyButtons().forEach(btn => btn.addEventListener('click', applyEditorBranding));

['#editorPanX', '#editorPanY', '#editorZoom', '#editorSplitRatio'].forEach(sel => {
  $(sel)?.addEventListener('input', updateEditorFramingPreview);
});

$('#resetFramingBtn')?.addEventListener('click', () => {
  if ($('#editorPanX')) $('#editorPanX').value = 0;
  if ($('#editorPanY')) $('#editorPanY').value = 0;
  if ($('#editorZoom')) $('#editorZoom').value = 100;
  if ($('#editorSplitRatio')) $('#editorSplitRatio').value = 50;
  updateEditorFramingPreview();
});

let _projectsCacheData = null;
let _projectsCacheMs = 0;
let _projectsLimit = 18;
window.invalidateClipifyProjectsCache = function () {
  _projectsCacheData = null;
  _projectsCacheMs = 0;
  try { window.AndroidBridge?.invalidateProjectsCache?.(); } catch (_) {}
};

async function loadProjects(force = false) {
  const now = Date.now();
  let d = (!force && _projectsCacheData && (now - _projectsCacheMs) < 15000) ? _projectsCacheData : null;
  if (!d) {
    const r = await fetch('/api/projects', { cache: 'no-store' });
    d = await r.json();
    _projectsCacheData = d;
    _projectsCacheMs = Date.now();
    window.__clipifyProjectsCache = d;
  }

  const list =
    $('#projectList');

  if (!list) return;
  list.innerHTML = '';

  const sel =
    $('#assetProject');

  if (sel)
    sel.innerHTML =
      '<option value="">Choose a project</option>';

  const visibleProjects = (d.projects || []).filter(x => x.outputs?.length || ['running', 'uploaded'].includes(x.status));
  const sliceToRender = visibleProjects.slice(0, _projectsLimit);

  if (sel) {
    visibleProjects.forEach(x => {
      sel.add(
        new Option(
          `${x.source || x.id} · ${x.outputs.length} Short(s)`,
          x.id
        )
      );
    });
  }

  sliceToRender.forEach(x => {

    const el =
      document.createElement('article');

    el.className =
      'project-card panel';
    const firstOutput = x.outputs?.[0];
    const firstMetadata = x.output_metadata?.[firstOutput] || {};
    const isStoryFolder = x.id === '_stories';
    const projectTitle = isStoryFolder ? 'Animated Stories' : (firstMetadata.title || x.name || x.source || x.id);
    const projectDescription = isStoryFolder
      ? `${x.outputs.length} saved animated story video(s) rendered locally.`
      : (firstMetadata.description || 'No description generated yet.');
    const rawTs = x.dateModified || (x.created_at ? x.created_at * 1000 : 0);
    const dateLabel = rawTs
      ? new Date(rawTs).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
      : (isStoryFolder ? 'Saved Stories' : (x.outputs?.length ? `${x.outputs.length} Short(s)` : 'Project'));
    const thumbUrl = firstOutput
      ? (typeof resolveClipMediaUrl === 'function'
          ? resolveClipMediaUrl(x.id, firstOutput)
          : `/media/${encodeURIComponent(x.id)}/${encodeURIComponent(firstOutput)}`)
      : '';
    const thumbWithFrame = thumbUrl && !thumbUrl.includes('#') ? `${thumbUrl}#t=0.5` : thumbUrl;
    const mediaHtml = firstOutput
      ? (x.thumbUrl
          ? `<div class="proj-row-media" role="button" tabindex="0" aria-label="Preview video"><img class="project-thumb" loading="lazy" decoding="async" alt="" src="${escapeHtml(x.thumbUrl)}" onerror="this.style.opacity='0.2';"><div class="proj-row-play"><span>▶</span></div></div>`
          : `<div class="proj-row-media" role="button" tabindex="0" aria-label="Preview video"><video class="project-thumb" muted playsinline preload="none" src="${escapeHtml(thumbWithFrame)}"></video><div class="proj-row-play"><span>▶</span></div></div>`)
      : `<div class="proj-row-media"><div class="project-thumb project-thumb-empty" style="display:flex;align-items:center;justify-content:center;color:#52525b;">✦</div></div>`;

    el.className = 'proj-row';
    el.innerHTML = `
      <div class="proj-row-date">
        <span>${escapeHtml(dateLabel)}</span>
        <span>${x.outputs.length} ${x.outputs.length === 1 ? 'Short' : 'Shorts'}</span>
      </div>
      <div class="proj-row-main">
        ${mediaHtml}
        <div class="proj-row-info">
          <div class="proj-copy-block">
            <div class="proj-row-title">${escapeHtml(projectTitle)}</div>
            <button type="button" class="proj-copy-btn proj-copy-title" aria-label="Copy title">Copy</button>
          </div>
          <div class="proj-copy-block">
            <div class="proj-row-desc">${escapeHtml(projectDescription)}</div>
            <button type="button" class="proj-copy-btn proj-copy-desc" aria-label="Copy description">Copy</button>
          </div>
          ${Array.isArray(x.published_platforms) && x.published_platforms.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">${x.published_platforms.map(p => `<span style="font-size:0.66rem;padding:2px 7px;border-radius:999px;background:rgba(74,222,128,0.14);border:1px solid rgba(74,222,128,0.35);color:#4ade80;">${escapeHtml(String(p).toUpperCase())}</span>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="proj-row-actions">
        <button type="button" class="proj-act-btn primary project-edit-btn">Edit</button>
        ${thumbUrl ? `<a class="proj-act-btn project-save-btn" href="${escapeHtml(thumbUrl)}${thumbUrl.includes('?') ? '&' : '?'}download=1" download>Save</a>` : `<button type="button" class="proj-act-btn" disabled>Save</button>`}
        <button type="button" class="proj-act-btn project-share">Publish</button>
        <button type="button" class="proj-act-btn danger project-delete">Delete</button>
      </div>
    `;

    const doCopy = (txt, btn) => {
      try { navigator.clipboard?.writeText(String(txt || '')); } catch (_) {}
      const orig = btn.textContent;
      btn.textContent = '✓';
      if (window.AndroidBridge && window.AndroidBridge.showToast) window.AndroidBridge.showToast('Copied to clipboard');
      setTimeout(() => { btn.textContent = orig; }, 1200);
    };
    el.querySelector('.proj-copy-title')?.addEventListener('click', (e) => { e.stopPropagation(); doCopy(projectTitle, e.currentTarget); });
    el.querySelector('.proj-copy-desc')?.addEventListener('click', (e) => { e.stopPropagation(); doCopy(projectDescription, e.currentTarget); });

    el.querySelector('.proj-row-media')?.addEventListener('click', async () => {
      if (!firstOutput) return;
      if (typeof window.openClipifyProjectPreviewModal === 'function') {
        window.openClipifyProjectPreviewModal({
          projectId: x.id,
          output: firstOutput,
          title: projectTitle,
          description: projectDescription,
          url: thumbUrl,
          duration: x.duration || 30
        });
      } else {
        await selectReview(x.id, firstOutput);
      }
    });

    el.querySelector('.project-edit-btn')?.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (firstOutput) await selectReview(x.id, firstOutput);
      else navigateTo('create');
    });

    el.querySelector('.project-share')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const output = x.outputs?.[0] || 'short_01.mp4';
      if (window.openPublishModal) {
        window.openPublishModal(x.id, output);
      }
    });

    el.querySelector('.project-delete').onclick = async () => {
      if (!confirm('Move this project to Recently deleted?')) return;
      const response = await fetch(`/api/projects/${x.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) { alert(data.error || 'Could not delete project.'); return; }
      if (window.invalidateClipifyProjectsCache) window.invalidateClipifyProjectsCache();
      await loadProjects(true);
      loadTrash();
    };

    list.appendChild(el);
    const divider = document.createElement('hr');
    divider.className = 'proj-row-divider';
    list.appendChild(divider);
  });

  if (visibleProjects.length > sliceToRender.length) {
    const remaining = visibleProjects.length - sliceToRender.length;
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'proj-act-btn';
    moreBtn.style.cssText = 'width:100%;height:40px;margin:10px 0 6px;border-radius:10px;';
    moreBtn.textContent = `Show more (${remaining} remaining)`;
    moreBtn.onclick = () => {
      _projectsLimit += 24;
      loadProjects(false);
    };
    list.appendChild(moreBtn);
  }

  if (!visibleProjects.length) {

    list.innerHTML =
      '<div class="empty-state">No projects yet. Generate your first Short.</div>';
  }
}

async function loadTrash() {
  const list = $('#trashList');
  if (!list) return;
  const response = await fetch('/api/projects/trash', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) { list.innerHTML = '<div class="empty-state">Could not load deleted projects.</div>'; return; }
  list.innerHTML = (data.projects || []).map(x => `
    <div class="trash-row">
      <div><b>${escapeHtml(x.name || x.id)}</b><small>${escapeHtml(x.id)}</small></div>
      <button class="ghost" data-restore="${escapeHtml(x.id)}">Restore</button>
    </div>`).join('') || '<div class="empty-state">No deleted projects.</div>';
  list.querySelectorAll('[data-restore]').forEach(button => button.onclick = async () => {
    const response = await fetch(`/api/projects/${encodeURIComponent(button.dataset.restore)}/restore`, { method: 'POST' });
    const result = await response.json();
    if (!response.ok) { alert(result.error || 'Could not restore project.'); return; }
    await loadProjects();
    loadTrash();
  });
}

async function loadAssets() {

  const id =
    $('#assetProject').value;

  if (!id) {

    $('#assetList').innerHTML =
      '<div class="empty-state">Choose a project to load assets.</div>';

    return;
  }

  const r =
    await fetch(
      '/api/assets/' + id
    );

  const d =
    await r.json();

  $('#assetList').innerHTML =
    (d.assets || [])
      .map(a => `

        <div class="asset-row">

          <span>
            ${a.kind === 'source' ? '🎬' : '✦'}
          </span>

          <div>

            <b>
              ${escapeHtml(a.name)}
            </b>

            <small>
              ${escapeHtml(a.kind)} ·
              ${formatBytes(a.size)}
            </small>

          </div>

          <a
            class="ghost"
            href="${a.url}"
            target="_blank"
          >
            Open
          </a>

        </div>

      `)
      .join('') ||
    '<div class="empty-state">No assets.</div>';
}

$('#refreshProjects')
  .onclick = loadProjects;

$('#refreshTrash')
  ?.addEventListener('click', loadTrash);

$('#refreshAssets')
  .onclick = loadAssets;

$('#assetProject')
  .onchange = loadAssets;

$('#newBtn')
  .onclick = () => {

    state.jobId = null;
    state.source = null;
    state.logoFile = null;
    state.logoPath = null;

    input.value = '';

    if (youtubeUrl)
      youtubeUrl.value = '';

    if (youtubeStatus)
      youtubeStatus.textContent = '';

    $('#logoInput').value = '';

    chip.hidden = true;
    results.hidden = true;
    progressPanel.hidden = true;
    create.disabled = true;

    location.hash = 'create';
  };

if (create) {
  create.addEventListener('click', () => {
    if (typeof window.clipifyRequireClipGate === 'function') {
      window.clipifyRequireClipGate(start);
    } else {
      start();
    }
  });
}

function navigateTo(id) {
  let target = id || 'create';
  const isMobileWebView = Boolean(window.AndroidBridge || window.location.protocol === 'file:');
  if (target === 'live') {
    if (!window.location.pathname.includes('live')) {
      window.location.href = isMobileWebView ? 'live.html' : '/live';
    }
    return;
  }
  if (target === 'narrate') {
    if (!window.location.pathname.includes('narrate')) {
      window.location.href = isMobileWebView ? 'narrate.html' : '/narrate';
    }
    return;
  }
  if (['support', 'promoters', 'campaigns', 'models', 'update', 'guide'].includes(target)) {
    // Ensure base section is visible so the main workspace is never pitch black behind modals
    const currentVisible = document.querySelector('.page-section.visible') || document.getElementById('create');
    if (currentVisible) {
      currentVisible.classList.add('visible');
      currentVisible.style.display = 'block';
    }
    if (target === 'models' && window.openModelHub) window.openModelHub();
    if (target === 'update' && window.openClipifyUpdate) window.openClipifyUpdate();
    if (target === 'guide' && window.startClipifyTour) window.startClipifyTour();
    if (target === 'support' && window.showSupportModal) window.showSupportModal();
    if (target === 'promoters' && window.showPromotersModal) window.showPromotersModal();
    if (target === 'campaigns' && window.showCampaignsModal) window.showCampaignsModal();
    return;
  }
  const scrollToEditor = (target === 'editor');
  if (scrollToEditor) {
    target = 'projects';
  }
  if (location.hash.slice(1) !== target) {
    location.hash = target;
  }
  const knownSection = document.getElementById(target);
  const activeSectionId = (knownSection && knownSection.classList.contains('page-section')) ? target : 'create';
  const targetSection = document.getElementById(activeSectionId);
  if (targetSection) {
    targetSection.style.display = 'block';
    targetSection.classList.add('visible');
  }
  $$('.page-section').forEach(s => {
    if (s.id !== activeSectionId) {
      s.classList.remove('visible');
      s.style.display = 'none';
    }
  });
  $$('[data-nav]').forEach(a =>
    a.classList.toggle('active', a.dataset.nav === activeSectionId)
  );
  if (window._edScrollTimer) { clearTimeout(window._edScrollTimer); window._edScrollTimer = null; }
  if (scrollToEditor) {
    window._edScrollTimer = setTimeout(() => {
      const projSec = document.getElementById('projects');
      if (!projSec || !projSec.classList.contains('visible')) return;
      const ed = document.getElementById('editor');
      if (ed) ed.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 120);
  }
  // Pause any currently playing video immediately so at most 0–1 decoder runs across sections
  try {
    document.querySelectorAll('video').forEach(v => {
      if (!v.paused) v.pause();
    });
  } catch (_) {}
  if (target === 'projects') {
    setTimeout(() => {
      loadProjects(false);
      if (typeof window.refreshProjectsHub === 'function') window.refreshProjectsHub();
      if (typeof renderEditorShortsTray === 'function') renderEditorShortsTray(false);
    }, 0);
  }
  if (target === 'sludge' && typeof window.initSludgeLazy === 'function') {
    setTimeout(() => window.initSludgeLazy(), 0);
  }
  if (target === 'storage') loadStorageConfig();
  if (target === 'stories' && typeof window.initAnimatedStoriesView === 'function') window.initAnimatedStoriesView();
  if (target === 'ai-video' && typeof window.initAiVideoCreation === 'function') window.initAiVideoCreation();
  if (target === 'vip' && typeof window.initVipView === 'function') window.initVipView();
  if (target === 'assets') loadProjects().then(loadAssets);
  if (target === 'trending') {
    if (typeof window.loadTrending === 'function') window.loadTrending();
  }
  if (target === 'autoclip') {
    if (typeof window.initAutoClippingView === 'function') window.initAutoClippingView();
  }
  if (target === 'promote') {
    if (typeof window.initPromoteClipsView === 'function') window.initPromoteClipsView();
  }
  if (window.scrollY > 120) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

window.navigateTo = navigateTo;

window.clipTrendingVideo = function(videoUrl) {
  if (!videoUrl) return;
  navigateTo('create');
  const ytInput = $('#youtubeUrl');
  if (ytInput) {
    ytInput.value = videoUrl;
    setTimeout(() => {
      if (typeof importYouTube === 'function') importYouTube();
    }, 200);
  }
};

window.clipTrendingLive = function(streamUrl) {
  if (!streamUrl) return;
  if (window.AndroidBridge || window.location.protocol === 'file:') {
    window.location.href = `live.html?stream_url=${encodeURIComponent(streamUrl)}`;
  } else {
    window.location.href = `/live?stream_url=${encodeURIComponent(streamUrl)}`;
  }
};

$('#navGuideLink')?.addEventListener('click', (e) => {
  e.preventDefault();
  const activeNav = document.querySelector('[data-nav].active')?.dataset?.nav;
  const h = (window.location.hash || '').replace('#', '').split('?')[0].toLowerCase();
  const ctx = activeNav || h || null;
  if (window.startClipifyTour) window.startClipifyTour(ctx);
});

$('#previewReview')?.addEventListener('click', (e) => {
  e.preventDefault();
  if (state.jobId && state.reviewFile) {
    selectReview(state.jobId, state.reviewFile);
  } else if (state.outputs && state.outputs.length) {
    selectReview(state.jobId, state.outputs[0]);
  } else {
    navigateTo('editor');
  }
});

async function handleOpenInput(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const btn = e?.currentTarget || $('#openInput');
  const originalText = btn ? btn.textContent : 'Open input';
  if (btn) btn.textContent = 'Opening…';

  try {
    const res = await fetch('/api/open-input-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: state.jobId || null })
    });
    const data = await res.json();
    if (data && data.opened) {
      if (btn) {
        btn.textContent = 'Opened ✓';
        setTimeout(() => { if (btn) btn.textContent = originalText; }, 2000);
      }
      return;
    }
  } catch (err) {
    console.warn('Native input folder open failed:', err);
  }

  if (btn) {
    btn.textContent = originalText;
  }
}

async function handleOpenOutput(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const btn = e?.currentTarget || $('#openOutput') || $('#openOutput2');
  const originalText = btn ? btn.textContent : 'Open output';
  if (btn) btn.textContent = 'Opening…';

  try {
    const res = await fetch('/api/open-output-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: state.jobId || null })
    });
    const data = await res.json();
    if (data && data.opened) {
      if (btn) {
        btn.textContent = 'Opened ✓';
        setTimeout(() => { if (btn) btn.textContent = originalText; }, 2000);
      }
      return;
    }
  } catch (err) {
    console.warn('Native folder open failed:', err);
  }

  if (btn) {
    btn.textContent = originalText;
  }

  // Graceful browser fallback: if in a remote/sandbox browser or explorer failed
  if (state.jobId && state.outputs?.[0]) {
    selectReview(state.jobId, state.outputs[0]);
  } else {
    navigateTo('projects');
  }
}

function bindNavigationControls() {
  const inp = $('#openInput');
  if (inp && !inp.dataset.wired) { inp.dataset.wired = '1'; inp.addEventListener('click', handleOpenInput); }
  const out1 = $('#openOutput');
  if (out1 && !out1.dataset.wired) { out1.dataset.wired = '1'; out1.addEventListener('click', handleOpenOutput); }
  const out2 = $('#openOutput2');
  if (out2 && !out2.dataset.wired) { out2.dataset.wired = '1'; out2.addEventListener('click', handleOpenOutput); }
  const stor = $('#openStorageBtn');
  if (stor && !stor.dataset.wired) {
    stor.dataset.wired = '1';
    stor.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigateTo('storage');
    });
  }
  document.querySelectorAll('.sidebar nav a[data-nav]').forEach(link => {
    if (link.dataset.navWired) return;
    link.dataset.navWired = '1';
    link.addEventListener('click', (e) => {
      const navTarget = link.dataset.nav;
      const href = link.getAttribute('href') || '';
      if (!navTarget || href === '/live' || href === '/narrate') return;
      if (href.startsWith('#')) {
        e.preventDefault();
        navigateTo(navTarget);
      }
    });
  });
}
bindNavigationControls();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bindNavigationControls);
}

window.addEventListener(
  'hashchange',
  () => {
    const searchParams = new URLSearchParams(location.search);
    const raw = location.hash.slice(1) || searchParams.get('section') || 'create';
    const id = raw.split('?')[0];
    navigateTo(id);

    const urlParams = new URLSearchParams(raw.includes('?') ? raw.slice(raw.indexOf('?')) : location.search);
    const videoParam = urlParams.get('video');
    const titleParam = urlParams.get('title') || 'Custom Short';
    if (id === 'editor' && videoParam) {
      if ($('#reviewEmpty')) $('#reviewEmpty').hidden = true;
      if (reviewPlayer) {
        reviewPlayer.load(videoParam);
      } else {
        const video = $('#reviewVideo');
        if (video) {
          video.hidden = false;
          video.src = videoParam;
          video.load();
        }
      }
      if ($('#reviewTitle')) $('#reviewTitle').textContent = titleParam;
      if ($('#reviewMeta')) $('#reviewMeta').textContent = '1080 × 1920 · live stream short · editor';
      editorDownloads().forEach(a => { a.href = videoParam; a.hidden = false; });
      editorApplyButtons().forEach(b => b.disabled = false);
      editorPreviewUpdate();
    }
  }
);

const initialHash = (location.hash.slice(1) || '').split('?')[0];
if (initialHash === 'live') {
  window.location.href = '/live';
} else if (initialHash === 'narrate') {
  window.location.href = '/narrate';
} else if (initialHash && document.getElementById(initialHash)) {
  try { navigateTo(initialHash); } catch (e) { console.warn(e); }
} else if (initialHash === 'models') {
  if (window.openModelHub) window.openModelHub();
} else if (initialHash === 'support') {
  try { navigateTo('create'); } catch (e) { }
  if (window.showSupportModal) setTimeout(() => window.showSupportModal(), 100);
} else if (initialHash === 'promoters') {
  try { navigateTo('create'); } catch (e) { }
  if (window.showPromotersModal) setTimeout(() => window.showPromotersModal(), 100);
} else {
  try { window.dispatchEvent(new Event('hashchange')); } catch (e) { console.warn(e); }
  try { navigateTo('create'); } catch (e) { console.warn(e); }
}
try { loadOptions(); } catch (e) { console.warn(e); }
if (initialHash === 'projects' || initialHash === 'assets' || initialHash === 'editor') {
  try { loadProjects(false); } catch (e) { console.warn(e); }
}
try { loadTrash(); } catch (e) { console.warn(e); }
try { updatePreview(); } catch (e) { console.warn(e); }
try { editorPreviewUpdate(); } catch (e) { console.warn(e); }

const revealSections = $$('.page-section');
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('reveal-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
  revealSections.forEach(section => revealObserver.observe(section));
} else {
  revealSections.forEach(section => section.classList.add('reveal-visible'));
}

// --- Social Publishing & MCP Integration ---
function initSocialPublishing() {
  const modal = $('#publishModal');
  const closeBtn = $('#closePublishModal');
  const cancelBtn = $('#cancelPublish');
  const form = $('#publishForm');
  const featuredPublish = $('#featuredPublish');
  const reviewPublish = $('#reviewPublish');
  const statusMsg = $('#publishStatusMsg');
  const accountStatusEl = $('#publishAccountStatus');
  const autoMetaBtn = $('#btnAutoGenerateMeta');
  const pubTabs = $$('.pub-tab');
  let cachedSocialAccounts = {};

  async function refreshPublishAccountStatus() {
    if (!accountStatusEl) return;
    const plat = ($('#publishPlatform')?.value || 'youtube').toLowerCase();
    if (plat === 'package') {
      accountStatusEl.innerHTML = `<span style="color:#a1a1aa;">Local zip/folder export (no account needed)</span>`;
      return;
    }
    try {
      const res = await fetch('/api/publish/accounts');
      const data = await res.json();
      cachedSocialAccounts = data.accounts || {};
    } catch (_) {
      cachedSocialAccounts = {};
    }
    const info = cachedSocialAccounts[plat];
    if (info && info.connected) {
      const label = info.account_name || info.channel_title || info.username || plat;
      accountStatusEl.innerHTML = `<span style="color:#4ade80;">● Connected: ${escapeHtml(label)}</span>`;
    } else if (plat === 'youtube' || plat === 'instagram') {
      accountStatusEl.innerHTML = `
        <span style="color:#fca5a5;">○ Not connected</span>
        <button type="button" id="btnModalConnectOAuth" style="background:#fafafa;color:#09090b;border:none;border-radius:6px;padding:4px 10px;font-size:0.76rem;font-weight:600;cursor:pointer;">Connect</button>
      `;
      $('#btnModalConnectOAuth')?.addEventListener('click', async () => {
        try {
          const r = await fetch(`/api/publish/oauth/${plat}/start`);
          const d = await r.json();
          if (!d.ok || !d.auth_url) {
            if (statusMsg) {
              statusMsg.style.display = 'block';
              statusMsg.style.background = 'rgba(239,68,68,0.15)';
              statusMsg.style.border = '1px solid rgba(239,68,68,0.4)';
              statusMsg.style.color = '#ef4444';
              statusMsg.textContent = d.error || `OAuth client credentials for ${plat} are not configured.`;
            }
            return;
          }
          window.open(d.auth_url, `clipify_oauth_${plat}`, 'width=560,height=680');
        } catch (err) {
          if (statusMsg) {
            statusMsg.style.display = 'block';
            statusMsg.style.color = '#ef4444';
            statusMsg.textContent = `OAuth error: ${err.message}`;
          }
        }
      });
    } else {
      accountStatusEl.innerHTML = `<span style="color:#a1a1aa;">Manual studio handoff (${plat})</span>`;
    }
  }

  window.addEventListener('message', (ev) => {
    if (ev?.data?.type === 'clipify:oauthDone') {
      refreshPublishAccountStatus();
    }
  });

  // Ensure modal is strictly hidden on initial page load
  if (modal) {
    modal.style.display = 'none';
    modal.hidden = true;
  }

  function isGenericPublishTitle(t) {
    const clean = String(t || '').trim().toLowerCase();
    return !clean || clean === 'media' || clean === 'video' || clean === 'output' || clean === 'short' || clean === 'clip';
  }

  function extractFilenameFromMediaRef(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'short_01.mp4';
    try {
      const m = s.match(/[?&]path=([^&#]+)/i);
      if (m && m[1]) {
        const decoded = decodeURIComponent(m[1]);
        const base = decoded.split(/[\\/]/).pop() || '';
        if (base) return base;
      }
    } catch (_) {}
    const clean = s.split('?')[0].split('#')[0];
    return clean.split(/[\\/]/).pop() || 'short_01.mp4';
  }

  function openPublish(jobId, filename, optionalTitle, optionalDescription) {
    if (!modal) return;
    const jId = jobId || state.jobId;
    const rawName = filename || state.outputs?.[state.currentOutputIndex] || state.reviewFile || 'short_01.mp4';
    if (!jId || !rawName) {
      alert('Please generate or select a Short first.');
      return;
    }
    const fName = extractFilenameFromMediaRef(rawName);
    const cleanOptTitle = String(optionalTitle || '').trim();
    const cleanOptDesc = String(optionalDescription || '').trim();
    const fallbackTitle = fName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const initialTitle = !isGenericPublishTitle(cleanOptTitle)
      ? cleanOptTitle
      : (!isGenericPublishTitle(fallbackTitle) ? fallbackTitle : 'Viral Short Highlight');
    $('#publishJobId').value = jId;
    $('#publishFilename').value = fName;
    $('#publishTitle').value = initialTitle;
    $('#publishDescription').value = cleanOptDesc || '#Shorts #ClipifyAI #Viral';
    if (statusMsg) { statusMsg.style.display = 'none'; statusMsg.textContent = ''; }

    fetchMetadata(jId, fName).then(meta => {
      if (meta && meta.title && !isGenericPublishTitle(meta.title)) {
        $('#publishTitle').value = meta.title;
      }
      if (meta && meta.description) {
        const hashtags = Array.isArray(meta.hashtags) ? meta.hashtags.join(' ') : (Array.isArray(meta.tags) ? meta.tags.map(t => t.startsWith('#') ? t : '#' + t).join(' ') : '#Shorts #ClipifyAI');
        const hasTagsInDesc = /#\w+/.test(String(meta.description));
        $('#publishDescription').value = hasTagsInDesc ? String(meta.description) : `${meta.description}\n\n${hashtags}`;
      }
    }).catch(() => { });

    refreshPublishAccountStatus();
    if (modal.parentElement !== document.body) {
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    modal.hidden = false;
  }

  autoMetaBtn?.addEventListener('click', async () => {
    const jobId = $('#publishJobId')?.value || '';
    const filename = $('#publishFilename')?.value || '';
    const title = $('#publishTitle')?.value || '';
    const platform = $('#publishPlatform')?.value || 'youtube';
    autoMetaBtn.disabled = true;
    autoMetaBtn.textContent = 'Generating...';
    try {
      const res = await fetch('/api/publish/metadata/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job_id: jobId, filename, title, platform })
      });
      const data = await res.json();
      if (data.ok) {
        if (data.title) $('#publishTitle').value = data.title;
        if (data.description) $('#publishDescription').value = data.description;
      }
    } catch (_) {
    } finally {
      autoMetaBtn.disabled = false;
      autoMetaBtn.textContent = 'Auto-Fill Metadata';
    }
  });

  function closePublish() {
    if (modal) {
      modal.style.display = 'none';
      modal.hidden = true;
    }
  }

  window.openPublishModal = openPublish;
  window.closePublishModal = closePublish;

  featuredPublish?.addEventListener('click', () => {
    const cur = state.outputs?.[state.currentOutputIndex] || state.reviewFile || 'short_01.mp4';
    openPublish(state.jobId, cur);
  });
  reviewPublish?.addEventListener('click', () => {
    const curFile = state.reviewFile || state.outputs?.[state.currentOutputIndex] || 'short_01.mp4';
    openPublish(state.jobId, curFile);
  });
  closeBtn?.addEventListener('click', closePublish);
  cancelBtn?.addEventListener('click', closePublish);

  pubTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      pubTabs.forEach(t => {
        t.classList.remove('active');
        t.style.background = '';
        t.style.border = '';
        t.style.color = '';
      });
      tab.classList.add('active');
      tab.style.background = '';
      tab.style.border = '';
      tab.style.color = '';
      const platform = tab.dataset.platform;
      $('#publishPlatform').value = platform;
      const submitBtn = $('#submitPublish span');
      if (submitBtn) {
        submitBtn.textContent = platform === 'package' ? 'Export Package' : `Publish to ${tab.textContent.trim()}`;
      }
      refreshPublishAccountStatus();
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const jobId = $('#publishJobId').value;
    const filename = $('#publishFilename').value;
    const platform = $('#publishPlatform').value;
    const title = $('#publishTitle').value.trim();
    const description = $('#publishDescription').value.trim();
    const privacy = $('#publishPrivacy').value;
    const submitBtn = $('#submitPublish');

    if (submitBtn) { submitBtn.disabled = true; submitBtn.querySelector('span').textContent = 'Publishing…'; }
    if (statusMsg) {
      statusMsg.style.display = 'block';
      statusMsg.style.background = 'rgba(215,187,148,0.12)';
      statusMsg.style.color = 'var(--text,#f3eadf)';
      statusMsg.textContent = `Preparing ${platform.toUpperCase()} distribution…`;
    }

    try {
      const resp = await fetch('/api/publish/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job_id: jobId, filename, platform, title, description, privacy })
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        if (data && data.needs_auth) refreshPublishAccountStatus();
        throw new Error(data.error || 'Publishing failed.');
      }
      if (typeof loadProjects === 'function') loadProjects();

      if (statusMsg) {
        statusMsg.style.background = 'rgba(74,222,128,0.15)';
        statusMsg.style.border = '1px solid rgba(74,222,128,0.4)';
        statusMsg.style.color = '#4ade80';
        if (data.status === 'published' && data.url) {
          statusMsg.innerHTML = `✓ Successfully published to ${platform}! <a href="${data.url}" target="_blank" style="color:#60a5fa;text-decoration:underline;margin-left:8px;">View Short ↗</a>`;
        } else if (data.status === 'manual_action_ready') {
          statusMsg.innerHTML = `✓ Ready to publish! ${data.message || ''} ${data.studio_url ? `<a href="${data.studio_url}" target="_blank" style="color:#60a5fa;text-decoration:underline;margin-left:8px;">Open Studio Upload ↗</a>` : ''}`;
        } else {
          statusMsg.innerHTML = `✓ Package exported to: <code>${data.export_directory || data.copy_file || 'social_export'}</code>`;
        }
      }
    } catch (err) {
      if (statusMsg) {
        statusMsg.style.background = 'rgba(239,68,68,0.15)';
        statusMsg.style.border = '1px solid rgba(239,68,68,0.4)';
        statusMsg.style.color = '#ef4444';
        statusMsg.textContent = `Error: ${err.message}`;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.querySelector('span').textContent = '🚀 Publish Now';
      }
    }
  });
}
initSocialPublishing();


// --- AI Model & Cloud Integration (Premium VIP + Groq Free + Ollama + Hugging Face) ---
function initAIModelManagement() {
  const tabPremium = $('#provTabPremium');
  const tabGroq = $('#provTabGroq');
  const tabOllama = $('#provTabOllama');
  const tabHf = $('#provTabHuggingFace');
  const tabOthers = $('#provTabOthers');
  const premPanel = $('#premiumConfigPanel');
  const premSelect = $('#premiumModelSelect');
  const premPill = $('#provPremiumPill');
  const groqPanel = $('#groqConfigPanel');
  const groqKeyInput = $('#groqKeyInput');
  const groqModelSelect = $('#groqModelSelect');
  const btnVerifyGroq = $('#btnVerifyGroqKey');
  const groqStatusMsg = $('#groqStatusMsg');
  const hfPanel = $('#hfConfigPanel');
  const othersPanel = $('#othersConfigPanel');
  const othersSelect = $('#othersProviderSelect');
  const othersStatusMsg = $('#othersStatusMsg');
  const btnManageOthers = $('#btnManageOthersInHub');
  const btnSetDefProv = $('#btnSetDefaultProvider');
  const ollamaRow = $('#ollamaDownloadRow');
  const hfTokenInput = $('#hfTokenInput');
  const hfModelSelect = $('#hfModelSelect');
  const btnVerifyHf = $('#btnVerifyHfToken');
  const hfStatusMsg = $('#hfStatusMsg');
  const btnDownloadOllama = $('#btnDownloadOllama');
  const ollamaInput = $('#ollamaDownloadInput');
  const dlProgress = $('#modelDlProgress');
  const dlBar = $('#dlProgressBar');
  const dlText = $('#dlStatusText');

  let currentProvider = 'ollama';
  let premiumAuthorized = false;

  function openVipUpgrade() {
    if (typeof window.showToast === 'function') window.showToast('VIP required to use Premium Models.');
    const vipNav = document.querySelector('[data-nav="vip"]');
    if (vipNav) vipNav.click();
    else if (typeof window.navigateTo === 'function') window.navigateTo('vip');
  }

  async function loadConfig() {
    try {
      const res = await fetch('/api/models/config');
      const data = await res.json();
      if (data.ok) {
        premiumAuthorized = !!data.premium_authorized;
        currentProvider = data.provider || 'ollama';
        if (currentProvider === 'premium' && !premiumAuthorized) currentProvider = 'ollama';
        if (premPill) premPill.textContent = premiumAuthorized ? 'VIP' : 'VIP 🔒';
        if (premSelect && Array.isArray(data.premium_models) && data.premium_models.length) {
          premSelect.innerHTML = '';
          data.premium_models.forEach((m) => premSelect.add(new Option(`★ ${m.label || m.id}`, m.id)));
        }
        if (groqModelSelect && Array.isArray(data.available_groq_models)) {
          groqModelSelect.innerHTML = '';
          data.available_groq_models.forEach((m) => groqModelSelect.add(new Option(m, m)));
          if (data.groq_model) groqModelSelect.value = data.groq_model;
        }
        if (groqKeyInput && data.groq_key_masked) groqKeyInput.value = data.groq_key_masked;
        if (hfModelSelect && data.hf_model) hfModelSelect.value = data.hf_model;
        if (hfTokenInput && data.hf_token_masked) hfTokenInput.value = data.hf_token_masked;
        if (othersSelect) {
          othersSelect.innerHTML = '';
          const list = Array.isArray(data.other_providers) ? data.other_providers : [];
          if (!list.length) {
            othersSelect.add(new Option('No custom providers yet — add in Models Hub', ''));
          } else {
            list.forEach((p) => othersSelect.add(new Option(`${p.name} · ${p.model_id}`, p.id)));
            if (data.active_other_id) othersSelect.value = data.active_other_id;
          }
        }
        updateUI();
      }
    } catch (_) { }
  }

  function updateUI() {
    [tabPremium, tabGroq, tabOllama, tabHf, tabOthers].forEach((t) => t?.classList.remove('active'));
    if (premPanel) premPanel.style.display = 'none';
    if (groqPanel) groqPanel.style.display = 'none';
    if (hfPanel) hfPanel.style.display = 'none';
    if (othersPanel) othersPanel.style.display = 'none';
    if (ollamaRow) ollamaRow.style.display = 'none';

    if (currentProvider === 'premium' && premiumAuthorized) {
      tabPremium?.classList.add('active');
      if (premPanel) premPanel.style.display = 'block';
      if ($('#healthText')) $('#healthText').textContent = 'VIP Models';
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> VIP Models';
    } else if (currentProvider === 'groq') {
      tabGroq?.classList.add('active');
      if (groqPanel) groqPanel.style.display = 'block';
      if ($('#healthText')) $('#healthText').textContent = 'Groq (Free Cloud)';
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Groq Cloud';
    } else if (currentProvider === 'huggingface') {
      tabHf?.classList.add('active');
      if (hfPanel) hfPanel.style.display = 'block';
      if ($('#healthText')) $('#healthText').textContent = 'Hugging Face';
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> HF Cloud Mode';
    } else if (currentProvider === 'others') {
      tabOthers?.classList.add('active');
      if (othersPanel) othersPanel.style.display = 'block';
      if ($('#healthText')) $('#healthText').textContent = 'Custom API (Others)';
      if ($('#statusPill')) $('#statusPill').innerHTML = '<span></span> Custom API';
    } else {
      tabOllama?.classList.add('active');
      if (ollamaRow) ollamaRow.style.display = 'block';
    }
  }

  tabOthers?.addEventListener('click', async () => {
    currentProvider = 'others';
    updateUI();
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'others', active_other_id: othersSelect?.value || '' })
      });
      window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: { provider: 'others' } }));
      if (window.loadHealth) window.loadHealth();
    } catch (_) { }
  });
  othersSelect?.addEventListener('change', async () => {
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'others', active_other_id: othersSelect.value })
      });
      window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: { provider: 'others' } }));
    } catch (_) { }
  });
  btnManageOthers?.addEventListener('click', () => {
    const modelsNav = document.querySelector('[data-nav="models"]');
    if (modelsNav) modelsNav.click();
  });
  btnSetDefProv?.addEventListener('click', async () => {
    try {
      const r = await fetch('/api/models/default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: currentProvider, other_id: othersSelect?.value || '' })
      });
      const d = await r.json();
      if (othersStatusMsg) {
        othersStatusMsg.textContent = d.ok ? `✓ Default engine set to ${currentProvider}.` : (d.error || 'Could not save default.');
      }
      if (d.ok) window.dispatchEvent(new CustomEvent('clipify:aiConfigChanged', { detail: { default_provider: currentProvider } }));
    } catch (_) { }
  });
  window.addEventListener('clipify:aiConfigChanged', () => { loadConfig(); });

  tabPremium?.addEventListener('click', async () => {
    if (!premiumAuthorized) {
      openVipUpgrade();
      return;
    }
    currentProvider = 'premium';
    updateUI();
    try {
      const r = await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'premium' })
      });
      if (r.status === 403) {
        currentProvider = 'ollama';
        updateUI();
        openVipUpgrade();
        return;
      }
      loadOptions();
      if (window.loadHealth) window.loadHealth();
    } catch (_) { }
  });

  tabGroq?.addEventListener('click', async () => {
    currentProvider = 'groq';
    updateUI();
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'groq', groq_model: groqModelSelect?.value || 'openai/gpt-oss-120b' })
      });
      loadOptions();
      if (window.loadHealth) window.loadHealth();
    } catch (_) { }
  });

  const btnToggleGroqVis = $('#btnToggleGroqKeyVis');
  btnToggleGroqVis?.addEventListener('click', () => {
    if (!groqKeyInput) return;
    const show = groqKeyInput.type === 'password';
    groqKeyInput.type = show ? 'text' : 'password';
    btnToggleGroqVis.textContent = show ? 'Hide' : 'Show';
  });

  groqModelSelect?.addEventListener('change', async () => {
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'groq', groq_model: groqModelSelect.value })
      });
      if (typeof loadOptions === 'function') await loadOptions();
    } catch (_) { }
  });

  btnVerifyGroq?.addEventListener('click', async () => {
    const api_key = groqKeyInput?.value.trim();
    if (!api_key) {
      if (groqStatusMsg) groqStatusMsg.textContent = 'Please paste a Groq API key (starts with gsk_).';
      return;
    }
    btnVerifyGroq.disabled = true;
    btnVerifyGroq.textContent = 'Connecting…';
    if (groqStatusMsg) groqStatusMsg.textContent = 'Validating key with api.groq.com…';
    try {
      const res = await fetch('/api/models/groq/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key, groq_model: groqModelSelect?.value || '' })
      });
      const data = await res.json();
      if (data.ok) {
        if (groqModelSelect && Array.isArray(data.models) && data.models.length) {
          groqModelSelect.innerHTML = '';
          data.models.forEach((m) => groqModelSelect.add(new Option(m, m)));
          if (data.groq_model) groqModelSelect.value = data.groq_model;
        }
        if (groqKeyInput && data.groq_key_masked) groqKeyInput.value = data.groq_key_masked;
        if (groqStatusMsg) {
          groqStatusMsg.innerHTML = `<span style="color:#4ade80;">✓ ${data.message || 'Connected to Groq Cloud (Free)'}</span>`;
        }
        if (typeof loadOptions === 'function') await loadOptions();
        if (window.loadHealth) window.loadHealth();
      } else if (groqStatusMsg) {
        groqStatusMsg.innerHTML = `<span style="color:#fca5a5;">✗ ${data.error || 'Connection failed'}</span>`;
      }
    } catch (err) {
      if (groqStatusMsg) groqStatusMsg.innerHTML = `<span style="color:#fca5a5;">✗ Network error: ${err.message}</span>`;
    } finally {
      btnVerifyGroq.disabled = false;
      btnVerifyGroq.textContent = 'Connect';
    }
  });

  tabOllama?.addEventListener('click', async () => {
    currentProvider = 'ollama';
    updateUI();
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'ollama' })
      });
      loadOptions();
      if (window.loadHealth) window.loadHealth();
    } catch (_) { }
  });

  tabHf?.addEventListener('click', async () => {
    currentProvider = 'huggingface';
    updateUI();
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'huggingface' })
      });
      if (window.loadHealth) window.loadHealth();
    } catch (_) { }
  });

  const btnToggleHfVis = $('#btnToggleHfTokenVis');
  btnToggleHfVis?.addEventListener('click', () => {
    if (!hfTokenInput) return;
    const show = hfTokenInput.type === 'password';
    hfTokenInput.type = show ? 'text' : 'password';
    btnToggleHfVis.textContent = show ? 'Hide' : 'Show';
  });

  hfModelSelect?.addEventListener('change', async () => {
    try {
      await fetch('/api/models/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'huggingface', hf_model: hfModelSelect.value })
      });
      if (typeof loadOptions === 'function') await loadOptions();
      if (window.loadHealth) window.loadHealth();
    } catch (_) { }
  });

  btnVerifyHf?.addEventListener('click', async () => {
    const token = hfTokenInput?.value.trim();
    if (!token) {
      if (hfStatusMsg) hfStatusMsg.textContent = 'Please paste a valid Hugging Face token (starts with hf_).';
      return;
    }
    btnVerifyHf.disabled = true;
    btnVerifyHf.textContent = 'Connecting…';
    if (hfStatusMsg) hfStatusMsg.textContent = 'Connecting to Hugging Face Inference Router…';
    try {
      const res = await fetch('/api/models/huggingface/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, hf_model: hfModelSelect?.value || '' })
      });
      const data = await res.json();
      if (data.ok) {
        if (hfModelSelect && data.hf_model) hfModelSelect.value = data.hf_model;
        if (hfStatusMsg) {
          if (data.billing_warning && data.warning) {
            hfStatusMsg.innerHTML = `<span style="color:#fbbf24;">⚠ ${data.warning}</span>`;
          } else {
            hfStatusMsg.innerHTML = `<span style="color:#4ade80;">✓ Connected as <b>${data.name}</b> • ${data.hf_model || 'HF Router'}</span>`;
          }
        }
        if ($('#healthDot')) $('#healthDot').classList.add('online');
        if ($('#healthText')) $('#healthText').textContent = `Cloud AI: ${data.hf_model || 'Hugging Face'}`;
        if (typeof loadOptions === 'function') await loadOptions();
        if (window.loadHealth) window.loadHealth();
      } else {
        if (hfStatusMsg) {
          hfStatusMsg.innerHTML = `<span style="color:#fca5a5;">✗ ${data.error || 'Connection failed'}</span>`;
        }
      }
    } catch (err) {
      if (hfStatusMsg) hfStatusMsg.innerHTML = `<span style="color:#fca5a5;">✗ Error: ${err.message}</span>`;
    } finally {
      btnVerifyHf.disabled = false;
      btnVerifyHf.textContent = 'Connect';
    }
  });

  const modelPresetSelect = $('#ollamaModelPresetSelect');
  modelPresetSelect?.addEventListener('change', () => {
    const val = modelPresetSelect.value;
    if (val && val !== 'custom') {
      if (ollamaInput) ollamaInput.value = val;
    } else if (val === 'custom') {
      if (ollamaInput) {
        ollamaInput.value = '';
        ollamaInput.focus();
      }
    }
  });

  let pollInterval = null;
  btnDownloadOllama?.addEventListener('click', async () => {
    const model = ollamaInput?.value.trim();
    if (!model) {
      alert('Please enter an Ollama model tag (e.g. qwen2.5:3b, llama3.2:3b).');
      return;
    }
    btnDownloadOllama.disabled = true;
    if (dlProgress) dlProgress.style.display = 'block';
    if (dlBar) dlBar.style.width = '0%';
    if (dlText) dlText.textContent = `Requesting pull of ${model}…`;

    try {
      const res = await fetch('/api/models/ollama/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model })
      });
      const data = await res.json();
      if (!data.ok) {
        alert(data.error || 'Failed to start download.');
        btnDownloadOllama.disabled = false;
        return;
      }
      pollInterval = setInterval(async () => {
        try {
          const sRes = await fetch('/api/models/ollama/download-status');
          const sData = await sRes.json();
          if (dlBar) dlBar.style.width = `${sData.percent || 0}%`;
          if (dlText) dlText.textContent = sData.status || 'Downloading…';
          if (!sData.active) {
            clearInterval(pollInterval);
            btnDownloadOllama.disabled = false;
            if (sData.percent === 100) {
              await loadOptions();
              if (ollamaInput) ollamaInput.value = '';
            } else if (sData.error) {
              alert(sData.error);
            }
          }
        } catch (_) { }
      }, 1200);
    } catch (err) {
      alert('Error initiating model pull: ' + err.message);
      btnDownloadOllama.disabled = false;
    }
  });

  loadConfig();
}

initAIModelManagement();
initWatermarkAndCaptionsUI();
initBetaTestingSection();

// --- Watermark & Caption UI Setup ---
function initWatermarkAndCaptionsUI() {
  const premToggle = $('#premiumCaptionsToggle');
  const premDrawer = $('#premiumCaptionDrawer');
  if (premToggle && premDrawer) {
    premToggle.addEventListener('change', () => {
      premDrawer.style.display = premToggle.checked ? 'block' : 'none';
    });
  }

  const wmToggle = $('#watermarkTextEnabled');
  const wmDrawer = $('#watermarkControlsDrawer');
  if (wmToggle && wmDrawer) {
    wmToggle.addEventListener('change', () => {
      wmDrawer.style.display = wmToggle.checked ? 'block' : 'none';
      updatePreview();
    });
  }

  const wmPos = $('#watermarkTextPosition');
  const wmCoords = $('#watermarkCustomCoords');
  if (wmPos && wmCoords) {
    wmPos.addEventListener('change', () => {
      wmCoords.style.display = wmPos.value === 'custom' ? 'grid' : 'none';
      updatePreview();
    });
  }

  const bindSlider = (sliderId, outId, suffix = '') => {
    const s = $(sliderId);
    const o = $(outId);
    if (s && o) {
      s.addEventListener('input', () => {
        o.textContent = s.value + suffix;
        updatePreview();
      });
    }
  };

  bindSlider('#watermarkTextOpacity', '#watermarkTextOpacityOut', '%');
  bindSlider('#watermarkTextAngle', '#watermarkTextAngleOut', '°');
  bindSlider('#watermarkTextSize', '#watermarkTextSizeOut', '%');
  bindSlider('#watermarkTextX', '#watermarkTextXOut', '%');
  bindSlider('#watermarkTextY', '#watermarkTextYOut', '%');

  ['#watermarkTextInput', '#watermarkTextColor', '#captionPresetSelect', '#captionAccentSelect'].forEach(sel => {
    $(sel)?.addEventListener('input', updatePreview);
  });
}

// --- Beta Testing Section Controller ---
function initBetaTestingSection() {
  const dropZone = $('#betaDropZone');
  const fileInput = $('#betaFileInput');
  const ytUrl = $('#betaYtUrl');
  const ytImportBtn = $('#betaYtImportBtn');
  const sourceInfo = $('#betaSourceInfo');
  const sourceName = $('#betaSourceName');
  const sourceMeta = $('#betaSourceMeta');
  const clearSource = $('#betaClearSource');
  const runBtn = $('#betaRunPipelineBtn');
  const progressBox = $('#betaProgressBox');
  const progressBar = $('#betaProgressBar');
  const progressPct = $('#betaProgressPct');
  const stageText = $('#betaStageText');
  const logBox = $('#betaLog');
  const resultVideo = $('#betaResultVideo');
  const placeholder = $('#betaPlaceholder');
  const clipSwitcher = $('#betaClipSwitcher');
  const downloadBtn = $('#betaDownloadBtn');
  const openInEditorBtn = $('#betaOpenInEditor');

  let betaState = window.betaState = {
    sourceFile: null,
    jobId: null,
    downloading: false,
    running: false,
    outputs: [],
    selectedClip: null,
  };

  const bindBetaSlider = (sliderId, outId, suffix = '') => {
    const s = $(sliderId);
    const o = $(outId);
    if (s && o) {
      s.addEventListener('input', () => { o.textContent = s.value + suffix; });
    }
  };
  bindBetaSlider('#betaWmOpacity', '#betaWmOpacityOut', '%');
  bindBetaSlider('#betaWmAngle', '#betaWmAngleOut', '°');

  // Draggable Split Screen Resizer
  const betaLayout = $('#betaLayout');
  const betaSplitRow = $('#betaSplitRatioRow');
  const betaSplitSlider = $('#betaSplitRatio');
  const betaSplitText = $('#betaSplitRatioText');
  const betaSplitOverlay = $('#betaSplitOverlay');
  const betaSplitTop = $('#betaSplitTop');
  const betaSplitBottom = $('#betaSplitBottom');
  const betaSplitHandle = $('#betaSplitHandle');
  const betaSplitBadge = $('#betaSplitBadge');
  const betaPreviewFrame = $('#betaPreviewFrame') || $('#previewFrame');

  function updateSplitRatioUI(pct) {
    pct = Math.round(Math.max(30, Math.min(70, pct)));
    if (betaSplitSlider) betaSplitSlider.value = pct;
    if (betaSplitText) betaSplitText.textContent = `Top ${pct}% / Bottom ${100 - pct}%`;
    if (betaSplitTop) betaSplitTop.style.height = `${pct}%`;
    if (betaSplitBottom) betaSplitBottom.style.height = `${100 - pct}%`;
    if (betaSplitHandle) betaSplitHandle.style.top = `${pct}%`;
    if (betaSplitBadge) betaSplitBadge.textContent = `⇕ Top ${pct}% · Bottom ${100 - pct}%`;
  }

  function syncBetaLayoutVisibility() {
    const splitMainOn = Boolean($('#splitScreenToggle')?.checked);
    const gamingSplitOn = Boolean($('#gamingSplitToggle')?.checked);
    const anySplitOn = splitMainOn || gamingSplitOn;
    const layoutAllows = !betaLayout || betaLayout.value !== 'normal';
    const isSplit = anySplitOn && layoutAllows;
    const swapped = Boolean(window._clipifySwapSplit);
    if (betaSplitRow) betaSplitRow.style.display = isSplit ? 'block' : 'none';
    if (betaSplitOverlay) betaSplitOverlay.style.display = isSplit ? 'flex' : 'none';
    if (betaSplitTop) {
      const topLbl = betaSplitTop.querySelector('.split-panel-label');
      if (topLbl) topLbl.textContent = gamingSplitOn ? (swapped ? '🎙️ Top: Camera' : '🎮 Top: Gameplay') : (swapped ? '👤 Top Panel (B)' : '👤 Top Panel');
    }
    if (betaSplitBottom) {
      const botLbl = betaSplitBottom.querySelector('.split-panel-label');
      if (botLbl) botLbl.textContent = gamingSplitOn ? (swapped ? '🎮 Bottom: Gameplay' : '🎙️ Bottom: Camera') : (swapped ? '👤 Bottom Panel (A)' : '👤 Bottom Panel');
    }
    const swapBtn = $('#betaSwapSplitBtn');
    if (swapBtn) {
      swapBtn.style.background = swapped ? 'rgba(129, 140, 248, 0.45)' : 'rgba(255,255,255,0.18)';
      swapBtn.style.borderColor = swapped ? 'rgba(165, 180, 252, 0.8)' : 'rgba(255,255,255,0.38)';
    }
  }

  const betaSwapBtn = $('#betaSwapSplitBtn');
  if (betaSwapBtn) {
    ['pointerdown', 'mousedown', 'touchstart'].forEach(ev => {
      betaSwapBtn.addEventListener(ev, (e) => { e.stopPropagation(); }, { passive: false });
    });
    betaSwapBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      window._clipifySwapSplit = !window._clipifySwapSplit;
      syncBetaLayoutVisibility();
    });
  }

  if (betaLayout) {
    betaLayout.addEventListener('change', syncBetaLayoutVisibility);
  }
  $('#splitScreenToggle')?.addEventListener('change', syncBetaLayoutVisibility);
  $('#gamingSplitToggle')?.addEventListener('change', syncBetaLayoutVisibility);
  syncBetaLayoutVisibility();

  const betaCapToggle = $('#betaCaptionsToggle');
  const createCapToggle = $('#createCaptionsToggle');
  const createCapStatus = $('#createCaptionsStatus');
  const betaCapBadge = $('#betaCaptionsBadge');
  const betaCapSettings = $('#betaCaptionsSettingsContainer');
  function syncCaptionTogglesUI(isEn) {
    if (betaCapToggle && betaCapToggle.checked !== isEn) betaCapToggle.checked = isEn;
    if (createCapToggle && createCapToggle.checked !== isEn) createCapToggle.checked = isEn;
    if (createCapStatus) {
      createCapStatus.textContent = isEn
        ? 'Captions ON — turn off for clean footage'
        : 'Captions OFF — exporting clean footage with no captions';
      createCapStatus.style.color = isEn ? '#a1a1aa' : '#ffffff';
    }
    if (betaCapBadge) {
      betaCapBadge.textContent = isEn ? 'ENABLED' : 'DISABLED';
      betaCapBadge.style.color = isEn ? '#ffffff' : '#71717a';
      betaCapBadge.style.background = isEn ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)';
      betaCapBadge.style.borderColor = isEn ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)';
    }
    if (betaCapSettings) {
      betaCapSettings.style.opacity = isEn ? '1' : '0.35';
      betaCapSettings.style.pointerEvents = isEn ? 'auto' : 'none';
    }
    if (fontSelect) {
      if (!isEn && fontSelect.value !== 'none') {
        fontSelect.dataset.prevFont = fontSelect.value;
        fontSelect.value = 'none';
      } else if (isEn && fontSelect.value === 'none') {
        fontSelect.value = fontSelect.dataset.prevFont || 'Montserrat Extra Bold';
      }
    }
  }
  if (betaCapToggle) {
    betaCapToggle.addEventListener('change', () => syncCaptionTogglesUI(betaCapToggle.checked));
  }
  if (createCapToggle) {
    createCapToggle.addEventListener('change', () => syncCaptionTogglesUI(createCapToggle.checked));
  }
  if (fontSelect) {
    fontSelect.addEventListener('change', () => {
      if (fontSelect.value === 'none') syncCaptionTogglesUI(false);
      else syncCaptionTogglesUI(true);
    });
  }

  if (betaSplitSlider) {
    betaSplitSlider.addEventListener('input', (e) => {
      updateSplitRatioUI(+e.target.value);
    });
  }

  if (betaSplitHandle && betaPreviewFrame) {
    let isDraggingSplit = false;

    const onSplitMove = (clientY) => {
      const rect = betaPreviewFrame.getBoundingClientRect();
      if (rect.height <= 0) return;
      const relativeY = clientY - rect.top;
      const pct = (relativeY / rect.height) * 100;
      updateSplitRatioUI(pct);
    };

    betaSplitHandle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      isDraggingSplit = true;
      betaSplitHandle.classList.add('dragging');
      document.body.style.cursor = 'row-resize';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDraggingSplit) return;
      e.preventDefault();
      onSplitMove(e.clientY);
    });

    window.addEventListener('mouseup', () => {
      if (isDraggingSplit) {
        isDraggingSplit = false;
        betaSplitHandle.classList.remove('dragging');
        document.body.style.cursor = '';
      }
    });

    // Touch support for mobile / touchscreens
    betaSplitHandle.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) {
        e.preventDefault();
        isDraggingSplit = true;
        betaSplitHandle.classList.add('dragging');
      }
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
      if (isDraggingSplit && e.touches && e.touches[0]) {
        e.preventDefault();
        onSplitMove(e.touches[0].clientY);
      }
    }, { passive: false });

    window.addEventListener('touchend', () => {
      if (isDraggingSplit) {
        isDraggingSplit = false;
        betaSplitHandle.classList.remove('dragging');
      }
    });
  }

  if (dropZone && fileInput) {
    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.style.borderColor = '#ffffff'; });
    dropZone.addEventListener('dragleave', () => { dropZone.style.borderColor = 'rgba(255,255,255,0.18)'; });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.style.borderColor = 'rgba(255,255,255,0.18)';
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleBetaFile(e.dataTransfer.files[0]);
      }
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        handleBetaFile(fileInput.files[0]);
      }
    });
  }

  async function handleBetaFile(file) {
    betaState.sourceFile = file;
    betaState.jobId = null;
    dropZone.style.display = 'none';
    sourceInfo.style.display = 'flex';
    sourceName.textContent = file.name;
    sourceMeta.textContent = `${(file.size / (1024 * 1024)).toFixed(1)} MB · Local Upload`;

    // Immediately show video in preview and reveal the dual-handle timeline trimmer under it!
    try {
      const objUrl = URL.createObjectURL(file);
      placeholder.style.display = 'none';
      if (betaSplitOverlay) betaSplitOverlay.style.display = 'none';
      resultVideo.style.display = 'block';
      resultVideo.src = objUrl;
      resultVideo.load();
      resultVideo.onloadedmetadata = () => {
        const dur = Math.round(resultVideo.duration || 0);
        const scrubber = $('#betaScrubberTimeline');
        if (scrubber) scrubber.style.display = 'block';
        if (betaTextEnd) betaTextEnd.value = dur.toFixed(1);
        syncTextOverlayStyles();
      };
    } catch (e) {
      console.warn('Could not preview local file:', e);
    }
  }

  if (clearSource) {
    clearSource.addEventListener('click', () => {
      betaState.sourceFile = null;
      betaState.jobId = null;
      dropZone.style.display = 'block';
      sourceInfo.style.display = 'none';
      if (fileInput) fileInput.value = '';
      placeholder.style.display = 'flex';
      resultVideo.style.display = 'none';
      resultVideo.src = '';
      const scrubber = $('#betaScrubberTimeline');
      if (scrubber) scrubber.style.display = 'none';
    });
  }

  const betaPlatBtns = document.querySelectorAll('#betaSourcePlatformGroup .beta-platform-pill');
  betaState.platform = betaState.platform || 'youtube';
  const platPlaceholders = {
    youtube: 'https://www.youtube.com/watch?v=...',
    twitch: 'https://www.twitch.tv/videos/...',
    kick: 'https://kick.com/video/...'
  };
  betaPlatBtns.forEach(pBtn => {
    pBtn.addEventListener('click', () => {
      const plat = pBtn.dataset.platform || 'youtube';
      betaState.platform = plat;
      betaPlatBtns.forEach(b => {
        const active = b === pBtn;
        b.classList.toggle('active', active);
        b.style.background = active ? '#ffffff' : 'rgba(255,255,255,0.05)';
        b.style.color = active ? '#050507' : 'rgba(255,255,255,0.82)';
        b.style.borderColor = active ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.16)';
      });
      if (ytUrl && platPlaceholders[plat]) ytUrl.placeholder = platPlaceholders[plat];
    });
  });

  if (ytImportBtn && ytUrl) {
    ytImportBtn.addEventListener('click', async () => {
      const url = ytUrl.value.trim();
      const plat = betaState.platform || 'youtube';
      const platLabel = plat.charAt(0).toUpperCase() + plat.slice(1);
      if (!url) return alert(`Enter a valid ${platLabel} URL first.`);
      ytImportBtn.disabled = true;
      ytImportBtn.textContent = 'Fetching...';
      betaState.downloading = true;
      if (runBtn) {
        runBtn.disabled = true;
        runBtn.textContent = `⏳ Downloading ${platLabel} video…`;
      }
      try {
        const qualityVal = parseInt($('#betaYtQuality')?.value || '4320', 10) || 4320;
        const res = await fetch('/api/import-youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, platform: plat, quality: qualityVal })
        });
        const data = await res.json();
        if (!res.ok || (!data.ok && !data.job_id)) throw new Error(data.error || `Failed to import ${platLabel} video`);
        const jobId = data.job_id;
        betaState.jobId = jobId;
        betaState.sourceFile = null;
        dropZone.style.display = 'none';
        sourceInfo.style.display = 'flex';
        sourceName.textContent = `Connecting to ${platLabel}...`;
        sourceMeta.textContent = `Project ${jobId} · Downloading...`;

        // Poll /api/status/${jobId} until uploaded or error
        await new Promise((resolve, reject) => {
          let pollCount = 0;
          const pollTimer = setInterval(async () => {
            pollCount++;
            try {
              const sr = await fetch(`/api/status/${jobId}`, { cache: 'no-store' });
              if (!sr.ok) return;
              const sd = await sr.json();
              if (sd.status === 'uploaded') {
                clearInterval(pollTimer);
                betaState.downloading = false;
                sourceName.textContent = sd.filename || 'YouTube Video';
                sourceMeta.textContent = `Project ${jobId} · Ready to Clip`;
                if (runBtn) {
                  runBtn.disabled = false;
                  runBtn.textContent = '⚡ Run Beta AI Pipeline';
                }

                // Show YouTube preview in Beta workspace and reveal timeline trimmer
                const mediaUrl = `/project-media/${encodeURIComponent(jobId)}/input/${encodeURIComponent(sd.filename || 'video.mp4')}`;
                placeholder.style.display = 'none';
                if (betaSplitOverlay) betaSplitOverlay.style.display = 'none';
                resultVideo.style.display = 'block';
                resultVideo.src = mediaUrl;
                resultVideo.load();
                resultVideo.onloadedmetadata = () => {
                  const dur = Math.round(resultVideo.duration || 0);
                  const scrubber = $('#betaScrubberTimeline');
                  if (scrubber) scrubber.style.display = 'block';
                  if (betaTextEnd) betaTextEnd.value = dur.toFixed(1);
                  syncTextOverlayStyles();
                };

                // Sync with main Create tab so switching tabs works seamlessly
                state.jobId = jobId;
                state.source = {
                  name: sd.filename || 'video.mp4',
                  size: 0,
                  origin: 'youtube',
                  jobId: jobId
                };
                if (create) create.disabled = false;
                const mainPrev = $('#sourcePreview');
                if (mainPrev) {
                  mainPrev.src = mediaUrl;
                  mainPrev.load();
                  mainPrev.hidden = false;
                }
                const mainPlace = $('.preview-placeholder');
                if (mainPlace) mainPlace.style.display = 'none';
                if (nameEl) nameEl.textContent = sd.filename;
                if (sizeEl) sizeEl.textContent = 'Downloaded locally';
                if (chip) chip.hidden = false;

                resolve();
              } else if (sd.status === 'error') {
                clearInterval(pollTimer);
                betaState.downloading = false;
                if (runBtn) {
                  runBtn.disabled = false;
                  runBtn.textContent = 'Run Beta AI Pipeline';
                }
                reject(new Error(sd.detail || sd.error || 'YouTube download failed'));
              } else {
                sourceName.textContent = sd.stage || 'Downloading YouTube video...';
                sourceMeta.textContent = `${sd.progress_indeterminate ? '…' : `${sd.progress || 0}%`} · ${sd.detail || 'Connecting...'}`;
              }
            } catch (err) {
              if (pollCount > 180) {
                clearInterval(pollTimer);
                betaState.downloading = false;
                if (runBtn) {
                  runBtn.disabled = false;
                  runBtn.textContent = 'Run Beta AI Pipeline';
                }
                reject(err);
              }
            }
          }, 1000);
        });
      } catch (err) {
        dropZone.style.display = 'block';
        sourceInfo.style.display = 'none';
        betaState.jobId = null;
        betaState.downloading = false;
        if (runBtn) {
          runBtn.disabled = false;
          runBtn.textContent = 'Run Beta AI Pipeline';
        }
        alert(err.message || 'Failed to import YouTube video');
      } finally {
        ytImportBtn.disabled = false;
        ytImportBtn.textContent = 'Fetch Link';
      }
    });
  }

  if (runBtn) {
    runBtn.addEventListener('click', async () => {
      if (betaState.downloading) {
        alert('YouTube video is still downloading. Please wait for the download to finish before running the pipeline.');
        return;
      }
      if (!betaState.sourceFile && !betaState.jobId) {
        if (state && state.jobId) {
          betaState.jobId = state.jobId;
        } else if ($('#videoInput')?.files?.[0]) {
          betaState.sourceFile = $('#videoInput').files[0];
        } else {
          alert('Please upload a video or fetch a YouTube link in Source above first.');
          return;
        }
      }
      runBtn.disabled = true;
      progressBox.style.display = 'block';
      progressBar.style.width = '3%';
      progressPct.textContent = '3%';
      stageText.textContent = 'Uploading / Preparing workspace...';
      logBox.textContent = '[Beta] Initializing run...\n';

      try {
        if (!betaState.jobId && betaState.sourceFile) {
          stageText.textContent = `Uploading ${betaState.sourceFile.name}… (0%)`;
          const upData = await uploadVideoResilient(betaState.sourceFile, (loaded, total) => {
            const pct = Math.min(99, Math.round((loaded / Math.max(1, total)) * 100));
            progressBar.style.width = pct + '%';
            progressPct.textContent = pct + '%';
            stageText.textContent = `Uploading ${betaState.sourceFile.name}… (${pct}%)`;
          });
          if (!upData.job_id) throw new Error(upData.error || 'Failed to upload video');
          betaState.jobId = upData.job_id;
          logBox.textContent += `[Upload] Created project ${betaState.jobId}\n`;
        }

        const layout = $('#betaLayout')?.value || 'gaming_split';
        const splitScreen = layout !== 'normal' ? '1' : '0';
        const gamingSplit = layout === 'gaming_split' ? '1' : '0';

        const captionsEnabled = $('#betaCaptionsToggle')?.checked ?? true;
        const selectedLanguage = $('#betaLanguageSelect')?.value || 'auto';

        const brandingPayload = {
          watermark_text_enabled: $('#betaWatermarkEnabled')?.checked || false,
          watermark_text: $('#betaWatermarkText')?.value || '',
          watermark_text_position: $('#betaWatermarkPosition')?.value || 'center',
          watermark_text_opacity: +($('#betaWmOpacity')?.value || 35),
          watermark_text_angle: +($('#betaWmAngle')?.value || -20),
          watermark_text_size: 6,
          watermark_text_color: '#FFFFFF',
          captions_enabled: captionsEnabled,
          disable_captions: !captionsEnabled,
          language: selectedLanguage,
          premium_captions: captionsEnabled && ($('#betaPremiumCaptions')?.checked ?? true),
          situational_cues: captionsEnabled && ($('#betaSituationalCues')?.checked ?? true),
          caption_preset: $('#betaCaptionPreset')?.value || 'center_seam',
          caption_accent: $('#betaCaptionAccent')?.value || 'dynamic',
          caption_min_words: Math.max(1, Math.min(8, parseInt($('#captionMinWords')?.value || 2, 10) || 2)),
          caption_max_words: Math.max(
            Math.max(1, Math.min(8, parseInt($('#captionMinWords')?.value || 2, 10) || 2)),
            Math.min(12, parseInt($('#captionMaxWords')?.value || 4, 10) || 4)
          ),
          upscale_quality: $('#upscaleQuality')?.value || 'ultra',
        };

        const splitRatioVal = parseInt($('#betaSplitRatio')?.value || 50);

        const startPayload = {
          job_id: betaState.jobId,
          mode: 'viral',
          clips: $('#betaClipsCount')?.value || 2,
          min_duration: Math.max(5, Math.min(180, +(minDuration?.value || 25))),
          max_duration: Math.max(5, Math.min(180, +(maxDuration?.value || 60))),
          trim_start: +(betaTextStart?.value || 0),
          trim_end: +(betaTextEnd?.value || 0),
          split_screen: splitScreen,
          gaming_split: gamingSplit,
          split_ratio: splitRatioVal,
          swap_split: window._clipifySwapSplit ? '1' : '0',
          fast_whisper: '1',
          branding: brandingPayload,
          captions_enabled: captionsEnabled,
          disable_captions: !captionsEnabled,
          language: selectedLanguage,
          caption_language: selectedLanguage,
          font: !captionsEnabled ? 'none' : 'Montserrat Extra Bold',
          premium_captions: captionsEnabled && ($('#betaPremiumCaptions')?.checked ?? true),
          situational_cues: captionsEnabled && ($('#betaSituationalCues')?.checked ?? true),
          caption_preset: $('#betaCaptionPreset')?.value || 'center_seam',
          caption_accent: $('#betaCaptionAccent')?.value || 'dynamic',
          caption_min_words: Math.max(1, Math.min(8, parseInt($('#captionMinWords')?.value || 2, 10) || 2)),
          caption_max_words: Math.max(
            Math.max(1, Math.min(8, parseInt($('#captionMinWords')?.value || 2, 10) || 2)),
            Math.min(12, parseInt($('#captionMaxWords')?.value || 4, 10) || 4)
          ),
          upscale_quality: $('#upscaleQuality')?.value || 'ultra',
        };

        if (window.captionPlaygroundState) {
          if (window.captionPlaygroundState.yPercent) {
            const yPct = window.captionPlaygroundState.yPercent;
            startPayload.caption_y_pct = yPct;
            startPayload.caption_preset = 'custom';
            startPayload.caption_margin_v = Math.round(1920 * (100 - yPct) / 100);
            brandingPayload.caption_preset = 'custom';
            brandingPayload.caption_margin_v = Math.round(1920 * (100 - yPct) / 100);
          }
          if (window.captionPlaygroundState.fontSize) {
            startPayload.caption_font_size = window.captionPlaygroundState.fontSize;
            brandingPayload.caption_font_size = window.captionPlaygroundState.fontSize;
          }
          if (window.captionPlaygroundState.styleId) {
            startPayload.caption_accent = window.captionPlaygroundState.styleId;
            brandingPayload.caption_accent = window.captionPlaygroundState.styleId;
          }
        }

        const startRes = await fetch('/api/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(startPayload)
        });
        const startData = await startRes.json();
        if (!startRes.ok || !startData.ok) throw new Error(startData.error || 'Failed to start pipeline');

        logBox.textContent += `[Pipeline] Job ${betaState.jobId} started with Premium Captions & Watermark...\n`;

        let terminal = false;
        let pollTimer = null;

        const updateBetaUI = (info) => {
          if (!info) return;
          const rawProg = info.progress !== undefined ? info.progress : (info.message && info.message.progress);
          if (rawProg !== undefined) {
            const pct = Math.min(100, Math.max(0, parseInt(rawProg)));
            progressBar.style.width = `${pct}%`;
            progressPct.textContent = `${pct}%`;
          }
          const stage = info.stage || (info.message && info.message.stage);
          if (stage) stageText.textContent = stage;
          const detail = info.detail || (info.message && info.message.detail);
          if (detail && detail !== stage) stageText.title = detail;
        };

        const onFinished = () => {
          if (terminal) return;
          terminal = true;
          if (pollTimer) clearInterval(pollTimer);
          try { sse.close(); } catch (_) {}
          progressBar.style.width = '100%';
          progressPct.textContent = '100%';
          stageText.textContent = 'Finished rendering all Shorts!';
          runBtn.disabled = false;
          loadBetaOutputs(betaState.jobId);
        };

        const onError = (msg) => {
          if (terminal) return;
          terminal = true;
          if (pollTimer) clearInterval(pollTimer);
          try { sse.close(); } catch (_) {}
          runBtn.disabled = false;
          stageText.textContent = 'Pipeline stopped';
          logBox.textContent += `[Error] ${msg || 'Pipeline stopped before completion.'}\n`;
        };

        const sse = new EventSource(`/api/events/${betaState.jobId}`);
        sse.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            const kind = data.kind || data.type;

            if (kind === 'log') {
              const line = data.message || data.text || '';
              if (line) {
                logBox.textContent += `${line}\n`;
                logBox.scrollTop = logBox.scrollHeight;
              }
              return;
            }

            if (kind === 'progress' || kind === 'status') {
              updateBetaUI(data);
              if (data.status === 'done' || data.status === 'complete') {
                onFinished();
              } else if (data.status === 'error') {
                onError(data.detail || data.message);
              }
              return;
            }

            if (kind === 'complete' || kind === 'done') {
              onFinished();
              return;
            }

            if (kind === 'error') {
              onError(data.message || data.detail);
              return;
            }
          } catch (_) {}
        };

        sse.onerror = () => {
          if (terminal) return;
        };

        // Resilient polling backup: polls status every 1.5 seconds so UI is never stuck
        pollTimer = setInterval(async () => {
          if (terminal) return;
          try {
            const res = await fetch(`/api/status/${betaState.jobId}`, { cache: 'no-store' });
            if (!res.ok) return;
            const statusData = await res.json();
            updateBetaUI(statusData);
            if (statusData.status === 'done') {
              onFinished();
            } else if (statusData.status === 'error') {
              onError(statusData.detail || statusData.error);
            }
          } catch (_) {}
        }, 1500);

      } catch (err) {
        alert(err.message);
        runBtn.disabled = false;
        stageText.textContent = 'Run failed';
      }
    });
  }

  async function loadBetaOutputs(jobId) {
    try {
      betaState.jobId = jobId;
      const res = await fetch(`/api/status/${jobId}`, { cache: 'no-store' });
      const data = await res.json();
      const outputs = data.outputs || [];
      if (!outputs.length) {
        if (logBox) logBox.textContent += '[Warning] No outputs returned.\n';
        return;
      }
      betaState.outputs = outputs;
      if (!clipSwitcher) return;
      clipSwitcher.innerHTML = '';
      outputs.forEach((filename, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ghost ${idx === 0 ? 'active' : ''}`;
        btn.style.padding = '5px 12px';
        btn.style.fontSize = '0.78rem';
        btn.textContent = `Short #${idx + 1}`;
        fetchMetadata(jobId, filename).then(m => {
          if (m && m.title) {
            const shortLabel = m.title.length > 30 ? m.title.slice(0, 29) + '…' : m.title;
            const durSuffix = m.duration ? ` (${Math.floor(Math.round(m.duration) / 60)}:${String(Math.round(m.duration) % 60).padStart(2, '0')})` : '';
            btn.textContent = `${shortLabel}${durSuffix}`;
            btn.title = `${m.title}${m.duration ? ` · ${m.duration}s` : ''}`;
          } else if (m && m.duration) {
            const mSec = Math.round(m.duration);
            const mMin = Math.floor(mSec / 60);
            const sSec = String(mSec % 60).padStart(2, '0');
            btn.textContent = `Short #${idx + 1} (${mMin}:${sSec})`;
          }
        });
        btn.addEventListener('click', () => {
          $$('#betaClipSwitcher button').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          playBetaClip(jobId, filename);
        });
        clipSwitcher.appendChild(btn);
      });

      playBetaClip(jobId, outputs[0]);
    } catch (err) {
      if (logBox) logBox.textContent += `[Error] Failed to fetch job outputs: ${err.message}\n`;
    }
  }
  window.loadBetaOutputs = loadBetaOutputs;

  window.loadProExportIntoCreate = function (jobId, mediaUrl, filename) {
    if (!jobId) return;
    state.jobId = jobId;
    state.source = { name: filename || 'pro_edited.mp4', size: 0, origin: 'pro_editor', jobId };
    betaState.jobId = jobId;
    betaState.sourceFilename = filename || 'pro_edited.mp4';
    if (mediaUrl && (mediaUrl.startsWith('file://') || mediaUrl.startsWith('/storage/') || mediaUrl.startsWith('/data/'))) {
      window._lastAndroidUri = mediaUrl.startsWith('file://') ? mediaUrl.slice(7) : mediaUrl;
    }
    if (create) create.disabled = false;
    const mainPrev = $('#sourcePreview');
    if (mainPrev && mediaUrl) {
      mainPrev.src = mediaUrl;
      mainPrev.load();
      mainPrev.hidden = false;
    }
    const resVid = $('#betaResultVideo');
    if (resVid) {
      resVid.style.display = 'none';
      resVid.src = '';
    }
    const mainPlace = $('.preview-placeholder');
    if (mainPlace) mainPlace.style.display = 'none';
    if (nameEl) nameEl.textContent = filename || 'pro_edited.mp4';
    if (sizeEl) sizeEl.textContent = 'Exported from Beta Pro Editor';
    if (chip) chip.hidden = false;
    navigateTo('create');
  };

  function playBetaClip(jobId, filename) {
    betaState.selectedClip = filename;
    const url = `/media/${jobId}/${encodeURIComponent(filename)}`;
    if (placeholder) placeholder.style.display = 'none';
    const srcPrev = $('#sourcePreview');
    if (srcPrev) srcPrev.hidden = true;
    const mainPlace = $('.preview-placeholder');
    if (mainPlace) mainPlace.style.display = 'none';
    if (betaSplitOverlay) betaSplitOverlay.style.display = 'none';
    if (resultVideo) {
      resultVideo.style.display = 'block';
      resultVideo.src = url;
      resultVideo.load();
      resultVideo.play().catch(() => { });
    }
    const txtPanel = $('#betaTextEditorPanel');
    if (txtPanel) txtPanel.style.display = 'block';

    const clipMeta = $('#betaClipMeta');
    if (clipMeta) {
      clipMeta.style.display = 'flex';
      clipMeta.innerHTML = `<span style="color:#ffffff;font-weight:600;">⏱️ Result Time:</span> <span>Loading duration…</span>`;
    }

    resultVideo.onloadedmetadata = () => {
      const dur = Math.round(resultVideo.duration || 0);
      const dm = Math.floor(dur / 60);
      const ds = String(dur % 60).padStart(2, '0');
      if (clipMeta && !clipMeta.dataset.hasMeta) {
        clipMeta.innerHTML = `<span style="color:#ffffff;font-weight:600;">⏱️ Result Time:</span> <b>${dm}:${ds}</b> (${dur}s duration) &nbsp;·&nbsp; <span style="color:var(--accent);">📐 1080×1920</span>`;
      }
      // Reveal timeline trimmer under video preview
      const scrubber = $('#betaScrubberTimeline');
      if (scrubber) scrubber.style.display = 'block';
      if (betaTextEnd && (!+betaTextEnd.value || +betaTextEnd.value > dur)) {
        betaTextEnd.value = dur.toFixed(1);
      }
      syncTextOverlayStyles();
    };

    fetchMetadata(jobId, filename).then((m) => {
      if (m && clipMeta) {
        clipMeta.dataset.hasMeta = '1';
        const dur = Math.round(m.duration || resultVideo.duration || 0);
        const dm = Math.floor(dur / 60);
        const ds = String(dur % 60).padStart(2, '0');
        const st = Math.round(m.start_time || 0);
        const sm = Math.floor(st / 60);
        const ss = String(st % 60).padStart(2, '0');
        const et = Math.round(m.end_time || (st + dur));
        const em = Math.floor(et / 60);
        const es = String(et % 60).padStart(2, '0');
        clipMeta.innerHTML = `<span style="color:#ffffff;font-weight:600;">⏱️ Result Time:</span> <b>${dm}:${ds}</b> (${dur}s) &nbsp;·&nbsp; <span>📍 Cut: ${sm}:${ss} – ${em}:${es}</span> &nbsp;·&nbsp; <span style="color:var(--accent);">📐 1080×1920</span>`;
      }
    });

    if (downloadBtn) {
      downloadBtn.href = `${url}?download=1`;
      downloadBtn.style.display = 'inline-flex';
      downloadBtn.style.pointerEvents = 'auto';
      downloadBtn.style.opacity = '1';
    }

    openInEditorBtn.disabled = false;
    openInEditorBtn.onclick = () => {
      window.location.hash = `#editor?video=${encodeURIComponent(url)}&title=${encodeURIComponent(filename)}`;
    };

    // Store original and current clip for text modification workflow
    betaState.originalClipUrl = url;
    betaState.originalFilename = filename;
    betaState.currentClipUrl = url;
    betaState.currentFilename = filename;

    // Initialize interactive text overlay for this clip
    if (betaTextDragOverlay) {
      betaTextDragOverlay.style.display = 'block';
      syncTextOverlayStyles();
    }
  }

  // ==========================================
  // Interactive Timed & Draggable Text Overlay
  // ==========================================
  const betaTextDragOverlay = $('#betaTextDragOverlay');
  const betaTextDragContent = $('#betaTextDragContent');
  const betaDragCoordBadge = $('#betaDragCoordBadge');
  const betaDragTimeBadge = $('#betaDragTimeBadge');
  const betaTextInput = $('#betaTextInput');
  const betaTextEnableToggle = $('#betaTextEnableToggle');
  const betaTextStart = $('#betaTextStart');
  const betaTextEnd = $('#betaTextEnd');
  const betaBtnSetStart = $('#betaBtnSetStart');
  const betaBtnSetEnd = $('#betaBtnSetEnd');
  const betaBtnFullDuration = $('#betaBtnFullDuration');
  const betaTimelineSpanBar = $('#betaTimelineSpanBar');
  const betaTimelineCurrentMarker = $('#betaTimelineCurrentMarker');
  const betaTimelineActiveLabel = $('#betaTimelineActiveLabel');
  const betaTimelineEndLabel = $('#betaTimelineEndLabel');
  const betaTextX = $('#betaTextX');
  const betaTextY = $('#betaTextY');
  const betaTextXOut = $('#betaTextXOut');
  const betaTextYOut = $('#betaTextYOut');
  const betaPosTop = $('#betaPosTop');
  const betaPosCenter = $('#betaPosCenter');
  const betaPosBottom = $('#betaPosBottom');
  const betaTextSize = $('#betaTextSize');
  const betaTextSizeOut = $('#betaTextSizeOut');
  const betaTextColor = $('#betaTextColor');
  const betaTextFont = $('#betaTextFont');
  const betaTextBgEnable = $('#betaTextBgEnable');
  const betaTextBgColor = $('#betaTextBgColor');
  const betaApplyTextBtn = $('#betaApplyTextBtn');
  const betaResetTextBtn = $('#betaResetTextBtn');
  const betaTextStatusMsg = $('#betaTextStatusMsg');

  function syncTextOverlayStyles() {
    if (!betaTextDragOverlay || !betaTextDragContent) return;

    const text = (betaTextInput && betaTextInput.value) ? betaTextInput.value : 'WAIT FOR IT! 😱';
    betaTextDragContent.textContent = text;

    const xVal = betaTextX ? +betaTextX.value : 50;
    const yVal = betaTextY ? +betaTextY.value : 25;
    if (betaTextXOut) betaTextXOut.textContent = `${xVal}%`;
    if (betaTextYOut) betaTextYOut.textContent = `${yVal}%`;

    betaTextDragOverlay.style.left = `${xVal}%`;
    betaTextDragOverlay.style.top = `${yVal}%`;

    if (betaDragCoordBadge) betaDragCoordBadge.textContent = `${xVal}%, ${yVal}%`;

    const sizeVal = betaTextSize ? +betaTextSize.value : 42;
    if (betaTextSizeOut) betaTextSizeOut.textContent = `${sizeVal}px`;
    const frame = betaPreviewFrame || $('#betaPreviewFrame');
    const frameWidth = (frame && frame.clientWidth > 0) ? frame.clientWidth : 320;
    // In FFmpeg app.py: fs_canvas = max(24, round(sizeVal * 2.4)) on 1080px canvas
    // Proportional video aspect ratio match:
    const betaFs = Math.max(11, Math.round(frameWidth * ((sizeVal * 2.4) / 1080)));
    betaTextDragContent.style.fontSize = `${betaFs}px`;
    const betaBadge = $('#betaTextSizeBadge');
    if (betaBadge) betaBadge.textContent = `${sizeVal}px`;

    if (betaTextColor) betaTextDragContent.style.color = betaTextColor.value;
    if (betaTextFont) betaTextDragContent.style.fontFamily = `"${betaTextFont.value}", Impact, sans-serif`;

    const bgOn = betaTextBgEnable ? betaTextBgEnable.checked : true;
    const bgCol = betaTextBgColor ? betaTextBgColor.value : '#000000';
    if (bgOn) {
      betaTextDragContent.style.background = `${bgCol}b3`;
      betaTextDragContent.style.border = '2px dashed rgba(250, 204, 21, 0.7)';
    } else {
      betaTextDragContent.style.background = 'transparent';
      betaTextDragContent.style.border = '2px dashed rgba(255, 255, 255, 0.4)';
    }

    function fmtMinSec(sec) {
      if (isNaN(sec) || sec < 0) sec = 0;
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    function fmtDurMinSec(sec) {
      if (isNaN(sec) || sec < 0) sec = 0;
      const m = Math.floor(sec / 60);
      const s = Math.round(sec % 60);
      if (m > 0) return `${m}m ${s}s`;
      return `0m ${s}s`;
    }

    const sTime = betaTextStart ? Math.max(0, +betaTextStart.value) : 0;
    const eTime = betaTextEnd ? Math.max(sTime + 0.1, +betaTextEnd.value) : 5.0;
    if (betaDragTimeBadge) betaDragTimeBadge.textContent = `${fmtMinSec(sTime)} – ${fmtMinSec(eTime)} (${fmtDurMinSec(eTime - sTime)})`;
    if (betaTimelineActiveLabel) betaTimelineActiveLabel.textContent = `Active: ${fmtMinSec(sTime)} – ${fmtMinSec(eTime)}`;

    const dur = (resultVideo && resultVideo.duration) ? resultVideo.duration : Math.max(10, eTime);
    if (betaTimelineEndLabel && resultVideo && resultVideo.duration) {
      betaTimelineEndLabel.textContent = fmtMinSec(dur);
    }

    const handleStart = $('#betaHandleStart');
    const handleEnd = $('#betaHandleEnd');
    const scrubHighlight = $('#betaScrubHighlight');
    const tooltipStart = $('#betaTooltipStart');
    const tooltipEnd = $('#betaTooltipEnd');
    const trimSpanBadge = $('#betaTrimSpanBadge');
    const trackMaxLabel = $('#betaTrackMaxLabel');

    if (dur > 0) {
      const sPct = Math.max(0, Math.min(100, (sTime / dur) * 100));
      const ePct = Math.max(sPct, Math.min(100, (eTime / dur) * 100));
      if (handleStart) handleStart.style.left = `${sPct}%`;
      if (handleEnd) handleEnd.style.left = `${ePct}%`;
      if (scrubHighlight) {
        scrubHighlight.style.left = `${sPct}%`;
        scrubHighlight.style.width = `${Math.max(1, ePct - sPct)}%`;
      }
      if (tooltipStart) tooltipStart.textContent = fmtMinSec(sTime);
      if (tooltipEnd) tooltipEnd.textContent = fmtMinSec(eTime);
      if (trimSpanBadge) {
        const diff = Math.max(0.1, eTime - sTime);
        trimSpanBadge.textContent = `${fmtMinSec(sTime)} – ${fmtMinSec(eTime)} (${fmtDurMinSec(diff)})`;
      }
      if (trackMaxLabel) {
        trackMaxLabel.textContent = fmtMinSec(dur);
      }
    }

    if (betaTimelineSpanBar) {
      const sPct = Math.max(0, Math.min(100, (sTime / dur) * 100));
      const ePct = Math.max(sPct, Math.min(100, (eTime / dur) * 100));
      betaTimelineSpanBar.style.left = `${sPct}%`;
      betaTimelineSpanBar.style.width = `${Math.max(2, ePct - sPct)}%`;
    }

    const enabled = betaTextEnableToggle ? betaTextEnableToggle.checked : true;
    if (!enabled) {
      betaTextDragOverlay.style.display = 'none';
      return;
    }

    if (resultVideo && resultVideo.src) {
      const cur = resultVideo.currentTime || 0;
      const inRange = (cur >= sTime && cur <= eTime);
      if (!resultVideo.paused) {
        betaTextDragOverlay.style.display = inRange ? 'block' : 'none';
      } else {
        betaTextDragOverlay.style.display = 'block';
        if (inRange) {
          betaTextDragOverlay.classList.remove('inactive-time');
        } else {
          betaTextDragOverlay.classList.add('inactive-time');
        }
      }
    }
  }
  window.syncTextOverlayStyles = syncTextOverlayStyles;

  // Draggable logic for text overlay
  if (betaTextDragOverlay && betaPreviewFrame) {
    let isDraggingText = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let initialXPct = 50;
    let initialYPct = 25;

    const onTextDragStart = (clientX, clientY) => {
      isDraggingText = true;
      dragStartX = clientX;
      dragStartY = clientY;
      initialXPct = betaTextX ? +betaTextX.value : 50;
      initialYPct = betaTextY ? +betaTextY.value : 25;
      betaTextDragOverlay.classList.add('dragging');
      document.body.style.cursor = 'grabbing';
    };

    const onTextDragMove = (clientX, clientY) => {
      if (!isDraggingText) return;
      const rect = betaPreviewFrame.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const deltaX = clientX - dragStartX;
      const deltaY = clientY - dragStartY;

      const deltaXPct = (deltaX / rect.width) * 100;
      const deltaYPct = (deltaY / rect.height) * 100;

      const newX = Math.round(Math.max(5, Math.min(95, initialXPct + deltaXPct)));
      const newY = Math.round(Math.max(5, Math.min(95, initialYPct + deltaYPct)));

      if (betaTextX) betaTextX.value = newX;
      if (betaTextY) betaTextY.value = newY;

      syncTextOverlayStyles();
    };

    const onTextDragEnd = () => {
      if (isDraggingText) {
        isDraggingText = false;
        betaTextDragOverlay.classList.remove('dragging');
        document.body.style.cursor = '';
      }
    };

    betaTextDragOverlay.addEventListener('mousedown', (e) => {
      if (e.target.closest('.ctrl-btn-size') || e.target.closest('.overlay-resize-handle')) {
        return;
      }
      e.preventDefault();
      onTextDragStart(e.clientX, e.clientY);
    });

    window.addEventListener('mousemove', (e) => {
      if (isDraggingText) {
        e.preventDefault();
        onTextDragMove(e.clientX, e.clientY);
      }
    });

    window.addEventListener('mouseup', onTextDragEnd);

    // Touch support for drag
    betaTextDragOverlay.addEventListener('touchstart', (e) => {
      if (e.target.closest('.ctrl-btn-size') || e.target.closest('.overlay-resize-handle')) {
        return;
      }
      if (e.touches && e.touches[0]) {
        onTextDragStart(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (isDraggingText && e.touches && e.touches[0]) {
        onTextDragMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener('touchend', onTextDragEnd);
  }

  // Input event bindings
  [betaTextInput, betaTextColor, betaTextFont, betaTextBgColor].forEach((el) => {
    if (el) el.addEventListener('input', syncTextOverlayStyles);
  });

  [betaTextX, betaTextY, betaTextSize].forEach((el) => {
    if (el) el.addEventListener('input', syncTextOverlayStyles);
  });

  [betaTextStart, betaTextEnd, betaTextBgEnable, betaTextEnableToggle].forEach((el) => {
    if (el) el.addEventListener('change', syncTextOverlayStyles);
  });

  // Quick alignment pills
  if (betaPosTop) betaPosTop.addEventListener('click', () => { if (betaTextY) betaTextY.value = 15; syncTextOverlayStyles(); });
  if (betaPosCenter) betaPosCenter.addEventListener('click', () => { if (betaTextY) betaTextY.value = 50; syncTextOverlayStyles(); });
  if (betaPosBottom) betaPosBottom.addEventListener('click', () => { if (betaTextY) betaTextY.value = 75; syncTextOverlayStyles(); });

  // Playhead timing buttons
  if (betaBtnSetStart && resultVideo) {
    betaBtnSetStart.addEventListener('click', () => {
      const cur = +(resultVideo.currentTime || 0).toFixed(1);
      if (betaTextStart) betaTextStart.value = cur;
      if (betaBtnSetStart) betaBtnSetStart.textContent = `Start: ${cur}s`;
      syncTextOverlayStyles();
    });
  }

  if (betaBtnSetEnd && resultVideo) {
    betaBtnSetEnd.addEventListener('click', () => {
      const cur = +(resultVideo.currentTime || 0).toFixed(1);
      if (betaTextEnd) betaTextEnd.value = Math.max(+(betaTextStart?.value || 0) + 0.1, cur);
      if (betaBtnSetEnd) betaBtnSetEnd.textContent = `End: ${cur}s`;
      syncTextOverlayStyles();
    });
  }

  if (betaBtnFullDuration && resultVideo) {
    betaBtnFullDuration.addEventListener('click', () => {
      const dur = +(resultVideo.duration || 10).toFixed(1);
      if (betaTextStart) betaTextStart.value = 0.0;
      if (betaTextEnd) betaTextEnd.value = dur;
      syncTextOverlayStyles();
    });
  }

  // Dual-Handle Scrubber Timeline Dragging
  const handleStartEl = $('#betaHandleStart');
  const handleEndEl = $('#betaHandleEnd');
  const trackContainerEl = $('#betaScrubTrackContainer');
  const trimResetFullBtn = $('#betaTrimResetFull');

  if (trimResetFullBtn) {
    trimResetFullBtn.addEventListener('click', () => {
      const dur = (resultVideo && resultVideo.duration) ? resultVideo.duration : 60;
      if (betaTextStart) betaTextStart.value = '0.0';
      if (betaTextEnd) betaTextEnd.value = dur.toFixed(1);
      syncTextOverlayStyles();
    });
  }

  function setupScrubberHandleDrag(handleEl, isStart) {
    if (!handleEl || !trackContainerEl) return;
    let dragging = false;

    const onStart = (e) => {
      dragging = true;
      e.preventDefault();
      handleEl.classList.add('active-drag');
      document.body.style.userSelect = 'none';
    };

    const onMove = (clientX) => {
      if (!dragging) return;
      const rect = trackContainerEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const dur = (resultVideo && resultVideo.duration) ? resultVideo.duration : 60;

      if (isStart) {
        const curEndSec = betaTextEnd ? +betaTextEnd.value : dur;
        const curEndPct = Math.min(100, (curEndSec / dur) * 100);
        const clampedPct = Math.min(rawPct, Math.max(0, curEndPct - 1.0));
        const newSec = Math.max(0, (clampedPct / 100) * dur);
        if (betaTextStart) betaTextStart.value = newSec.toFixed(1);
        if (resultVideo) resultVideo.currentTime = newSec;
      } else {
        const curStartSec = betaTextStart ? +betaTextStart.value : 0;
        const curStartPct = Math.max(0, (curStartSec / dur) * 100);
        const clampedPct = Math.max(rawPct, Math.min(100, curStartPct + 1.0));
        const newSec = Math.min(dur, (clampedPct / 100) * dur);
        if (betaTextEnd) betaTextEnd.value = newSec.toFixed(1);
        if (resultVideo) resultVideo.currentTime = newSec;
      }
      syncTextOverlayStyles();
    };

    const onEnd = () => {
      if (dragging) {
        dragging = false;
        handleEl.classList.remove('active-drag');
        document.body.style.userSelect = '';
      }
    };

    handleEl.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', (e) => { if (dragging) onMove(e.clientX); });
    window.addEventListener('mouseup', onEnd);

    handleEl.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) onStart(e);
    }, { passive: false });
    window.addEventListener('touchmove', (e) => {
      if (dragging && e.touches.length > 0) onMove(e.touches[0].clientX);
    }, { passive: true });
    window.addEventListener('touchend', onEnd);
  }

  setupScrubberHandleDrag(handleStartEl, true);
  setupScrubberHandleDrag(handleEndEl, false);

  // Synchronize playback timeline and active overlay display
  if (resultVideo) {
    resultVideo.addEventListener('timeupdate', () => {
      const dur = resultVideo.duration || 1;
      const cur = resultVideo.currentTime || 0;
      if (betaTimelineCurrentMarker) {
        betaTimelineCurrentMarker.style.left = `${Math.min(100, Math.max(0, (cur / dur) * 100))}%`;
      }
      syncTextOverlayStyles();
    });

    resultVideo.addEventListener('play', () => syncTextOverlayStyles());
    resultVideo.addEventListener('pause', () => syncTextOverlayStyles());
  }

  // Burn & Apply Text to Short
  if (betaApplyTextBtn) {
    betaApplyTextBtn.addEventListener('click', async () => {
      if (!betaState.jobId || !betaState.selectedClip) {
        alert('Please run or select a Short first.');
        return;
      }
      const text = betaTextInput ? betaTextInput.value.trim() : '';
      if (!text) {
        alert('Enter some text to burn onto the video.');
        return;
      }

      betaApplyTextBtn.disabled = true;
      betaApplyTextBtn.innerHTML = '<span class="btn-update-icon spinning">↻</span> Rendering Text onto Short…';
      if (betaTextStatusMsg) {
        betaTextStatusMsg.style.display = 'block';
        betaTextStatusMsg.style.color = '#facc15';
        betaTextStatusMsg.textContent = 'Rendering timed text overlay with FFmpeg…';
      }

      try {
        const payload = {
          job_id: betaState.jobId,
          filename: betaState.selectedClip,
          text: text,
          start_time: betaTextStart ? +betaTextStart.value : 0.0,
          end_time: betaTextEnd ? +betaTextEnd.value : 5.0,
          x: betaTextX ? +betaTextX.value : 50,
          y: betaTextY ? +betaTextY.value : 25,
          font_size: betaTextSize ? +betaTextSize.value : 42,
          font_name: betaTextFont ? betaTextFont.value : 'Montserrat Extra Bold',
          color: betaTextColor ? betaTextColor.value : '#facc15',
          bg_enabled: betaTextBgEnable ? betaTextBgEnable.checked : true,
          bg_color: betaTextBgColor ? betaTextBgColor.value : '#000000',
          bg_opacity: 65,
        };

        const res = await fetch('/api/beta/apply-text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to burn text');

        // Update video to the newly rendered clip
        betaState.currentClipUrl = data.url;
        betaState.currentFilename = data.filename;
        resultVideo.src = data.url;
        resultVideo.load();
        resultVideo.play().catch(() => {});

        // Update download button
        downloadBtn.href = `${data.url}&download=1`;
        downloadBtn.download = data.filename;

        if (betaTextStatusMsg) {
          betaTextStatusMsg.style.color = '#4ade80';
          betaTextStatusMsg.textContent = `✓ Text overlay successfully burned into video! (${data.filename})`;
        }
      } catch (err) {
        if (betaTextStatusMsg) {
          betaTextStatusMsg.style.color = '#ef4444';
          betaTextStatusMsg.textContent = `Error: ${err.message}`;
        }
        alert('Could not apply text overlay: ' + err.message);
      } finally {
        betaApplyTextBtn.disabled = false;
        betaApplyTextBtn.innerHTML = '<span>✨ Burn & Apply Text to Short</span>';
      }
    });
  }

  // Reset to original clip
  if (betaResetTextBtn) {
    betaResetTextBtn.addEventListener('click', () => {
      if (betaState.originalClipUrl && resultVideo) {
        resultVideo.src = betaState.originalClipUrl;
        resultVideo.load();
        resultVideo.play().catch(() => {});
        downloadBtn.href = `${betaState.originalClipUrl}?download=1`;
        downloadBtn.download = betaState.originalFilename || 'short.mp4';
        if (betaTextStatusMsg) {
          betaTextStatusMsg.style.color = '#38bdf8';
          betaTextStatusMsg.textContent = 'Restored unmodified original Short.';
        }
      }
    });
  }
}

// ============================================================================
// INSTANT CLIPPING LAB CONTROLLER (ISOLATED ULTRA-FAST 9:16 PIPELINE)
// ============================================================================
function initInstantClippingSection() {
  const dropzone = $('#instantDropzone');
  const fileInput = $('#instantFileInput');
  const selectedBadge = $('#instantSelectedFile');
  const selectedName = $('#instantSelectedFileName');
  const selectedDur = $('#instantSelectedFileDur');
  const clearFileBtn = $('#btnInstantClearFile');
  const ytInput = $('#instantYtUrl');
  const ytFetchBtn = $('#btnInstantFetchYt');
  const durationBtns = $$('#instantDurationGroup .instant-choice-btn');
  const layoutBtns = $$('#instantLayoutGroup .instant-choice-btn');
  const captionsBtns = $$('#instantCaptionsGroup .instant-choice-btn');
  const clipsCountBtns = $$('#instantClipsCountGroup .instant-choice-btn');
  const startBtns = $$('#instantStartGroup .instant-choice-btn');
  const customStartBox = $('#instantCustomStartBox');
  const customStartSec = $('#instantCustomStartSec');
  const startClipBtn = $('#btnStartInstantClip');
  const statusPill = $('#instantStatusPill');
  const previewBox = $('#instantPreviewFrame');
  const videoPlayer = $('#instantVideoPlayer');
  const emptyPreview = $('#instantEmptyPreview');
  const multiClipBar = $('#instantMultiClipBar');
  const exportActions = $('#instantExportActions');
  const generateAnotherBtn = $('#btnInstantGenerateAnother');
  const downloadBtn = $('#btnInstantDownload');
  const downloadAllBtn = $('#btnInstantDownloadAll');
  const openEditorBtn = $('#btnInstantOpenEditor');
  const consoleLog = $('#instantConsoleLog');
  const copyLogBtn = $('#btnCopyInstantLog');

  let instantState = window.instantState = {
    jobId: null,
    sourceFile: null,
    sourceFileName: '',
    sourceDuration: 0,
    youtubeUrl: '',
    loadedYtUrl: '',
    clipIteration: 0,
    duration: 30,
    layout: 'auto',
    captions: 'yes',
    numClips: 1,
    startMode: 'auto',
    running: false,
    outputUrl: null,
    outputFile: null,
    outputs: [],
    activeClipIndex: 0
  };

  function addLog(msg, type = 'info') {
    if (!consoleLog) return;
    const line = document.createElement('div');
    line.className = `console-line ${type}`;
    line.textContent = msg;
    consoleLog.appendChild(line);
    consoleLog.scrollTop = consoleLog.scrollHeight;
  }

  // --- Button Group Helpers ---
  function setupChoiceGroup(buttons, onSelect) {
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        onSelect(btn.dataset.val);
      });
    });
  }

  setupChoiceGroup(durationBtns, (val) => {
    instantState.duration = parseFloat(val) || 30;
    addLog(`[Instant] Target duration set to ${instantState.duration}s`);
  });

  setupChoiceGroup(layoutBtns, (val) => {
    instantState.layout = val || 'center_crop';
    addLog(`[Instant] Framing preset set to: ${val}`);
  });

  setupChoiceGroup(captionsBtns, (val) => {
    instantState.captions = val || 'yes';
    addLog(`[Instant] Captions mode set to: ${val === 'yes' ? 'Kinetic Captions (Animated)' : 'Clean (No Captions)'}`);
  });

  setupChoiceGroup(clipsCountBtns, (val) => {
    instantState.numClips = parseInt(val, 10) || 1;
    addLog(`[Instant] Number of output clips set to: ${instantState.numClips}`);
  });

  setupChoiceGroup(startBtns, (val) => {
    instantState.startMode = val || 'auto';
    if (customStartBox) {
      customStartBox.style.display = val === 'custom' ? 'block' : 'none';
    }
    addLog(`[Instant] Hook selection mode: ${val}`);
  });

  // --- File Upload & Dropzone Handling ---
  if (dropzone && fileInput) {
    dropzone.addEventListener('click', (e) => {
      if (e.target.closest('.instant-file-clear')) return;
      fileInput.click();
    });

    ['dragenter', 'dragover'].forEach(name => {
      dropzone.addEventListener(name, (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(name => {
      dropzone.addEventListener(name, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        handleFileSelection(files[0]);
      }
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files.length > 0) {
        handleFileSelection(fileInput.files[0]);
      }
    });
  }

  async function handleFileSelection(file) {
    if (!file || !file.type.startsWith('video/')) {
      alert('Please select a valid video file (.mp4, .mov, .mkv).');
      return;
    }
    instantState.sourceFile = file;
    instantState.sourceFileName = file.name;
    if (selectedBadge) selectedBadge.style.display = 'flex';
    if (selectedName) selectedName.textContent = file.name;
    if (selectedDur) selectedDur.textContent = 'Uploading...';
    addLog(`[Instant] Uploading ${file.name} to isolated workspace...`);

    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/instant/upload', {
        method: 'POST',
        body: form
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');

      instantState.jobId = data.job_id;
      instantState.clipIteration = 0;
      instantState.loadedYtUrl = '';
      instantState.youtubeUrl = '';
      instantState.sourceDuration = data.duration || 0;
      if (selectedDur) selectedDur.textContent = `${(data.duration || 0).toFixed(1)}s`;
      addLog(`[Instant] Video ready: ${data.filename} (${(data.duration || 0).toFixed(1)}s)`, 'success');
      if (ytInput) ytInput.value = '';
    } catch (err) {
      addLog(`[Instant] Upload error: ${err.message}`, 'warn');
      alert(`Upload failed: ${err.message}`);
    }
  }

  if (clearFileBtn) {
    clearFileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      instantState.sourceFile = null;
      instantState.jobId = null;
      instantState.sourceFileName = '';
      instantState.sourceDuration = 0;
      instantState.clipIteration = 0;
      if (fileInput) fileInput.value = '';
      if (selectedBadge) selectedBadge.style.display = 'none';
      addLog('[Instant] Source video cleared.');
    });
  }

  // --- YouTube Input & Fetch Listeners ---
  if (ytInput) {
    const handleYtInputChange = () => {
      const currentUrl = ytInput.value.trim();
      if (currentUrl && currentUrl !== instantState.loadedYtUrl) {
        // Different video link entered: reset old job so new video is fetched fresh
        instantState.jobId = null;
        instantState.sourceFile = null;
        instantState.clipIteration = 0;
        instantState.loadedYtUrl = currentUrl;
        instantState.youtubeUrl = currentUrl;
        if (selectedBadge) selectedBadge.style.display = 'none';
      }
    };
    ytInput.addEventListener('input', handleYtInputChange);
    ytInput.addEventListener('change', handleYtInputChange);
    ytInput.addEventListener('paste', () => setTimeout(handleYtInputChange, 50));
  }

  if (ytFetchBtn && ytInput) {
    ytFetchBtn.addEventListener('click', () => {
      const url = ytInput.value.trim();
      if (!url) {
        alert('Please paste a YouTube URL first.');
        return;
      }
      if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
        alert('Please enter a valid YouTube video link.');
        return;
      }
      // If URL changed from before, reset job and iteration
      if (url !== instantState.loadedYtUrl) {
        instantState.jobId = null;
        instantState.clipIteration = 0;
      }
      instantState.youtubeUrl = url;
      instantState.loadedYtUrl = url;
      instantState.sourceFile = null;
      if (selectedBadge) selectedBadge.style.display = 'none';
      addLog(`[Instant] YouTube stream link loaded: ${url}`, 'step');
      alert('YouTube link ready! Choose your preset and click "Generate Instant Short".');
    });
  }

  // --- Copy Console Log ---
  if (copyLogBtn && consoleLog) {
    copyLogBtn.addEventListener('click', async () => {
      const text = consoleLog.innerText || consoleLog.textContent;
      try {
        await navigator.clipboard.writeText(text);
        copyLogBtn.textContent = 'Copied! ✓';
        setTimeout(() => { copyLogBtn.textContent = 'Copy Log'; }, 1800);
      } catch (_) {
        alert('Could not copy log text.');
      }
    });
  }

  // --- Core Instant Clip Runner ---
  async function runInstantClip(isAnother = false, skipGate = false) {
    const bypassGate = skipGate === true;
    if (!bypassGate && typeof window.clipifyRequireClipGate === 'function') {
      window.clipifyRequireClipGate(() => runInstantClip(isAnother, true));
      return;
    }
    if (!bypassGate && window.ClipifyAuth && typeof window.ClipifyAuth.isSignedIn === 'function' && !window.ClipifyAuth.isSignedIn()) {
      window.ClipifyAuth.requireAuth(() => runInstantClip(isAnother, false), 'Create or sign in to an account to generate instant clips.');
      return;
    }
    if (instantState.running) return;

    const currentYt = ytInput ? ytInput.value.trim() : '';

    if (!isAnother) {
      // If user typed/pasted a new YouTube link, reset old job
      if (currentYt && currentYt !== instantState.loadedYtUrl) {
        instantState.jobId = null;
        instantState.sourceFile = null;
        instantState.clipIteration = 0;
        instantState.loadedYtUrl = currentYt;
        instantState.youtubeUrl = currentYt;
      }
    }

    if (!instantState.jobId && !currentYt && !instantState.sourceFile) {
      if (state.jobId) {
        instantState.jobId = state.jobId;
        addLog(`[Instant] Reusing active project video: ${state.jobId}`);
      } else {
        alert('Please drop a source video or enter a YouTube link before generating.');
        return;
      }
    }

    instantState.running = true;
    startClipBtn.disabled = true;
    if (generateAnotherBtn) {
      generateAnotherBtn.disabled = true;
      generateAnotherBtn.innerHTML = '<span>⚡ Rendering Next Hook...</span>';
    }

    const iterDisplay = instantState.clipIteration > 0 ? ` (Clip #${instantState.clipIteration + 1})` : '';
    startClipBtn.innerHTML = `<span>⚡ Rendering Instant Short${iterDisplay}...</span>`;
    if (statusPill) {
      statusPill.className = 'instant-status-pill status-running';
      statusPill.textContent = isAnother ? `Rendering Clip #${instantState.clipIteration + 1}...` : 'Processing...';
    }

    if (isAnother) {
      addLog(`[Instant] ⚡ Finding and cutting a completely different hook (Iteration #${instantState.clipIteration + 1})...`, 'step');
    } else {
      addLog('[Instant] Launching isolated high-speed render...', 'step');
    }

    try {
      const streamToggleEl = document.getElementById('instantStreamClipToggle');
      const payload = {
        job_id: instantState.jobId,
        youtube_url: currentYt || instantState.youtubeUrl,
        duration: instantState.duration,
        layout: instantState.layout,
        captions: instantState.captions,
        num_clips: instantState.numClips,
        start_mode: isAnother ? 'auto' : instantState.startMode,
        custom_start: customStartSec ? parseFloat(customStartSec.value) || 0 : 0,
        iteration: instantState.clipIteration,
        stream_clip_beta: !!(streamToggleEl && streamToggleEl.checked)
      };

      const res = await fetch('/api/instant/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to start instant pipeline');

      const activeJobId = data.job_id;
      instantState.jobId = activeJobId;
      addLog(`[Instant] Engine worker running for Job: ${activeJobId}`);

      // Poll instant status
      let seenLogs = 0;
      const pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`/api/instant/status/${activeJobId}`, { cache: 'no-store' });
          if (!pollRes.ok) return;
          const statusData = await pollRes.json();
          if (!statusData.ok) return;

          // Stream new logs
          if (Array.isArray(statusData.logs) && statusData.logs.length > seenLogs) {
            const newLines = statusData.logs.slice(seenLogs);
            newLines.forEach(l => {
              let type = 'info';
              if (l.includes('ERROR:')) type = 'warn';
              else if (l.includes('✔') || l.includes('🎉')) type = 'success';
              else if (l.includes('⚡') || l.includes('Applying')) type = 'step';
              addLog(l, type);
            });
            seenLogs = statusData.logs.length;
          }

          // Update button label
          if (statusData.progress) {
            startClipBtn.innerHTML = `<span>⚡ Rendering Instant Shorts (${statusData.progress}%)...</span>`;
          }

          if (statusData.status === 'done') {
            clearInterval(pollInterval);
            instantState.running = false;
            startClipBtn.disabled = false;
            startClipBtn.innerHTML = '<span>⚡ Generate Instant Shorts (Fast Mode)</span>';
            if (generateAnotherBtn) {
              generateAnotherBtn.disabled = false;
              generateAnotherBtn.innerHTML = '<span>⚡ Generate Another Clip</span>';
            }
            if (statusPill) {
              statusPill.className = 'instant-status-pill status-done';
              statusPill.textContent = 'Finished ✔';
            }

            // Multi-clip and display setup
            const outputs = Array.isArray(statusData.outputs) && statusData.outputs.length > 0
              ? statusData.outputs
              : [statusData.filename || 'instant_short.mp4'];
            instantState.outputs = outputs;
            instantState.activeClipIndex = 0;

            function selectClip(idx) {
              instantState.activeClipIndex = idx;
              const filename = outputs[idx];
              const clipUrl = typeof resolveClipMediaUrl === 'function'
                ? resolveClipMediaUrl(activeJobId, filename)
                : `/media/${activeJobId}/${filename}`;
              instantState.outputUrl = clipUrl;
              instantState.outputFile = filename;

              if (videoPlayer) {
                videoPlayer.src = clipUrl;
                videoPlayer.style.display = 'block';
                videoPlayer.load();
                videoPlayer.play().catch(() => {});
              }
              if (emptyPreview) emptyPreview.style.display = 'none';

              if (downloadBtn) {
                downloadBtn.href = `${clipUrl}?download=1`;
                downloadBtn.download = filename;
                downloadBtn.textContent = outputs.length > 1 ? `Download Clip ${idx + 1} ↓` : `Download Short ↓`;
              }

              if (multiClipBar) {
                multiClipBar.querySelectorAll('.instant-clip-tab').forEach((tab, tIdx) => {
                  tab.classList.toggle('active', tIdx === idx);
                });
              }
            }

            if (multiClipBar) {
              if (outputs.length > 1) {
                multiClipBar.style.display = 'flex';
                multiClipBar.innerHTML = '';
                outputs.forEach((out, i) => {
                  const tab = document.createElement('button');
                  tab.type = 'button';
                  tab.className = `instant-clip-tab ${i === 0 ? 'active' : ''}`;
                  tab.textContent = `Clip ${i + 1}`;
                  tab.addEventListener('click', () => selectClip(i));
                  multiClipBar.appendChild(tab);
                });

                if (downloadAllBtn) {
                  downloadAllBtn.style.display = 'block';
                  downloadAllBtn.onclick = () => {
                    outputs.forEach((out, i) => {
                      setTimeout(() => {
                        const a = document.createElement('a');
                        a.href = `/media/${activeJobId}/${out}?download=1`;
                        a.download = out;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                      }, i * 350);
                    });
                  };
                }
              } else {
                multiClipBar.style.display = 'none';
                if (downloadAllBtn) downloadAllBtn.style.display = 'none';
              }
            }

            if (exportActions) exportActions.style.display = 'flex';
            selectClip(0);

            const clipLabel = isAnother ? `Different Clip #${instantState.clipIteration + 1}` : 'Instant Short';
            addLog(`[Instant] ✔ ${clipLabel} ready! (${outputs.length} clip${outputs.length > 1 ? 's' : ''})`, 'success');
          } else if (statusData.status === 'error') {
            clearInterval(pollInterval);
            instantState.running = false;
            startClipBtn.disabled = false;
            startClipBtn.innerHTML = '<span>⚡ Retry Instant Short</span>';
            if (generateAnotherBtn) {
              generateAnotherBtn.disabled = false;
              generateAnotherBtn.innerHTML = '<span>⚡ Generate Another Clip</span>';
            }
            if (statusPill) {
              statusPill.className = 'instant-status-pill status-ready';
              statusPill.textContent = 'Failed';
            }
            alert(`Instant render failed: ${statusData.detail || statusData.error || 'Unknown error'}`);
          }
        } catch (err) {
          console.error('[Instant] Status poll error:', err);
        }
      }, 1000);

    } catch (err) {
      instantState.running = false;
      startClipBtn.disabled = false;
      startClipBtn.innerHTML = '<span>⚡ Generate Instant Shorts (Fast Mode)</span>';
      if (generateAnotherBtn) {
        generateAnotherBtn.disabled = false;
        generateAnotherBtn.innerHTML = '<span>⚡ Generate Another Clip</span>';
      }
      if (statusPill) {
        statusPill.className = 'instant-status-pill status-ready';
        statusPill.textContent = 'Ready';
      }
      addLog(`[Instant] Launch error: ${err.message}`, 'warn');
      alert(`Could not start instant clipping: ${err.message}`);
    }
  }

  // --- Wire Buttons ---
  if (startClipBtn) {
    startClipBtn.addEventListener('click', () => {
      runInstantClip(false);
    });
  }

  if (generateAnotherBtn) {
    generateAnotherBtn.addEventListener('click', () => {
      if (instantState.running) return;
      instantState.clipIteration += 1;
      runInstantClip(true);
    });
  }

  // --- Open in Editor Action ---
  if (openEditorBtn) {
    openEditorBtn.addEventListener('click', () => {
      if (!instantState.jobId || !instantState.outputFile) {
        alert('No instant short rendered yet.');
        return;
      }
      state.jobId = instantState.jobId;
      state.reviewFile = instantState.outputFile;
      if (typeof selectReview === 'function') {
        selectReview(instantState.jobId, instantState.outputFile);
      }
      navigateTo('editor');
    });
  }
}

// Auto-initialize Instant Clipping Lab
initInstantClippingSection();

// =============================================================================
// EDITOR ADVANCED CAPTION & TYPOGRAPHY STUDIO + CLIPPED SHORTS FILMSTRIP TRAY
// =============================================================================

function initEditorCaptionStudio() {
  const capToggle = $('#editorCaptionsToggle');
  const capToggleLabel = $('#editorCaptionsToggleLabel');
  const capBody = $('#editorCaptionControlsBody');
  const txtEnabled = $('#editorTextEnabled');

  if (capToggle) {
    capToggle.addEventListener('change', () => {
      const on = capToggle.checked;
      if (capToggleLabel) capToggleLabel.textContent = on ? 'Captions ON' : 'Captions OFF';
      if (txtEnabled) txtEnabled.checked = on;
      if (capBody) capBody.style.opacity = on ? '1' : '0.45';
      const txt = $('#editorText');
      if (txt) txt.style.display = on ? 'block' : 'none';
      if (typeof editorPreviewUpdate === 'function') editorPreviewUpdate();
    });
  }

  // Presets
  const presetPills = $$('#editorCapPresetsGrid .editor-cap-pill');
  presetPills.forEach(pill => {
    pill.addEventListener('click', () => {
      presetPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');

      const color = pill.dataset.color || '#FFE500';
      const bg = pill.dataset.bg || '#000000';
      const opacity = parseInt(pill.dataset.opacity, 10) || 75;
      const font = pill.dataset.font || 'Montserrat Black';

      if ($('#editorTextColor')) $('#editorTextColor').value = color;
      if ($('#editorTextBgColor')) $('#editorTextBgColor').value = bg;
      if ($('#editorTextBgOpacity')) $('#editorTextBgOpacity').value = opacity;
      if ($('#editorTextBgOpacityOut')) $('#editorTextBgOpacityOut').textContent = opacity + '%';
      if ($('#editorTextFont')) $('#editorTextFont').value = font;
      if ($('#editorTextEnabled')) $('#editorTextEnabled').checked = true;
      if (capToggle) capToggle.checked = true;
      if (capToggleLabel) capToggleLabel.textContent = 'Captions ON';

      const showBg = $('#editorTextBg')?.checked === true;
      const txt = $('#editorText');
      if (txt) {
        txt.style.fontFamily = font;
        txt.style.color = color;
        txt.style.background = showBg ? hexAlpha(bg, opacity) : 'transparent';
        txt.style.textShadow = '0 2px 8px rgba(0,0,0,0.95), 0 0 3px #000, 1px 1px 0 #000, -1px -1px 0 #000';
        txt.style.webkitTextStroke = '1px rgba(0,0,0,0.85)';
      }
      if (typeof editorPreviewUpdate === 'function') editorPreviewUpdate();
    });
  });

  // Arrangement / Alignment Snapping
  const arrangeBtns = $$('.btn-arrange-pos');
  arrangeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      arrangeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const y = btn.dataset.y || '75';
      const txt = $('#editorText');
      if (txt) {
        txt.dataset.y = y;
        txt.dataset.x = txt.dataset.x || '50';
      }
      if (typeof editorPreviewUpdate === 'function') editorPreviewUpdate();
    });
  });

  // Font Size Stepper & Quick Pills
  const sizeMinus = $('#editorCapSizeMinus');
  const sizePlus = $('#editorCapSizePlus');
  const sizeValBadge = $('#editorCapSizeValBadge');
  const sizePills = $$('.btn-size-pill');
  const sizeInput = $('#editorTextSize');

  function setEditorSize(sz) {
    const clamped = Math.max(2, Math.min(25, sz));
    if (sizeInput) sizeInput.value = clamped;
    if (sizeValBadge) sizeValBadge.textContent = clamped + '%';
    const badge = $('#editorTextSizeBadge');
    if (badge) badge.textContent = clamped + '%';
    sizePills.forEach(p => p.classList.toggle('active', parseInt(p.dataset.size, 10) === clamped));
    if (typeof editorPreviewUpdate === 'function') editorPreviewUpdate();
  }

  if (sizeMinus) {
    sizeMinus.addEventListener('click', (e) => {
      e.preventDefault();
      const cur = parseInt(sizeInput?.value, 10) || 6;
      setEditorSize(cur - 1);
    });
  }
  if (sizePlus) {
    sizePlus.addEventListener('click', (e) => {
      e.preventDefault();
      const cur = parseInt(sizeInput?.value, 10) || 6;
      setEditorSize(cur + 1);
    });
  }
  sizePills.forEach(p => {
    p.addEventListener('click', (e) => {
      e.preventDefault();
      setEditorSize(parseInt(p.dataset.size, 10) || 6);
    });
  });
  if (sizeInput) {
    sizeInput.addEventListener('input', () => {
      const val = parseInt(sizeInput.value, 10) || 6;
      if (sizeValBadge) sizeValBadge.textContent = val + '%';
      sizePills.forEach(p => p.classList.toggle('active', parseInt(p.dataset.size, 10) === val));
    });
  }

  // Font Family Dropdown
  const fontDropdown = $('#editorTextFont');
  if (fontDropdown) {
    fontDropdown.addEventListener('change', () => {
      const txt = $('#editorText');
      if (txt) txt.style.fontFamily = fontDropdown.value;
      if (typeof editorPreviewUpdate === 'function') editorPreviewUpdate();
    });
  }
}

async function renderEditorShortsTray(force = false) {
  const filmstrip = $('#editorShortsFilmstrip');
  const badge = $('#editorShortsCountBadge');
  const emptyMsg = $('#emptyEditorShortsMsg');
  const refreshBtn = $('#btnRefreshEditorShorts');
  if (!filmstrip) return;

  if (refreshBtn && !refreshBtn.dataset.bound) {
    refreshBtn.dataset.bound = '1';
    refreshBtn.onclick = () => renderEditorShortsTray(true);
  }

  try {
    let data = (!force && _projectsCacheData && (Date.now() - _projectsCacheMs) < 15000) ? _projectsCacheData : null;
    if (!data) {
      const res = await fetch('/api/projects');
      if (!res.ok) return;
      data = await res.json();
      _projectsCacheData = data;
      _projectsCacheMs = Date.now();
      window.__clipifyProjectsCache = data;
    }
    const projects = data.projects || [];

    const clips = [];
    projects.forEach(p => {
      (p.outputs || []).forEach(out => {
        clips.push({
          jobId: p.id,
          filename: out,
          thumbUrl: p.thumbUrl || '',
          source: p.source || 'Uploaded footage',
          updated: p.updated || 0,
          meta: (p.output_metadata && p.output_metadata[out]) || {}
        });
      });
    });

    if (badge) badge.textContent = `${clips.length} clip${clips.length === 1 ? '' : 's'}`;

    if (clips.length === 0) {
      if (emptyMsg) emptyMsg.style.display = 'block';
      filmstrip.innerHTML = '';
      if (emptyMsg) filmstrip.appendChild(emptyMsg);
      return;
    }

    if (emptyMsg) emptyMsg.style.display = 'none';
    filmstrip.innerHTML = '';

    const trayLimit = window._editorTrayLimit || 18;
    clips.slice(0, trayLimit).forEach(clip => {
      const card = document.createElement('div');
      const isSelected = (state.jobId === clip.jobId && state.reviewFile === clip.filename);
      card.className = `editor-short-card ${isSelected ? 'active' : ''}`;
      card.dataset.jobId = clip.jobId;
      card.dataset.filename = clip.filename;

      const dur = clip.meta.duration ? `${Math.round(clip.meta.duration)}s` : '9:16 Short';
      const videoSrc = (typeof resolveClipMediaUrl === 'function')
        ? resolveClipMediaUrl(clip.jobId, clip.filename)
        : `/media/${clip.jobId}/${encodeURIComponent(clip.filename)}`;

      const cardTitle = (clip.meta && clip.meta.title) ? clip.meta.title : clip.filename;
      const cardSub = (clip.meta && clip.meta.description) ? clip.meta.description : clip.source;
      const mediaThumbHtml = clip.thumbUrl
        ? `<img class="card-video-thumb" src="${escapeHtml(clip.thumbUrl)}" loading="lazy" decoding="async" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
        : `<video class="card-video-thumb" src="${videoSrc}#t=0.5" preload="none" muted playsinline onmouseenter="if(this.preload==='none'){this.preload='metadata';this.load();}"></video>`;
      card.innerHTML = `
        ${mediaThumbHtml}
        <span class="card-overlay-badge">${dur}</span>
        <div class="card-play-icon">▶</div>
        <div class="card-meta-bottom">
          <span class="card-filename" title="${escapeHtml(cardTitle)}">${escapeHtml(cardTitle)}</span>
          <span class="card-source-sub" title="${escapeHtml(cardSub)}">${escapeHtml(cardSub)}</span>
        </div>
      `;

      if (!clip.thumbUrl) {
        card.addEventListener('mouseenter', () => {
          const v = card.querySelector('video');
          if (v && v.paused) {
            try { v.currentTime = 0.5; v.play().catch(() => {}); } catch {}
          }
        });
        card.addEventListener('mouseleave', () => {
          const v = card.querySelector('video');
          if (v && !v.paused) {
            try { v.pause(); v.currentTime = 0.5; } catch {}
          }
        });
      }

      card.addEventListener('click', () => {
        $$('.editor-short-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        if (typeof selectReview === 'function') {
          selectReview(clip.jobId, clip.filename);
        }
        const editorTop = $('#editor');
        if (editorTop) {
          editorTop.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      });

      filmstrip.appendChild(card);
    });

    if (clips.length > trayLimit) {
      const moreCard = document.createElement('button');
      moreCard.type = 'button';
      moreCard.className = 'editor-short-card';
      moreCard.style.cssText = 'display:flex;align-items:center;justify-content:center;background:#121215;color:#fafafa;font-weight:700;font-size:0.78rem;padding:12px;text-align:center;';
      moreCard.textContent = `+ ${clips.length - trayLimit} more`;
      moreCard.onclick = () => {
        window._editorTrayLimit = trayLimit + 24;
        renderEditorShortsTray(false);
      };
      filmstrip.appendChild(moreCard);
    }
  } catch (err) {
    console.warn('[EditorTray] Could not load clips:', err);
  }
}


// ==========================================================================
// Hardware Accelerator & GPU Switcher Controller
// ==========================================================================
async function initGpuSelector() {
  const wrapper = document.getElementById('gpuDropdownWrapper');
  const btn = document.getElementById('gpuDropdownBtn');
  const label = document.getElementById('gpuCurrentLabel');
  const list = document.getElementById('gpuMenuList');
  const dot = wrapper ? wrapper.querySelector('.gpu-indicator-dot') : null;

  if (!wrapper || !btn || !list) return;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    wrapper.classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    if (!wrapper.contains(e.target)) {
      wrapper.classList.remove('open');
    }
  });

  async function loadGpus() {
    try {
      const res = await fetch('/api/system/gpus');
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok || !data.gpus) return;
      renderGpuMenu(data);
    } catch (e) {
      console.warn('Could not load GPU list:', e);
    }
  }

  function renderGpuMenu(data) {
    const gpus = data.gpus || [];
    const active = data.active || gpus[0];

    if (label && active) {
      let shortName = active.name.replace(/NVIDIA\s+/i, '').replace(/Laptop GPU/i, '').replace(/\(R\)/gi, '').trim();
      label.textContent = 'GPU: ' + (shortName || active.name);
    }

    if (dot && active) {
      dot.className = 'gpu-indicator-dot ' + (active.vendor || 'cpu');
    }

    list.innerHTML = gpus.map(g => {
      const isActive = g.id === data.active_gpu;
      const badgeHtml = isActive 
        ? '<span class="gpu-item-badge active">ACTIVE</span>'
        : (g.recommended ? '<span class="gpu-item-badge rec">FASTEST</span>' : '');

      return `
        <button type="button" class="gpu-menu-item ${isActive ? 'active' : ''}" data-gpu-id="${g.id}">
          <div class="gpu-item-info">
            <span class="gpu-item-name">${g.name}</span>
            <span class="gpu-item-meta">
              <span class="gpu-meta-vram">${g.vram || ''}</span>
              ${g.type ? '· ' + g.type.toUpperCase() : ''}
              ${g.temp ? '· ' + g.temp : ''}
            </span>
          </div>
          ${badgeHtml}
        </button>
      `;
    }).join('');

    list.querySelectorAll('.gpu-menu-item').forEach(item => {
      item.addEventListener('click', async (e) => {
        e.stopPropagation();
        const gpuId = item.dataset.gpuId;
        if (!gpuId || item.classList.contains('active')) {
          wrapper.classList.remove('open');
          return;
        }

        try {
          if (label) label.textContent = 'Switching GPU…';
          const postRes = await fetch('/api/system/gpus/select', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gpu_id: gpuId })
          });
          const result = await postRes.json();
          if (result.ok) {
            renderGpuMenu(result);
            const gpuName = result.selected?.name || gpuId;
            showNotificationToast(`Active accelerator switched to ${gpuName}! All operations now use this device.`);
          }
        } catch (err) {
          console.error('Failed to switch GPU:', err);
        } finally {
          wrapper.classList.remove('open');
        }
      });
    });
  }

  function showNotificationToast(msg) {
    const existing = document.getElementById('gpuToast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'gpuToast';
    toast.textContent = msg;
    toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#10b981;color:#022c22;padding:10px 20px;border-radius:12px;font-size:13px;font-weight:700;box-shadow:0 10px 25px rgba(0,0,0,0.5);z-index:99999;animation:toastPop 0.25s ease;';
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 320);
    }, 4000);
  }

  loadGpus();
}

// Auto-initialize enhancements (lazy-load Projects tray on first visit instead of blocking startup)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    initEditorCaptionStudio();
    initGpuSelector();
  });
} else {
  initEditorCaptionStudio();
  initGpuSelector();
}


/* ==========================================================================
   Storage & Data Locations (Black & White UI)
   ========================================================================== */
async function loadStorageConfig() {
  const grid = document.getElementById('storageCardsGrid');
  if (!grid) return;
  const refreshBtn = document.getElementById('btnRefreshStorage');
  if (refreshBtn && !refreshBtn.dataset.bound) {
    refreshBtn.dataset.bound = '1';
    refreshBtn.addEventListener('click', () => loadStorageConfig());
  }
  try {
    const r = await fetch('/api/storage/config', { cache: 'no-store' });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to load storage config');
    const items = d.locations || [];
    grid.innerHTML = items.map(item => `
      <div class="storage-card" data-key="${escapeHtml(item.key)}" style="background:#09090b;border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:18px 20px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <h3 style="margin:0 0 4px;font-size:1.05rem;font-weight:700;color:#ffffff;">${escapeHtml(item.title)}</h3>
            <p style="margin:0;font-size:0.84rem;color:rgba(255,255,255,0.58);">${escapeHtml(item.description)}</p>
          </div>
          <div style="text-align:right;font-size:0.82rem;color:rgba(255,255,255,0.78);background:#121216;border:1px solid rgba(255,255,255,0.1);padding:6px 12px;border-radius:10px;">
            <strong style="color:#fff;">${escapeHtml(item.used_human)}</strong> used · ${item.file_count} files<br>
            <span style="color:rgba(255,255,255,0.5);font-size:0.76rem;">${escapeHtml(item.free_human)} free on drive</span>
          </div>
        </div>

        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input type="text" class="storage-path-input" data-key="${escapeHtml(item.key)}" value="${escapeHtml(item.path)}"
            style="flex:1;min-width:240px;height:40px;padding:0 12px;border-radius:10px;background:#050507;border:1px solid rgba(255,255,255,0.18);color:#ffffff;font-family:monospace;font-size:0.84rem;">
          <button type="button" class="btn-storage-browse" data-key="${escapeHtml(item.key)}"
            style="height:40px;padding:0 14px;border-radius:10px;background:#16161b;border:1px solid rgba(255,255,255,0.2);color:#ffffff;font-weight:600;cursor:pointer;">Browse…</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:4px;">
          <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.84rem;color:rgba(255,255,255,0.78);cursor:pointer;">
            <input type="checkbox" class="storage-move-chk" data-key="${escapeHtml(item.key)}" checked style="accent-color:#ffffff;width:16px;height:16px;">
            <span>Move existing data to new folder</span>
          </label>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="btn-storage-reset" data-key="${escapeHtml(item.key)}"
              style="height:36px;padding:0 12px;border-radius:9px;background:transparent;border:1px solid rgba(255,255,255,0.16);color:rgba(255,255,255,0.72);font-size:0.82rem;font-weight:600;cursor:pointer;">Reset Default</button>
            <button type="button" class="btn-storage-save" data-key="${escapeHtml(item.key)}"
              style="height:36px;padding:0 16px;border-radius:9px;background:#ffffff;border:1px solid #ffffff;color:#050507;font-size:0.84rem;font-weight:700;cursor:pointer;">Apply &amp; Save</button>
          </div>
        </div>
        <div class="storage-status-msg" data-key="${escapeHtml(item.key)}" style="font-size:0.8rem;color:rgba(255,255,255,0.65);display:none;"></div>
      </div>
    `).join('');

    grid.querySelectorAll('.btn-storage-browse').forEach(btn => {
      btn.addEventListener('click', () => browseStorageFolder(btn.dataset.key));
    });
    grid.querySelectorAll('.btn-storage-save').forEach(btn => {
      btn.addEventListener('click', () => saveStorageLocation(btn.dataset.key, false));
    });
    grid.querySelectorAll('.btn-storage-reset').forEach(btn => {
      btn.addEventListener('click', () => saveStorageLocation(btn.dataset.key, true));
    });
  } catch (err) {
    grid.innerHTML = `<div style="padding:20px;border:1px solid rgba(255,255,255,0.12);border-radius:12px;background:#09090b;color:#f87171;">${escapeHtml(err.message)}</div>`;
  }
}

async function browseStorageFolder(key) {
  const input = document.querySelector(`.storage-path-input[data-key="${key}"]`);
  const current = input ? input.value.trim() : '';
  try {
    const r = await fetch('/api/storage/browse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_path: current })
    });
    const d = await r.json();
    if (d.ok && d.path && input) {
      input.value = d.path;
    }
  } catch (_) {}
}

async function saveStorageLocation(key, resetDefault) {
  const input = document.querySelector(`.storage-path-input[data-key="${key}"]`);
  const moveChk = document.querySelector(`.storage-move-chk[data-key="${key}"]`);
  const statusEl = document.querySelector(`.storage-status-msg[data-key="${key}"]`);
  const saveBtn = document.querySelector(`.btn-storage-save[data-key="${key}"]`);
  if (!input) return;

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = moveChk?.checked ? 'Moving…' : 'Saving…';
  }
  if (statusEl) {
    statusEl.style.display = 'block';
    statusEl.style.color = 'rgba(255,255,255,0.75)';
    statusEl.textContent = moveChk?.checked ? 'Moving existing files and updating configuration…' : 'Updating storage path…';
  }
  try {
    const r = await fetch('/api/storage/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key,
        new_path: input.value.trim(),
        move_data: Boolean(moveChk?.checked),
        reset_default: Boolean(resetDefault)
      })
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to update storage location');
    if (statusEl) {
      statusEl.style.color = '#ffffff';
      statusEl.textContent = '✓ ' + (d.message || 'Saved!');
    }
    setTimeout(() => loadStorageConfig(), 700);
  } catch (err) {
    if (statusEl) {
      statusEl.style.color = '#f87171';
      statusEl.textContent = 'Error: ' + err.message;
    }
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Apply & Save';
    }
  }
}

// Sequential Studio Workflow Stepper Animation (01 Source -> 02 Edit -> 03 Generate -> 04 Review)
(function initStudioStepperCycle() {
  const stepper = document.getElementById('studioWorkflowStepper');
  if (!stepper) return;
  const steps = Array.from(stepper.querySelectorAll('.workflow-step'));
  if (!steps.length) return;
  let activeIdx = 0;
  setInterval(() => {
    if (document.hidden) return;
    const createEl = document.getElementById('create');
    if (createEl && !createEl.classList.contains('visible')) return;
    if (window.state && (window.state.starting || window.state.running)) return;
    activeIdx = (activeIdx + 1) % steps.length;
    steps.forEach((s, i) => s.classList.toggle('active', i === activeIdx));
  }, 2600);
})();

// Keep Enable 2-panel split screen, Gaming Split-Screen Layout, Whole Gameplay & Swap Panels synchronized
(function initLanguageSearchFilters() {
  function bindLangSearch(inputId, selectId, keepValue) {
    const inp = document.getElementById(inputId);
    const sel = document.getElementById(selectId);
    if (!inp || !sel) return;
    const allOpts = Array.from(sel.options).map((o) => ({ value: o.value, text: o.text }));
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase();
      const prev = sel.value;
      const filtered = allOpts.filter((o) => !q || o.value === keepValue || o.text.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
      sel.innerHTML = filtered.map((o) => `<option value="${o.value}">${o.text}</option>`).join('');
      if (filtered.some((o) => o.value === prev)) {
        sel.value = prev;
      } else if (filtered.length > 1 && q) {
        const nonPinned = filtered.find((o) => o.value !== keepValue);
        if (nonPinned) sel.value = nonPinned.value;
      }
    });
  }
  bindLangSearch('createLanguageSearch', 'createLanguageSelect', 'auto');
  bindLangSearch('createCaptionLanguageSearch', 'createCaptionLanguageSelect', 'en');
})();

(function initSplitScreenSync() {
  const splitEl = document.getElementById('splitScreenToggle');
  const gamingEl = document.getElementById('gamingSplitToggle');
  const wholeEl = document.getElementById('wholeGameplayToggle');
  const swapEl = document.getElementById('createSwapSplitToggle');
  if (!splitEl || !gamingEl) return;
  gamingEl.addEventListener('change', () => {
    if (gamingEl.checked && !splitEl.checked) {
      splitEl.checked = true;
    }
  });
  if (wholeEl) {
    wholeEl.addEventListener('change', () => {
      if (wholeEl.checked) {
        if (!gamingEl.checked) gamingEl.checked = true;
        if (!splitEl.checked) splitEl.checked = true;
      }
    });
  }
  if (swapEl) {
    swapEl.addEventListener('change', () => {
      window._clipifySwapSplit = !!swapEl.checked;
      if (swapEl.checked) {
        if (!gamingEl.checked) gamingEl.checked = true;
        if (!splitEl.checked) splitEl.checked = true;
      }
    });
  }
  splitEl.addEventListener('change', () => {
    if (!splitEl.checked) {
      if (gamingEl.checked) gamingEl.checked = false;
      if (wholeEl && wholeEl.checked) wholeEl.checked = false;
      if (swapEl && swapEl.checked) { swapEl.checked = false; window._clipifySwapSplit = false; }
    }
  });
})();

// 4K / 8K Quality Warning Modal (Clipify monochrome theme)
function show4kQualityWarningModal() {
  let modal = document.getElementById('clipify4kWarningModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'clipify4kWarningModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:99998',
      'display:flex', 'align-items:center', 'justify-content:center', 'padding:16px',
      'background:rgba(0,0,0,0.72)'
    ].join(';');
    modal.innerHTML = `
      <div style="width:100%;max-width:410px;background:#121215;border:1px solid #27272a;border-radius:14px;padding:20px 22px;color:#fafafa;box-shadow:0 20px 60px rgba(0,0,0,0.65);font-family:inherit;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <span style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#a1a1aa;">Video Quality Notice</span>
        </div>
        <h3 style="margin:0 0 8px;font-size:16px;font-weight:700;color:#fafafa;">4K / 8K Quality Selected</h3>
        <p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#a1a1aa;">
          Choosing 4K / 8K videos might make the video pixelated after vertical scaling and can use up to 10x more storage than 1080p.
        </p>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" id="clipify4kUse1080Btn" style="padding:8px 14px;border-radius:8px;border:1px solid #27272a;background:#18181b;color:#a1a1aa;font-size:13px;font-weight:600;cursor:pointer;">Use 1080p</button>
          <button type="button" id="clipify4kOkBtn" style="padding:8px 18px;border-radius:8px;border:none;background:#fafafa;color:#09090b;font-size:13px;font-weight:700;cursor:pointer;">OK</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const close = () => { modal.style.display = 'none'; };
    modal.querySelector('#clipify4kOkBtn')?.addEventListener('click', close);
    modal.querySelector('#clipify4kUse1080Btn')?.addEventListener('click', () => {
      const q1 = document.getElementById('youtubeQuality');
      const q2 = document.getElementById('proYtQualitySelect');
      if (q1 && q1.value === '4320') { q1.value = '1080'; q1.dispatchEvent(new Event('change', { bubbles: true })); }
      if (q2 && q2.value === '4320') { q2.value = '1080'; q2.dispatchEvent(new Event('change', { bubbles: true })); }
      close();
    });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  }
  modal.style.display = 'flex';
}

['youtubeQuality', 'proYtQualitySelect'].forEach((id) => {
  const sel = document.getElementById(id);
  if (!sel) return;
  sel.addEventListener('change', (ev) => {
    if (ev && ev.isTrusted && String(sel.value) === '4320') {
      show4kQualityWarningModal();
    }
  });
});

// Auto-save & Reset Create Section Preferences (watermark, split screen, captions, duration, etc.)
(function initCreatePreferencesPersistence() {
  const STORAGE_KEY = 'clipify_create_prefs_v1';
  const SKIP_IDS = new Set(['youtubeUrl', 'hfTokenInput', 'ollamaDownloadInput', 'modelSelect', 'videoInput', 'logoUploadInput', 'resetCreatePrefsBtn']);

  function isTrackable(el) {
    if (!el || !el.id || SKIP_IDS.has(el.id)) return false;
    if (el.type === 'file' || el.type === 'password' || el.name === 'fake_username_sink') return false;
    return true;
  }

  function savePrefs() {
    const createEl = document.getElementById('create');
    if (!createEl) return;
    const data = { fields: {}, mode: '' };
    createEl.querySelectorAll('input, select, textarea').forEach((el) => {
      if (!isTrackable(el)) return;
      if (el.type === 'checkbox' || el.type === 'radio') {
        data.fields[el.id] = { checked: !!el.checked };
      } else {
        data.fields[el.id] = { value: el.value };
      }
    });
    const activeMode = createEl.querySelector('.mode.active[data-mode]');
    if (activeMode) data.mode = activeMode.getAttribute('data-mode') || '';
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
  }

  function restorePrefs() {
    const createEl = document.getElementById('create');
    if (!createEl) return;
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (_) {}
    if (!raw) return;
    let data = null;
    try { data = JSON.parse(raw); } catch (_) { return; }
    if (!data || typeof data !== 'object') return;

    const fields = data.fields || {};
    Object.keys(fields).forEach((id) => {
      const el = document.getElementById(id);
      if (!isTrackable(el)) return;
      const entry = fields[id];
      if ((el.type === 'checkbox' || el.type === 'radio') && 'checked' in entry) {
        if (el.checked !== !!entry.checked) {
          el.checked = !!entry.checked;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else if ('value' in entry && entry.value !== undefined) {
        if (el.tagName === 'SELECT') {
          const hasOpt = Array.from(el.options).some(o => o.value === String(entry.value));
          if (!hasOpt) return;
        }
        el.value = entry.value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    if (data.mode) {
      const modeBtn = createEl.querySelector(`.mode[data-mode="${data.mode}"]`);
      if (modeBtn) modeBtn.click();
    }
  }

  function resetPrefs() {
    const createEl = document.getElementById('create');
    if (!createEl) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    createEl.querySelectorAll('input, select, textarea').forEach((el) => {
      if (!isTrackable(el)) return;
      if (el.type === 'checkbox' || el.type === 'radio') {
        el.checked = el.defaultChecked;
      } else if (el.tagName === 'SELECT') {
        const defOpt = Array.from(el.options).find(o => o.defaultSelected) || el.options[0];
        if (defOpt) el.value = defOpt.value;
      } else {
        el.value = el.defaultValue;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const viralBtn = createEl.querySelector('.mode[data-mode="viral"]');
    if (viralBtn) viralBtn.click();
    if (typeof window.showToast === 'function') {
      window.showToast('✓ Create preferences reset to defaults');
    }
  }

  function init() {
    const createEl = document.getElementById('create');
    if (!createEl) return;
    restorePrefs();
    createEl.addEventListener('change', (e) => { if (isTrackable(e.target)) savePrefs(); });
    createEl.addEventListener('input', (e) => { if (isTrackable(e.target)) savePrefs(); });
    createEl.querySelectorAll('.mode[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setTimeout(savePrefs, 20));
    });
    document.getElementById('resetCreatePrefsBtn')?.addEventListener('click', resetPrefs);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
