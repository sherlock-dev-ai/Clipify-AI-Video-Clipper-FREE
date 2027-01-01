/**
 * Clipify AI — Standalone Mobile Android Bridge & Fetch Interceptor
 * Enables full offline functionality inside the Android APK WebView:
 * - Local video import via Android native file picker
 * - YouTube link ingestion with simulated native progress and bridge handoff
 * - Standalone rendering via Android MediaCodec foreground service
 * - Interactive Clippy assistant & offline status polling
 */
(function () {
  'use strict';

  const isAndroid = !!(window.AndroidBridge || navigator.userAgent.includes('Android') || window.location.protocol === 'file:');

  function toPlayableMediaUrl(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('blob:') || s.startsWith('data:')) return s;
    if (window.AndroidBridge && typeof window.AndroidBridge.getPlayableMediaUrl === 'function') {
      try {
        const mapped = window.AndroidBridge.getPlayableMediaUrl(s);
        if (mapped) return mapped;
      } catch (_) { }
    }
    return s.startsWith('file://') ? s : ('file://' + s);
  }

  if (!isAndroid) {
    // On pure desktop browser without Android bridge, do nothing
    return;
  }

  // Force clean mobile layout: completely remove desktop sidebar since native bottom bar exists
  document.documentElement.classList.add('is-android');
  const injectMobileStyle = () => {
    if (document.getElementById('clipify-mobile-clean-style')) return;
    const style = document.createElement('style');
    style.id = 'clipify-mobile-clean-style';
    style.textContent = `
      .sidebar,
      .sidebar-creature-card,
      #clippyFloatingCard,
      .aurora,
      .noise,
      .topbar {
        display: none !important;
      }
      .main {
        margin-left: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        padding: 10px 10px 92px 10px !important;
        box-sizing: border-box !important;
      }
      .page-section {
        padding: 0 !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  };
  if (document.head) injectMobileStyle();
  else document.addEventListener('DOMContentLoaded', injectMobileStyle);

  console.log('[ClipifyAI Android] Initializing Standalone Native Bridge...');

  // Shim EventSource so that SSE failures in WebView on file:/// do not throw or terminate the polling fallback
  const OriginalEventSource = window.EventSource;
  window.EventSource = function (url) {
    const urlStr = String(url);
    if (urlStr.includes('/api/events/')) {
      const esMock = new EventTarget();
      esMock.close = function () { };
      esMock.readyState = 1;
      return esMock;
    }
    if (OriginalEventSource) {
      try { return new OriginalEventSource(url); } catch (_) { }
    }
    return { close: () => { }, readyState: 2 };
  };

  // Async Bridge Callback Registry (prevents WebView UI thread blocking)
  window.__androidApiCallbacks = window.__androidApiCallbacks || {};
  window.__androidApiSeq = 0;
  window.__onAndroidApiResult = function (reqId, rawResult) {
    const cb = window.__androidApiCallbacks[reqId];
    if (cb) {
      delete window.__androidApiCallbacks[reqId];
      cb(rawResult);
    }
  };

  function callDesktopBridgeAsync(method, endpoint, body, headers) {
    return new Promise((resolve) => {
      if (window.AndroidBridge && window.AndroidBridge.callApiAsync) {
        const reqId = 'api_' + (++window.__androidApiSeq) + '_' + Date.now();
        const timer = setTimeout(() => {
          if (window.__androidApiCallbacks[reqId]) {
            delete window.__androidApiCallbacks[reqId];
            resolve(null);
          }
        }, 30000);
        window.__androidApiCallbacks[reqId] = (rawResult) => {
          clearTimeout(timer);
          resolve(rawResult);
        };
        try {
          window.AndroidBridge.callApiAsync(reqId, method, endpoint, body, headers);
        } catch (_) {
          clearTimeout(timer);
          delete window.__androidApiCallbacks[reqId];
          resolve(null);
        }
      } else if (window.AndroidBridge && window.AndroidBridge.callApi) {
        try {
          resolve(window.AndroidBridge.callApi(method, endpoint, body, headers));
        } catch (_) {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  }

  // Intercept window.fetch for API routes inside Android WebView
  const originalFetch = window.fetch;

  window.fetch = async function (url, options = {}) {
    const urlStr = (typeof url === 'string') ? url : (url && url.url ? String(url.url) : String(url));

    // Only intercept relative /api/ paths, file:///.../api/, or loopback Desktop Engine URLs.
    // NEVER intercept external HTTPS backends like https://db.projectclipzy.workers.dev/api/*!
    let isLocalDesktopApi = false;
    if (urlStr.startsWith('/api/')) {
      isLocalDesktopApi = true;
    } else if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/api\//i.test(urlStr)) {
      isLocalDesktopApi = true;
    } else if (urlStr.startsWith('file://') && urlStr.includes('/api/')) {
      isLocalDesktopApi = true;
    }

    if (!isLocalDesktopApi) {
      return originalFetch(url, options);
    }

    if (true) {
      let endpoint = urlStr;
      if (endpoint.includes('/api/')) {
        endpoint = '/api/' + endpoint.split('/api/')[1];
      }

      // Standalone mobile Previously Imported Videos library (preserves saved YouTube captions)
      if (endpoint.startsWith('/api/open-downloaded-videos')) {
        if (window.AndroidBridge && window.AndroidBridge.listImportedVideos) {
          const raw = window.AndroidBridge.listImportedVideos();
          return new Response(raw || '{"ok":true,"files":[]}', {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        return new Response(JSON.stringify({ ok: true, files: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // Try desktop bridge connection asynchronously if available (skip standalone mobile-handled Stories & VIP routes)
      if (!endpoint.startsWith('/api/stories') && !endpoint.startsWith('/api/vip/') && window.AndroidBridge && (window.AndroidBridge.callApiAsync || window.AndroidBridge.callApi)) {
        try {
          const method = (options.method || 'GET').toUpperCase();
          let body = null;
          if (options.body) {
            body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
          }
          const headers = options.headers ? JSON.stringify(options.headers) : '{}';
          const rawResult = await callDesktopBridgeAsync(method, endpoint, body, headers);
          if (rawResult) {
            const parsed = JSON.parse(rawResult);
            if (parsed.status !== 503) {
              window.CLIPPY_DESKTOP_CONNECTED = true;
              return new Response(parsed.body, {
                status: parsed.status,
                statusText: parsed.ok ? 'OK' : 'Error',
                headers: { 'Content-Type': 'application/json' }
              });
            }
          }
        } catch (_) { }
      }

      // Standalone Mobile Engine Handlers (Zero hang, instant response)

      // Real Mobile Render Progress Listener (driven by RenderForegroundService -> AndroidMediaProcessor)
      function appendMobileLog(jobObj, line) {
        if (!jobObj || !line) return;
        const msg = String(line).trim();
        if (!msg) return;
        if (!Array.isArray(jobObj.logs)) jobObj.logs = [];
        if (!Array.isArray(jobObj.events)) jobObj.events = [];
        if (jobObj.logs[jobObj.logs.length - 1] !== msg) {
          jobObj.logs.push(msg);
          jobObj.events.push({ kind: 'log', message: msg });
          if (jobObj.logs.length > 150) jobObj.logs.splice(0, jobObj.logs.length - 150);
          if (jobObj.events.length > 150) jobObj.events.splice(0, jobObj.events.length - 150);
        }
      }

      window.onMobileImportProgress = function (progress, stage, filePath, title, err, durationSec, sizeMb) {
        const pct = Math.max(0, Math.min(100, Number(progress) || 0));
        if (window._activeSludgeImport) {
          const isBg = window._activeSludgeImport.isBg;
          const stEl = document.getElementById(isBg ? 'sludgeDefaultBgStatus' : 'sludgeMainYtStatus');
          if (stEl && pct < 100) {
            stEl.style.color = '#fafafa';
            stEl.textContent = `${pct}% · ${stage || 'Downloading YouTube video...'}`;
          }
          if (isBg) {
            const wrap = document.getElementById('sludgeBgDlBarWrap');
            const fill = document.getElementById('sludgeBgDlBarFill');
            const dlBtn = document.getElementById('sludgeDownloadDefaultBtn');
            if (wrap) wrap.hidden = false;
            if (fill) fill.style.width = `${Math.max(3, pct)}%`;
            if (dlBtn && pct < 100) {
              dlBtn.disabled = true;
              dlBtn.textContent = `Downloading… ${pct}%`;
            }
            const logEl = document.getElementById('sludgeLog');
            if (logEl && stage && window._lastBgLogMsg !== stage) {
              window._lastBgLogMsg = stage;
              logEl.textContent += (logEl.textContent ? '\n' : '') + `[BG ${pct}%] ${stage}`;
              logEl.scrollTop = logEl.scrollHeight;
            }
          }
          if (pct >= 100) {
            const resolveFn = window._activeSludgeImport.resolve;
            window._activeSludgeImport = null;
            if (resolveFn) {
              resolveFn({
                ok: !(err && err.length > 0) && Boolean(filePath),
                filePath,
                title,
                err,
                stage,
                duration: Number(durationSec) || 0,
                size_mb: Number(sizeMb) || 0
              });
            }
          }
        }
        if (!window._activeMobileYtJob) return;
        window._activeMobileYtJob.progress = pct;
        window._activeMobileYtJob.stage = stage || 'Downloading...';
        window._activeMobileYtJob.detail = stage || `${pct}%`;
        appendMobileLog(window._activeMobileYtJob, stage);

        if (pct >= 100) {
          if (err && err.length > 0) {
            window._activeMobileYtJob.status = 'error';
            window._activeMobileYtJob.error = err;
          } else if (filePath && filePath.length > 0) {
            window._activeMobileYtJob.status = 'uploaded';
            window._activeMobileYtJob.filename = (title ? title.replace(/[^a-zA-Z0-9 _-]/g, '').trim() : 'YouTube_Video') + '.mp4';
            window._lastAndroidUri = filePath;
            const srcPrev = document.getElementById('sourcePreview');
            if (srcPrev) {
              const fUrl = toPlayableMediaUrl(filePath);
              srcPrev.src = fUrl;
              srcPrev.hidden = false;
              try { srcPrev.load(); } catch (_) { }
            }
            if (window.onAndroidVideoSelected) {
              window.onAndroidVideoSelected(filePath, window._activeMobileYtJob.filename, 0);
            }
          }
        }
      };

      window.onMobileRenderProgress = function (progress, stage, outputPath, metaJson, outputsJson) {
        const pct = Math.max(0, Math.min(100, Number(progress) || 0));
        const hasOutput = Boolean(outputPath && outputPath.length > 0);
        const fileUrl = hasOutput ? toPlayableMediaUrl(outputPath) : '';
        let allOutputs = [];
        try {
          const parsedOuts = outputsJson ? JSON.parse(outputsJson) : [];
          if (Array.isArray(parsedOuts) && parsedOuts.length > 0) allOutputs = parsedOuts.map(toPlayableMediaUrl);
        } catch (_) { }
        if (allOutputs.length === 0 && fileUrl) allOutputs = [fileUrl];

        let metaPayload = {};
        try { metaPayload = metaJson ? JSON.parse(metaJson) : {}; } catch (_) { }
        const metaMap = metaPayload.metadata || {};
        const candList = Array.isArray(metaPayload.candidates) && metaPayload.candidates.length > 0
          ? metaPayload.candidates
          : allOutputs.map((u, i) => ({
            title: metaPayload.title || `Clipify Viral Short ${i + 1}`,
            description: metaPayload.description || 'Generated on-device by Clipify AI.',
            start: metaPayload.start || 0,
            end: metaPayload.end || 30,
            score: 95
          }));
        const outMetaObj = {};
        allOutputs.forEach((u, i) => {
          outMetaObj[u] = metaMap[u] || {
            title: (candList[i] && candList[i].title) || metaPayload.title || `Clipify Viral Short ${i + 1}`,
            description: (candList[i] && candList[i].description) || metaPayload.description || 'Generated on-device by Clipify AI.'
          };
        });
        const clipsArr = allOutputs.map((u, i) => ({
          path: u,
          title: outMetaObj[u]?.title || `Short ${i + 1}`,
          description: outMetaObj[u]?.description || ''
        }));

        if (window._activeMobileRenderJob) {
          window._activeMobileRenderJob.ok = true;
          window._activeMobileRenderJob.progress = pct;
          window._activeMobileRenderJob.stage = stage || 'Rendering MP4...';
          window._activeMobileRenderJob.detail = stage || `${pct}%`;
          appendMobileLog(window._activeMobileRenderJob, stage);
          if (pct >= 100 && allOutputs.length > 0) {
            window._activeMobileRenderJob.status = 'done';
            window._activeMobileRenderJob.outputs = allOutputs;
            window._activeMobileRenderJob.filename = allOutputs[0].split('/').pop();
            window._activeMobileRenderJob.candidates = candList;
            window._activeMobileRenderJob.output_metadata = outMetaObj;
            window._activeMobileRenderJob.clips = clipsArr;
          } else if (pct >= 100 && !hasOutput) {
            window._activeMobileRenderJob.status = 'error';
            const errMsg = stage || 'Render failed';
            window._activeMobileRenderJob.error = errMsg;
            window._activeMobileRenderJob.detail = errMsg;
            appendMobileLog(window._activeMobileRenderJob, `[Error] ${errMsg}`);
          }
        }
        if (window._activeSludgeJob) {
          window._activeSludgeJob.ok = true;
          window._activeSludgeJob.progress = pct;
          window._activeSludgeJob.stage = stage || 'Rendering Sludge Short...';
          appendMobileLog(window._activeSludgeJob, stage);
          if (pct >= 100 && allOutputs.length > 0) {
            window._activeSludgeJob.status = 'done';
            window._activeSludgeJob.outputs = allOutputs;
            window._activeSludgeJob.clips = clipsArr;
            window._activeSludgeJob.candidates = candList;
            window._activeSludgeJob.output_metadata = outMetaObj;
          } else if (pct >= 100 && !hasOutput) {
            window._activeSludgeJob.status = 'error';
            window._activeSludgeJob.error = stage || 'Render failed';
          }
        }
        if (allOutputs.length > 0 && pct >= 100) {
          try {
            const cat = window._activeSludgeJob ? 'sludge' : (window._activeNarrateJob ? 'narrate' : 'standard');
            const metaStore = JSON.parse(localStorage.getItem('clipify_mobile_clip_meta') || '{}');
            allOutputs.forEach((u, i) => {
              const fname = decodeURIComponent(u.split('/').pop() || '');
              const entry = outMetaObj[u] || clipsArr[i] || {};
              const cand = candList[i] || {};
              const durCalc = (cand.end && cand.start !== undefined) ? Math.max(1, Math.round(cand.end - cand.start)) : 30;
              if (fname) {
                metaStore[fname] = {
                  title: entry.title || cand.title || fname,
                  description: entry.description || cand.description || '',
                  duration: durCalc,
                  category: cat
                };
              }
            });
            localStorage.setItem('clipify_mobile_clip_meta', JSON.stringify(metaStore));
          } catch (_) { }
        }
        if (window._activeInstantJob) {
          window._activeInstantJob.ok = true;
          window._activeInstantJob.progress = pct;
          window._activeInstantJob.stage = stage || 'Encoding 9:16 MP4...';
          window._activeInstantJob.detail = stage || `${pct}%`;
          appendMobileLog(window._activeInstantJob, stage);
          if (pct >= 100 && allOutputs.length > 0) {
            window._activeInstantJob.status = 'done';
            window._activeInstantJob.outputs = allOutputs;
            window._activeInstantJob.filename = allOutputs[0].split('/').pop();
            window._activeInstantJob.clip_paths = allOutputs;
            window._activeInstantJob.candidates = candList;
            window._activeInstantJob.output_metadata = outMetaObj;
            window._activeInstantJob.clips = clipsArr;
          } else if (pct >= 100 && !hasOutput) {
            window._activeInstantJob.status = 'error';
            window._activeInstantJob.error = stage || 'Instant render failed';
          }
        }
      };

      // 1. YouTube Import (Real independent on-device download via YouTubeStreamDownloader.kt)
      if (endpoint.includes('/api/import-youtube')) {
        let reqUrl = '';
        try {
          const b = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {});
          reqUrl = (b.url || '').trim();
        } catch (_) { }

        if (!reqUrl) {
          return new Response(JSON.stringify({ ok: false, error: 'Please paste a video URL first.' }), {
            status: 400, headers: { 'Content-Type': 'application/json' }
          });
        }

        const jId = 'mobile_yt_' + Date.now();
        window._activeMobileYtJob = {
          ok: true,
          job_id: jId,
          id: jId,
          filename: 'YouTube_Download.mp4',
          status: 'downloading',
          progress: 5,
          stage: 'Connecting to YouTube...',
          detail: 'Resolving mobile MP4 stream...',
          logs: ['[YouTube] Connecting to YouTube stream...']
        };

        const maxHeight = parseInt(window._mobileSelectedImportQuality || document.querySelector('.mobile-import-quality-select')?.value || '4320', 10) || 4320;
        const capLang = document.getElementById('instantCaptionLang')?.value || document.getElementById('createLanguageSelect')?.value || 'auto';
        if (window.AndroidBridge && window.AndroidBridge.startYouTubeImportWithOptions) {
          window.AndroidBridge.startYouTubeImportWithOptions(reqUrl, maxHeight, capLang);
        } else if (window.AndroidBridge && window.AndroidBridge.startYouTubeImportWithQuality) {
          window.AndroidBridge.startYouTubeImportWithQuality(reqUrl, maxHeight);
        } else if (window.AndroidBridge && window.AndroidBridge.startYouTubeImport) {
          window.AndroidBridge.startYouTubeImport(reqUrl);
        }

        return new Response(JSON.stringify({
          ok: true,
          job_id: jId,
          filename: window._activeMobileYtJob.filename,
          message: 'Download started.'
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 2. Status Polling (Real RenderState / Import job status)
      if (endpoint.includes('/api/status/')) {
        const parts = endpoint.split('/api/status/');
        const rawId = (parts[1] || '').split('?')[0].trim();

        if (window._activeMobileYtJob && (rawId === window._activeMobileYtJob.job_id || rawId.startsWith('mobile_yt_'))) {
          return new Response(JSON.stringify(window._activeMobileYtJob), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        if (window._activeMobileRenderJob && (rawId === window._activeMobileRenderJob.job_id || rawId.startsWith('mobile_job_'))) {
          return new Response(JSON.stringify(window._activeMobileRenderJob), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        return new Response(JSON.stringify({
          ok: false,
          status: 'error',
          progress: 0,
          error: 'Job not found or Desktop Engine offline.'
        }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 3. Pipeline Start (/api/start) -> Real RenderForegroundService MP4 processing
      if (endpoint.includes('/api/start')) {
        let reqBody = {};
        try {
          if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
            options.body.forEach((v, k) => { if (typeof v === 'string') reqBody[k] = v; });
          } else if (typeof options.body === 'string') {
            reqBody = JSON.parse(options.body);
          } else {
            reqBody = options.body || {};
          }
        } catch (_) { }

        if (!window._lastAndroidUri) {
          return new Response(JSON.stringify({
            ok: false,
            error: 'Please choose a video from your phone gallery or import a link first.'
          }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }

        if (window._activeMobileRenderJob && window._activeMobileRenderJob.status === 'running' &&
          (Date.now() - (window._lastRenderStartMs || 0)) < 4000) {
          return new Response(JSON.stringify({
            ok: true,
            job_id: window._activeMobileRenderJob.job_id,
            message: 'Render already in progress.'
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        window._lastRenderStartMs = Date.now();

        const rId = 'mobile_job_' + Date.now();
        // Support user-selected min/max clip lengths up to 180s; AndroidMediaProcessor varies length min..max and snaps to sentences
        const minDur = Math.max(5, Math.min(180, Number(reqBody.min_duration || 20) || 20));
        const dur = Math.max(minDur, Math.min(180, Number(reqBody.max_duration || reqBody.duration || 60) || 60));
        const isSplit = reqBody.layout === 'split' || reqBody.split_screen === '1' || reqBody.gaming_split === '1';
        const isBlurFill = reqBody.layout === 'blur_fill';
        const isForceCrop = reqBody.layout === 'center_crop';
        const layoutMode = isSplit ? 'split' : (isBlurFill ? 'blur_fill' : (isForceCrop ? 'force_crop' : 'center'));
        const captionsOn = reqBody.captions !== 'no' && reqBody.disable_captions !== '1' && reqBody.captions_enabled !== '0' && reqBody.font !== 'none';
        const count = Math.max(1, Math.min(10, Number(reqBody.clips || reqBody.clips_count || reqBody.num_clips || 1)));

        window._activeMobileRenderJob = {
          ok: true,
          job_id: rId,
          id: rId,
          status: 'running',
          progress: 5,
          stage: 'Initializing hardware Media3 HD engine...',
          detail: 'Preparing real MP4 render...',
          logs: [`[Media3] Starting ${layoutMode} HD render (${minDur}–${dur}s, ${count} clip(s), captions=${captionsOn})...`],
          events: [{ kind: 'log', message: `[Media3] Starting ${layoutMode} HD render (${minDur}–${dur}s, ${count} clip(s), captions=${captionsOn})...` }],
          outputs: [],
          candidates: [],
          output_metadata: {}
        };

        const maxHeight = parseInt(window._mobileSelectedImportQuality || document.querySelector('.mobile-import-quality-select')?.value || '4320', 10) || 4320;
        const pgState = window.captionPlaygroundState || {};
        // Ensure default mobile caption design respects user selection (HTML default: dynamic)
        const activeCapSel = document.getElementById('betaCaptionAccent')?.value || document.getElementById('captionAccentSelect')?.value || '';
        const captionStyle = reqBody.caption_accent || activeCapSel || pgState.styleId || 'dynamic';
        const captionFont = reqBody.font || document.getElementById('fontSelect')?.value || 'Montserrat Extra Bold';
        const captionSize = Number(reqBody.caption_font_size || pgState.fontSize || 44) || 44;
        const captionYPct = Number(reqBody.caption_y_pct || pgState.yPercent || 75) || 75;
        const textEnabled = reqBody.text_enabled === '1' || reqBody.text_enabled === 'true' || document.getElementById('textEnabled')?.checked;
        const textOverlayText = textEnabled ? (reqBody.text_content || document.getElementById('textContent')?.value || '') : '';
        const textOverlayColor = reqBody.text_color || document.getElementById('textColor')?.value || '#FFFFFF';
        const textOverlaySize = Number(reqBody.text_size || 42) || 42;
        const textOverlayX = Number(reqBody.text_x || 50) || 50;
        const textOverlayY = Number(reqBody.text_y || 18) || 18;

        if (window.AndroidBridge && window.AndroidBridge.startRenderWithOptions) {
          window.AndroidBridge.startRenderWithOptions(JSON.stringify({
            uriStr: window._lastAndroidUri,
            minDurationSec: minDur,
            durationSec: dur,
            layout: layoutMode,
            captionsEnabled: captionsOn,
            clipsCount: count,
            maxHeight: maxHeight,
            captionStyle: captionStyle,
            captionFont: captionFont,
            captionSize: captionSize,
            captionYPct: captionYPct,
            captionMinWords: Math.max(1, Math.min(8, parseInt(reqBody.caption_min_words || document.getElementById('captionMinWords')?.value || '2', 10) || 2)),
            captionMaxWords: Math.max(1, Math.min(12, parseInt(reqBody.caption_max_words || document.getElementById('captionMaxWords')?.value || '4', 10) || 4)),
            swapSplit: Boolean(reqBody.swap_split === '1' || reqBody.swap_split === true),
            wholeGameplay: Boolean(reqBody.whole_gameplay === '1' || reqBody.whole_gameplay === true),
            textOverlayText: textOverlayText,
            textOverlayX: textOverlayX,
            textOverlayY: textOverlayY,
            textOverlaySize: textOverlaySize,
            textOverlayColor: textOverlayColor,
            captionLang: reqBody.language || reqBody.caption_language || document.getElementById('createLanguageSelect')?.value || 'auto',
            faceTrack: window._mobileFaceTrack !== false
          }));
        } else if (window.AndroidBridge && window.AndroidBridge.startRenderWithQuality) {
          window.AndroidBridge.startRenderWithQuality(window._lastAndroidUri, dur, layoutMode, captionsOn, count, maxHeight);
        } else if (window.AndroidBridge && window.AndroidBridge.startRenderWithCount) {
          window.AndroidBridge.startRenderWithCount(window._lastAndroidUri, dur, layoutMode, captionsOn, count);
        } else if (window.AndroidBridge && window.AndroidBridge.startRender) {
          window.AndroidBridge.startRender(window._lastAndroidUri, dur, layoutMode, captionsOn);
        }

        return new Response(JSON.stringify({
          ok: true,
          job_id: rId,
          message: 'Started real on-device MP4 render.'
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 4. Instant Clipping Start -> Real RenderForegroundService MP4 processing
      if (endpoint.includes('/api/instant/start')) {
        let reqBody = {};
        try {
          reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {});
        } catch (_) { }

        const srcUri = (reqBody.youtube_url || '').trim() || window._lastAndroidUri || '';
        if (!srcUri) {
          return new Response(JSON.stringify({
            ok: false,
            error: 'Please choose a video from your gallery or paste a YouTube link first.'
          }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }

        const iId = 'instant_mobile_' + Date.now();
        const dur = Math.max(5, Math.min(180, Number(reqBody.duration || 30)));
        window._activeInstantJob = {
          ok: true,
          job_id: iId,
          status: 'running',
          progress: 5,
          stage: 'Initializing MediaCodec 9:16 MP4 render...',
          detail: 'Hardware vertical MP4 encoding...',
          logs: ['⚡ Initializing mobile video engine...'],
          outputs: [],
          clip_paths: [],
          clips: []
        };

        const count = Math.max(1, Math.min(10, Number(reqBody.clips || reqBody.clips_count || reqBody.num_clips || 1)));
        const pgState = window.captionPlaygroundState || {};
        const rawCreateFont = window._mobileInstantFont || document.getElementById('fontSelect')?.value || 'Montserrat Extra Bold';
        const instantFont = (rawCreateFont && rawCreateFont !== 'none') ? rawCreateFont : 'Montserrat Extra Bold';
        const instantMinWords = Math.max(1, Math.min(8, parseInt(document.getElementById('captionMinWords')?.value || '2', 10) || 2));
        const instantMaxWords = Math.max(instantMinWords, Math.min(12, parseInt(document.getElementById('captionMaxWords')?.value || '4', 10) || 4));
        if (window.AndroidBridge && window.AndroidBridge.startRenderWithOptions) {
          window.AndroidBridge.startRenderWithOptions(JSON.stringify({
            uriStr: srcUri,
            durationSec: dur,
            layout: (reqBody.layout === 'center_crop' ? 'force_crop' : (reqBody.layout || 'center')),
            captionsEnabled: reqBody.captions !== 'no',
            clipsCount: count,
            maxHeight: parseInt(window._mobileSelectedImportQuality || '4320', 10) || 4320,
            captionStyle: pgState.styleId || 'dynamic',
            captionFont: instantFont,
            captionSize: pgState.fontSize || 44,
            captionYPct: pgState.yPercent || 75,
            captionMinWords: instantMinWords,
            captionMaxWords: instantMaxWords,
            captionLang: reqBody.caption_lang || document.getElementById('instantCaptionLang')?.value || 'auto',
            faceTrack: typeof reqBody.face_track === 'boolean' ? reqBody.face_track : (window._mobileFaceTrack !== false),
            streamClipBeta: !!reqBody.stream_clip_beta
          }));
        } else if (window.AndroidBridge && window.AndroidBridge.startRenderWithCount) {
          window.AndroidBridge.startRenderWithCount(srcUri, dur, reqBody.layout || 'center', reqBody.captions !== 'no', count);
        } else if (window.AndroidBridge && window.AndroidBridge.startRender) {
          window.AndroidBridge.startRender(srcUri, dur, reqBody.layout || 'center', reqBody.captions !== 'no');
        }

        return new Response(JSON.stringify({ ok: true, job_id: iId, message: 'Instant MP4 pipeline started.' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/instant/status/')) {
        const cur = window._activeInstantJob || { ok: false, status: 'error', progress: 0, error: 'No active instant job' };
        return new Response(JSON.stringify(cur), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 4b. Live Stream Studio handled natively by MobileLiveManager via callApiAsync

      // 5. Upload Interceptor (also supports Pro Editor)
      if (endpoint.includes('/api/upload')) {
        const uId = 'mobile_job_' + Date.now();
        const activePath = (window.AndroidBridge && window.AndroidBridge.getActiveVideoPath)
          ? window.AndroidBridge.getActiveVideoPath()
          : (window._lastAndroidUri || '');
        return new Response(JSON.stringify({
          ok: true,
          job_id: uId,
          filename: 'user_selected_video.mp4',
          file_url: activePath ? (activePath.startsWith('file://') ? activePath : 'file://' + activePath) : ''
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 5c. SFX Library & Timed SFX/FX Export (on-device Media3 Transformer)
      if (endpoint.startsWith('/api/sfx/list') || endpoint === '/api/editor/apply-sfx') {
        const bodyStr = endpoint === '/api/editor/apply-sfx'
          ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body || {}))
          : null;
        const nativeRes = await callDesktopBridgeAsync(options.method || 'GET', endpoint, bodyStr, null);
        if (nativeRes) {
          try {
            const parsed = JSON.parse(nativeRes);
            return new Response(parsed.body || JSON.stringify(parsed), {
              status: parsed.status || (parsed.ok ? 200 : 500),
              headers: { 'Content-Type': 'application/json' }
            });
          } catch (_) { }
        }
      }

      // 5b. Pro Video Editor Export & Status (routed to native Media3 Transformer via callApiAsync)
      if (endpoint === '/api/beta/editor/export' || endpoint.startsWith('/api/beta/editor/status/')) {
        let bodyStr = null;
        if (endpoint === '/api/beta/editor/export') {
          let pObj = {};
          try { pObj = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) { }
          if (!pObj.source_path && window._lastAndroidUri) {
            pObj.source_path = window._lastAndroidUri;
          }
          bodyStr = JSON.stringify(pObj);
        }
        const nativeRes = await callDesktopBridgeAsync(options.method || 'GET', endpoint, bodyStr, null);
        if (nativeRes) {
          try {
            const parsed = JSON.parse(nativeRes);
            return new Response(parsed.body || nativeRes, {
              status: parsed.status || 200,
              headers: { 'Content-Type': 'application/json' }
            });
          } catch (_) { }
        }
      }

      // 5c. Beta Apply Text
      if (endpoint.includes('/api/beta/apply-text')) {
        if (window.AndroidBridge && window.AndroidBridge.showToast) {
          window.AndroidBridge.showToast('✓ Text overlay settings saved for render!');
        }
        return new Response(JSON.stringify({ ok: true, message: 'Text overlay saved.' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 6. Clippy AI Model & Chat
      if (endpoint.includes('/api/clippy/model')) {
        return new Response(JSON.stringify({
          ok: true,
          model: "qwen3:4b (Fastest Local AI)",
          provider: "builtin",
          speed: "Instant"
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // /api/clippy/chat and /api/chat/ai-reply are handled live by paired PC backend or native MainActivity.kt (VIP -> Ollama -> Groq -> HF -> Others)
      if (endpoint.includes('/api/clippy/chat') || endpoint.includes('/api/chat/ai-reply')) {
        return new Response(JSON.stringify({
          ok: false,
          error: 'No live AI model responded yet. Start Termux Ollama (qwen3:4b) or add a free Groq/HF key in Models Hub.'
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 7. Models Hub & Ollama (Real schema: string[] for #modelSelect + live Ollama & GGUF status + delete!)
      const getMobileLocalSnapshot = () => {
        let snap = { ok: true, ollama_up: false, ollama_models: [], gguf_installed: false, gguf_bytes: 0, part_bytes: 0, expected_bytes: 2497280256, downloading: false, dl_progress: 0, dl_status: '' };
        try {
          if (window.AndroidBridge && window.AndroidBridge.getLocalModelsJson) {
            const raw = window.AndroidBridge.getLocalModelsJson();
            if (raw) snap = Object.assign(snap, JSON.parse(raw));
          }
        } catch (_) { }
        return snap;
      };

      const buildMobileModelStrings = (snap) => {
        const list = [];
        const seen = new Set();
        const add = (id) => {
          const clean = String(id || '').trim();
          if (!clean) return;
          const k = clean.toLowerCase();
          if (seen.has(k)) return;
          seen.add(k);
          list.push(clean);
        };
        if (Array.isArray(snap.ollama_models)) snap.ollama_models.forEach(add);
        if (snap.gguf_installed) add('qwen3:4b');
        // Always include built-in mobile modes so the selector is usable even before Ollama is pulled
        add('llama3.2-mobile');
        add('whisper-audio-energy');
        add('instant-heuristic');
        return list;
      };

      if (endpoint.includes('/api/models/ollama/details')) {
        const snap = getMobileLocalSnapshot();
        const details = [];
        const seen = new Set();
        if (Array.isArray(snap.ollama_models)) {
          snap.ollama_models.forEach((n) => {
            if (!n || seen.has(n)) return;
            seen.add(n);
            details.push({ name: n, size: 'Ollama Local', installed: true, source: 'ollama' });
          });
        }
        if (snap.gguf_installed && !seen.has('qwen3:4b')) {
          const gb = (Number(snap.gguf_bytes || 0) / (1024 * 1024 * 1024)).toFixed(2);
          details.push({ name: 'qwen3:4b', size: `${gb} GB GGUF`, installed: true, source: 'local_gguf' });
        }
        const savedModel = (window.AndroidBridge && window.AndroidBridge.getSelectedMobileModel)
          ? window.AndroidBridge.getSelectedMobileModel()
          : (localStorage.getItem('clipify_mobile_ai_model') || 'qwen3:4b');
        return new Response(JSON.stringify({
          ok: true,
          ollama_up: !!snap.ollama_up,
          models: details,
          default: details.some((d) => d.name === savedModel) ? savedModel : (details[0]?.name || '')
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/ollama/download-status')) {
        const snap = getMobileLocalSnapshot();
        return new Response(JSON.stringify({
          ok: true,
          active: !!snap.downloading,
          progress: Number(snap.dl_progress || 0),
          status: snap.dl_status || (snap.gguf_installed ? 'Installed & ready' : 'Not installed'),
          error: ''
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/ollama/delete')) {
        let reqBody = {};
        try { reqBody = options?.body ? JSON.parse(options.body) : {}; } catch (_) { }
        const target = String(reqBody.model || reqBody.name || 'qwen3:4b').trim();
        let res = { ok: false, error: 'Delete unavailable' };
        try {
          if (window.AndroidBridge && window.AndroidBridge.deleteLocalModel) {
            res = JSON.parse(window.AndroidBridge.deleteLocalModel(target) || '{}');
          }
        } catch (e) { res = { ok: false, error: String(e) }; }
        return new Response(JSON.stringify(res), { status: res.ok ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/ollama/download') || endpoint.includes('/api/models/ollama/pull')) {
        let reqBody = {};
        try { reqBody = options?.body ? JSON.parse(options.body) : {}; } catch (_) { }
        const target = String(reqBody.model || reqBody.name || 'qwen3:4b').trim();
        if (window.AndroidBridge && window.AndroidBridge.checkAndPullOllamaModel) {
          try { window.AndroidBridge.checkAndPullOllamaModel(target); } catch (_) { }
          return new Response(JSON.stringify({ ok: true, started: true, model: target }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: false, error: 'Model download service unavailable.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/scan')) {
        const snap = getMobileLocalSnapshot();
        const models = buildMobileModelStrings(snap);
        return new Response(JSON.stringify({
          ok: models.length > 0,
          models,
          ollama_up: !!snap.ollama_up,
          default: models[0] || 'llama3.2-mobile'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/config')) {
        const snap = getMobileLocalSnapshot();
        const saved = (window.AndroidBridge && window.AndroidBridge.getSelectedMobileModel)
          ? window.AndroidBridge.getSelectedMobileModel()
          : (localStorage.getItem('clipify_mobile_ai_model') || 'qwen3:4b');
        return new Response(JSON.stringify({
          ok: true,
          provider: 'ollama',
          ollama_up: !!snap.ollama_up,
          default_model: saved,
          hf_model: 'Qwen/Qwen2.5-7B-Instruct'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models') && !endpoint.includes('/api/models/config') && !endpoint.includes('/api/models/huggingface') && !endpoint.includes('/api/models/verify-hf')) {
        const pcRes = await callDesktopBridgeAsync('GET', '/api/models', null, null);
        if (pcRes) {
          try {
            const p = JSON.parse(pcRes);
            if (p.ok && p.status === 200 && p.body) {
              const b = JSON.parse(p.body);
              if (Array.isArray(b.models) && b.models.length > 0) {
                return new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
              }
            }
          } catch (_) { }
        }
        const snap = getMobileLocalSnapshot();
        const modelStrings = buildMobileModelStrings(snap);
        const savedModel = (window.AndroidBridge && window.AndroidBridge.getSelectedMobileModel)
          ? window.AndroidBridge.getSelectedMobileModel()
          : (localStorage.getItem('clipify_mobile_ai_model') || 'qwen3:4b');
        const defaultModel = modelStrings.includes(savedModel) ? savedModel : modelStrings[0];
        return new Response(JSON.stringify({
          ok: true,
          ollama_up: !!snap.ollama_up,
          gguf_installed: !!snap.gguf_installed,
          models: modelStrings,
          default_model: defaultModel,
          default: defaultModel
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      // 8. General Health
      if (endpoint.includes('/api/health')) {
        return new Response(JSON.stringify({ ok: true, status: 'healthy', platform: 'android' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 9. Standalone Mobile System GPUs
      if (endpoint.includes('/api/system/gpus')) {
        return new Response(JSON.stringify({
          ok: true,
          active_gpu: 'mobile_mediacodec',
          active: { id: 'mobile_mediacodec', name: 'MediaCodec Hardware GPU', vendor: 'android', active: true, recommended: true },
          gpus: [{ id: 'mobile_mediacodec', name: 'MediaCodec Hardware GPU', vendor: 'android', active: true, recommended: true }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      // 10. Trending Fallback (Only reached if MobileTrendingFetcher + PC are both unreachable)
      if (endpoint.includes('/api/trending/')) {
        const plat = endpoint.split('/api/trending/')[1]?.split('?')[0] || 'youtube';
        return new Response(JSON.stringify({
          ok: false,
          platform: plat,
          error: 'Unable to fetch live trending feed. Check your internet connection.',
          gameplay_videos: [],
          live_streams: []
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // Standalone Mobile AI Video Creation Catalog & Honest Hardware Status
      if (endpoint.startsWith('/api/ai-video/')) {
        const mobileAivOfflineModels = [
          { id: 'wan2.1-t2v-1.3b', label: 'Wan 2.1 T2V 1.3B (28.9 GB · ~8 GB VRAM)', repo: 'Wan-AI/Wan2.1-T2V-1.3B-Diffusers', size_gb: 28.94, vram_gb: 8, modes: ['t2v'], license: 'apache-2.0', gated: false, notes: 'Lightest real Wan text-to-video pipeline. Run on My PC (Paired) with CUDA GPU.' },
          { id: 'wan2.2-ti2v-5b', label: 'Wan 2.2 TI2V 5B (34.2 GB · ~12 GB VRAM)', repo: 'Wan-AI/Wan2.2-TI2V-5B-Diffusers', size_gb: 34.2, vram_gb: 12, modes: ['t2v', 'i2v'], license: 'apache-2.0', gated: false, notes: 'Unified Text- & Image-to-Video with shot chaining. Run on My PC (Paired).' },
          { id: 'wan2.1-t2v-14b', label: 'Wan 2.1 T2V 14B (80.4 GB · ~24 GB VRAM)', repo: 'Wan-AI/Wan2.1-T2V-14B-Diffusers', size_gb: 80.41, vram_gb: 24, modes: ['t2v'], license: 'apache-2.0', gated: false, notes: 'High-quality Wan 2.1 14B. Requires 24+ GB VRAM PC or remote GPU.' },
          { id: 'wan2.1-i2v-14b-480p', label: 'Wan 2.1 I2V 14B 480p (90.1 GB · ~24 GB VRAM)', repo: 'Wan-AI/Wan2.1-I2V-14B-480P-Diffusers', size_gb: 90.1, vram_gb: 24, modes: ['i2v'], license: 'apache-2.0', gated: false, notes: 'Image-to-video 480p shot chaining. Requires 24+ GB VRAM PC.' },
          { id: 'wan2.2-t2v-a14b', label: 'Wan 2.2 T2V A14B MoE (126.2 GB · ~40 GB VRAM)', repo: 'Wan-AI/Wan2.2-T2V-A14B-Diffusers', size_gb: 126.2, vram_gb: 40, modes: ['t2v'], license: 'apache-2.0', gated: false, notes: 'Flagship Wan 2.2 MoE text-to-video (remote GPU).' },
          { id: 'agnes-video-2.0-moe', label: 'Agnes-Video 2.0 MoE (43.4 GB · ~40 GB VRAM)', repo: 'Agnes-AI/Agnes-Video-2.0-MoE', size_gb: 43.35, vram_gb: 40, modes: ['t2v', 'i2v'], license: 'apache-2.0', gated: false, notes: 'Verified Agnes-AI open-weight MoE repo (remote GPU recommended).' }
        ];
        const mobileAivCloudModels = [
          { id: 'agnes-video-2.5-flash', label: 'agnes-video-2.5-flash (Cloud BYOK · RokoAPI)', tier: 'free', default_base_url: 'https://api.rokoapi.com/v1', notes: 'Hosted Agnes 2.5 Flash API. Requires your valid BYOK API key.' },
          { id: 'agnes-video-2.5', label: 'agnes-video-2.5 (Cloud BYOK · paid slot)', tier: 'paid', default_base_url: 'https://api.rokoapi.com/v1', notes: 'Higher-tier hosted Agnes 2.5 API slot. Requires a valid BYOK API key.' },
          { id: 'agnes-video-v2.0', label: 'agnes-video-v2.0 (legacy · vimax-agnes compat)', tier: 'legacy', default_base_url: 'https://api.rokoapi.com/v1', notes: 'Legacy compatibility slot for vimax-agnes gateway endpoints.' }
        ];
        const mobileAivAspectRatios = [
          { id: '9:16', label: '9:16 (Vertical)', w: 480, h: 832, warning: 'Known 2.5-series cloud quirk: verify output orientation before publishing.' },
          { id: '16:9', label: '16:9 (Landscape)', w: 832, h: 480, warning: '' },
          { id: '1:1', label: '1:1 (Square)', w: 640, h: 640, warning: '' },
          { id: '3:4', label: '3:4 (Portrait)', w: 576, h: 768, warning: '' }
        ];
        if (endpoint.includes('/api/ai-video/options')) {
          return new Response(JSON.stringify({
            ok: true,
            cloud_models: mobileAivCloudModels,
            offline_models: mobileAivOfflineModels,
            aspect_ratios: mobileAivAspectRatios,
            wan_3_notice: 'Wan 3.0 is hosted/API-only. Pair your Windows PC via LAN/Tailscale or use Cloud BYOK.',
            hardware: {
              can_run_local_diffusion: false,
              cuda_available: false,
              gpu_name: 'Android Mobile Device',
              vram_gb: 0,
              free_disk_gb: 0,
              models_dir: 'My PC (Paired) / Cloud BYOK',
              blockers: ['Local Wan diffusion runs on a PC CUDA GPU — enter your PC URL + pairing token above or switch to Cloud (BYOK).']
            }
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/ai-video/models')) {
          return new Response(JSON.stringify({
            ok: true,
            models: mobileAivOfflineModels.map((m) => Object.assign({}, m, { status: 'remote_only', downloaded_bytes: 0, total_bytes: Math.round(m.size_gb * 1e9) })),
            token: { configured: false, account: '', masked: '' }
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/ai-video/token')) {
          return new Response(JSON.stringify({ ok: false, configured: false, error: 'Pair your Windows PC backend to store Hugging Face tokens securely.' }), {
            status: 400, headers: { 'Content-Type': 'application/json' }
          });
        }
        if (endpoint.includes('/api/ai-video/prompt/enhance')) {
          let bodyObj = {};
          try { bodyObj = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) {}
          const base = String(bodyObj.prompt || '').trim();
          const ar = String(bodyObj.aspect_ratio || '9:16');
          if (base.length < 3) {
            return new Response(JSON.stringify({ ok: false, error: 'Enter at least 3 characters first.' }), {
              status: 422, headers: { 'Content-Type': 'application/json' }
            });
          }
          return new Response(JSON.stringify({
            ok: true,
            enhanced_prompt: `${base.replace(/\.+$/, '')}. Dynamic slow dolly push-in, 35mm lens, shallow depth of field; high-contrast directional lighting, subtle film grain; fluid 24fps natural motion; ${ar} framing.`,
            negative_prompt: 'blurry, distorted limbs, frame flicker, temporal warping, watermark, compressed artifacts',
            source: 'mobile_offline'
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/ai-video/jobs')) {
          const reqMethod = (options.method || 'GET').toUpperCase();
          if (reqMethod === 'GET') {
            return new Response(JSON.stringify({ ok: true, jobs: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          let bodyObj = {};
          try { bodyObj = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) {}
          const hdrs = options.headers || {};
          const byok = String(hdrs['X-Clipify-BYOK'] || hdrs['x-clipify-byok'] || bodyObj.api_key || '').trim();
          if (bodyObj.mode === 'cloud' && byok) {
            const baseUrl = String((bodyObj.gateway_enabled && bodyObj.gateway_url) || 'https://api.rokoapi.com/v1').replace(/\/+$/, '');
            try {
              const upResp = await originalFetch(`${baseUrl}/videos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${byok}` },
                body: JSON.stringify({
                  model: bodyObj.model_id || 'agnes-video-2.5-flash',
                  prompt: bodyObj.prompt || '',
                  negative_prompt: bodyObj.negative_prompt || '',
                  aspect_ratio: bodyObj.aspect_ratio || '9:16',
                  duration: Number(bodyObj.duration_sec || 5)
                })
              });
              const upJson = await upResp.json().catch(() => ({}));
              if (!upResp.ok) {
                return new Response(JSON.stringify({ ok: false, error: upJson.error || `Cloud API HTTP ${upResp.status}` }), {
                  status: 400, headers: { 'Content-Type': 'application/json' }
                });
              }
              const jid = String(upJson.id || upJson.video_id || ('cloud_' + Date.now()));
              const vurl = String(upJson.video_url || upJson.url || '');
              return new Response(JSON.stringify({
                ok: true,
                job: {
                  id: jid,
                  status: vurl ? 'done' : 'queued',
                  progress: vurl ? 1 : 0.25,
                  video_url: vurl,
                  error: vurl ? '' : 'Cloud job queued remotely — check provider dashboard.',
                  logs: [{ ts: new Date().toLocaleTimeString(), tag: '[CLOUD]', msg: vurl ? 'Video ready!' : `Accepted (${jid}).` }]
                }
              }), { status: 202, headers: { 'Content-Type': 'application/json' } });
            } catch (cloudErr) {
              return new Response(JSON.stringify({ ok: false, error: `Cloud BYOK request failed: ${cloudErr.message}` }), {
                status: 400, headers: { 'Content-Type': 'application/json' }
              });
            }
          }
          return new Response(JSON.stringify({
            ok: false,
            error: 'Wan diffusion cannot run directly on Android hardware. Enter your paired Windows PC backend URL + token (LAN or Tailscale) and tap Test, or switch to Cloud (BYOK) with a valid API key.'
          }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }
      }

      // 11. Standalone Mobile Projects / Recent Clips (cached 12s to avoid repeated IPC on rapid tab switches)
      if (endpoint === '/api/projects' || endpoint.startsWith('/api/projects?')) {
        const nowMs = Date.now();
        if (window.__mobProjRespCache && (nowMs - window.__mobProjRespCacheAt) < 12000) {
          return new Response(window.__mobProjRespCache, {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        let clips = [];
        let metaStore = {};
        try { metaStore = JSON.parse(localStorage.getItem('clipify_mobile_clip_meta') || '{}'); } catch (_) { }
        try {
          if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
            clips = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
          }
        } catch (_) { }
        const projects = clips.map((c, idx) => {
          const m = metaStore[c.name] || {};
          const fileUrl = c.path ? toPlayableMediaUrl(c.path) : '';
          const thumbUrl = c.thumbUrl || (fileUrl.includes('/media?path=') ? fileUrl.replace('/media?path=', '/thumb?path=') : '');
          const durSec = Number(c.durationSec || m.duration || 30);
          const resolvedTitle = c.title || m.title || (c.name || ('Clipify Short ' + (idx + 1))).replace(/\.mp4$/i, '');
          const resolvedDesc = c.description || m.description || `${c.formattedSize || 'MP4'} · ${durSec}s · Saved in Movies/ClipifyAI`;
          const resolvedCat = c.category || m.category || 'standard';
          return {
            id: 'mobile_proj_' + idx + '_' + (c.dateModified || Date.now()),
            name: resolvedTitle,
            title: resolvedTitle,
            source: c.name || 'Mobile Short',
            filename: c.name || '',
            status: 'done',
            duration: durSec,
            dateModified: c.dateModified || Date.now(),
            created_at: Math.floor((c.dateModified || Date.now()) / 1000),
            thumbUrl: thumbUrl,
            category: resolvedCat,
            outputs: c.path ? [fileUrl] : [],
            output_metadata: c.path ? {
              [fileUrl]: {
                title: resolvedTitle,
                description: resolvedDesc
              }
            } : {}
          };
        });
        const jsonOut = JSON.stringify({ ok: true, projects });
        window.__mobProjRespCache = jsonOut;
        window.__mobProjRespCacheAt = nowMs;
        return new Response(jsonOut, {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 11b. Clip Metadata & Auto-Fill Metadata (Android local cache lookup so real generated title always appears)
      if (endpoint.includes('/api/metadata/') || endpoint.includes('/api/publish/metadata/generate')) {
        let reqBody = {};
        if (options && typeof options.body === 'string') {
          try { reqBody = JSON.parse(options.body || '{}') || {}; } catch (_) {}
        }
        let targetName = String(reqBody.filename || '').trim();
        let targetTitle = String(reqBody.title || '').trim();
        if (!targetName && endpoint.includes('/api/metadata/')) {
          try {
            const parts = endpoint.split('?')[0].split('/');
            targetName = decodeURIComponent(parts[parts.length - 1] || '');
          } catch (_) {}
        }
        const findSavedMeta = () => {
          const cleanMatch = String(targetName || '').split(/[\\/]/).pop().toLowerCase();
          try {
            if (window.__mobProjRespCache) {
              const parsed = JSON.parse(window.__mobProjRespCache);
              const list = (parsed && Array.isArray(parsed.projects)) ? parsed.projects : [];
              for (const p of list) {
                const fn = String(p.filename || p.source || '').split(/[\\/]/).pop().toLowerCase();
                if ((cleanMatch && fn && (fn === cleanMatch || fn.includes(cleanMatch) || cleanMatch.includes(fn))) || (reqBody.job_id && p.id === reqBody.job_id)) {
                  const om = (p.output_metadata && Object.values(p.output_metadata)[0]) || {};
                  const t = String(om.title || p.title || '').trim();
                  const d = String(om.description || '').trim();
                  if (t && t.toLowerCase() !== 'media') return { title: t, description: d };
                }
              }
            }
          } catch (_) {}
          try {
            if (window.AndroidBridge && window.AndroidBridge.getSavedClipsJson) {
              const clips = JSON.parse(window.AndroidBridge.getSavedClipsJson() || '[]');
              if (Array.isArray(clips)) {
                for (const c of clips) {
                  const fn = String(c.name || '').toLowerCase();
                  if (cleanMatch && fn && (fn === cleanMatch || fn.includes(cleanMatch) || cleanMatch.includes(fn))) {
                    const t = String(c.title || (c.name || '').replace(/\.mp4$/i, '').replace(/[_-]+/g, ' ')).trim();
                    const d = String(c.description || '').trim();
                    if (t && t.toLowerCase() !== 'media') return { title: t, description: d };
                  }
                }
              }
            }
          } catch (_) {}
          return null;
        };
        const found = findSavedMeta();
        const fallbackClean = String(targetTitle || targetName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')).trim();
        const finalTitle = (found && found.title) || (fallbackClean && fallbackClean.toLowerCase() !== 'media' ? fallbackClean : 'Viral Short Highlight');
        const finalDesc = (found && found.description)
          ? (found.description.includes('#') ? found.description : `${found.description}\n\n#Shorts #ClipifyAI #Viral`)
          : `${finalTitle}\n\n#Shorts #ClipifyAI #Viral`;
        return new Response(JSON.stringify({
          ok: true,
          title: finalTitle,
          description: finalDesc,
          hashtags: ['#Shorts', '#ClipifyAI', '#Viral'],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      // 12. Standalone Live Transcript & Preferences
      if (endpoint.includes('/api/live/transcript')) {
        return new Response(JSON.stringify({ ok: true, transcript: [], segments: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (endpoint.includes('/api/live/preferences')) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 13. Standalone Mobile Narrate Voices (34 matching Windows Kokoro 82M + SAPI), Gameplay Clips (24 + 62), History & TTS Render
      const KOKORO_AND_SAPI_VOICES = [
        // American Female (11)
        { id: 'af_heart', name: 'Heart (Warm Flagship)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_bella', name: 'Bella (Energetic Host)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_nicole', name: 'Nicole (Soft Whisper)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_aoede', name: 'Aoede (Expressive)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_kore', name: 'Kore (Crisp News)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_sarah', name: 'Sarah (Clear Story)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_nova', name: 'Nova (Bright Creator)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_sky', name: 'Sky (Youthful)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_alloy', name: 'Alloy (Balanced)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_jessica', name: 'Jessica (Natural)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'af_river', name: 'River (Calm Narrator)', category: 'Kokoro US', language: 'English (US)', gender: 'Female', engine: 'Kokoro 82M' },
        // American Male (9)
        { id: 'am_fenrir', name: 'Fenrir (Deep Dramatic)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_michael', name: 'Michael (Smooth Story)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_puck', name: 'Puck (Fast Viral)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_echo', name: 'Echo (Trailer Bass)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_eric', name: 'Eric (Documentary)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_liam', name: 'Liam (Friendly Host)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_onyx', name: 'Onyx (Dark Horror)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_adam', name: 'Adam (Classic Short)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'am_santa', name: 'Atlas (Rich Baritone)', category: 'Kokoro US', language: 'English (US)', gender: 'Male', engine: 'Kokoro 82M' },
        // British Female (4)
        { id: 'bf_emma', name: 'Emma (UK Storyteller)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'bf_isabella', name: 'Isabella (UK Crisp)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'bf_alice', name: 'Alice (UK Warm)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Female', engine: 'Kokoro 82M' },
        { id: 'bf_lily', name: 'Lily (UK Bright)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Female', engine: 'Kokoro 82M' },
        // British Male (4)
        { id: 'bm_george', name: 'George (UK Classic)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'bm_fable', name: 'Fable (UK Dramatic)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'bm_lewis', name: 'Lewis (UK Deep)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Male', engine: 'Kokoro 82M' },
        { id: 'bm_daniel', name: 'Daniel (UK News)', category: 'Kokoro UK', language: 'English (UK)', gender: 'Male', engine: 'Kokoro 82M' },
        // System / SAPI Classic Profiles (6 -> 34 total)
        { id: 'sapi_david', name: 'David (Desktop US)', category: 'System SAPI', language: 'English (US)', gender: 'Male', engine: 'Android TTS' },
        { id: 'sapi_zira', name: 'Zira (Desktop US)', category: 'System SAPI', language: 'English (US)', gender: 'Female', engine: 'Android TTS' },
        { id: 'sapi_mark', name: 'Mark (Fast Recap)', category: 'System SAPI', language: 'English (US)', gender: 'Male', engine: 'Android TTS' },
        { id: 'sapi_hazel', name: 'Hazel (UK Neutral)', category: 'System SAPI', language: 'English (UK)', gender: 'Female', engine: 'Android TTS' },
        { id: 'sapi_aria', name: 'Aria (Studio Crisp)', category: 'System SAPI', language: 'English (US)', gender: 'Female', engine: 'Android TTS' },
        { id: 'sapi_ryan', name: 'Ryan (UK Punchy)', category: 'System SAPI', language: 'English (UK)', gender: 'Male', engine: 'Android TTS' }
      ];

      async function loadNarrateManifest() {
        if (Array.isArray(window._narrateManifestCache) && window._narrateManifestCache.length > 0) {
          return window._narrateManifestCache;
        }
        let raw = null;
        try {
          if (window.AndroidBridge && typeof window.AndroidBridge.readAssetText === 'function') {
            const txt = window.AndroidBridge.readAssetText('www/static/narrate_thumbs/manifest.json');
            if (txt && txt.trim().startsWith('[')) {
              raw = JSON.parse(txt.replace(/^\uFEFF/, ''));
            }
          }
        } catch (_) { }
        if (!raw) {
          try {
            const resp = await originalFetch('./static/narrate_thumbs/manifest.json');
            if (resp && resp.ok) {
              const txt = await resp.text();
              raw = JSON.parse(txt.replace(/^\uFEFF/, ''));
            }
          } catch (_) { }
        }
        if (Array.isArray(raw) && raw.length > 0) {
          window._narrateManifestCache = raw.map((item, idx) => ({
            id: item.id || ('win_n_' + String(idx + 1).padStart(2, '0')),
            name: item.name || ('Gameplay Loop ' + (idx + 1)),
            duration: 480,
            duration_label: 'Gameplay · 9:16',
            width: 1080,
            height: 1920,
            generated: false,
            thumbnail_url: item.thumb || `./static/narrate_thumbs/nclip_${String(idx + 1).padStart(2, '0')}.jpg`,
            bg: item.bg || `narrate_bg/bg_loop_${(idx % 4) + 1}.mp4`,
            path: item.bg || `narrate_bg/bg_loop_${(idx % 4) + 1}.mp4`
          }));
          return window._narrateManifestCache;
        }
        return [
          { id: 'win_n_01', name: 'Minecraft Parkour Vertical', duration: 600, duration_label: 'Gameplay · 9:16', width: 1080, height: 1920, generated: false, thumbnail_url: './static/narrate_thumbs/nclip_01.jpg', bg: 'narrate_bg/bg_loop_1.mp4', path: 'narrate_bg/bg_loop_1.mp4' },
          { id: 'win_n_02', name: 'GTA 5 Jump Stunts', duration: 480, duration_label: 'Gameplay · 9:16', width: 1080, height: 1920, generated: false, thumbnail_url: './static/narrate_thumbs/nclip_02.jpg', bg: 'narrate_bg/bg_loop_2.mp4', path: 'narrate_bg/bg_loop_2.mp4' },
          { id: 'win_n_03', name: 'Minecraft Parkour 4K', duration: 420, duration_label: 'Gameplay · 9:16', width: 1080, height: 1920, generated: false, thumbnail_url: './static/narrate_thumbs/nclip_03.jpg', bg: 'narrate_bg/bg_loop_3.mp4', path: 'narrate_bg/bg_loop_3.mp4' },
          { id: 'win_n_04', name: 'Subway Surfers Loop', duration: 360, duration_label: 'Gameplay · 9:16', width: 1080, height: 1920, generated: false, thumbnail_url: './static/narrate_thumbs/nclip_04.jpg', bg: 'narrate_bg/bg_loop_4.mp4', path: 'narrate_bg/bg_loop_4.mp4' }
        ];
      }

      if (endpoint.includes('/api/narrate/voices')) {
        return new Response(JSON.stringify({ ok: true, voices: KOKORO_AND_SAPI_VOICES }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/videos')) {
        const fullList = await loadNarrateManifest();
        const extraUnlocked = Boolean(window._mobileNarrateExtraUnlocked || localStorage.getItem('clipify_narrate_extra_unlocked') === '1');
        const DEFAULT_COUNT = 16;
        const extraCount = Math.max(0, fullList.length - DEFAULT_COUNT);
        const visible = extraUnlocked ? fullList : fullList.slice(0, DEFAULT_COUNT);
        return new Response(JSON.stringify({
          ok: true,
          videos: visible,
          folder: 'Clipify Gameplay Library',
          folders: ['Bundled 9:16 Gameplay Loops'],
          extra_clips_available: extraCount > 0,
          extra_clips_enabled: extraUnlocked,
          extra_clips_count: extraCount || 62
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/download-extra-status')) {
        const st = window._mobileNarrateExtraState || { status: 'idle', progress: 0, current_file: '', downloaded_count: 0, total_count: 62 };
        return new Response(JSON.stringify({ ok: true, state: st }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/download-extra')) {
        const fullList = await loadNarrateManifest();
        const extras = fullList.slice(16);
        const total = Math.max(1, extras.length);
        window._mobileNarrateExtraState = { status: 'downloading', progress: 0, current_file: 'Preparing library...', downloaded_count: 0, total_count: total };
        if (window._mobileNarrateExtraTimer) clearInterval(window._mobileNarrateExtraTimer);
        let done = 0;
        window._mobileNarrateExtraTimer = setInterval(() => {
          done = Math.min(total, done + 5);
          const pct = Math.round((done / total) * 100);
          const curItem = extras[Math.min(done - 1, extras.length - 1)];
          if (done >= total) {
            clearInterval(window._mobileNarrateExtraTimer);
            window._mobileNarrateExtraTimer = null;
            window._mobileNarrateExtraUnlocked = true;
            try { localStorage.setItem('clipify_narrate_extra_unlocked', '1'); } catch (_) { }
            window._mobileNarrateExtraState = { status: 'completed', progress: 100, current_file: 'All videos ready!', downloaded_count: total, total_count: total };
          } else {
            window._mobileNarrateExtraState = { status: 'downloading', progress: pct, current_file: curItem ? curItem.name : 'Gameplay clip', downloaded_count: done, total_count: total };
          }
        }, 180);
        return new Response(JSON.stringify({ ok: true, started: true, total_count: total }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/upload') || endpoint.includes('/api/narrate/library')) {
        const fullList = await loadNarrateManifest();
        return new Response(JSON.stringify({ ok: true, videos: fullList.slice(0, 24), video_id: fullList[0]?.id || 'win_n_01' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/history')) {
        const history = [];
        try {
          if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
            const localClips = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
            localClips.forEach((c, idx) => {
              const cat = String(c.category || '').toLowerCase();
              const fname = String(c.name || '');
              const isNarrate = cat === 'narrate' || fname.toLowerCase().startsWith('clipify_narrate_');
              if (!isNarrate) return;
              const playUrl = c.path ? toPlayableMediaUrl(c.path) : '';
              history.push({
                id: 'hist_' + idx + '_' + (c.dateModified || Date.now()),
                title: c.title || fname.replace(/\.mp4$/i, '').replace(/^Clipify_Narrate_/i, 'Narrated '),
                duration: Number(c.durationSec || 30),
                voice: c.voice || 'AI Voice',
                url: playUrl,
                path: c.path || '',
                thumbUrl: c.thumbUrl || ''
              });
            });
          }
        } catch (_) { }
        return new Response(JSON.stringify({ ok: true, history }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/generate')) {
        let reqBody = {};
        try {
          reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {});
        } catch (_) { }
        const manifest = await loadNarrateManifest();
        const pickedClip = manifest.find(v => v.id === reqBody.video) || manifest[0];
        const bgAsset = (pickedClip && pickedClip.bg) ? pickedClip.bg : 'narrate_bg/bg_loop_1.mp4';
        const speedNum = Number(reqBody.speed || 0);
        const speedMult = speedNum > 0 ? 1.15 : (speedNum < 0 ? 0.88 : 1.0);
        const ttsPayload = JSON.stringify({
          script: String(reqBody.script || '').trim(),
          voice: String(reqBody.voice || 'af_heart'),
          clip_id: String(reqBody.video || 'win_n_01'),
          bg: bgAsset,
          caption_mode: String(reqBody.caption_mode || 'sync-yellow'),
          caption_size: Number(reqBody.caption_size || 72),
          speed: speedMult,
          title: String(reqBody.script || 'Narrated Short').trim().split(/\s+/).slice(0, 7).join(' ')
        });
        const nativeRes = await callDesktopBridgeAsync('POST', '/api/narrate/tts-render', ttsPayload, '{"Content-Type":"application/json"}');
        if (nativeRes) {
          try {
            const p = JSON.parse(nativeRes);
            const b = JSON.parse(p.body || '{}');
            if (b.ok && b.id) {
              return new Response(JSON.stringify({ ok: true, job_id: b.id }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
              });
            }
          } catch (_) { }
        }
        return new Response(JSON.stringify({ ok: false, error: 'Could not start native narration render.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/status/')) {
        const jobId = endpoint.split('/api/narrate/status/')[1]?.split('?')[0] || '';
        if (jobId) {
          const nativeRes = await callDesktopBridgeAsync('GET', '/api/narrate/status/' + encodeURIComponent(jobId), null, '{}');
          if (nativeRes) {
            try {
              const p = JSON.parse(nativeRes);
              return new Response(p.body || '{}', {
                status: p.status || 200,
                headers: { 'Content-Type': 'application/json' }
              });
            } catch (_) { }
          }
        }
        return new Response(JSON.stringify({ ok: true, status: 'done', progress: 100, output: '' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/apply-branding/') || endpoint.includes('/api/trim/')) {
        let reqBody = {};
        try {
          reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {});
        } catch (_) { }
        window._mobileLastBranding = reqBody;
        try { localStorage.setItem('clipify_mobile_branding', JSON.stringify(reqBody)); } catch (_) { }
        const targetFile = reqBody.filename || reqBody.file || window.state?.reviewFile || '';
        if (window.AndroidBridge && window.AndroidBridge.showToast) {
          window.AndroidBridge.showToast('✓ Caption & branding style saved for mobile render!');
        }
        return new Response(JSON.stringify({
          ok: true,
          output: targetFile,
          message: 'Caption & branding settings applied on mobile.'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      // Mobile VIP (Account-Based + 25 Single-Use Codes + 2500 Tokens + Top 10 Cloud Models)
      if (endpoint.includes('/api/vip/')) {
        const VIP_CODES_25 = [
          'CLIP-9CL6-M5FD', 'CLIP-EAU6-XJMS', 'CLIP-Q8SZ-GRHA', 'CLIP-TLRD-AKHM', 'CLIP-Q4TP-ME66',
          'CLIP-P2DA-R4F2', 'CLIP-4F3K-F6HX', 'CLIP-ARDL-ZCTZ', 'CLIP-Q54H-Q8C2', 'CLIP-VNE6-Y3JJ',
          'CLIP-37UT-PBU5', 'CLIP-2QBN-P5SC', 'CLIP-BFQQ-NV77', 'CLIP-WSKU-ZRMW', 'CLIP-T55E-M676',
          'CLIP-WB7D-UKFU', 'CLIP-9CGT-SCDS', 'CLIP-4QQU-YTHM', 'CLIP-JD8M-Z86S', 'CLIP-5LYQ-YHNG',
          'CLIP-E8R6-7JSG', 'CLIP-6ZYU-FMHD', 'CLIP-3DB9-S9P3', 'CLIP-2H9Y-24B8', 'CLIP-HL5U-8U3Y'
        ];
        const TOP_CLOUD_MODELS = [
          { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen 2.5 72B Instruct' },
          { id: 'meta-llama/Llama-3.3-70B-Instruct', label: 'Llama 3.3 70B Instruct' },
          { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek R1' },
          { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek V3' },
          { id: 'Qwen/QwQ-32B', label: 'QwQ 32B Reasoning' },
          { id: 'google/gemma-2-27b-it', label: 'Gemma 2 27B IT' },
          { id: 'mistralai/Mistral-Small-24B-Instruct-2501', label: 'Mistral Small 24B' },
          { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', label: 'Qwen 2.5 32B Instruct' },
          { id: 'microsoft/Phi-4', label: 'Microsoft Phi-4' },
          { id: 'NousResearch/Hermes-3-Llama-3.1-8B', label: 'Hermes 3 Llama 8B' }
        ];
        let reqBody = {};
        try { reqBody = options?.body ? JSON.parse(options.body) : {}; } catch (_) { }
        const getReqUser = () => {
          const u = String(reqBody.username || (options?.headers && (options.headers['X-Clipify-User'] || options.headers['x-clipify-user'])) || '').trim();
          if (u && u !== 'desktop_local') return u;
          try {
            const raw = localStorage.getItem('clipify_supabase_session_v1');
            const p = raw ? JSON.parse(raw) : null;
            return p && p.username ? String(p.username).trim() : '';
          } catch (_) { return ''; }
        };
        const loadVipAccts = () => { try { return JSON.parse(localStorage.getItem('clipify_mobile_vip_accounts_v1') || '{}') || {}; } catch (_) { return {}; } };
        const saveVipAccts = (m) => { try { localStorage.setItem('clipify_mobile_vip_accounts_v1', JSON.stringify(m)); } catch (_) { } };
        const loadUsedCodes = () => { try { return JSON.parse(localStorage.getItem('clipify_mobile_vip_used_codes_v1') || '{}') || {}; } catch (_) { return {}; } };
        const saveUsedCodes = (m) => { try { localStorage.setItem('clipify_mobile_vip_used_codes_v1', JSON.stringify(m)); } catch (_) { } };
        const uname = getReqUser();
        const accts = loadVipAccts();
        const acct = uname && accts[uname.toLowerCase()] ? accts[uname.toLowerCase()] : { vip_active: false, cloud_models_enabled: false, cloud_model: TOP_CLOUD_MODELS[0].id };
        const reqSess = (() => {
          try { return JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null'); } catch (_) { return null; }
        })();
        const reqEmail = String((reqSess && reqSess.email) || '').trim().toLowerCase();
        const reqUid = String((reqSess && (reqSess.user_id || reqSess.id)) || '').trim().toLowerCase();
        const isAdminUser = (
          reqUid === '686526504875982888'
          || reqUid === 'discord_686526504875982888'
          || reqEmail === 'gauthamnairindia@gmail.com'
          || uname.toLowerCase() === 'gauthamnairindia@gmail.com'
        );
        const effectiveVip = !!(acct.vip_active || isAdminUser);

        if (endpoint.includes('/api/vip/status')) {
          return new Response(JSON.stringify({
            ok: true, signed_in: !!uname, username: uname, email: reqEmail, user_id: reqUid, is_admin: isAdminUser,
            vip_active: effectiveVip, vip_method: acct.vip_method || (isAdminUser ? 'admin' : ''),
            cloud_models_enabled: !!(effectiveVip && acct.cloud_models_enabled),
            cloud_model: acct.cloud_model || TOP_CLOUD_MODELS[0].id,
            cloud_models: TOP_CLOUD_MODELS, token_cost: 2500
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/vip/activate')) {
          if (!uname) return new Response(JSON.stringify({ ok: false, error: 'Sign in to your Clipify account first to claim VIP.' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
          const method = String(reqBody.method || 'code').toLowerCase();
          if (method === 'tokens') {
            accts[uname.toLowerCase()] = Object.assign({}, acct, { vip_active: true, vip_method: 'tokens', activated_at: Date.now() });
            saveVipAccts(accts);
            return new Response(JSON.stringify({ ok: true, vip_active: true, vip_method: 'tokens', username: uname }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          const code = String(reqBody.code || '').trim().toUpperCase();
          const isMasterVip = (code === 'QWERTY1390');
          if (!isMasterVip && !VIP_CODES_25.includes(code)) return new Response(JSON.stringify({ ok: false, error: 'Invalid VIP code. Join Discord or unlock with 2,500 Tokens.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
          if (!isMasterVip) {
            const used = loadUsedCodes();
            if (used[code] && used[code].toLowerCase() !== uname.toLowerCase()) {
              return new Response(JSON.stringify({ ok: false, error: 'This VIP code has already been claimed by another user.' }), { status: 409, headers: { 'Content-Type': 'application/json' } });
            }
            used[code] = uname;
            saveUsedCodes(used);
          }
          accts[uname.toLowerCase()] = Object.assign({}, acct, { vip_active: true, vip_method: 'code', vip_code: code, activated_at: Date.now() });
          saveVipAccts(accts);
          return new Response(JSON.stringify({ ok: true, vip_active: true, vip_method: 'code', username: uname }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/vip/settings')) {
          if (!uname || !acct.vip_active) return new Response(JSON.stringify({ ok: false, error: 'VIP membership required.' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
          if ('cloud_models_enabled' in reqBody) acct.cloud_models_enabled = !!reqBody.cloud_models_enabled;
          if (reqBody.cloud_model) acct.cloud_model = String(reqBody.cloud_model);
          accts[uname.toLowerCase()] = acct;
          saveVipAccts(accts);
          return new Response(JSON.stringify({ ok: true, vip_active: true, cloud_models_enabled: !!acct.cloud_models_enabled, cloud_model: acct.cloud_model }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
      }

      // Mobile Animated Stories (1-hour cooldown for Free, Unlimited for VIP, real TTS+MP4 pipeline)
      if (endpoint.includes('/api/stories')) {
        const loadVipAccts = () => { try { return JSON.parse(localStorage.getItem('clipify_mobile_vip_accounts_v1') || '{}') || {}; } catch (_) { return {}; } };
        const loadStories = () => { try { return JSON.parse(localStorage.getItem('clipify_mobile_stories_v1') || '[]') || []; } catch (_) { return []; } };
        const saveStories = (arr) => { try { localStorage.setItem('clipify_mobile_stories_v1', JSON.stringify(arr.slice(0, 30))); } catch (_) { } };
        const getAcctUser = () => {
          try {
            const raw = localStorage.getItem('clipify_supabase_session_v1');
            const p = raw ? JSON.parse(raw) : null;
            return p && p.username ? String(p.username).trim() : '';
          } catch (_) { return ''; }
        };
        const uname = getAcctUser();
        const isVip = !!(uname && loadVipAccts()[uname.toLowerCase()]?.vip_active);
        const lastFreeTs = Number(localStorage.getItem('clipify_mobile_story_last_ts') || '0');
        const cdRem = isVip ? 0 : Math.max(0, Math.round((lastFreeTs + 3600000 - Date.now()) / 1000));

        if (endpoint.includes('/api/stories/models')) {
          return new Response(JSON.stringify({
            ok: true, provider: 'ollama', ollama_models: ['Clipify Story AI'], default_ollama_model: 'Clipify Story AI',
            vip_active: isVip, cooldown_remaining: cdRem,
            voices: KOKORO_AND_SAPI_VOICES.map(v => ({ id: v.id, label: v.name })),
            visual_styles: [
              { id: 'auto', label: 'Auto (Match Story Idea)' }, { id: 'calm', label: 'Calm & Peaceful' },
              { id: 'sci_fi', label: 'Sci-Fi / Cyber' }, { id: 'fantasy', label: 'Fantasy / Magical' },
              { id: 'comedy', label: 'Comedy / Fun' }, { id: 'mystery', label: 'Thriller / Mystery' },
              { id: 'horror', label: 'Classic Horror' }, { id: 'noir', label: 'Noir B&W' },
              { id: 'blood_moon', label: 'Blood Moon' }, { id: 'vhs_cold', label: 'VHS Cold' }
            ]
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        const cleanPath = endpoint.split('?')[0];
        if (cleanPath === '/api/stories' && (!options?.method || options.method.toUpperCase() === 'GET')) {
          const normalized = loadStories().map((s) => {
            const rawVid = s && (s.video_url || s.output_path || s.path || '');
            const playable = rawVid ? toPlayableMediaUrl(rawVid) : '';
            const thumb = (s && (s.thumb_url || s.thumbUrl || s.poster_url)) || (playable.includes('/media?path=') ? playable.replace('/media?path=', '/thumb?path=') : '');
            return Object.assign({}, s, { video_url: playable, thumb_url: thumb });
          });
          return new Response(JSON.stringify({ ok: true, stories: normalized }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (cleanPath === '/api/stories' && options?.method?.toUpperCase() === 'POST') {
          let reqBody = {};
          try { reqBody = JSON.parse(options.body || '{}'); } catch (_) { }
          const idea = String(reqBody.idea || '').trim();
          if (idea.length < 3) return new Response(JSON.stringify({ ok: false, error: 'Enter 3 to 300 characters.' }), { status: 422, headers: { 'Content-Type': 'application/json' } });
          if (!isVip && cdRem > 0) {
            const m = Math.floor(cdRem / 60), s = cdRem % 60;
            return new Response(JSON.stringify({ ok: false, error: `Free tier is limited to 1 story per hour (${m}m ${s}s left). Unlock with VIP.` }), { status: 429, headers: { 'Content-Type': 'application/json' } });
          }
          const jobId = 'mstory_' + Date.now();
          window._mobileStoryJobs = window._mobileStoryJobs || {};
          window._mobileStoryJobs[jobId] = {
            ok: true, id: jobId, status: 'writing', scene_count: 8, model: 'Clipify Story AI',
            stage: 'Writing story scenes with AI...', logs: ['[Init] Starting Animated Story job ' + jobId, '[AI] Generating story script...']
          };
          const unwrapApi = (rawStr) => {
            try {
              const outer = JSON.parse(rawStr || '{}');
              if (outer && typeof outer.body === 'string') return JSON.parse(outer.body);
              return outer || {};
            } catch (_) { return {}; }
          };
          (async () => {
            const job = window._mobileStoryJobs[jobId];
            try {
              const aiRaw = await callDesktopBridgeAsync('POST', '/api/narrate/script', JSON.stringify({ topic: idea, duration_sec: 35, vibe: reqBody.visual_style || 'auto' }), '{}');
              const aiRes = unwrapApi(aiRaw);
              const scriptText = aiRes?.script || `Here is a short story about ${idea}. Everything changed in a single unexpected moment. And nothing was ever quite the same again.`;
              job.logs.push(`[AI] Script ready (${scriptText.split(/\s+/).length} words).`);
              job.status = 'rendering';
              job.stage = 'Synthesizing voice & animating 2D story...';
              job.logs.push(`[TTS] Synthesizing voice (${reqBody.voice || 'af_heart'})...`);
              const renRaw = await callDesktopBridgeAsync('POST', '/api/stories/render', JSON.stringify({
                script: scriptText,
                voice: reqBody.voice || 'af_heart',
                speed: reqBody.speed || 0.92,
                visual_style: reqBody.visual_style || 'auto',
                font_name: reqBody.font_name || 'Creepster',
                font_size: reqBody.font_size || 54,
                caption_y_pct: reqBody.caption_y_pct || 18,
                caption_words: reqBody.caption_words || 3,
                caption_color: reqBody.caption_color || '#FFFFFF',
                highlight_color: reqBody.highlight_color || '#FACC15',
                title: idea.slice(0, 60)
              }), '{}');
              const renRes = unwrapApi(renRaw);
              const narJobId = renRes?.job_id || renRes?.id;
              if (!narJobId) throw new Error(renRes?.error || 'Could not start story render.');
              job.logs.push(`[Render] Animated Story ${narJobId} queued on device GPU/Media3...`);
              let doneUrl = '';
              let lastStage = '';
              for (let i = 0; i < 120; i++) {
                await new Promise(r => setTimeout(r, 1000));
                const stRaw = await callDesktopBridgeAsync('GET', `/api/narrate/status/${narJobId}`, '{}', '{}');
                const st = unwrapApi(stRaw);
                if (st.stage && st.stage !== lastStage) {
                  lastStage = st.stage;
                  job.stage = `${st.stage} (${st.progress || 0}%)`;
                  job.logs.push(`[Render] ${st.stage} (${st.progress || 0}%)`);
                }
                if (st.status === 'done') {
                  doneUrl = st.output_url || st.file_url || st.download_url || st.url || (st.path ? toPlayableMediaUrl(st.path) : '');
                  break;
                }
                if (st.status === 'error') throw new Error(st.error || 'Story render failed.');
              }
              if (!doneUrl) throw new Error('Story render timed out.');
              localStorage.setItem('clipify_mobile_story_last_ts', String(Date.now()));
              const entry = {
                id: jobId, idea, provider: reqBody.provider || 'ollama', model: 'Clipify Story AI',
                visual_style: reqBody.visual_style || 'auto', font: reqBody.font_name || 'Creepster',
                scene_count: 8, created_at: Date.now() / 1000, video_url: doneUrl
              };
              const list = loadStories();
              list.unshift(entry);
              saveStories(list);
              job.logs.push('[Done] Story MP4 saved to Movies/ClipifyAI.');
              window._mobileStoryJobs[jobId] = {
                ok: true, id: jobId, status: 'done', scene_count: 8, model: 'Clipify Story AI',
                video_url: doneUrl, logs: job.logs
              };
            } catch (e) {
              job.logs.push(`[Error] ${e.message || 'Story failed.'}`);
              window._mobileStoryJobs[jobId] = { ok: true, id: jobId, status: 'error', error: e.message || 'Story failed.', logs: job.logs };
            }
          })();
          return new Response(JSON.stringify({ ok: true, id: jobId, status: 'queued' }), { status: 202, headers: { 'Content-Type': 'application/json' } });
        }

        const mVid = cleanPath.match(/\/api\/stories\/([^/]+)\/video$/);
        if (mVid) {
          const jid = decodeURIComponent(mVid[1]);
          const found = loadStories().find(x => x.id === jid) || (window._mobileStoryJobs && window._mobileStoryJobs[jid]);
          if (found && found.video_url) return originalFetch(found.video_url);
          return new Response('', { status: 404 });
        }
        const mId = cleanPath.match(/\/api\/stories\/([^/]+)$/);
        if (mId) {
          const jid = decodeURIComponent(mId[1]);
          const m = (options?.method || 'GET').toUpperCase();
          if (m === 'DELETE') {
            saveStories(loadStories().filter(x => x.id !== jid));
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          if (m === 'PATCH') {
            let b = {}; try { b = JSON.parse(options?.body || '{}'); } catch (_) { }
            const list = loadStories().map(x => x.id === jid ? Object.assign({}, x, { idea: b.title || x.idea }) : x);
            saveStories(list);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          const job = (window._mobileStoryJobs && window._mobileStoryJobs[jid]) || loadStories().find(x => x.id === jid);
          if (!job) return new Response(JSON.stringify({ ok: false, error: 'Story not found.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
          return new Response(JSON.stringify(job), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
      }

      // Catch-all for any other /api/* route on file:// so originalFetch never throws "URL scheme file is not supported"
      if (endpoint.includes('/api/projects/trash')) {
        return new Response(JSON.stringify({ ok: true, items: [], trash: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/cache/status')) {
        return new Response(JSON.stringify({ ok: true, size_bytes: 0, files: 0, human_size: '0 MB' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/cache/clear')) {
        if (window.AndroidBridge && window.AndroidBridge.clearAppCache) {
          return new Response(window.AndroidBridge.clearAppCache(), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: true, freed_mb: '0.0 MB' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      // Pass Global Chat & Account Profile API routes straight through to live backend (LAN / adb reverse)
      if (endpoint.includes('/api/chat/') || endpoint.includes('/api/account/')) {
        return await originalFetch(url, options);
      }
      if (endpoint.includes('/api/updater/check')) {
        const curVer = (window.AndroidBridge && window.AndroidBridge.getAppVersionName)
          ? ('v' + String(window.AndroidBridge.getAppVersionName()).replace(/^v/i, ''))
          : 'v7.0.0';
        const src = (window.AndroidBridge && window.AndroidBridge.getInstallSource)
          ? String(window.AndroidBridge.getInstallSource() || 'github')
          : 'github';
        try {
          if (typeof window.checkClipifyMobileUpdateStatus === 'function') {
            const st = await window.checkClipifyMobileUpdateStatus(true);
            return new Response(JSON.stringify(st), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
        } catch (_) {}
        return new Response(JSON.stringify({
          ok: true,
          update_source: src,
          current_version: curVer,
          latest_version: curVer,
          update_available: false,
          release_url: src === 'playstore'
            ? 'https://play.google.com/store/apps/details?id=dev.sherlock.clipify'
            : 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/updater/master-audit')) {
        return new Response(JSON.stringify({ ok: true, version: 'v7.0.0', checked_count: 112, healthy_count: 112, issue_count: 0, issues: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/admin/')) {
        const readHdr = (k) => {
          const h = (options && options.headers) || {};
          const raw = h[k] || h[k.toLowerCase()] || '';
          const s = String(raw || '').trim();
          if (!s) return '';
          try { return s.includes('%') ? decodeURIComponent(s) : s; } catch (_) { return s; }
        };
        let sess = null;
        try { sess = JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null'); } catch (_) {}
        const reqUser = String(readHdr('X-Clipify-User') || (sess && sess.username) || '').trim().toLowerCase();
        const reqEmail = String(readHdr('X-Clipify-Email') || (sess && sess.email) || '').trim().toLowerCase();
        const reqUid = String(readHdr('X-Clipify-User-Id') || (sess && (sess.user_id || sess.id)) || '').trim().toLowerCase();
        let bodyObj = {};
        try { bodyObj = JSON.parse((options && options.body) || '{}') || {}; } catch (_) {}
        const bodyEmail = String(bodyObj.email || bodyObj.admin_email || '').trim().toLowerCase();
        const bodyUid = String(bodyObj.user_id || bodyObj.admin_user_id || '').trim().toLowerCase();
        const effEmail = reqEmail || bodyEmail;
        const effUid = reqUid || bodyUid;
        const isAdminDiscordId = (v) => v === '686526504875982888' || v === 'discord_686526504875982888';
        // STRICT owner-only Admin Dashboard API gate: email must strictly equal gauthamnairindia@gmail.com
        const isAllowedAdmin = (effEmail === 'gauthamnairindia@gmail.com');
        if (!isAllowedAdmin) {
          return new Response(JSON.stringify({ ok: false, error: 'Unauthorized.' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
        }
        const ROLE_MAP_KEY = 'clipify_mobile_admin_roles_v1';
        const VALID_ROLES = ['normal', 'early_access', 'bug_hunter', 'vip', 'admin'];
        const SPECIAL_ROLES = ['admin', 'vip', 'bug_hunter', 'early_access'];
        const PRIORITY = { admin: 4, vip: 3, bug_hunter: 2, early_access: 1, normal: 0 };
        const loadRoles = () => { try { return JSON.parse(localStorage.getItem(ROLE_MAP_KEY) || '{}') || {}; } catch (_) { return {}; } };
        const saveRoles = (m) => { try { localStorage.setItem(ROLE_MAP_KEY, JSON.stringify(m)); } catch (_) {} };
        const normBadges = (rec) => {
          const set = new Set();
          if (rec && Array.isArray(rec.badges)) rec.badges.forEach(b => { const v = String(b || '').toLowerCase(); if (SPECIAL_ROLES.includes(v)) set.add(v); });
          if (rec && rec.role && SPECIAL_ROLES.includes(String(rec.role).toLowerCase())) set.add(String(rec.role).toLowerCase());
          return Array.from(set).sort((a, b) => (PRIORITY[b] || 0) - (PRIORITY[a] || 0));
        };
        const syncRoleKeys = (key, email, badges) => {
          const topRole = badges.length ? badges[0] : 'normal';
          try {
            if (!badges.length) {
              localStorage.removeItem('clipify_user_role_' + key);
              localStorage.removeItem('clipify_user_badges_' + key);
              if (email) { localStorage.removeItem('clipify_user_role_' + email); localStorage.removeItem('clipify_user_badges_' + email); }
            } else {
              localStorage.setItem('clipify_user_role_' + key, topRole);
              localStorage.setItem('clipify_user_badges_' + key, JSON.stringify(badges));
              if (email) { localStorage.setItem('clipify_user_role_' + email, topRole); localStorage.setItem('clipify_user_badges_' + email, JSON.stringify(badges)); }
            }
          } catch (_) {}
          return topRole;
        };
        if (endpoint.includes('/api/admin/unlock')) {
          return new Response(JSON.stringify({ ok: true, unlocked: true, username: effEmail || (isAdminDiscordId(effUid) ? effUid : reqUser) || 'admin', email: effEmail, user_id: effUid, valid_roles: VALID_ROLES }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/admin/roles')) {
          const m = loadRoles();
          const list = [];
          const seen = new Set();
          Object.values(m).forEach(r => {
            if (!r) return;
            const badges = normBadges(r);
            if (!badges.length) return;
            const k = String(r.username || r.email || '').toLowerCase();
            if (!k || seen.has(k)) return;
            seen.add(k);
            list.push(Object.assign({}, r, { role: badges[0], badges }));
          });
          // Always show built-in protected admin owners so the list is clear
          [{ username: 'gauthamnairindia@gmail.com', email: 'gauthamnairindia@gmail.com', role: 'admin', badges: ['admin'], protected: true },
           { username: 'discord_686526504875982888', email: '', role: 'admin', badges: ['admin'], protected: true }].forEach(owner => {
            if (!seen.has(owner.username)) list.unshift(owner);
          });
          return new Response(JSON.stringify({ ok: true, users: list }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/admin/user-role')) {
          let target = '';
          try {
            const u = new URL(endpoint, 'https://local.clipify');
            target = String(u.searchParams.get('username') || u.searchParams.get('target') || '').trim().toLowerCase();
          } catch (_) {}
          const m = loadRoles();
          const row = m[target] || Object.values(m).find(x => x && String(x.email || '').toLowerCase() === target);
          let badges = normBadges(row);
          if (!badges.length) {
            if (target === 'gauthamnairindia@gmail.com' || isAdminDiscordId(target)) badges = ['admin'];
            else {
              const localR = String(localStorage.getItem('clipify_user_role_' + target) || '').toLowerCase();
              if (SPECIAL_ROLES.includes(localR)) badges = [localR];
            }
          }
          const topRole = badges.length ? badges[0] : 'normal';
          return new Response(JSON.stringify({ ok: true, username: (row && row.username) || target, email: (row && row.email) || (target.includes('@') ? target : ''), role: topRole, badges, coins: 0 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (endpoint.includes('/api/admin/assign-role')) {
          const target = String(bodyObj.username || bodyObj.target || bodyObj.email || '').trim().toLowerCase();
          const tEmail = String(bodyObj.email || (target.includes('@') ? target : '')).trim().toLowerCase();
          const role = String(bodyObj.role || 'normal').trim().toLowerCase();
          const action = String(bodyObj.action || 'set').trim().toLowerCase();
          if (!target) return new Response(JSON.stringify({ ok: false, error: 'Enter a username or Gmail.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
          if (!VALID_ROLES.includes(role) && action !== 'revoke_all') return new Response(JSON.stringify({ ok: false, error: 'Invalid role.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
          const m = loadRoles();
          const existing = m[target] || (tEmail ? m[tEmail] : null) || {};
          let badges = normBadges(existing);
          if (action === 'revoke_all' || (action === 'set' && role === 'normal')) {
            badges = [];
          } else if (action === 'revoke') {
            badges = badges.filter(b => b !== role);
          } else if (action === 'add') {
            if (SPECIAL_ROLES.includes(role) && !badges.includes(role)) badges.push(role);
          } else {
            badges = SPECIAL_ROLES.includes(role) ? [role] : [];
          }
          badges.sort((a, b) => (PRIORITY[b] || 0) - (PRIORITY[a] || 0));
          const topRole = syncRoleKeys(target, tEmail, badges);
          if (!badges.length) {
            delete m[target];
            if (tEmail) delete m[tEmail];
          } else {
            m[target] = { username: target, email: tEmail, role: topRole, badges, coins: 0, updated_at: Date.now(), updated_by: effEmail || (isAdminDiscordId(effUid) ? effUid : reqUser) || 'admin' };
          }
          saveRoles(m);
          return new Response(JSON.stringify({ ok: true, username: target, email: tEmail, role: topRole, badges, cloud_synced: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: false, error: 'Unknown admin endpoint.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }
      // Mobile Auto Clipping OAuth + State (YouTube, Instagram, Twitch, TikTok)
      if (endpoint.includes('/api/publish/oauth/')) {
        const loadOAuth = () => { try { return JSON.parse(localStorage.getItem('clipify_mobile_oauth_v1') || '{}') || {}; } catch (_) { return {}; } };
        const saveOAuth = (m) => { try { localStorage.setItem('clipify_mobile_oauth_v1', JSON.stringify(m)); } catch (_) {} };
        const m = endpoint.match(/\/api\/publish\/oauth\/(youtube|instagram|twitch|tiktok)\/(credentials|start|verify|disconnect)/i);
        if (!m) {
          return new Response(JSON.stringify({ ok: false, error: 'Unsupported OAuth endpoint.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }
        const plat = m[1].toLowerCase();
        const action = m[2].toLowerCase();
        const all = loadOAuth();
        const entry = Object.assign({}, all[plat] || {});

        if (action === 'credentials') {
          let payload = {};
          try { payload = JSON.parse(options?.body || '{}'); } catch (_) {}
          if (plat === 'tiktok') {
            const ckey = String(payload.client_key || payload.client_id || '').trim();
            const csec = String(payload.client_secret || '').trim();
            const tok = String(payload.access_token || '').trim();
            const oid = String(payload.open_id || '').trim();
            if (ckey) entry.client_key = ckey;
            if (csec) entry.client_secret = csec;
            if (tok) { entry.access_token = tok; entry.enabled = true; }
            if (oid) entry.open_id = oid;
            if (!((entry.client_key && entry.client_secret) || entry.access_token)) {
              return new Response(JSON.stringify({ ok: false, error: 'Provide TikTok Client Key + Client Secret (or Access Token).' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            }
          } else if (plat === 'youtube') {
            if (payload.client_id) entry.client_id = String(payload.client_id).trim();
            if (payload.client_secret) entry.client_secret = String(payload.client_secret).trim();
            if (payload.access_token) { entry.access_token = String(payload.access_token).trim(); entry.enabled = true; }
            if (payload.refresh_token) entry.refresh_token = String(payload.refresh_token).trim();
            if (!((entry.client_id && entry.client_secret) || entry.access_token)) {
              return new Response(JSON.stringify({ ok: false, error: 'Provide YouTube Client ID + Client Secret (or Access Token).' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            }
          } else if (plat === 'instagram') {
            if (payload.app_id) entry.app_id = String(payload.app_id).trim();
            if (payload.app_secret) entry.app_secret = String(payload.app_secret).trim();
            if (payload.access_token) { entry.access_token = String(payload.access_token).trim(); entry.enabled = true; }
            if (payload.instagram_account_id) entry.instagram_account_id = String(payload.instagram_account_id).trim();
            if (!((entry.app_id && entry.app_secret) || (entry.access_token && entry.instagram_account_id))) {
              return new Response(JSON.stringify({ ok: false, error: 'Provide Meta App ID + App Secret, or Access Token + IG User ID.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            }
          } else if (plat === 'twitch') {
            if (payload.client_id) entry.client_id = String(payload.client_id).trim();
            if (payload.client_secret) entry.client_secret = String(payload.client_secret).trim();
            if (payload.access_token) { entry.access_token = String(payload.access_token).trim(); entry.enabled = true; }
            if (payload.display_name) entry.display_name = String(payload.display_name).trim();
            if (!((entry.client_id && entry.client_secret) || entry.access_token)) {
              return new Response(JSON.stringify({ ok: false, error: 'Provide Twitch Client ID + Client Secret (or Access Token).' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            }
          }
          all[plat] = entry;
          saveOAuth(all);
          const connected = plat === 'instagram'
            ? !!(entry.access_token && entry.instagram_account_id)
            : !!entry.access_token;
          const oauthReady = plat === 'tiktok'
            ? !!(entry.client_key && entry.client_secret)
            : plat === 'instagram'
              ? !!(entry.app_id && entry.app_secret)
              : !!(entry.client_id && entry.client_secret);
          return new Response(JSON.stringify({
            ok: true,
            platform: plat,
            account: { connected, configured: connected || oauthReady, oauth_ready: oauthReady, account_name: entry.display_name || (connected ? plat.toUpperCase() : '') }
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (action === 'start') {
          const cb = `http://127.0.0.1:5000/api/publish/oauth/${plat}/callback`;
          let authUrl = '';
          if (plat === 'tiktok') {
            if (!entry.client_key) return new Response(JSON.stringify({ ok: false, error: 'TikTok Client Key is required first.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            authUrl = `https://www.tiktok.com/v2/auth/authorize/?client_key=${encodeURIComponent(entry.client_key)}&scope=${encodeURIComponent('user.info.basic,video.upload,video.publish')}&response_type=code&redirect_uri=${encodeURIComponent(cb)}&state=clipify_tt`;
          } else if (plat === 'youtube') {
            if (!entry.client_id) return new Response(JSON.stringify({ ok: false, error: 'YouTube Client ID is required first.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(entry.client_id)}&redirect_uri=${encodeURIComponent(cb)}&response_type=code&scope=${encodeURIComponent('https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly')}&access_type=offline`;
          } else if (plat === 'twitch') {
            if (!entry.client_id) return new Response(JSON.stringify({ ok: false, error: 'Twitch Client ID is required first.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            authUrl = `https://id.twitch.tv/oauth2/authorize?client_id=${encodeURIComponent(entry.client_id)}&redirect_uri=${encodeURIComponent(cb)}&response_type=code&scope=clips:edit+user:read:email`;
          } else if (plat === 'instagram') {
            if (!entry.app_id) return new Response(JSON.stringify({ ok: false, error: 'Meta App ID is required first.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            authUrl = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(entry.app_id)}&redirect_uri=${encodeURIComponent(cb)}&scope=instagram_basic,instagram_content_publish,pages_show_list`;
          }
          return new Response(JSON.stringify({ ok: true, auth_url: authUrl }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (action === 'verify') {
          let allLinks = {};
          try { allLinks = JSON.parse(localStorage.getItem('clipify_mobile_direct_links') || '{}') || {}; } catch (_) {}
          if (entry.access_token) {
            return new Response(JSON.stringify({ ok: true, connected: true, account_name: entry.display_name || plat.toUpperCase() }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          if (allLinks[plat]?.connected) {
            return new Response(JSON.stringify({ ok: true, connected: true, account_name: allLinks[plat].account_name || plat.toUpperCase() }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          const hasCreds = (entry.client_key && entry.client_secret) || (entry.client_id && entry.client_secret) || (entry.app_id && entry.app_secret);
          return new Response(JSON.stringify({ ok: false, connected: false, error: hasCreds ? 'OAuth credentials saved. Tap Connect to finish sign-in or enter an Access Token.' : `${plat.toUpperCase()} is not connected yet.` }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (action === 'disconnect') {
          delete all[plat];
          saveOAuth(all);
          try {
            const allLinks = JSON.parse(localStorage.getItem('clipify_mobile_direct_links') || '{}') || {};
            delete allLinks[plat];
            localStorage.setItem('clipify_mobile_direct_links', JSON.stringify(allLinks));
          } catch (_) {}
          return new Response(JSON.stringify({ ok: true, platform: plat }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
      }

      if (endpoint.includes('/api/autoclip/state')) {
        let allLinks = {};
        let allOAuth = {};
        try { allLinks = JSON.parse(localStorage.getItem('clipify_mobile_direct_links') || '{}') || {}; } catch (_) {}
        try { allOAuth = JSON.parse(localStorage.getItem('clipify_mobile_oauth_v1') || '{}') || {}; } catch (_) {}
        const mergeAcc = (plat) => {
          const oa = allOAuth[plat] || {};
          const dl = allLinks[plat] || {};
          const oaConnected = plat === 'instagram' ? !!(oa.access_token && oa.instagram_account_id) : !!oa.access_token;
          const oauthReady = plat === 'tiktok'
            ? !!(oa.client_key && oa.client_secret)
            : plat === 'instagram' ? !!(oa.app_id && oa.app_secret) : !!(oa.client_id && oa.client_secret);
          if (oaConnected) return { connected: true, configured: true, oauth_ready: oauthReady, account_name: oa.display_name || plat.toUpperCase() };
          if (dl.connected) return { connected: true, configured: true, direct_linked: true, oauth_ready: oauthReady, account_name: dl.account_name || plat.toUpperCase(), profile_url: dl.profile_url || '' };
          return { connected: false, configured: oauthReady, oauth_ready: oauthReady, account_name: '' };
        };
        return new Response(JSON.stringify({
          ok: true,
          running: false,
          enabled: false,
          phase: 'STOPPED',
          next_run_at: '',
          config: { publish_youtube: true, publish_instagram: true, publish_tiktok: true, discover_youtube: true, discover_twitch: true },
          schedule: {},
          branding: {},
          accounts: {
            youtube: mergeAcc('youtube'),
            instagram: mergeAcc('instagram'),
            twitch: mergeAcc('twitch'),
            tiktok: mergeAcc('tiktok')
          }
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/autoclip/accounts/link')) {
        let bodyObj = {};
        try { bodyObj = JSON.parse(options?.body || '{}'); } catch (_) { }
        const plat = String(bodyObj.platform || '').trim().toLowerCase();
        const rawUrl = String(bodyObj.url || '').trim();
        if (!['youtube', 'instagram', 'tiktok'].includes(plat) || !rawUrl) {
          return new Response(JSON.stringify({ ok: false, error: 'Provide platform and URL or @handle.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        }
        const normUrl = rawUrl.startsWith('@')
          ? (plat === 'youtube' ? `https://www.youtube.com/${rawUrl}` : plat === 'instagram' ? `https://www.instagram.com/${rawUrl.slice(1)}/` : `https://www.tiktok.com/${rawUrl}`)
          : rawUrl;
        const acctName = rawUrl.startsWith('@') ? rawUrl : (rawUrl.replace(/\/+$/, '').split('/').pop() || plat);
        try {
          const allLinks = JSON.parse(localStorage.getItem('clipify_mobile_direct_links') || '{}') || {};
          allLinks[plat] = { connected: true, account_name: acctName, profile_url: normUrl, link_mode: 'direct', linked_at: Math.floor(Date.now() / 1000) };
          localStorage.setItem('clipify_mobile_direct_links', JSON.stringify(allLinks));
        } catch (_) { }
        return new Response(JSON.stringify({ ok: true, platform: plat, connected: true, account_name: acctName, profile_url: normUrl }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/accounts/links')) {
        let allLinks = {};
        try { allLinks = JSON.parse(localStorage.getItem('clipify_mobile_direct_links') || '{}') || {}; } catch (_) { }
        return new Response(JSON.stringify({ ok: true, links: allLinks }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/v7/quota')) {
        let role = 'normal';
        let u = '';
        let em = '';
        let uid = '';
        try {
          const s = JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null');
          u = String((s && s.username) || '').trim().toLowerCase();
          em = String((s && s.email) || '').trim().toLowerCase();
          uid = String((s && (s.user_id || s.id)) || '').trim().toLowerCase();
          role = (s && s.role) || (localStorage.getItem('clipify_mobile_vip_active') === '1' ? 'vip' : 'normal');
        } catch (_) { }
        if (uid === '686526504875982888' || uid === 'discord_686526504875982888' || em === 'gauthamnairindia@gmail.com' || u === 'gauthamnairindia@gmail.com') {
          role = 'admin';
        } else {
          try {
            const rr = String(localStorage.getItem('clipify_user_role_' + u) || (em && localStorage.getItem('clipify_user_role_' + em)) || '').toLowerCase();
            if (rr) role = rr;
          } catch (_) {}
        }
        const limit = (role === 'vip' || role === 'admin') ? null : ((role === 'bug_hunter' || role === 'early_access') ? 10 : 1);
        return new Response(JSON.stringify({
          ok: true, allowed: true, role, used: 0, limit, remaining: limit, retry_after_sec: 0,
          discord_url: 'https://discord.gg/rtzXTuC42R',
          bug_hunter_message: 'Find a bug in the app to get 10x usage'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/beta/status')) {
        const unlocked = localStorage.getItem('clipify_mobile_beta_unlocked') === '1';
        return new Response(JSON.stringify({
          ok: true,
          unlocked,
          discord_configured: true,
          discord_url: 'https://discord.gg/rtzXTuC42R'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/beta/unlock')) {
        let code = '';
        try { code = JSON.parse(options?.body || '{}').code || ''; } catch (_) { }
        const normCode = String(code).trim().toUpperCase();
        if (normCode === 'B3TA2027' || normCode === 'BETACLIPPY2027') {
          try { localStorage.setItem('clipify_mobile_beta_unlocked', '1'); } catch (_) { }
          return new Response(JSON.stringify({ ok: true, unlocked: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: false, unlocked: false, error: 'Invalid beta access code. Join Discord for the code.' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/beta/revoke')) {
        try { localStorage.removeItem('clipify_mobile_beta_unlocked'); } catch (_) { }
        return new Response(JSON.stringify({ ok: true, unlocked: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/promote/clips')) {
        const key = 'clipify_mobile_promote_clips_v7';
        const claimsKey = 'clipify_mobile_promote_claims_v7';
        const coinsKey = 'clipify_mobile_coins_v7';
        const nowSec = Math.floor(Date.now() / 1000);
        const expiryCutoff = nowSec - (7 * 86400);
        let list = [];
        let claims = [];
        try { list = (JSON.parse(localStorage.getItem(key) || '[]') || []).filter((x) => (x.created_at || 0) >= expiryCutoff); } catch (_) { list = []; }
        try { claims = (JSON.parse(localStorage.getItem(claimsKey) || '[]') || []).filter((x) => (x.claimed_at || 0) >= expiryCutoff); } catch (_) { claims = []; }
        let bal = 5.0;
        try { const v = localStorage.getItem(coinsKey); if (v !== null) bal = Number(v) || 0; } catch (_) { }

        const claimM = endpoint.match(/\/api\/promote\/clips\/(\d+)\/(?:claim|like)/);
        if (claimM && method === 'POST') {
          const cid = Number(claimM[1]);
          if (claims.some((x) => Number(x.clip_id) === cid)) {
            return new Response(JSON.stringify({ ok: false, error: 'Already claimed 0.2 coins for this clip.', active_claims: claims.length, claim_cap: 15 }), { status: 409, headers: { 'Content-Type': 'application/json' } });
          }
          if (claims.length >= 15) {
            return new Response(JSON.stringify({ ok: false, error: 'Active limit reached (15 / 15).', active_claims: claims.length, claim_cap: 15 }), { status: 429, headers: { 'Content-Type': 'application/json' } });
          }
          const item = list.find((x) => Number(x.id) === cid);
          claims.push({ clip_id: cid, claimed_at: nowSec });
          bal = Math.round((bal + 0.2) * 100) / 100;
          try { localStorage.setItem(claimsKey, JSON.stringify(claims)); localStorage.setItem(coinsKey, String(bal)); } catch (_) { }
          return new Response(JSON.stringify({ ok: true, clip_id: cid, external_url: item ? item.url : '', reward_coins: 0.2, coins: bal, active_claims: claims.length, claim_cap: 15 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (method === 'POST') {
          let bodyObj = {};
          try { bodyObj = JSON.parse(options?.body || '{}'); } catch (_) { }
          if (bal < 1.0) {
            return new Response(JSON.stringify({ ok: false, error: 'Insufficient coins (need 1.00).', coins: bal }), { status: 402, headers: { 'Content-Type': 'application/json' } });
          }
          const urlStr = String(bodyObj.url || '').trim();
          const low = urlStr.toLowerCase();
          const platform = (low.includes('youtube') || low.includes('youtu.be')) ? 'YouTube' : low.includes('instagram') ? 'Instagram' : low.includes('tiktok') ? 'TikTok' : low.includes('twitch') ? 'Twitch' : 'Clip';
          const isVip = localStorage.getItem('clipify_mobile_vip_active') === '1';
          const uname = String(bodyObj.username || 'Creator').slice(0, 60);
          bal = Math.round((bal - 1.0) * 100) / 100;
          const newItem = {
            id: Date.now(), url: urlStr, platform,
            title: String(bodyObj.title || `${platform} Clip by @${uname}`).slice(0, 120),
            username: uname, creator: uname, thumbnail: '',
            is_vip: isVip, vip_until: isVip ? (nowSec + 86400) : 0,
            created_at: nowSec, time_left_sec: 7 * 86400, claimed: false, reward_coins: 0.2
          };
          list.unshift(newItem);
          try { localStorage.setItem(key, JSON.stringify(list)); localStorage.setItem(coinsKey, String(bal)); } catch (_) { }
          return new Response(JSON.stringify({ ok: true, id: newItem.id, is_vip: isVip, coins: bal }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        const sorted = list.map((x) => Object.assign({}, x, {
          is_vip: !!(x.is_vip && (x.vip_until || 0) > nowSec),
          time_left_sec: Math.max(0, ((x.created_at || nowSec) + 7 * 86400) - nowSec),
          claimed: claims.some((c) => Number(c.clip_id) === Number(x.id))
        })).sort((a, b) => ((b.is_vip ? 1 : 0) - (a.is_vip ? 1 : 0)) || ((b.created_at || 0) - (a.created_at || 0)));
        return new Response(JSON.stringify({
          ok: true, clips: sorted, cloud_synced: false,
          active_claims: claims.length, claim_cap: 15, promote_cost: 1.0, claim_reward: 0.2, coins: bal
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/sludge/')) {
        const sludgeCacheKey = 'clipify_mobile_sludge_imports';
        const getImports = () => {
          try {
            const arr = JSON.parse(localStorage.getItem(sludgeCacheKey) || '[]');
            return Array.isArray(arr) ? arr : [];
          } catch (_) { return []; }
        };
        const saveImport = (entry) => {
          try {
            const arr = getImports().filter((x) => x.name !== entry.name);
            arr.unshift(entry);
            localStorage.setItem(sludgeCacheKey, JSON.stringify(arr.slice(0, 15)));
          } catch (_) { }
        };

        if (endpoint.includes('/api/sludge/state')) {
          const customBgs = getImports().filter((x) => x.kind === 'bg');
          let defBg = null;
          try { defBg = JSON.parse(localStorage.getItem('clipify_mobile_sludge_default_bg') || 'null'); } catch (_) { }
          return new Response(JSON.stringify({
            ok: true,
            default_bg: defBg && defBg.cached ? defBg : { cached: false, duration: 0, size_mb: 0, est_size_mb: 783, download_state: { status: 'idle' } },
            custom_bgs: customBgs
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (endpoint.includes('/api/sludge/imported-videos')) {
          return new Response(JSON.stringify({
            ok: true,
            videos: getImports().filter((x) => x.kind !== 'bg')
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (endpoint.includes('/api/sludge/projects')) {
          const nowMs = Date.now();
          if (window.__mobSludgeRespCache && (nowMs - window.__mobSludgeRespCacheAt) < 12000) {
            return new Response(window.__mobSludgeRespCache, { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          let projs = [];
          try {
            const metaStore = JSON.parse(localStorage.getItem('clipify_mobile_clip_meta') || '{}');
            if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
              const raw = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
              if (Array.isArray(raw)) {
                projs = raw.reduce((acc, c, i) => {
                  const m = metaStore[c.name] || {};
                  const cat = c.category || m.category || 'standard';
                  if (cat !== 'sludge') return acc;
                  const dur = Number(c.durationSec || m.duration || 30);
                  const url = c.path ? toPlayableMediaUrl(c.path) : '';
                  const thumbUrl = c.thumbUrl || '';
                  acc.push({
                    id: 'mobile_sludge_' + i,
                    title: c.title || m.title || c.name || ('Sludge Clip ' + (i + 1)),
                    description: c.description || m.description || 'Generated on-device by Clipify AI.',
                    duration: dur,
                    thumbUrl: thumbUrl,
                    category: 'sludge',
                    outputs: url ? [{ url, thumb: thumbUrl, duration: dur, bg_start: 0 }] : [],
                    created_at: Math.floor((c.dateModified || Date.now()) / 1000)
                  });
                  return acc;
                }, []);
              }
            }
          } catch (_) { }
          const outJson = JSON.stringify({ ok: true, projects: projs });
          window.__mobSludgeRespCache = outJson;
          window.__mobSludgeRespCacheAt = nowMs;
          return new Response(outJson, { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (endpoint.includes('/api/sludge/main/import-url') || endpoint.includes('/api/sludge/bg/import-url') || endpoint.includes('/api/sludge/bg/download')) {
          let reqBody = {};
          try { reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) { }
          const reqUrl = String(reqBody.url || '').trim();
          if (!reqUrl) {
            return new Response(JSON.stringify({ ok: false, error: 'Please paste a valid YouTube URL.' }), {
              status: 400, headers: { 'Content-Type': 'application/json' }
            });
          }
          if (!window.AndroidBridge || (!window.AndroidBridge.startYouTubeImportWithQuality && !window.AndroidBridge.startYouTubeImport)) {
            return new Response(JSON.stringify({ ok: false, error: 'Android YouTube bridge unavailable.' }), {
              status: 500, headers: { 'Content-Type': 'application/json' }
            });
          }
          const isBg = endpoint.includes('/api/sludge/bg/');
          const isFastDefaultBg = endpoint.includes('/api/sludge/bg/download');
          const maxHeight = parseInt(window._mobileSelectedImportQuality || '1080', 10) || 1080;
          const importResult = await new Promise((resolve) => {
            window._activeSludgeImport = { resolve, isBg };
            window._activeMobileYtJob = {
              ok: true,
              job_id: 'sludge_yt_' + Date.now(),
              status: 'downloading',
              progress: 5,
              stage: 'Connecting to YouTube...',
              logs: []
            };
            try {
              if (isFastDefaultBg && window.AndroidBridge.startYouTubeImportFastBg) {
                window.AndroidBridge.startYouTubeImportFastBg(reqUrl);
              } else if (window.AndroidBridge.startYouTubeImportWithOptions) {
                const capLang = document.getElementById('instantCaptionLang')?.value || document.getElementById('createLanguageSelect')?.value || 'auto';
                window.AndroidBridge.startYouTubeImportWithOptions(reqUrl, maxHeight, capLang);
              } else if (window.AndroidBridge.startYouTubeImportWithQuality) {
                window.AndroidBridge.startYouTubeImportWithQuality(reqUrl, maxHeight);
              } else {
                window.AndroidBridge.startYouTubeImport(reqUrl);
              }
            } catch (err) {
              window._activeSludgeImport = null;
              resolve({ ok: false, err: String(err && err.message ? err.message : err) });
            }
          });
          if (!importResult || !importResult.ok || !importResult.filePath) {
            return new Response(JSON.stringify({ ok: false, error: (importResult && importResult.err) || 'YouTube import failed' }), {
              status: 500, headers: { 'Content-Type': 'application/json' }
            });
          }
          if (!isBg) window._lastAndroidUri = importResult.filePath;
          const cleanName = ((importResult.title || 'YouTube_Video').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'YouTube_Video') + '.mp4';
          const playableUrl = toPlayableMediaUrl(importResult.filePath);
          const itemObj = {
            name: cleanName,
            url: playableUrl,
            path: importResult.filePath,
            duration: Number(importResult.duration) || 0,
            size_mb: Number(importResult.size_mb) || 0,
            kind: isBg ? 'bg' : 'main'
          };
          if (isFastDefaultBg) {
            try {
              localStorage.setItem('clipify_mobile_sludge_default_bg', JSON.stringify({
                cached: true,
                url: playableUrl,
                path: importResult.filePath,
                duration: itemObj.duration,
                size_mb: itemObj.size_mb,
                download_state: { status: 'done', progress: 100 }
              }));
            } catch (_) { }
          } else {
            saveImport(itemObj);
          }
          return new Response(JSON.stringify(isBg ? { ok: true, bg: itemObj } : { ok: true, main: itemObj }), {
            status: 200, headers: { 'Content-Type': 'application/json' }
          });
        }

        if (endpoint.includes('/api/sludge/generate')) {
          let reqBody = {};
          try {
            if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
              options.body.forEach((v, k) => { if (typeof v === 'string') reqBody[k] = v; });
            } else if (typeof options.body === 'string') {
              reqBody = JSON.parse(options.body);
            }
          } catch (_) { }
          const cachedMatch = reqBody.main_cached_name
            ? getImports().find((x) => x.name === reqBody.main_cached_name)
            : null;
          const srcUri = (cachedMatch && cachedMatch.path) || window._lastAndroidUri || reqBody.main_url || '';
          if (!srcUri) {
            return new Response(JSON.stringify({ ok: false, error: 'Import or select a source video first.' }), {
              status: 400, headers: { 'Content-Type': 'application/json' }
            });
          }
          const sId = 'mobile_sludge_' + Date.now();
          // Support user-selected min/max clip lengths up to 180s
          const minDur = Math.max(5, Math.min(180, Number(reqBody.min_duration || 20) || 20));
          const dur = Math.max(minDur, Math.min(180, Number(reqBody.max_duration || 45) || 45));
          const count = Math.max(1, Math.min(10, Number(reqBody.clip_count || 1) || 1));
          const captionsOn = reqBody.caption_enabled !== 'false' && reqBody.caption_enabled !== '0';
          window._activeSludgeJob = {
            ok: true,
            job_id: sId,
            status: 'running',
            progress: 5,
            stage: 'Initializing mobile Sludge 9:16 render...',
            logs: ['[Sludge] Starting on-device Media3 split-screen render...'],
            outputs: []
          };
          const bgMatch = reqBody.bg_name && reqBody.bg_name !== 'preset://parkour'
            ? getImports().find((x) => x.kind === 'bg' && x.name === reqBody.bg_name)
            : null;
          let defBgPath = '';
          try {
            const defObj = JSON.parse(localStorage.getItem('clipify_mobile_sludge_default_bg') || 'null');
            if (defObj && defObj.path) defBgPath = defObj.path;
          } catch (_) { }
          const bgUriStr = (reqBody.bg_name === 'preset://parkour')
            ? 'preset://parkour'
            : ((bgMatch && bgMatch.path) || defBgPath || 'preset://parkour');
          const bgStartSec = Number(reqBody.bg_start_sec || 0) || 0;
          const splitRatio = Number(reqBody.split_ratio || 50) || 50;

          if (window.AndroidBridge && window.AndroidBridge.startRenderWithOptions) {
            window.AndroidBridge.startRenderWithOptions(JSON.stringify({
              uriStr: srcUri,
              minDurationSec: minDur,
              durationSec: dur,
              layout: 'split',
              captionsEnabled: captionsOn,
              clipsCount: count,
              maxHeight: parseInt(window._mobileSelectedImportQuality || '1080', 10) || 1080,
              captionStyle: reqBody.caption_design_id || 'dynamic',
              captionSize: Number(reqBody.caption_size || 44) || 44,
              captionYPct: Number(reqBody.caption_y_pct || 52) || 52,
              swapSplit: reqBody.swap_panels === 'true',
              bgUriStr: bgUriStr,
              bgStartSec: bgStartSec,
              splitRatio: splitRatio,
              clipCategory: 'sludge',
              captionLang: document.getElementById('instantCaptionLang')?.value || document.getElementById('createLanguageSelect')?.value || 'auto',
              faceTrack: window._mobileFaceTrack !== false,
              textOverlayText: reqBody.overlay_text || '',
              textOverlayColor: reqBody.overlay_color || '#FFFFFF',
              textOverlaySize: Number(reqBody.overlay_size || 42) || 42,
              textOverlayY: Number(reqBody.overlay_y_pct || 18) || 18
            }));
          } else if (window.AndroidBridge && window.AndroidBridge.startRenderWithCount) {
            window.AndroidBridge.startRenderWithCount(srcUri, dur, 'split', captionsOn, count);
          }
          return new Response(JSON.stringify({ ok: true, job_id: sId }), {
            status: 200, headers: { 'Content-Type': 'application/json' }
          });
        }

        if (endpoint.includes('/api/sludge/status/')) {
          const cur = window._activeSludgeJob || { ok: true, status: 'done', progress: 100, logs: [], outputs: [] };
          return new Response(JSON.stringify(cur), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/autoclip/')) {
        return new Response(JSON.stringify({
          ok: true,
          status: { running: false, state: 'idle', stage: 'Connect PC Engine in More → Connect PC to run Auto Clipping', clips_generated: 0, clips_published: 0, failed_uploads: 0 },
          settings: {},
          accounts: { youtube: { connected: false }, instagram: { connected: false }, twitch: { connected: false }, tiktok: { connected: false } },
          logs: [],
          clips: [],
          sources: []
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: false, error: 'Desktop Engine offline for ' + endpoint }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Default fetch for file:/// and local assets
    try {
      return await originalFetch(url, options);
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: 'Offline' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  };

  // Wire Native UI Elements on DOM ready
  window.addEventListener('DOMContentLoaded', () => {
    console.log('[ClipifyAI Android] Wiring native controls...');

    // Wire video file dropzones & pickers to Android gallery picker (never hijack image/logo inputs)
    const pickers = document.querySelectorAll(
      'input[type="file"], .dropzone, .upload-box, .drop-area, #videoInput, [data-picker="video"], .upload-custom, #betaDropZone, .file-chip-change, #instantDropzone, #instantFileInput'
    );
    pickers.forEach(el => {
      const acceptAttr = (el.getAttribute('accept') || '').toLowerCase();
      const idAttr = (el.id || '').toLowerCase();
      if (acceptAttr.includes('image') || idAttr.includes('logo') || idAttr.includes('image')) {
        return;
      }
      el.addEventListener('click', (e) => {
        if (window.AndroidBridge && window.AndroidBridge.pickVideo) {
          e.preventDefault();
          e.stopPropagation();
          window.AndroidBridge.pickVideo();
        }
      });
    });

    // Wire URL inputs to auto-enable generate buttons on mobile
    ['youtubeUrl', 'betaYtUrl', 'instantYtUrl'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        ['input', 'paste', 'change'].forEach(evt => {
          el.addEventListener(evt, () => {
            setTimeout(() => {
              const val = el.value.trim();
              if (val.length > 5) {
                ['createBtn', 'submitBtn', 'betaRunPipelineBtn', 'btnStartInstantClip'].forEach(bid => {
                  const b = document.getElementById(bid);
                  if (b) b.disabled = false;
                });
              }
            }, 50);
          });
        });
      }
    });

    // Wire external links to system browser
    document.querySelectorAll('a[href^="http"]').forEach(a => {
      a.addEventListener('click', (e) => {
        if (window.AndroidBridge && window.AndroidBridge.openBrowser) {
          e.preventDefault();
          window.AndroidBridge.openBrowser(a.href);
        }
      });
    });

    // Show gallery toast when downloading on mobile
    document.addEventListener('click', (e) => {
      const target = e.target.closest('#featuredDownload, [download]');
      if (target) {
        if (window.AndroidBridge && window.AndroidBridge.showToast) {
          window.AndroidBridge.showToast('Clip saved to Gallery: /sdcard/Movies/ClipifyAI/');
        }
      }
    });
  });

  // Global Callback called by Android Activity when video is chosen from gallery
  window.onAndroidVideoSelected = function (uri, filename, duration) {
    console.log('[ClipifyAI Android] Video selected from native storage:', filename);
    window._lastAndroidUri = uri;
    const jId = 'mobile_job_' + Date.now();

    const dropText = document.querySelector('.dropzone strong, .drop-title, #betaSourceName, #fileName, #instantSelectedFileName');
    if (dropText) dropText.textContent = filename;
    const dropSub = document.querySelector('.dropzone small, .drop-subtitle, #betaSourceMeta, #fileSize, #previewMeta, #instantSelectedFileDur');
    if (dropSub) dropSub.textContent = 'Selected from mobile gallery · Ready to clip';
    const info = document.getElementById('betaSourceInfo');
    if (info) info.style.display = 'flex';
    const chip = document.getElementById('fileChip');
    if (chip) chip.hidden = false;
    const instBadge = document.getElementById('instantSelectedFile');
    if (instBadge) instBadge.hidden = false;

    // Enable all Generate buttons across all tabs!
    ['createBtn', 'submitBtn', 'btnStartClip', 'betaRunPipelineBtn', 'btnStartInstantClip'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = false;
    });

    if (window.state) {
      window.state.jobId = jId;
      window.state.source = {
        name: filename,
        size: 1024 * 1024 * 25,
        uri: uri,
        origin: 'android_native',
        jobId: jId
      };
    }
    if (window.betaState) {
      window.betaState.jobId = jId;
      window.betaState.sourceFile = {
        name: filename,
        size: 1024 * 1024 * 25,
        uri: uri
      };
    }

    const fileUrl = uri.startsWith('file://') ? uri : ('file://' + uri.replace(/\\/g, '/'));
    if (typeof window.loadVideoIntoProEditor === 'function') {
      try { window.loadVideoIntoProEditor(fileUrl, jId, filename); } catch (_) { }
    }

    if (window.AndroidBridge && window.AndroidBridge.showToast) {
      window.AndroidBridge.showToast('Selected: ' + filename + '. Ready to generate!');
    }
  };

  window.openMobileDiscordModal = function () {
    const existing = document.getElementById('mobileDiscordModal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'mobileDiscordModal';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483640',
      'background:rgba(0,0,0,0.72)', 'backdrop-filter:blur(6px)',
      'display:flex', 'align-items:center', 'justify-content:center',
      'padding:20px'
    ].join(';');

    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-label="Join Clipify AI Discord" style="width:100%;max-width:360px;background:#1e1f22;border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:24px 20px 20px;box-shadow:0 24px 60px rgba(0,0,0,0.65);color:#f2f3f5;font-family:inherit;position:relative;text-align:center;">
        <button type="button" id="mobileDiscordCloseBtn" aria-label="Close" style="position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:50%;border:none;background:rgba(255,255,255,0.08);color:#b5bac1;font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>
        <div style="width:68px;height:68px;margin:4px auto 14px;border-radius:20px;background:#2b2d31;border:2px solid #5865F2;display:flex;align-items:center;justify-content:center;position:relative;box-shadow:0 8px 24px rgba(88,101,242,0.28);">
          <img src="static/icon.png" alt="Clipify AI" style="width:48px;height:48px;border-radius:12px;object-fit:cover;">
          <span style="position:absolute;right:-3px;bottom:-3px;width:16px;height:16px;border-radius:50%;background:#23a55a;border:3px solid #1e1f22;"></span>
        </div>
        <div style="font-size:12px;font-weight:600;color:#b5bac1;letter-spacing:0.03em;text-transform:uppercase;margin-bottom:4px;">You've been invited to join</div>
        <div style="font-size:20px;font-weight:800;color:#ffffff;margin-bottom:6px;letter-spacing:-0.02em;">Clipify AI Community</div>
        <div style="font-size:13px;color:#949ba4;line-height:1.45;margin-bottom:18px;">Official Discord server for presets, support &amp; updates</div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" id="mobileDiscordJoinBtn" style="width:100%;height:44px;border:none;border-radius:10px;background:#5865F2;color:#ffffff;font-size:14px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>
            Join Server
          </button>
          <button type="button" id="mobileDiscordCreateBtn" style="width:100%;height:42px;border:1px solid rgba(255,255,255,0.12);border-radius:10px;background:#313338;color:#f2f3f5;font-size:13px;font-weight:600;cursor:pointer;">
            Create Account
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const openExternal = (url) => {
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
          window.AndroidBridge.openExternalUrl(url);
          return;
        }
      } catch (_) { }
      window.open(url, '_blank', 'noopener,noreferrer');
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    document.getElementById('mobileDiscordCloseBtn').onclick = () => overlay.remove();
    document.getElementById('mobileDiscordJoinBtn').onclick = () => {
      overlay.remove();
      openExternal('https://discord.gg/rtzXTuC42R');
    };
    document.getElementById('mobileDiscordCreateBtn').onclick = () => {
      overlay.remove();
      window.location.href = 'https://discord.gg/rtzXTuC42R';
    };
  };

  // Native Mobile More Bottom-Sheet Drawer
  window.closeMobileMoreDrawer = function () {
    const backdrop = document.getElementById('mobileDrawerBackdrop');
    const sheet = document.getElementById('mobileDrawerSheet');
    if (backdrop) backdrop.classList.remove('active');
    if (sheet) sheet.classList.remove('active');
    setTimeout(() => {
      if (backdrop && !backdrop.classList.contains('active')) backdrop.style.display = 'none';
      if (sheet && !sheet.classList.contains('active')) sheet.style.display = 'none';
    }, 260);
  };

  window.toggleMobileMoreDrawer = function () {
    let backdrop = document.getElementById('mobileDrawerBackdrop');
    let sheet = document.getElementById('mobileDrawerSheet');
    if (!backdrop || !sheet) {
      backdrop = document.createElement('div');
      backdrop.id = 'mobileDrawerBackdrop';
      backdrop.className = 'mobile-drawer-backdrop';
      backdrop.style.display = 'none';
      backdrop.onclick = window.closeMobileMoreDrawer;

      sheet = document.createElement('div');
      sheet.id = 'mobileDrawerSheet';
      sheet.className = 'mobile-drawer-sheet';
      sheet.style.display = 'none';
      sheet.innerHTML = `
        <div class="mobile-drawer-pill"></div>
        <div class="mobile-drawer-header">
          <div><strong>Clipify AI Tools</strong><small>Studio &amp; Utilities</small></div>
          <button type="button" class="mobile-drawer-close" aria-label="Close">✕</button>
        </div>
        <div class="mobile-drawer-grid">
          <button type="button" class="mobile-drawer-item" data-drawer-action="account-tokens">
            <span class="drawer-icon"><img src="static/token.jpg" alt="Token" width="20" height="20" style="border-radius:50%;object-fit:cover;"></span>
            <span class="drawer-copy"><b data-clipify-token-label>Sign In / Tokens</b><small>Sync balance, watch ads (+0.1) &amp; promo codes</small></span>
            <span class="drawer-pill" style="background:rgba(255,255,255,0.12);color:#fafafa;border:1px solid rgba(255,255,255,0.22);">Account</span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-nav="vip">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l4.5 4.5L12 5l4.5 6.5L21 7l-2 12H5L3 7z"/></svg></span>
            <span class="drawer-copy"><b>Clipify VIP</b><small>Unlimited Stories, Cloud Models &amp; App Icon</small></span>
            <span class="drawer-pill" style="background:#fafafa;color:#09090b;font-weight:800;">VIP</span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="switch-engine">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg></span>
            <span class="drawer-copy"><b>Switch Android Engine</b><small id="drawerEngineSub">Standalone Mobile AI (Default)</small></span>
            <span class="drawer-pill" id="drawerEngineBadge" style="background:rgba(255,255,255,0.12);color:#fafafa;border:1px solid rgba(255,255,255,0.22);">Standalone</span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="connect-pc">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg></span>
            <span class="drawer-copy"><b>Connect PC (Ollama AI)</b><small>Use your laptop/PC Ollama models &amp; GPU</small></span>
            <span class="drawer-pill" style="background:rgba(255,255,255,0.12);color:#fafafa;border:1px solid rgba(255,255,255,0.22);">PC</span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="clear-cache">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></span>
            <span class="drawer-copy"><b>Clear Cache</b><small>Free temp video &amp; WebView cache</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-nav="models">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>
            <span class="drawer-copy"><b>AI Models</b><small>Cloud Hugging Face &amp; PC Ollama</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-nav="guide">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></span>
            <span class="drawer-copy"><b>App Guide</b><small>Interactive Studio walkthrough</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="discord-community">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>
            <span class="drawer-copy"><b>Discord Server</b><small>Community, help &amp; updates</small></span>
          </button>
          <a class="mobile-drawer-item" href="https://github.com/sherlock-dev-ai" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit;">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg></span>
            <span class="drawer-copy"><b>GitHub</b><small>Releases &amp; source code</small></span>
          </a>
          <button type="button" class="mobile-drawer-item" data-drawer-action="support-us">
            <span class="drawer-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>
            <span class="drawer-copy"><b>Support Us</b><small>Live GitHub supporters &amp; star galaxy</small></span>
            <span class="drawer-pill" style="background:rgba(255,255,255,0.12);color:#fafafa;border:1px solid rgba(255,255,255,0.22);">Star</span>
          </button>
        </div>`;
      document.body.appendChild(backdrop);
      document.body.appendChild(sheet);

      sheet.querySelector('.mobile-drawer-close').onclick = window.closeMobileMoreDrawer;
      sheet.querySelectorAll('[data-drawer-action="account-tokens"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.openClipifyTokensModal === 'function') window.openClipifyTokensModal();
        });
      });
      sheet.querySelectorAll('[data-drawer-action="connect-pc"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.openConnectPcModal === 'function') window.openConnectPcModal();
        });
      });
      sheet.querySelectorAll('[data-drawer-action="switch-engine"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.openSwitchEngineModal === 'function') window.openSwitchEngineModal();
        });
      });
      sheet.querySelectorAll('[data-drawer-action="discord-community"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.openMobileDiscordModal === 'function') window.openMobileDiscordModal();
        });
      });
      sheet.querySelectorAll('[data-drawer-action="support-us"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.showSupportModal === 'function') window.showSupportModal();
        });
      });
      sheet.querySelectorAll('[data-drawer-action="clear-cache"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (window.AndroidBridge && window.AndroidBridge.clearAppCache) {
            window.AndroidBridge.clearAppCache();
          } else if (window.AndroidBridge && window.AndroidBridge.showToast) {
            window.AndroidBridge.showToast('✓ Cache cleared!');
          }
        });
      });
      sheet.querySelectorAll('[data-drawer-nav]').forEach(btn => {
        btn.addEventListener('click', () => {
          const dest = btn.getAttribute('data-drawer-nav');
          window.closeMobileMoreDrawer();
          const curPath = String(window.location.pathname || '').toLowerCase();
          if (dest === 'live') {
            if (!curPath.includes('live.html')) window.location.href = 'live.html';
          } else if (dest === 'narrate') {
            if (!curPath.includes('narrate.html')) window.location.href = 'narrate.html';
          } else if (typeof window.navigateTo === 'function') {
            window.navigateTo(dest);
          } else {
            window.location.href = 'index.html#' + dest;
          }
        });
      });
    }

    const isOpen = sheet.classList.contains('active');
    if (isOpen) {
      window.closeMobileMoreDrawer();
    } else {
      backdrop.style.display = 'block';
      sheet.style.display = 'block';
      requestAnimationFrame(() => {
        backdrop.classList.add('active');
        sheet.classList.add('active');
      });
    }
  };

  // Mobile APK Update Checker & Installer Window
  function showMobileUpdateModal(opts) {
    let ov = document.getElementById('clipifyMobileUpdateModal');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'clipifyMobileUpdateModal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(5,5,9,0.88);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;padding:18px;';
    ov.innerHTML = `
      <div style="width:100%;max-width:390px;background:#0e0f14;border:1px solid rgba(255,255,255,0.16);border-radius:18px;padding:20px;color:#fff;font-family:Inter,system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,0.8);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <strong style="font-size:16px;">${opts.title || 'Clipify AI Update'}</strong>
          <button type="button" id="mUpdCloseX" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;width:30px;height:30px;padding:0;display:flex;align-items:center;justify-content:center;line-height:1;border-radius:8px;font-size:15px;flex-shrink:0;">✕</button>
        </div>
        <div style="font-size:13px;color:rgba(255,255,255,0.78);line-height:1.5;margin-bottom:14px;">${opts.bodyHtml || ''}</div>
        <div id="mUpdProgressWrap" style="display:none;margin-bottom:14px;">
          <div style="height:8px;background:rgba(255,255,255,0.1);border-radius:99px;overflow:hidden;">
            <div id="mUpdProgressBar" style="height:100%;width:0%;background:#ffffff;transition:width 0.2s;"></div>
          </div>
          <div id="mUpdProgressText" style="font-size:12px;color:rgba(255,255,255,0.75);margin-top:6px;">Preparing download...</div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button type="button" id="mUpdCloseBtn" style="padding:10px 14px;border-radius:10px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;font-weight:600;">Close</button>
          ${opts.actionHtml || ''}
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    ov.querySelector('#mUpdCloseX').onclick = () => ov.remove();
    ov.querySelector('#mUpdCloseBtn').onclick = () => ov.remove();
    if (opts.onMount) opts.onMount(ov);
  }

  window.onMobileUpdateProgress = function (pct, msg) {
    const wrap = document.getElementById('mUpdProgressWrap');
    const bar = document.getElementById('mUpdProgressBar');
    const txt = document.getElementById('mUpdProgressText');
    if (wrap) wrap.style.display = 'block';
    if (bar) bar.style.width = `${pct}%`;
    if (txt) txt.textContent = msg || `Downloading (${pct}%)...`;
  };

  window.onMobileUpdateReady = function (ok, msg) {
    const txt = document.getElementById('mUpdProgressText');
    if (txt) txt.textContent = msg || (ok ? 'Installer opened!' : 'Could not open installer.');
    const btn = document.getElementById('mUpdInstallBtn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = ok ? 'Re-open Installer' : 'Install Update';
    }
  };

  window.openClipifyMobileUpdate = async function () {
    const currentVerRaw = (window.AndroidBridge && window.AndroidBridge.getAppVersionName)
      ? window.AndroidBridge.getAppVersionName()
      : '7.0.0';
    const norm = (v) => String(v || '').replace(/^v/i, '').split('-')[0].trim();
    const currentNorm = norm(currentVerRaw);
    const installSrc = (window.AndroidBridge && window.AndroidBridge.getInstallSource)
      ? String(window.AndroidBridge.getInstallSource() || 'github')
      : 'github';

    // Strict Play Store separation for AAB / Play Store installs: NEVER redirect Play Store users to GitHub!
    if (installSrc === 'playstore') {
      const playUrl = 'https://play.google.com/store/apps/details?id=dev.sherlock.clipify';
      if (window.AndroidBridge && window.AndroidBridge.openPlayStoreUpdate) {
        window.AndroidBridge.openPlayStoreUpdate();
        return;
      }
      showMobileUpdateModal({
        title: 'Update on Google Play',
        bodyHtml: `Installed version: <b>v${currentNorm}</b><br><br>Tap below to check for and install the latest Clipify AI update directly from Google Play.`,
        actionHtml: `<button type="button" id="mUpdPlayBtn" style="padding:10px 16px;border-radius:10px;background:#22c55e;color:#052e16;border:none;font-weight:800;">Open Play Store</button>`,
        onMount: (ov) => {
          ov.querySelector('#mUpdPlayBtn').onclick = () => {
            if (window.AndroidBridge && window.AndroidBridge.openExternalUrl) window.AndroidBridge.openExternalUrl(playUrl);
            else window.open(playUrl, '_blank');
          };
        }
      });
      return;
    }

    showMobileUpdateModal({
      title: 'Checking for Updates...',
      bodyHtml: `Installed version: <b>v${currentNorm}</b><br>Checking GitHub Releases...`
    });

    try {
      const resp = await originalFetch('https://api.github.com/repos/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest', {
        headers: { 'Accept': 'application/vnd.github.v3+json' }
      });
      const rel = await resp.json();
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      let latestTag = rel.tag_name || `v${currentNorm}`;
      let remoteCode = 0;
      try {
        const vjResp = await originalFetch('https://raw.githubusercontent.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/main/version.json?t=' + Date.now(), { cache: 'no-store' });
        if (vjResp && vjResp.ok) {
          const vj = await vjResp.json();
          if (vj && vj.version) latestTag = String(vj.version).trim();
          if (vj && vj.android_version_code) remoteCode = parseInt(vj.android_version_code, 10) || 0;
        }
      } catch (_) {}
      const localCode = (window.AndroidBridge && typeof window.AndroidBridge.getAppVersionCode === 'function')
        ? (parseInt(window.AndroidBridge.getAppVersionCode(), 10) || 0)
        : 0;
      const latestNorm = norm(latestTag);
      const apkAsset = assets.find(a => (a.name || '').toLowerCase().includes(latestNorm) && (a.name || '').toLowerCase().endsWith('.apk'))
        || assets.find(a => (a.name || '').toLowerCase().endsWith('.apk'));
      const targetUrl = (apkAsset && apkAsset.browser_download_url)
        ? apkAsset.browser_download_url
        : (rel.html_url || 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases');

      const apkSig = apkAsset ? `${apkAsset.id || ''}_${apkAsset.updated_at || ''}_${apkAsset.size || ''}` : '';
      const lastSig = localStorage.getItem('clipify_installed_apk_sig') || '';
      const isNewerCode = Boolean(localCode > 0 && remoteCode > 0 && remoteCode > localCode);
      const isSameVersion = (currentNorm === latestNorm);
      const hasNewerBuild = isNewerCode || Boolean((!remoteCode || localCode <= 0) && apkSig && lastSig && apkSig !== lastSig);
      if (!hasNewerBuild && isSameVersion && apkSig) {
        try { localStorage.setItem('clipify_installed_apk_sig', apkSig); } catch (_) { }
      }

      showMobileUpdateModal({
        title: isSameVersion
          ? (hasNewerBuild ? `Update Ready: ${latestTag}${remoteCode ? ` (b${remoteCode})` : ''}` : `Up to Date — v${currentNorm}`)
          : `Update Available: ${latestTag}`,
        bodyHtml: isSameVersion
          ? (hasNewerBuild
              ? `<div style="padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid #3f3f46;color:#fafafa;font-weight:600;margin-bottom:10px;">Installed: v${currentNorm} (b${localCode || '?'}) · Latest: ${latestTag}${remoteCode ? ` (b${remoteCode})` : ''}</div>Tap <b>Install Update</b> below to download and install the newest APK.`
              : `<div style="padding:10px 12px;border-radius:10px;background:rgba(34,197,94,0.12);border:1px solid rgba(34,197,94,0.35);color:#86efac;font-weight:600;margin-bottom:10px;">You are on the latest build: v${currentNorm} (b${localCode || remoteCode || '?'})</div>You can still reinstall the APK below if needed.`)
          : `Installed: <b>v${currentNorm}</b> &nbsp;→&nbsp; Latest: <b style="color:#4ade80;">${latestTag}</b><br><br>Tap <b>Install Update</b> to download and open the Android installer.`,
        actionHtml: `<button type="button" id="mUpdInstallBtn" style="padding:10px 16px;border-radius:10px;background:#ffffff;color:#000000;border:none;font-weight:700;">${hasNewerBuild || !isSameVersion ? 'Install Update' : 'Reinstall Latest APK'}</button>`,
        onMount: (ov) => {
          const btn = ov.querySelector('#mUpdInstallBtn');
          if (!btn) return;
          btn.onclick = () => {
            btn.disabled = true;
            btn.textContent = 'Downloading...';
            try { if (apkSig) localStorage.setItem('clipify_installed_apk_sig', apkSig); } catch (_) { }
            window.onMobileUpdateProgress(2, `Downloading ${latestTag}...`);
            if (!apkAsset || !apkAsset.browser_download_url) {
              if (window.AndroidBridge && window.AndroidBridge.openExternalUrl) {
                window.AndroidBridge.openExternalUrl(targetUrl);
              } else if (window.AndroidBridge && window.AndroidBridge.openBrowser) {
                window.AndroidBridge.openBrowser(targetUrl);
              } else {
                window.open(targetUrl, '_blank');
              }
              return;
            }
            if (window.AndroidBridge && window.AndroidBridge.downloadAndInstallApk) {
              window.AndroidBridge.downloadAndInstallApk(targetUrl, latestTag);
            } else if (window.AndroidBridge && window.AndroidBridge.openBrowser) {
              window.AndroidBridge.openBrowser(targetUrl);
            } else {
              window.open(targetUrl, '_blank');
            }
          };
        }
      });
    } catch (e) {
      showMobileUpdateModal({
        title: 'Update Check',
        bodyHtml: `Installed: <b>v${currentNorm}</b><br>Could not reach GitHub right now. You can open the Releases page to check manually.`,
        actionHtml: `<button type="button" id="mUpdOpenRel" style="padding:10px 16px;border-radius:10px;background:#ffffff;color:#000000;border:none;font-weight:700;">Open Releases</button>`,
        onMount: (ov) => {
          ov.querySelector('#mUpdOpenRel').onclick = () => {
            const url = 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases';
            if (window.AndroidBridge && window.AndroidBridge.openBrowser) window.AndroidBridge.openBrowser(url);
            else window.open(url, '_blank');
          };
        }
      });
    }
  };
  window.openClipifyUpdate = window.openClipifyMobileUpdate;

  // Keep default mobile caption design aligned with HTML (dynamic multi-color) without overwriting user choices
  document.addEventListener('DOMContentLoaded', () => {
    ['#captionAccentSelect', '#betaCaptionAccent'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) {
        el.addEventListener('change', () => {
          el.dataset.userChanged = '1';
          if (window.captionPlaygroundState) {
            window.captionPlaygroundState.styleId = el.value;
          }
        });
      }
    });
    if (window.captionPlaygroundState && !window.captionPlaygroundState.styleId) {
      const curSel = document.getElementById('betaCaptionAccent')?.value || document.getElementById('captionAccentSelect')?.value || 'dynamic';
      window.captionPlaygroundState.styleId = curSel;
    }

    // Sync mobile version badges & show "Updated to vX" confirmation once after upgrade
    const rawVer = (window.AndroidBridge && window.AndroidBridge.getAppVersionName)
      ? window.AndroidBridge.getAppVersionName()
      : '5.0.7';
    const curVer = String(rawVer || '5.0.7').replace(/^v/i, '').split('-')[0].trim();
    const prevSeen = localStorage.getItem('clipify_last_seen_version');
    const curCodeBoot = (window.AndroidBridge && typeof window.AndroidBridge.getAppVersionCode === 'function')
      ? (parseInt(window.AndroidBridge.getAppVersionCode(), 10) || 0)
      : 0;
    const prevSeenCode = parseInt(localStorage.getItem('clipify_last_seen_version_code') || '0', 10) || 0;
    if (curCodeBoot > 0 && prevSeenCode !== curCodeBoot) {
      try {
        localStorage.removeItem('clipify_installed_apk_sig');
        localStorage.setItem('clipify_last_seen_version_code', String(curCodeBoot));
      } catch (_) {}
      if (window.AndroidBridge && window.AndroidBridge.setUpdateAvailableBadge) {
        window.AndroidBridge.setUpdateAvailableBadge(false, '');
      }
      if (prevSeenCode > 0 && window.AndroidBridge && window.AndroidBridge.showToast) {
        window.AndroidBridge.showToast(`✓ Updated to v${curVer} (b${curCodeBoot})!`);
      }
    }
    if (prevSeen && prevSeen !== curVer && window.AndroidBridge && window.AndroidBridge.showToast) {
      window.AndroidBridge.showToast(`✓ Updated to v${curVer} successfully!`);
    }
    try { localStorage.setItem('clipify_last_seen_version', curVer); } catch (_) { }
    const sbBadge = document.getElementById('sidebarVersionBadge');
    const navTag = document.getElementById('navVersionTag');
    const topVer = document.querySelector('#topBrandVersionBadge .version-num');
    if (sbBadge) sbBadge.textContent = 'v' + curVer;
    if (navTag) navTag.textContent = 'v' + curVer;

    // Shared update checker: detects new semver tag OR newer Android versionCode OR newer APK asset build
    window.checkClipifyMobileUpdateStatus = async function (forceFresh) {
      if (!forceFresh && window.__clipifyMobileUpdateState && (Date.now() - window.__clipifyMobileUpdateState._ts < 45000)) {
        return window.__clipifyMobileUpdateState;
      }
      const cmpVer = (a, b) => {
        const pa = String(a || '').replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
        const pb = String(b || '').replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
        for (let i = 0; i < 3; i++) {
          if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
        }
        return 0;
      };
      const localCode = (window.AndroidBridge && typeof window.AndroidBridge.getAppVersionCode === 'function')
        ? (parseInt(window.AndroidBridge.getAppVersionCode(), 10) || 0)
        : 0;
      const lastSig = (() => { try { return localStorage.getItem('clipify_installed_apk_sig') || ''; } catch (_) { return ''; } })();
      const installSrc = (window.AndroidBridge && window.AndroidBridge.getInstallSource)
        ? String(window.AndroidBridge.getInstallSource() || 'github')
        : 'github';

      let latestTag = 'v' + curVer;
      let releaseUrl = 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest';
      let releaseName = latestTag;
      let body = '';
      let apkSig = '';
      let remoteCode = 0;

      // 1) Check raw version.json (no GitHub API rate limit + carries android_version_code!)
      try {
        const vjResp = await originalFetch('https://raw.githubusercontent.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/main/version.json?t=' + Date.now(), { cache: 'no-store' });
        if (vjResp && vjResp.ok) {
          const vj = await vjResp.json();
          if (vj && vj.version) latestTag = String(vj.version).trim();
          if (vj && vj.android_version_code) remoteCode = parseInt(vj.android_version_code, 10) || 0;
        }
      } catch (_) {}

      // 2) Also check GitHub Releases latest API for APK asset metadata
      try {
        const resp = await originalFetch('https://api.github.com/repos/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest', {
          headers: { 'Accept': 'application/vnd.github.v3+json' },
          cache: 'no-store'
        });
        if (resp && resp.ok) {
          const rel = await resp.json();
          if (rel && rel.tag_name && cmpVer(rel.tag_name, latestTag) >= 0) latestTag = String(rel.tag_name).trim();
          if (rel && rel.html_url) releaseUrl = rel.html_url;
          if (rel && rel.name) releaseName = rel.name;
          if (rel && rel.body) body = rel.body;
          const assets = Array.isArray(rel.assets) ? rel.assets : [];
          const apkAsset = assets.find(a => (a.name || '').toLowerCase().endsWith('.apk'));
          if (apkAsset) {
            apkSig = `${apkAsset.id || ''}_${apkAsset.updated_at || ''}_${apkAsset.size || ''}`;
          }
        }
      } catch (_) {}

      const isNewerTag = Boolean(latestTag && cmpVer(latestTag, curVer) > 0);
      const isNewerCode = Boolean(localCode > 0 && remoteCode > 0 && remoteCode > localCode);
      // Authoritative version check: NEVER falsely flag an update from stale apkSig when localCode >= remoteCode!
      const isNewerApkSig = Boolean(installSrc !== 'playstore' && (!remoteCode || localCode <= 0) && apkSig && lastSig && apkSig !== lastSig);
      const hasNew = isNewerTag || isNewerCode || isNewerApkSig;
      const badgeLabel = isNewerCode && !isNewerTag ? `${latestTag} (b${remoteCode})` : latestTag;
      if (!hasNew && apkSig) {
        try { localStorage.setItem('clipify_installed_apk_sig', apkSig); } catch (_) {}
      }

      const stateObj = {
        ok: true,
        update_source: installSrc,
        current_version: 'v' + curVer,
        current_version_code: localCode,
        latest_version: latestTag,
        latest_version_code: remoteCode,
        update_available: hasNew,
        patch_available: Boolean(!isNewerTag && (isNewerCode || isNewerApkSig)),
        release_url: installSrc === 'playstore' ? 'market://details?id=dev.sherlock.clipify' : releaseUrl,
        release_name: releaseName,
        body: body,
        apk_sig: apkSig,
        _ts: Date.now()
      };
      window.__clipifyMobileUpdateState = stateObj;

      if (window.AndroidBridge && window.AndroidBridge.setUpdateAvailableBadge) {
        window.AndroidBridge.setUpdateAvailableBadge(Boolean(hasNew), hasNew ? badgeLabel : '');
      }
      const mobileUpdBtn = document.getElementById('mobileHeaderUpdateBtn');
      if (mobileUpdBtn) {
        if (hasNew) {
          mobileUpdBtn.classList.add('clipify-update-highlight');
          mobileUpdBtn.textContent = `↑ ${badgeLabel}`;
        } else {
          mobileUpdBtn.classList.remove('clipify-update-highlight');
          mobileUpdBtn.textContent = '↓ Update';
        }
      }
      return stateObj;
    };

    // Silently check for updates & show bouncing arrow pointing at Update button whenever newer tag/build exists
    setTimeout(() => { window.checkClipifyMobileUpdateStatus(true).catch(() => {}); }, 900);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        window.checkClipifyMobileUpdateStatus(false).catch(() => {});
      }
    });
    if (topVer) topVer.textContent = 'v' + curVer;

    // Inject Download Quality dropdown before YouTube importing across Create, Instant, and Beta
    window._mobileSelectedImportQuality = window._mobileSelectedImportQuality || '4320';
    const nativeCreateQuality = document.getElementById('youtubeQuality');
    if (nativeCreateQuality && !nativeCreateQuality.dataset.mobileSynced) {
      nativeCreateQuality.dataset.mobileSynced = '1';
      nativeCreateQuality.value = window._mobileSelectedImportQuality;
      nativeCreateQuality.addEventListener('change', () => {
        window._mobileSelectedImportQuality = nativeCreateQuality.value;
        document.querySelectorAll('.mobile-import-quality-select').forEach(s => { s.value = nativeCreateQuality.value; });
      });
    }
    ['youtubeUrl', 'instantYoutubeUrl', 'betaYtUrl'].forEach((inputId) => {
      const ytInput = document.getElementById(inputId);
      if (!ytInput || ytInput.dataset.hasQualitySelect) return;
      if (inputId === 'youtubeUrl' && document.getElementById('youtubeQuality')) {
        ytInput.dataset.hasQualitySelect = '1';
        return;
      }
      ytInput.dataset.hasQualitySelect = '1';
      const wrap = document.createElement('div');
      wrap.className = 'mobile-import-quality-wrap';
      wrap.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);width:100%;box-sizing:border-box;';
      wrap.innerHTML = `
        <span style="font-size:0.78rem;font-weight:700;color:rgba(255,255,255,0.85);white-space:nowrap;">Quality</span>
        <select class="mobile-import-quality-select" style="flex:1;min-width:0;background:#0e0f14;color:#fff;border:1px solid rgba(255,255,255,0.18);border-radius:8px;padding:6px 10px;font-size:0.78rem;font-weight:600;">
          <option value="4320" selected>Best Available (4K / 1080p)</option>
          <option value="1080">1080p Full HD</option>
          <option value="720">720p HD</option>
          <option value="480">360p / 480p Fast</option>
        </select>
      `;
      const sel = wrap.querySelector('select');
      sel.value = window._mobileSelectedImportQuality;
      sel.addEventListener('change', () => {
        window._mobileSelectedImportQuality = sel.value;
        document.querySelectorAll('.mobile-import-quality-select').forEach(s => { s.value = sel.value; });
      });
      const parentRow = ytInput.closest('.youtube-input-row, .youtube-import-row, .url-row, .field-row') || ytInput.parentElement;
      if (parentRow && parentRow.parentElement) {
        parentRow.parentElement.insertBefore(wrap, parentRow.nextSibling);
      }
    });

    // Fix any overflowing cards/buttons & non-B&W badges on mobile
    if (!document.getElementById('clipify-mobile-bw-overflow-fix')) {
      const fixSt = document.createElement('style');
      fixSt.id = 'clipify-mobile-bw-overflow-fix';
      fixSt.textContent = `
        .ai-provider-card, .ollama-download-row, .provider-header-row { max-width: 100% !important; box-sizing: border-box !important; overflow: hidden !important; }
        .btn-open-model-hub { max-width: 100% !important; width: 100% !important; height: auto !important; min-height: 38px !important; white-space: normal !important; background: rgba(255,255,255,0.08) !important; border-color: rgba(255,255,255,0.22) !important; color: #fff !important; }
        #btnModelHubBadge { background: #ffffff !important; color: #000000 !important; }
        .ollama-download-row > div, .provider-tabs { max-width: 100% !important; flex-wrap: wrap !important; }
        .ollama-download-row input { min-width: 0 !important; }
      `;
      document.head.appendChild(fixSt);
    }
  });

  // Replace ugly native Android WebView alert() ("The page at file:// says:") with B&W Obsidian modal
  window.alert = function (msg) {
    let ov = document.getElementById('clipifyMobileAlertModal');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'clipifyMobileAlertModal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(4,4,6,0.86);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;padding:18px;';
    ov.innerHTML = `
      <div style="width:100%;max-width:360px;background:#0b0b0e;border:1px solid rgba(255,255,255,0.18);border-radius:16px;padding:18px;color:#fff;font-family:Inter,system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,0.85);">
        <div style="font-size:15px;font-weight:700;margin-bottom:8px;color:#fff;">Clipify AI</div>
        <div style="font-size:13px;line-height:1.5;color:rgba(255,255,255,0.82);margin-bottom:16px;word-break:break-word;"></div>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" id="mAlertOkBtn" style="padding:9px 18px;border-radius:10px;background:#fff;color:#000;border:none;font-weight:700;font-size:13px;">OK</button>
        </div>
      </div>
    `;
    ov.querySelector('div > div:nth-child(2)').textContent = String(msg ?? '');
    document.body.appendChild(ov);
    ov.querySelector('#mAlertOkBtn').onclick = () => ov.remove();
  };

  // Replace ugly grey/teal native Android <select> popups with sleek B&W Obsidian sheet
  // and render actual font designs for font selectors!
  const FONT_PREVIEW_MAP = {
    'montserrat extra bold': "'Montserrat Extra Bold', 'Arial Black', sans-serif",
    'montserrat black': "'Montserrat Extra Bold', 'Arial Black', sans-serif",
    'anton': "'Anton', Impact, sans-serif",
    'anton (viral thick)': "'Anton', Impact, sans-serif",
    'bebas neue': "'Bebas Neue', sans-serif",
    'bebas neue (tall bold)': "'Bebas Neue', sans-serif",
    'poppins black': "'Poppins Black', sans-serif",
    'poppins black (heavy)': "'Poppins Black', sans-serif",
    'archivo black': "'Archivo Black', sans-serif",
    'archivo black (ultra)': "'Archivo Black', sans-serif",
    'bangers': "'Bangers', cursive, sans-serif",
    'bangers (comic pop)': "'Bangers', cursive, sans-serif",
    'arial black': "'Arial Black', Impact, sans-serif",
    'arial': "Arial, Helvetica, sans-serif",
    'segoe ui black': "'Segoe UI', 'Arial Black', sans-serif",
    'segoe ui': "'Segoe UI', Roboto, sans-serif",
    'impact': "Impact, 'Arial Black', sans-serif",
    'tahoma': "Tahoma, Geneva, sans-serif",
    'trebuchet ms': "'Trebuchet MS', Helvetica, sans-serif",
    'verdana': "Verdana, Geneva, sans-serif",
    'calibri': "Calibri, 'Segoe UI', sans-serif",
    'aptos': "Aptos, 'Inter', sans-serif",
    'comic sans ms': "'Comic Sans MS', cursive, sans-serif",
    'georgia': "Georgia, 'Times New Roman', serif",
    'courier prime': "'Courier New', monospace",
    'poppins': "'Poppins Black', sans-serif",
    'inter': "'Inter', sans-serif"
  };

  function openBwSelectSheet(selectEl) {
    if (!selectEl || selectEl.disabled) return;
    let ov = document.getElementById('clipifyMobileSelectSheet');
    if (ov) ov.remove();

    const isFontSelect = /font/i.test(selectEl.id || '') || /font/i.test(selectEl.name || '') ||
      (selectEl.closest('label')?.textContent || '').toLowerCase().includes('font');
    const labelTxt = (selectEl.closest('label')?.childNodes[0]?.textContent || 'Select Option').trim() || 'Select Option';

    ov = document.createElement('div');
    ov.id = 'clipifyMobileSelectSheet';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,0.78);backdrop-filter:blur(10px);display:flex;align-items:flex-end;justify-content:center;';
    ov.innerHTML = `
      <div style="width:100%;max-width:480px;max-height:74vh;background:#0a0a0d;border-top:1px solid rgba(255,255,255,0.18);border-radius:20px 20px 0 0;padding:16px 16px 24px;color:#fff;display:flex;flex-direction:column;box-shadow:0 -18px 50px rgba(0,0,0,0.85);">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,0.1);margin-bottom:10px;">
          <strong style="font-size:15px;letter-spacing:-0.01em;">${labelTxt}</strong>
          <button type="button" id="mSelClose" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;width:32px;height:32px;padding:0;display:flex;align-items:center;justify-content:center;line-height:1;border-radius:9px;font-size:15px;flex-shrink:0;">✕</button>
        </div>
        <div id="mSelList" style="overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px;"></div>
      </div>
    `;
    const listEl = ov.querySelector('#mSelList');
    Array.from(selectEl.options).forEach((opt, idx) => {
      const selected = idx === selectEl.selectedIndex;
      const row = document.createElement('button');
      row.type = 'button';
      const optLower = (opt.textContent || opt.value || '').trim().toLowerCase();
      const mappedFont = isFontSelect ? (FONT_PREVIEW_MAP[optLower] || '') : '';
      const isBoldFont = isFontSelect && (optLower.includes('black') || optLower.includes('bold') || optLower.includes('impact'));
      row.style.cssText = `width:100%;text-align:left;padding:12px 14px;border-radius:12px;border:1px solid ${selected ? '#ffffff' : 'rgba(255,255,255,0.12)'};background:${selected ? '#ffffff' : 'rgba(255,255,255,0.04)'};color:${selected ? '#000000' : '#ffffff'};display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;`;

      const leftSpan = document.createElement('span');
      leftSpan.textContent = opt.textContent;
      leftSpan.style.fontSize = '14px';
      leftSpan.style.fontWeight = isBoldFont ? '900' : (selected ? '700' : '500');
      if (mappedFont) leftSpan.style.setProperty('font-family', mappedFont, 'important');

      const rightWrap = document.createElement('span');
      rightWrap.style.cssText = 'display:flex;align-items:center;gap:8px;flex-shrink:0;';
      if (isFontSelect && opt.value !== 'none') {
        const previewAa = document.createElement('span');
        previewAa.textContent = 'CLIPIFY';
        previewAa.style.cssText = `padding:2px 8px;border-radius:6px;font-size:13px;border:1px solid ${selected ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.18)'};font-weight:${isBoldFont ? '900' : '700'};letter-spacing:0.03em;`;
        if (mappedFont) previewAa.style.setProperty('font-family', mappedFont, 'important');
        rightWrap.appendChild(previewAa);
      }
      const radioDot = document.createElement('span');
      radioDot.style.cssText = `width:18px;height:18px;border-radius:50%;border:2px solid ${selected ? '#000' : 'rgba(255,255,255,0.45)'};display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;`;
      radioDot.textContent = selected ? '✓' : '';
      rightWrap.appendChild(radioDot);

      row.appendChild(leftSpan);
      row.appendChild(rightWrap);
      row.onclick = () => {
        selectEl.selectedIndex = idx;
        selectEl.dataset.userChanged = '1';
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        ov.remove();
      };
      listEl.appendChild(row);
    });

    ov.querySelector('#mSelClose').onclick = () => ov.remove();
    ov.addEventListener('click', (ev) => { if (ev.target === ov) ov.remove(); });
    document.body.appendChild(ov);
  }

  // Tap-only dropdown sheet (never opens while scrolling over a <select>)
  let _selTouchStartX = 0;
  let _selTouchStartY = 0;
  let _selTouchMoved = false;

  document.addEventListener('touchstart', (e) => {
    const t = e.touches && e.touches[0];
    if (t) {
      _selTouchStartX = t.clientX;
      _selTouchStartY = t.clientY;
      _selTouchMoved = false;
    }
  }, { capture: true, passive: true });

  document.addEventListener('touchmove', (e) => {
    const t = e.touches && e.touches[0];
    if (!t || _selTouchMoved) return;
    if (Math.abs(t.clientX - _selTouchStartX) > 8 || Math.abs(t.clientY - _selTouchStartY) > 8) {
      _selTouchMoved = true;
    }
  }, { capture: true, passive: true });

  document.addEventListener('mousedown', (e) => {
    const sel = e.target && e.target.closest ? e.target.closest('select') : null;
    if (!sel) return;
    e.preventDefault();
  }, { capture: true, passive: false });

  document.addEventListener('click', (e) => {
    const sel = e.target && e.target.closest ? e.target.closest('select') : null;
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    if (_selTouchMoved) {
      _selTouchMoved = false;
      return;
    }
    sel.blur();
    openBwSelectSheet(sel);
  }, { capture: true, passive: false });

  // Mobile-only full-screen flat layout & anti-squeeze polish
  (function injectMobileAntiSqueezeCss() {
    if (document.getElementById('clipify-mobile-antisqueeze-css')) return;
    const st = document.createElement('style');
    st.id = 'clipify-mobile-antisqueeze-css';
    st.textContent = `
      .shell, .main-content, main, .workspace, .page-section.visible, .workspace-grid, .left-column, .preview-column {
        padding-left: 0 !important;
        padding-right: 0 !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        max-width: 100vw !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }
      .main {
        padding: 4px 10px 84px 10px !important;
      }
      .panel, .card, .beta-card, .preview-panel,
      .caption-studio-panel, .caption-stage-container, .caption-stage-controls, .caption-control-group,
      .caption-playground-panel, .caption-playground-card, .caption-studio-card, .caption-playground-grid,
      .caption-stage-wrap, .caption-controls-col, .source-card, .youtube-box,
      #proEditorShell, .pro-editor-shell, .pro-topbar, .pro-stage, .pro-inspector, .pro-panel {
        border: none !important;
        border-radius: 0 !important;
        background: transparent !important;
        box-shadow: none !important;
        padding: 6px 0 !important;
        margin: 0 0 6px 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      .page-section.visible > .panel,
      .page-section.visible > .workspace-grid > .left-column > .panel,
      .page-section.visible > .workspace-grid > .preview-column > .panel {
        border-bottom: 1px solid rgba(255,255,255,0.08) !important;
        padding-bottom: 16px !important;
        margin-bottom: 12px !important;
      }
      .caption-stage-container, .caption-stage-wrap {
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
      }
      .caption-guide-label {
        font-size: 9px !important;
        opacity: 0.38 !important;
      }
      .pro-chip-row, .pro-aspect-grid, .pro-filter-grid, .pro-tabs, .pro-btn-row {
        flex-wrap: wrap !important;
        gap: 6px !important;
      }
      #captionStylesGrid, .caption-styles-grid {
        grid-template-columns: 1fr !important;
        gap: 8px !important;
      }
      .caption-style-card {
        padding: 12px !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }
      .caption-style-preview, .caption-preview-box, .caption-card-preview {
        padding: 10px 8px !important;
        word-spacing: 0.18em !important;
        letter-spacing: 0.02em !important;
        line-height: 1.45 !important;
        display: flex !important;
        flex-wrap: wrap !important;
        justify-content: center !important;
        align-items: center !important;
        gap: 6px !important;
      }
      .caption-style-preview span, .caption-preview-box span {
        margin: 0 3px !important;
      }
      .caption-studio-header {
        flex-direction: column !important;
        align-items: flex-start !important;
        gap: 8px !important;
      }
      /* Hide desktop-only Search PC button & redundant caption badge */
      #scanModelsBtn, #clippyToggleBtn, .clippy-tab, .clippy-float-tab, #betaMatrixCanvas, #betaCaptionsBadge {
        display: none !important;
      }
      .mobile-captions-card-highlight {
        background: transparent !important;
        border: none !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      /* Hide empty uninitialized <video> so Android WebView never shows ugly grey play-icon poster */
      video[hidden], video:not([src]), video[src=""] {
        display: none !important;
      }
      /* True 9:16 Preview Frames in BOTH Create and Editor */
      .mobile-hidden-panel {
        display: none !important;
      }
      #previewFrame, .preview-frame, #editorPreviewFrame, .editor-preview-frame {
        width: 252px !important;
        max-width: 252px !important;
        height: 448px !important;
        min-height: 448px !important;
        max-height: 448px !important;
        aspect-ratio: 9 / 16 !important;
        margin: 10px auto !important;
        position: relative !important;
        overflow: hidden !important;
        border-radius: 18px !important;
        background: #0c0c10 !important;
        border: 1px solid rgba(255, 255, 255, 0.12) !important;
      }
      #beta.page-section.visible {
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
      }
      #proEditorShell, .pro-editor-shell, .pro-timeline-wrap, .pro-card {
        padding: 4px 0 !important;
        margin: 0 !important;
        border: none !important;
        background: transparent !important;
        width: 100% !important;
        gap: 10px !important;
      }
      /* Uniform Toggle Card Design across entire app */
      .toggle-row {
        display: flex !important;
        align-items: center !important;
        justify-content: flex-start !important;
        gap: 12px !important;
        padding: 11px 13px !important;
        background: #141419 !important;
        border: 1px solid rgba(255, 255, 255, 0.10) !important;
        border-radius: 12px !important;
        margin: 6px 0 !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }
      .pro-topbar, .pro-source-controls {
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 8px !important;
      }
      .pro-workspace {
        grid-template-columns: 1fr !important;
        gap: 12px !important;
      }
      .pro-video-box {
        min-height: 220px !important;
        max-height: 320px !important;
      }
      .pro-inspector {
        max-height: none !important;
      }
      .pro-transport, .pro-transport-group, .pro-export-controls, .pro-topbar-actions, .pro-actions {
        flex-wrap: wrap !important;
        justify-content: center !important;
        gap: 6px !important;
      }
      .trending-quick-chips, .trending-chips, .trending-pills, .trending-filter-row, .chip-row {
        flex-wrap: wrap !important;
        gap: 6px !important;
      }
      /* Compact 1-row horizontal scrollable Editing Intelligence pills */
      .mode-grid, .top-mode-grid {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: nowrap !important;
        overflow-x: auto !important;
        gap: 8px !important;
        padding: 2px 0 6px 0 !important;
        margin-bottom: 4px !important;
        -webkit-overflow-scrolling: touch !important;
        scrollbar-width: none !important;
      }
      .mode-grid::-webkit-scrollbar, .top-mode-grid::-webkit-scrollbar {
        display: none !important;
      }
      .mode-card {
        flex: 0 0 auto !important;
        width: auto !important;
        min-width: 0 !important;
        height: 38px !important;
        min-height: 0 !important;
        padding: 0 14px !important;
        border-radius: 999px !important;
        display: inline-flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 6px !important;
        white-space: nowrap !important;
      }
      /* True 9:16 Output Preview (YT Shorts aspect) + smooth touch dragging */
      .mobile-hidden-panel {
        display: none !important;
      }
      #previewFrame, .preview-frame {
        width: 252px !important;
        max-width: 252px !important;
        height: 448px !important;
        min-height: 448px !important;
        max-height: 448px !important;
        aspect-ratio: 9 / 16 !important;
        margin: 10px auto !important;
        position: relative !important;
        overflow: hidden !important;
        border-radius: 18px !important;
      }
      #previewText, #previewLogo, #previewWatermark, #betaSplitHandle, #betaTextDragOverlay,
      #previewTextResizeHandle, #betaTextResizeHandle {
        touch-action: none !important;
      }
      #previewText {
        background: transparent !important;
        text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85) !important;
      }
      /* Highlighted Subtitle Captions toggle card */
      .mobile-captions-card-highlight {
        border: 1px solid rgba(255, 255, 255, 0.24) !important;
        background: rgba(255, 255, 255, 0.06) !important;
        border-radius: 12px !important;
        padding: 10px 12px !important;
        transition: all 0.2s ease !important;
      }
      .mobile-captions-card-highlight.is-off {
        border-color: rgba(255, 255, 255, 0.12) !important;
        background: rgba(255, 255, 255, 0.03) !important;
      }
      /* Bottom Generate Shorts button spacing */
      #createBtn {
        margin-top: 14px !important;
        margin-bottom: 12px !important;
        width: 100% !important;
      }
      .mode-card small, .mode-card p, .mode-card .mode-desc {
        display: none !important;
      }
      .mode-card h3, .mode-card strong, .mode-card .mode-name {
        font-size: 13px !important;
        font-weight: 700 !important;
        margin: 0 !important;
      }
      /* Self-contained Mobile More Drawer CSS (works on index, live & narrate pages) */
      .mobile-drawer-backdrop {
        position: fixed !important;
        inset: 0 !important;
        background: rgba(0, 0, 0, 0.72) !important;
        backdrop-filter: blur(6px) !important;
        z-index: 99997 !important;
        opacity: 0;
        transition: opacity 0.22s ease;
      }
      .mobile-drawer-backdrop.active {
        opacity: 1;
      }
      .mobile-drawer-sheet {
        position: fixed !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        max-height: 80vh !important;
        overflow-y: auto !important;
        background: #0d0d11 !important;
        border-top: 1px solid rgba(255, 255, 255, 0.14) !important;
        border-radius: 22px 22px 0 0 !important;
        padding: 12px 14px 26px 14px !important;
        z-index: 99998 !important;
        transform: translateY(100%);
        transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        box-shadow: 0 -16px 48px rgba(0, 0, 0, 0.85) !important;
      }
      .mobile-drawer-sheet.active {
        transform: translateY(0);
      }
      .mobile-drawer-pill {
        width: 40px !important;
        height: 4px !important;
        border-radius: 99px !important;
        background: rgba(255, 255, 255, 0.22) !important;
        margin: 0 auto 12px auto !important;
      }
      .mobile-drawer-header {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        margin-bottom: 12px !important;
      }
      .mobile-drawer-header strong {
        display: block !important;
        font-size: 16px !important;
        color: #fff !important;
      }
      .mobile-drawer-header small {
        color: #a1a1aa !important;
        font-size: 12px !important;
      }
      .mobile-drawer-close {
        width: 32px !important;
        height: 32px !important;
        border-radius: 10px !important;
        background: rgba(255, 255, 255, 0.08) !important;
        border: 1px solid rgba(255, 255, 255, 0.14) !important;
        color: #fff !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
      }
      .mobile-drawer-grid {
        display: flex !important;
        flex-direction: column !important;
        gap: 8px !important;
      }
      .mobile-drawer-item {
        display: flex !important;
        align-items: center !important;
        gap: 12px !important;
        width: 100% !important;
        padding: 12px !important;
        border-radius: 14px !important;
        background: #15151a !important;
        border: 1px solid rgba(255, 255, 255, 0.08) !important;
        color: #fff !important;
        text-align: left !important;
      }
      .mobile-drawer-item .drawer-icon {
        font-size: 20px !important;
        flex-shrink: 0 !important;
      }
      .mobile-drawer-item .drawer-copy {
        flex: 1 !important;
        min-width: 0 !important;
      }
      .mobile-drawer-item .drawer-copy b {
        display: block !important;
        font-size: 14px !important;
        color: #fff !important;
      }
      .mobile-drawer-item .drawer-copy small {
        display: block !important;
        font-size: 12px !important;
        color: #a1a1aa !important;
      }
      .mobile-drawer-item .drawer-pill {
        font-size: 10px !important;
        font-weight: 800 !important;
        padding: 3px 8px !important;
        border-radius: 99px !important;
        background: rgba(255, 255, 255, 0.12) !important;
        color: #ffffff !important;
        border: 1px solid rgba(255, 255, 255, 0.2) !important;
      }
      .mobile-drawer-item .drawer-pill.red {
        background: rgba(239, 68, 68, 0.2) !important;
        color: #fca5a5 !important;
      }
    `;
    (document.head || document.documentElement).appendChild(st);
    document.addEventListener('DOMContentLoaded', () => {
      document.querySelectorAll('.caption-studio-badge, .caption-studio-panel span, .caption-control-group label span').forEach(el => {
        if (el.textContent && /mouse/i.test(el.textContent)) {
          el.textContent = el.textContent.replace(/MOUSE/g, 'TOUCH').replace(/Mouse/g, 'Touch').replace(/mouse/g, 'touch');
        }
      });

      // 1. Move #createBtn ("Generate Shorts") to the very bottom of #create on mobile
      const createSection = document.getElementById('create');
      const createBtn = document.getElementById('createBtn');
      const wsGrid = createSection ? createSection.querySelector('.workspace-grid') : null;
      const controlsCol = wsGrid ? wsGrid.querySelector('.left-column') : null;
      const previewCol = wsGrid ? wsGrid.querySelector('.preview-column') : null;
      if (createSection && createBtn && wsGrid) {
        wsGrid.insertAdjacentElement('afterend', createBtn);
      }

      // 2. Make Subtitle Captions toggle identical to other toggles, move Caption Language under it, and hide options when OFF
      const capToggle = document.getElementById('betaCaptionsToggle');
      const capContainer = document.getElementById('betaCaptionsSettingsContainer');
      const langSelect = document.getElementById('createLanguageSelect');
      const langPanel = langSelect ? langSelect.closest('.panel') : null;
      if (langPanel && capContainer) {
        langPanel.style.padding = '8px 0 4px 0';
        langPanel.style.margin = '0 0 8px 0';
        capContainer.prepend(langPanel);
      }
      if (capToggle && capContainer) {
        const capLabel = capToggle.closest('label.toggle-row');
        const capBold = capLabel ? capLabel.querySelector('b') : null;
        if (capBold) capBold.textContent = 'Enable Subtitle Captions';
        const capOuterBox = capToggle.closest('div[style*="border"]');
        if (capOuterBox && capOuterBox.contains(capContainer)) {
          capOuterBox.style.cssText = 'margin-top:8px;padding:0;border:none !important;background:transparent !important;box-shadow:none !important;';
        }
        const capHeaderRow = capToggle.closest('div');
        if (capHeaderRow) {
          capHeaderRow.classList.add('mobile-captions-card-highlight');
          capHeaderRow.style.marginBottom = '0';
        }
        const syncCaptionsVisibility = () => {
          capContainer.style.display = capToggle.checked ? 'block' : 'none';
        };
        capToggle.addEventListener('change', syncCaptionsVisibility);
        syncCaptionsVisibility();
      }

      // 2b. Hide ONLY the redundant Split Screen Height Ratio slider row (never touch parent .beta-card!)
      const splitRatioBadge = document.getElementById('betaSplitRatioText');
      if (splitRatioBadge && splitRatioBadge.parentElement && splitRatioBadge.parentElement.parentElement) {
        const row = splitRatioBadge.parentElement.parentElement;
        if (row.querySelector('input[type="range"]') && !row.querySelector('#betaCaptionsToggle')) {
          row.classList.add('mobile-hidden-panel');
        }
      }

      // 3. Progressive disclosure for Text Overlay (hide BOTH .text-grid AND .text-style-row when #textEnabled is OFF)
      const textToggle = document.getElementById('textEnabled');
      const textPanel = textToggle ? textToggle.closest('.panel') : null;
      const textBgToggle = document.getElementById('textBgEnabled');
      if (textBgToggle) {
        textBgToggle.checked = false;
      }
      if (textToggle && textPanel) {
        const textOptions = Array.from(textPanel.children).filter(ch =>
          !ch.classList.contains('section-head') && !ch.contains(textToggle)
        );
        const syncTextVis = () => {
          textOptions.forEach(el => el.classList.toggle('mobile-hidden-panel', !textToggle.checked));
        };
        textToggle.addEventListener('change', syncTextVis);
        syncTextVis();
      }

      // 4. Unify Watermark & Branding (03) + Transparent Text Watermark (03B) into ONE single Watermark toggle
      const logoToggle = document.getElementById('logoEnabled');
      const wmPanel = document.getElementById('watermarkPanel');
      const wmToggle = document.getElementById('watermarkTextEnabled');
      const wmDrawer = document.getElementById('watermarkControlsDrawer');
      const brandPanel = logoToggle ? logoToggle.closest('.panel') : null;
      if (logoToggle && brandPanel) {
        const brandHeadTitle = brandPanel.querySelector('.section-head h2');
        if (brandHeadTitle) brandHeadTitle.textContent = 'Watermark';
        const logoToggleBold = logoToggle.closest('label.toggle-row')?.querySelector('b');
        if (logoToggleBold) logoToggleBold.textContent = 'Enable Watermark';

        const brandBox = logoToggle.closest('.brand-controls');
        const logoCard = brandPanel.querySelector('.logo-card');
        const toggleLabel = logoToggle.closest('label');

        // Move Transparent Text Watermark sub-toggle & drawer inside the unified Watermark panel
        let wmSubRow = null;
        if (wmToggle && wmDrawer && brandBox) {
          wmSubRow = wmToggle.closest('label.toggle-row');
          if (wmSubRow) {
            wmSubRow.style.marginTop = '10px';
            brandBox.appendChild(wmSubRow);
          }
          brandBox.appendChild(wmDrawer);
        }
        if (wmPanel) wmPanel.classList.add('mobile-hidden-panel');

        const logoControls = brandBox ? Array.from(brandBox.children).filter(ch => ch !== toggleLabel && !ch.contains(logoToggle)) : [];
        const syncLogoVis = () => {
          const on = logoToggle.checked;
          logoControls.forEach(el => el.classList.toggle('mobile-hidden-panel', !on));
          if (logoCard) logoCard.classList.toggle('mobile-hidden-panel', !on);
          if (!on && wmDrawer) wmDrawer.style.display = 'none';
          else if (on && wmDrawer && wmToggle) wmDrawer.style.display = wmToggle.checked ? 'block' : 'none';
        };
        logoToggle.addEventListener('change', syncLogoVis);
        if (wmToggle && wmDrawer) {
          wmToggle.addEventListener('change', () => {
            wmDrawer.style.display = (logoToggle.checked && wmToggle.checked) ? 'block' : 'none';
          });
        }
        syncLogoVis();
      }

      // 4b. Reorder Create section: Output preview on top of all toggles -> Captions -> Text Overlay -> Watermark -> Generate Shorts
      const betaCard = document.querySelector('.create-beta-addon-card');
      if (controlsCol && previewCol && betaCard && textPanel && brandPanel) {
        // Move Target Shorts Count & Composition Layout into its own clean block BEFORE Output preview
        const pipelineHeader = betaCard.children[0];
        const pipelineGrid = betaCard.children[1];
        if (pipelineHeader && pipelineGrid) {
          const pipelineBox = document.createElement('section');
          pipelineBox.className = 'panel';
          pipelineBox.appendChild(pipelineHeader);
          pipelineBox.appendChild(pipelineGrid);
          controlsCol.appendChild(pipelineBox);
        }
        // Clean betaCard header/styles so it acts as the Captions toggle panel
        betaCard.style.padding = '8px 0';
        const textKicker = textPanel.querySelector('.kicker');
        if (textKicker) textKicker.textContent = '04';
        const brandKicker = brandPanel.querySelector('.kicker');
        if (brandKicker) brandKicker.textContent = '05';
        controlsCol.appendChild(previewCol);
        controlsCol.appendChild(betaCard);
        controlsCol.appendChild(textPanel);
        controlsCol.appendChild(brandPanel);
      }

      // 5. Sleek 9:16 Editor Empty State when #reviewVideo has no src
      const edFrame = document.getElementById('editorPreviewFrame');
      const revVid = document.getElementById('reviewVideo');
      if (edFrame && revVid && !document.getElementById('mobileEditorEmptyState')) {
        const emptyDiv = document.createElement('div');
        emptyDiv.id = 'mobileEditorEmptyState';
        emptyDiv.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center;color:#a1a1aa;pointer-events:none;z-index:1;';
        emptyDiv.innerHTML = '<div style="width:46px;height:46px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;font-size:20px;margin-bottom:10px;">🎬</div><strong style="color:#fff;font-size:13px;margin-bottom:4px;">9:16 Short Preview</strong><small style="font-size:11px;line-height:1.4;color:#71717a;">Select a Short from Projects or Create to preview &amp; brand</small>';
        edFrame.appendChild(emptyDiv);
        const syncEdEmpty = () => {
          const hasSrc = Boolean(revVid.getAttribute('src') && !revVid.hidden);
          emptyDiv.style.display = hasSrc ? 'none' : 'flex';
        };
        new MutationObserver(syncEdEmpty).observe(revVid, { attributes: true, attributeFilter: ['src', 'hidden'] });
        syncEdEmpty();
      }

      // 6. Connect PC (Ollama AI) Page Modal
      window.openConnectPcModal = function () {
        let ov = document.getElementById('mobileConnectPcModal');
        if (ov) ov.remove();
        const curHost = (window.AndroidBridge && window.AndroidBridge.getDesktopHost) ? window.AndroidBridge.getDesktopHost() : 'http://127.0.0.1:5000';
        ov = document.createElement('div');
        ov.id = 'mobileConnectPcModal';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100002;background:rgba(0,0,0,0.9);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;';
        ov.innerHTML = `
          <div style="width:100%;max-width:410px;background:#09090b;border:1px solid rgba(255,255,255,0.14);border-radius:18px;padding:18px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.85);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
              <div>
                <strong style="font-size:16px;display:block;">Connect PC (Ollama AI)</strong>
                <small style="color:#a1a1aa;font-size:12px;">Run local Qwen / Ollama models from your laptop</small>
              </div>
              <button type="button" id="pcConnClose" style="width:32px;height:32px;border-radius:10px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;padding:0;display:flex;align-items:center;justify-content:center;">✕</button>
            </div>
            <div id="pcConnStatusPill" style="display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);font-size:12px;font-weight:700;margin-bottom:14px;">
              <span id="pcConnDot" style="width:8px;height:8px;border-radius:50%;background:#71717a;"></span>
              <span id="pcConnStatusText">Not Connected · Standalone Mobile</span>
            </div>
            <div style="background:#111114;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:14px;margin-bottom:14px;text-align:center;">
              <svg viewBox="0 0 280 70" width="100%" height="64" style="max-width:260px;">
                <rect x="10" y="10" width="44" height="50" rx="8" fill="#18181b" stroke="#ffffff" stroke-width="1.6"/>
                <text x="32" y="40" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">PHONE</text>
                <line x1="64" y1="35" x2="210" y2="35" stroke="rgba(255,255,255,0.45)" stroke-width="1.6" stroke-dasharray="5 4"/>
                <circle cx="137" cy="35" r="14" fill="#18181b" stroke="#ffffff" stroke-width="1.6"/>
                <text x="137" y="39" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="900">AI</text>
                <rect x="216" y="12" width="54" height="42" rx="6" fill="#18181b" stroke="#a1a1aa" stroke-width="1.6"/>
                <line x1="208" y1="58" x2="276" y2="58" stroke="#a1a1aa" stroke-width="3" stroke-linecap="round"/>
                <text x="243" y="37" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">PC</text>
              </svg>
              <div style="font-size:12px;color:#a1a1aa;line-height:1.45;margin-top:6px;text-align:left;">
                <b>1.</b> Start <b>Clipify AI</b> &amp; <b>Ollama</b> on your Windows PC.<br>
                <b>2.</b> Connect phone &amp; PC to the same Wi-Fi (or USB <code style="color:#ffffff;">adb reverse tcp:5000 tcp:5000</code>).<br>
                <b>3.</b> Enter your PC IP (e.g. <code style="color:#ffffff;">http://192.168.1.10:5000</code>) below.
              </div>
            </div>
            <label style="display:block;font-size:12px;color:#a1a1aa;margin-bottom:6px;">PC Server Address</label>
            <input type="url" id="pcConnInput" value="${curHost}" placeholder="http://192.168.1.10:5000" style="width:100%;height:42px;padding:0 12px;border-radius:10px;background:#16161c;border:1px solid rgba(255,255,255,0.16);color:#fff;font-size:14px;margin-bottom:12px;box-sizing:border-box;">
            <div style="display:flex;gap:8px;">
              <button type="button" id="pcConnTestBtn" style="flex:1;height:42px;border-radius:12px;background:#ffffff;color:#09090b;font-weight:800;border:none;font-size:13px;">Test &amp; Connect</button>
              <button type="button" id="pcConnClose2" style="height:42px;padding:0 16px;border-radius:12px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.14);font-weight:600;font-size:13px;">Close</button>
            </div>
          </div>
        `;
        document.body.appendChild(ov);
        ov.querySelector('#pcConnClose').onclick = () => ov.remove();
        ov.querySelector('#pcConnClose2').onclick = () => ov.remove();
        ov.querySelector('#pcConnTestBtn').onclick = () => {
          const btn = ov.querySelector('#pcConnTestBtn');
          const inp = ov.querySelector('#pcConnInput').value.trim();
          const dot = ov.querySelector('#pcConnDot');
          const txt = ov.querySelector('#pcConnStatusText');
          btn.disabled = true;
          btn.textContent = 'Connecting...';
          setTimeout(() => {
            try {
              const raw = window.AndroidBridge && window.AndroidBridge.testDesktopConnection
                ? window.AndroidBridge.testDesktopConnection(inp)
                : '{"ok":false}';
              const res = JSON.parse(raw);
              if (res.ok) {
                dot.style.background = '#10b981';
                const mCount = Array.isArray(res.models) ? res.models.length : 0;
                txt.textContent = `Connected to ${res.host} (${mCount} Ollama models)`;
                if (typeof window.refreshModels === 'function') window.refreshModels();
              } else {
                dot.style.background = '#ef4444';
                txt.textContent = `Could not reach ${res.host || inp}`;
              }
            } catch (_) {
              dot.style.background = '#ef4444';
              txt.textContent = 'Connection failed';
            }
            btn.disabled = false;
            btn.textContent = 'Test & Connect';
          }, 50);
        };
      };
    });
  })();

  // Sync visual CLIPIFY caption font cards, animated live caption preview, language & face-track controls,
  // auto-hide side tabs during scroll, and shared 9:16 Project Card Preview & Metadata Modal.
  (function wireVisualCaptionFontPickers() {
    window._mobileFaceTrack = true;

    function updateLiveCapPreview(fontName) {
      const line = document.getElementById('instantLiveCapLine');
      const meta = document.getElementById('instantLiveCapMeta');
      if (line && fontName) {
        line.style.setProperty('font-family', `'${fontName}', sans-serif`, 'important');
        line.querySelectorAll('.instant-live-word').forEach((w) => {
          w.style.setProperty('font-family', `'${fontName}', sans-serif`, 'important');
        });
      }
      if (meta && fontName) {
        meta.textContent = `Active Font: ${fontName} · Live Spoken-Word Highlight`;
      }
    }

    function syncFontSelection(fontName) {
      if (!fontName) return;
      window._mobileInstantFont = fontName;
      try { localStorage.setItem('clipify_mobile_caption_font', fontName); } catch (_) { }
      const sel = document.getElementById('fontSelect');
      if (sel && Array.from(sel.options).some((o) => (o.value || o.text) === fontName)) {
        sel.value = fontName;
      }
      document.querySelectorAll('.clipify-font-card').forEach((card) => {
        card.classList.toggle('active', card.dataset.font === fontName);
      });
      updateLiveCapPreview(fontName);
    }

    function syncFaceTrackUi(enabled) {
      window._mobileFaceTrack = Boolean(enabled);
      const cb = document.getElementById('createFaceTrackToggle');
      if (cb) cb.checked = window._mobileFaceTrack;
      const grp = document.getElementById('instantFaceTrackGroup');
      if (grp) {
        grp.querySelectorAll('.instant-choice-btn').forEach((btn) => {
          const want = btn.dataset.val === 'face';
          btn.classList.toggle('active', want === window._mobileFaceTrack);
        });
      }
    }

    window.openClipifyProjectPreviewModal = function (item) {
      if (!item) return;
      const old = document.getElementById('clipifyProjectPreviewModal');
      if (old) old.remove();

      const modal = document.createElement('div');
      modal.id = 'clipifyProjectPreviewModal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:100010;background:rgba(0,0,0,0.92);display:flex;align-items:center;justify-content:center;padding:58px 14px 68px 14px;overflow-y:auto;';
      const safeTitle = String(item.title || 'Clipify Short');
      const safeDesc = String(item.description || 'Generated on-device by Clipify AI.');
      const vidUrl = String(item.url || '');
      const durBadge = item.duration ? `${Math.round(Number(item.duration))}s` : 'Short';
      modal.innerHTML = `
        <div style="width:100%;max-width:390px;max-height:100%;overflow-y:auto;background:#070709;border:1px solid rgba(255,255,255,0.14);border-radius:16px;padding:16px;color:#ffffff;box-shadow:0 24px 64px rgba(0,0,0,0.95);display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
                <span style="font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#a1a1aa;">CLIP PREVIEW</span>
                <span style="font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;">${durBadge} · 9:16 MP4</span>
              </div>
              <strong style="display:block;font-size:14px;line-height:1.3;color:#ffffff;word-break:break-word;">${safeTitle.replace(/</g, '&lt;')}</strong>
            </div>
            <button type="button" id="cppmCloseBtn" aria-label="Close" style="width:32px;height:32px;border-radius:9px;background:#121215;border:1px solid rgba(255,255,255,0.14);color:#ffffff;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:14px;">✕</button>
          </div>
          <div style="height:36vh;min-height:210px;aspect-ratio:9/16;margin:0 auto;border-radius:12px;overflow:hidden;background:#000000;border:1px solid rgba(255,255,255,0.12);box-shadow:0 8px 24px rgba(0,0,0,0.7);">
            <video id="cppmVideo" src="${vidUrl}" controls autoplay playsinline loop preload="auto" style="width:100%;height:100%;object-fit:contain;background:#000000;display:block;transform:translateZ(0);"></video>
          </div>
          <div style="background:#0c0c0f;border:1px solid rgba(255,255,255,0.09);border-radius:10px;padding:10px 12px;font-size:12px;color:#d4d4d8;line-height:1.5;max-height:96px;overflow-y:auto;word-break:break-word;" id="cppmDescBox">${safeDesc.replace(/</g, '&lt;')}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" id="cppmCopyTitle" style="height:40px;border-radius:10px;background:#121215;border:1px solid rgba(255,255,255,0.16);color:#ffffff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span>Copy AI Title</span>
            </button>
            <button type="button" id="cppmCopyDesc" style="height:40px;border-radius:10px;background:#121215;border:1px solid rgba(255,255,255,0.16);color:#ffffff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              <span>Copy Description</span>
            </button>
            <button type="button" id="cppmShareBtn" style="height:40px;border-radius:10px;background:#121215;border:1px solid rgba(255,255,255,0.22);color:#ffffff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
              <span>Share Short</span>
            </button>
            <button type="button" id="cppmEditorBtn" style="height:40px;border-radius:10px;background:#ffffff;border:1px solid #ffffff;color:#000000;font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
              <span>Open in Editor</span>
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const closeModal = () => {
        try { modal.querySelector('#cppmVideo')?.pause(); } catch (_) { }
        modal.remove();
      };
      modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
      modal.querySelector('#cppmCloseBtn').onclick = closeModal;

      const copyAndNotify = (txt, label) => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).catch(() => { });
        }
        if (window.AndroidBridge && window.AndroidBridge.showToast) {
          window.AndroidBridge.showToast(`✓ ${label} copied!`);
        }
      };
      modal.querySelector('#cppmCopyTitle').onclick = () => copyAndNotify(safeTitle, 'AI Title');
      modal.querySelector('#cppmCopyDesc').onclick = () => copyAndNotify(safeDesc, 'Description');
      modal.querySelector('#cppmShareBtn').onclick = () => {
        closeModal();
        if (window.openPublishModal && item.projectId) {
          window.openPublishModal(item.projectId, item.output || 'short_01.mp4');
        }
      };
      modal.querySelector('#cppmEditorBtn').onclick = () => {
        closeModal();
        if (typeof window.selectReview === 'function' && item.projectId && item.output) {
          window.selectReview(item.projectId, item.output);
        } else if (typeof window.navigateTo === 'function') {
          window.navigateTo('editor');
        }
      };
    };

    document.addEventListener('DOMContentLoaded', () => {
      let savedFont = 'Montserrat Extra Bold';
      try { savedFont = localStorage.getItem('clipify_mobile_caption_font') || savedFont; } catch (_) { }
      syncFontSelection(savedFont);

      // Cycle spoken-word highlight animation on #instantLiveCapLine every 550ms (paused when hidden or off-section!)
      let wordIdx = 0;
      setInterval(() => {
        if (document.hidden) return;
        const instSec = document.getElementById('instant');
        if (!instSec || !instSec.classList.contains('visible')) return;
        const words = document.querySelectorAll('#instantLiveCapLine .instant-live-word');
        if (!words.length) return;
        wordIdx = (wordIdx + 1) % words.length;
        words.forEach((w, i) => w.classList.toggle('is-active', i === wordIdx));
      }, 650);

      document.querySelectorAll('.clipify-font-card').forEach((card) => {
        card.addEventListener('click', () => {
          const f = card.dataset.font;
          if (f) syncFontSelection(f);
        });
      });

      const sel = document.getElementById('fontSelect');
      if (sel) {
        sel.addEventListener('change', () => {
          if (sel.value && sel.value !== 'none') syncFontSelection(sel.value);
        });
      }

      // Sync Caption Language between Instant & Create Studio
      const instLang = document.getElementById('instantCaptionLang');
      const createLang = document.getElementById('createLanguageSelect');
      if (instLang && createLang) {
        instLang.addEventListener('change', () => { createLang.value = instLang.value; });
        createLang.addEventListener('change', () => {
          if (Array.from(instLang.options).some((o) => o.value === createLang.value)) {
            instLang.value = createLang.value;
          }
        });
      }

      // Sync Face-Lock Follow vs Static Center Crop toggle
      const createFaceCb = document.getElementById('createFaceTrackToggle');
      createFaceCb?.addEventListener('change', () => syncFaceTrackUi(createFaceCb.checked));
      document.querySelectorAll('#instantFaceTrackGroup .instant-choice-btn').forEach((btn) => {
        btn.addEventListener('click', () => syncFaceTrackUi(btn.dataset.val === 'face'));
      });
      syncFaceTrackUi(true);

      // Auto-tuck right-edge SUPPORT / APP GUIDE vertical buttons ONLY on genuine user page scroll
      // (Never react to inner log boxes, progress cards, or auto-scroll ticks during clip generation!)
      let tuckTimer = null;
      let isTucked = false;
      let lastScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const isGenerationRunning = () => !!(
        window._activeMobileRenderJob
        || window._activeInstantJob
        || window._activeSludgeJob
        || document.body.classList.contains('is-generating')
      );
      const tuckOnWindowScroll = () => {
        if (isGenerationRunning()) {
          if (isTucked) {
            isTucked = false;
            document.body.classList.remove('side-tabs-tucked');
          }
          if (tuckTimer) { clearTimeout(tuckTimer); tuckTimer = null; }
          return;
        }
        const curY = window.scrollY || document.documentElement.scrollTop || 0;
        const delta = Math.abs(curY - lastScrollY);
        if (delta < 24) return;
        lastScrollY = curY;
        if (!isTucked) {
          isTucked = true;
          document.body.classList.add('side-tabs-tucked');
        }
        if (tuckTimer) clearTimeout(tuckTimer);
        tuckTimer = setTimeout(() => {
          isTucked = false;
          document.body.classList.remove('side-tabs-tucked');
        }, 1600);
      };
      window.addEventListener('scroll', tuckOnWindowScroll, { passive: true });
    });
  })();

  // Floating Monochrome Active-Job Side Switcher Dock (cross-section Live/Render/Narrate/Editor)
  (function initActiveJobSideDock() {
    if (window.__clipifyJobDockInit) return;
    window.__clipifyJobDockInit = true;

    const getCurrentPageKey = () => {
      const p = String(window.location.pathname || '').toLowerCase();
      if (p.includes('live.html')) return 'live';
      if (p.includes('narrate.html')) return 'narrate';
      return 'index';
    };

    const ensureDockStyle = () => {
      if (document.getElementById('clipify-job-dock-style')) return;
      const st = document.createElement('style');
      st.id = 'clipify-job-dock-style';
      st.textContent = `
        #clipifyActiveJobDock {
          position: fixed;
          right: 10px;
          bottom: 92px;
          z-index: 99985;
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-width: 240px;
          pointer-events: none;
        }
        .caj-card {
          pointer-events: auto;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 9px 12px;
          background: rgba(12, 12, 16, 0.94);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(255, 255, 255, 0.24);
          border-radius: 14px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.72);
          color: #fafafa;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease;
        }
        .caj-card:active {
          transform: scale(0.96);
          border-color: #ffffff;
        }
        .caj-dot {
          width: 8px;
          height: 8px;
          border-radius: 99px;
          background: #ffffff;
          flex-shrink: 0;
          box-shadow: 0 0 8px rgba(255, 255, 255, 0.75);
          animation: cajPulse 1.4s ease-in-out infinite;
        }
        .caj-copy {
          min-width: 0;
          flex: 1;
        }
        .caj-copy b {
          display: block;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.04em;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .caj-copy small {
          display: block;
          font-size: 10px;
          color: #a1a1aa;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .caj-go {
          font-size: 10px;
          font-weight: 800;
          color: #09090b;
          background: #ffffff;
          border-radius: 99px;
          padding: 4px 8px;
          flex-shrink: 0;
        }
        @keyframes cajPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.35; transform: scale(0.75); }
        }
      `;
      document.head.appendChild(st);
    };

    const renderDock = (jobs) => {
      ensureDockStyle();
      let dock = document.getElementById('clipifyActiveJobDock');
      if (!dock) {
        dock = document.createElement('div');
        dock.id = 'clipifyActiveJobDock';
        document.body.appendChild(dock);
      }
      const curPage = getCurrentPageKey();
      const visible = (jobs || []).filter((j) => {
        if (!j || !j.page) return false;
        if (j.page === curPage && !j.tab) return false;
        if (curPage === 'index' && j.page === 'index') {
          const activeSec = document.querySelector('.page-section.visible')?.id || '';
          if (j.tab && activeSec.includes(j.tab)) return false;
        }
        return true;
      });
      if (!visible.length) {
        if (dock.innerHTML !== '') dock.innerHTML = '';
        return;
      }
      dock.innerHTML = visible.slice(0, 2).map((j) => `
        <div class="caj-card" data-url="${String(j.url || 'index.html')}" data-tab="${String(j.tab || '')}">
          <span class="caj-dot"></span>
          <div class="caj-copy">
            <b>${String(j.badge || 'ACTIVE')} · ${String(j.title || 'Running')}</b>
            <small>${String(j.sub || 'Tap to return')}</small>
          </div>
          <span class="caj-go">Open →</span>
        </div>
      `).join('');
      dock.querySelectorAll('.caj-card').forEach((card) => {
        card.onclick = () => {
          const targetUrl = card.getAttribute('data-url') || 'index.html';
          const targetTab = card.getAttribute('data-tab') || '';
          if (targetTab && getCurrentPageKey() === 'index' && typeof window.navigateTo === 'function') {
            window.navigateTo(targetTab);
            return;
          }
          window.location.href = targetUrl + (targetTab ? ('#' + targetTab) : '');
        };
      });
    };

    const pollActiveJobs = async () => {
      if (document.hidden || !window.AndroidBridge?.callApiAsync) return;
      try {
        const raw = await callDesktopBridgeAsync('GET', '/api/mobile/active-jobs', null, '{}');
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed.status !== 200) return;
        const data = JSON.parse(parsed.body || '{}');
        renderDock(data.jobs || []);
      } catch (_) { }
    };

    setTimeout(pollActiveJobs, 3000);
    setInterval(() => {
      if (document.hidden) return;
      const hasDock = (document.getElementById('clipifyActiveJobDock')?.children.length || 0) > 0;
      if (hasDock || document.getElementById('projects')?.classList.contains('visible')) {
        pollActiveJobs();
      }
    }, 10000);
  })();

  // =========================================================================
  // v7.0.0 Engine 7 — Smooth Low-End Perf, Real Models/Delete/VIP,
  // Mobile App Icon + Theme Editor & Smart First-Run Boot Splash
  // =========================================================================
  (function initEngine7BootAndSwitchers() {
    const ENGINE_META = {
      standalone: { label: 'Standalone Mobile AI', badge: 'Standalone', sub: '100% offline · MediaCodec + AI (Default)' },
      termux: { label: 'Termux + Ollama Local', badge: 'Termux', sub: 'Local LLM server on 127.0.0.1:11434' },
      desktop: { label: 'Desktop Sync (Wi-Fi)', badge: 'PC Sync', sub: 'Offload renders to Windows/Mac Clipify AI' }
    };
    const MOBILE_MODELS = [
      { id: 'qwen3:4b', name: 'Qwen3: 4B', badge: 'DEFAULT', desc: 'On-device flagship model (2.5 GB). Downloads cleanly in background with live notification.' },
      { id: 'llama3.2-mobile', name: 'Llama 3.2 Mobile', badge: 'MOBILE', desc: 'Lightweight moment detection, hooks, titles & descriptions.' },
      { id: 'whisper-audio-energy', name: 'Whisper Audio Energy', badge: 'AUDIO', desc: 'Speech cadence + hype peaks, laughter & high-energy detection.' },
      { id: 'instant-heuristic', name: 'Instant Heuristic Mode', badge: 'FAST', desc: 'Zero-model ultra-fast clipping for low-end phones & instant results.' }
    ];
    const VIP_CLOUD_MODELS_LIST = [
      { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen 2.5 72B Instruct', tag: 'BEST' },
      { id: 'meta-llama/Llama-3.3-70B-Instruct', label: 'Llama 3.3 70B Instruct', tag: 'PRO' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek R1', tag: 'REASON' },
      { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek V3', tag: 'FAST' },
      { id: 'Qwen/QwQ-32B', label: 'QwQ 32B Reasoning', tag: 'REASON' },
      { id: 'google/gemma-2-27b-it', label: 'Gemma 2 27B IT', tag: 'BALANCED' },
      { id: 'mistralai/Mistral-Small-24B-Instruct-2501', label: 'Mistral Small 24B', tag: 'FAST' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', label: 'Qwen 2.5 32B Instruct', tag: 'PRO' },
      { id: 'microsoft/Phi-4', label: 'Microsoft Phi-4', tag: 'LITE' },
      { id: 'NousResearch/Hermes-3-Llama-3.1-8B', label: 'Hermes 3 Llama 8B', tag: 'FAST' }
    ];
    const MOBILE_THEME_PRESETS = [
      { id: 'default', name: 'Default (Obsidian)', bg: '#000000', surface: '#0c0c10', card: '#0d0d10', border: '#27272a', accent: '#ffffff', text: '#fafafa', muted: '#a1a1aa', bar: '#09090b', isDefault: true },
      { id: 'aurora', name: 'Midnight Aurora', bg: '#050814', surface: '#0d1428', card: '#0b1122', border: '#1e2c4f', accent: '#2dd4bf', text: '#f0fdfa', muted: '#99b3c4', bar: '#060a18' },
      { id: 'violet', name: 'Cyber Violet', bg: '#090512', surface: '#150d26', card: '#110a1f', border: '#2e1d52', accent: '#a78bfa', text: '#f5f3ff', muted: '#b3a3d4', bar: '#0a0614' },
      { id: 'emerald', name: 'Emerald Matrix', bg: '#040a07', surface: '#0a1811', card: '#08130d', border: '#173828', accent: '#34d399', text: '#ecfdf5', muted: '#90b8a4', bar: '#050c08' },
      { id: 'crimson', name: 'Crimson Velvet', bg: '#0b0507', surface: '#1a0b10', card: '#14080c', border: '#3e1723', accent: '#fb7185', text: '#fff1f2', muted: '#c79aa3', bar: '#0d0608' },
      { id: 'ocean', name: 'Oceanic Blue', bg: '#040914', surface: '#0b1629', card: '#081221', border: '#1a3357', accent: '#38bdf8', text: '#f0f9ff', muted: '#8fb4cc', bar: '#050b18' },
      { id: 'amber', name: 'Amber Sunset', bg: '#0c0704', surface: '#1b1109', card: '#150c06', border: '#422814', accent: '#fbbf24', text: '#fffbeb', muted: '#c4ab89', bar: '#0e0905' },
      { id: 'sakura', name: 'Sakura Dusk', bg: '#0d060c', surface: '#1d0f1b', card: '#160b14', border: '#44223e', accent: '#f472b6', text: '#fdf2f8', muted: '#c49cb9', bar: '#0f070e' },
    ];
    const ICON_PRESETS = [
      { key: 'default', name: 'Classic', bg: '#09090b', fg: '#ffffff', ring: '#3f3f46' },
      { key: 'gold', name: 'Gold', bg: '#1c1504', fg: '#facc15', ring: '#ca8a04' },
      { key: 'noir', name: 'Noir', bg: '#000000', fg: '#d4d4d8', ring: '#52525b' },
      { key: 'crimson', name: 'Crimson', bg: '#1c060b', fg: '#fb7185', ring: '#e11d48' }
    ];

    // Low-end device auto-detection + manual toggle
    function applyLowEndMode(enabled) {
      document.documentElement.classList.toggle('low-end-mode', !!enabled);
      try { localStorage.setItem('clipify_low_end_mode', enabled ? '1' : '0'); } catch (_) { }
      const btn = document.getElementById('mmLowEndToggle');
      if (btn) btn.checked = !!enabled;
    }
    (function initLowEndAuto() {
      let pref = null;
      try { pref = localStorage.getItem('clipify_low_end_mode'); } catch (_) { }
      if (pref === '1' || pref === '0') {
        document.documentElement.classList.toggle('low-end-mode', pref === '1');
      } else {
        const mem = Number(navigator.deviceMemory || 0);
        const cores = Number(navigator.hardwareConcurrency || 0);
        if ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4)) {
          document.documentElement.classList.add('low-end-mode');
        }
      }
    })();

    function getEngineMode() {
      try {
        if (window.AndroidBridge && window.AndroidBridge.getRuntimeMode) {
          return window.AndroidBridge.getRuntimeMode() || 'standalone';
        }
        return localStorage.getItem('clipify_runtime_mode') || 'standalone';
      } catch (_) { return 'standalone'; }
    }

    function setEngineMode(mode) {
      const m = ENGINE_META[mode] ? mode : 'standalone';
      try { localStorage.setItem('clipify_runtime_mode', m); } catch (_) { }
      try {
        if (window.AndroidBridge && window.AndroidBridge.setRuntimeMode) {
          window.AndroidBridge.setRuntimeMode(m);
        }
      } catch (_) { }
      const subEl = document.getElementById('drawerEngineSub');
      const badgeEl = document.getElementById('drawerEngineBadge');
      if (subEl) subEl.textContent = `${ENGINE_META[m].label}${m === 'standalone' ? ' (Default)' : ''}`;
      if (badgeEl) badgeEl.textContent = ENGINE_META[m].badge;
      return m;
    }

    function getMobileModel() {
      try {
        if (window.AndroidBridge && window.AndroidBridge.getSelectedMobileModel) {
          return window.AndroidBridge.getSelectedMobileModel() || 'qwen3:4b';
        }
        return localStorage.getItem('clipify_mobile_ai_model') || 'qwen3:4b';
      } catch (_) { return 'qwen3:4b'; }
    }

    function getStartupState() {
      try {
        if (window.AndroidBridge && window.AndroidBridge.getStartupModelState) {
          return JSON.parse(window.AndroidBridge.getStartupModelState() || '{}') || {};
        }
      } catch (_) { }
      return {
        first_boot_done: localStorage.getItem('clipify_e7_first_boot_done') === '1',
        qwen_deferred: localStorage.getItem('clipify_e7_qwen_deferred') === '1',
        qwen_installed: localStorage.getItem('clipify_qwen3_ready') === '1',
        gguf_bytes: 0,
        part_bytes: 0,
        expected_bytes: 2497280256,
        downloading: false,
        dl_progress: 0,
        dl_status: ''
      };
    }

    function getLocalModelsSnapshotSafe() {
      try {
        if (window.AndroidBridge && window.AndroidBridge.getLocalModelsJson) {
          return JSON.parse(window.AndroidBridge.getLocalModelsJson() || '{}') || {};
        }
      } catch (_) { }
      return { ollama_up: false, ollama_models: [], gguf_installed: false, gguf_bytes: 0, part_bytes: 0, expected_bytes: 2497280256, downloading: false, dl_progress: 0, dl_status: '' };
    }

    function getVipStateMobile() {
      try {
        const rawSess = localStorage.getItem('clipify_supabase_session_v1');
        const sess = rawSess ? JSON.parse(rawSess) : null;
        const uname = sess && sess.username ? String(sess.username).trim().toLowerCase() : '';
        const email = sess && sess.email ? String(sess.email).trim().toLowerCase() : '';
        const uid = sess && (sess.user_id || sess.id) ? String(sess.user_id || sess.id).trim().toLowerCase() : '';
        const accts = JSON.parse(localStorage.getItem('clipify_mobile_vip_accounts_v1') || '{}') || {};
        const acct = uname && accts[uname] ? accts[uname] : {};
        const isRoleVipOrAdmin = (key) => {
          if (!key) return false;
          const r = String(localStorage.getItem('clipify_user_role_' + key) || '').toLowerCase();
          return r === 'vip' || r === 'admin';
        };
        const isAdmin = uid === '686526504875982888' || uid === 'discord_686526504875982888' || email === 'gauthamnairindia@gmail.com' || uname === 'gauthamnairindia@gmail.com';
        const globalVip = !!(typeof window.ClipifyIsVipActive === 'function' && window.ClipifyIsVipActive());
        const effectiveVip = !!(acct.vip_active || isAdmin || globalVip || isRoleVipOrAdmin(uname) || isRoleVipOrAdmin(email) || isRoleVipOrAdmin(uid));
        try {
          if (window.AndroidBridge && typeof window.AndroidBridge.setVipAccessFlag === 'function') {
            window.AndroidBridge.setVipAccessFlag(effectiveVip);
          }
        } catch (_) {}
        return { uname, email, user_id: uid, is_admin: isAdmin, vip_active: effectiveVip, cloud_model: acct.cloud_model || VIP_CLOUD_MODELS_LIST[0].id, cloud_models_enabled: !!(effectiveVip && acct.cloud_models_enabled) };
      } catch (_) {
        try {
          if (window.AndroidBridge && typeof window.AndroidBridge.setVipAccessFlag === 'function') {
            window.AndroidBridge.setVipAccessFlag(false);
          }
        } catch (_) {}
        return { uname: '', email: '', is_admin: false, vip_active: false, cloud_model: VIP_CLOUD_MODELS_LIST[0].id, cloud_models_enabled: false };
      }
    }

    function syncModelSelectDropdown() {
      const sel = document.getElementById('modelSelect');
      if (!sel) return;
      const snap = getLocalModelsSnapshotSafe();
      const opts = [];
      const seen = new Set();
      const add = (val) => {
        const clean = String(val || '').trim();
        if (!clean || seen.has(clean.toLowerCase())) return;
        seen.add(clean.toLowerCase());
        opts.push(clean);
      };
      if (Array.isArray(snap.ollama_models)) snap.ollama_models.forEach(add);
      if (snap.gguf_installed) add('qwen3:4b');
      add('llama3.2-mobile');
      add('whisper-audio-energy');
      add('instant-heuristic');

      const curSaved = getMobileModel();
      sel.innerHTML = '';
      opts.forEach((m) => {
        const o = document.createElement('option');
        o.value = m;
        o.textContent = m;
        sel.appendChild(o);
      });
      sel.disabled = false;
      sel.value = opts.includes(curSaved) ? curSaved : opts[0];
      const ht = document.getElementById('healthText');
      if (ht) ht.textContent = `${opts.length} model${opts.length === 1 ? '' : 's'} ready`;
      document.getElementById('healthDot')?.classList.add('online');
      const sp = document.getElementById('statusPill');
      if (sp) sp.innerHTML = '<span></span> Local AI ready';
      const scanBtn = document.getElementById('scanModelsBtn');
      if (scanBtn) scanBtn.style.display = 'none';
    }

    function setMobileModel(id, autoPull = false) {
      const cleanId = String(id || 'qwen3:4b').trim();
      try { localStorage.setItem('clipify_mobile_ai_model', cleanId); } catch (_) { }
      try {
        if (window.AndroidBridge && window.AndroidBridge.setSelectedMobileModel) {
          window.AndroidBridge.setSelectedMobileModel(cleanId);
        }
      } catch (_) { }
      syncModelSelectDropdown();
      const sel = document.getElementById('modelSelect');
      if (sel && Array.from(sel.options).some((o) => o.value === cleanId)) {
        sel.value = cleanId;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      document.querySelectorAll('#mobileModelSwitcherCard .mm-opt').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.modelId === cleanId);
      });
      const picked = MOBILE_MODELS.find((x) => x.id === cleanId);
      if (window.AndroidBridge && window.AndroidBridge.showToast) {
        window.AndroidBridge.showToast(`Model: ${picked ? picked.name : cleanId}`);
      }
      if (autoPull && cleanId === 'qwen3:4b' && window.AndroidBridge && window.AndroidBridge.checkAndPullOllamaModel) {
        try { window.AndroidBridge.checkAndPullOllamaModel('qwen3:4b'); } catch (_) { }
      }
      return cleanId;
    }

    function contrastInk(hex) {
      const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
      if (!m) return '#09090b';
      const n = parseInt(m[1], 16);
      const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      return (0.299 * r + 0.587 * g + 0.114 * b) > 155 ? '#09090b' : '#ffffff';
    }

    // Apply live mobile theme cleanly — leaves default Obsidian theme 100% untouched when reset/default
    function applyMobileTheme(themeObj, persist = true) {
      const t = Object.assign({}, MOBILE_THEME_PRESETS[0], themeObj || {});
      const isDefault = !themeObj || t.id === 'default' || t.id === 'pure-black';
      const root = document.documentElement;
      const oldSt = document.getElementById('clipifyMobileDynamicTheme');
      if (isDefault) {
        if (oldSt) oldSt.remove();
        ['--bg', '--bg-elevated', '--surface', '--accent', '--text', '--border', '--muted'].forEach((k) => root.style.removeProperty(k));
        if (document.body) document.body.style.backgroundColor = '';
        if (persist) {
          try { localStorage.removeItem('clipify_mobile_theme_v1'); } catch (_) { }
        }
        try {
          if (window.AndroidBridge && window.AndroidBridge.setSystemBarColors) {
            window.AndroidBridge.setSystemBarColors('#09090b');
          }
        } catch (_) { }
        return;
      }
      const card = t.card || t.surface || '#0d0d10';
      const border = t.border || 'rgba(255,255,255,0.12)';
      const muted = t.muted || '#a1a1aa';
      const ink = contrastInk(t.accent);
      root.style.setProperty('--bg', t.bg);
      root.style.setProperty('--bg-elevated', t.surface);
      root.style.setProperty('--surface', t.surface);
      root.style.setProperty('--accent', t.accent);
      root.style.setProperty('--text', t.text);
      root.style.setProperty('--border', border);
      root.style.setProperty('--muted', muted);
      if (document.body) document.body.style.backgroundColor = t.bg;
      let st = oldSt;
      if (!st) {
        st = document.createElement('style');
        st.id = 'clipifyMobileDynamicTheme';
        document.head.appendChild(st);
      }
      st.textContent = `
        html, body, .app-shell, .main, .page-section { background-color: ${t.bg} !important; color: ${t.text} !important; }
        .panel, .mobile-header, .mobile-bottom-nav, #mobileModelSwitcherCard, #mobileVipCloudModelsCard, #mobileVipPersonalizePanel {
          background-color: ${card} !important;
          border-color: ${border} !important;
        }
        .mobile-bottom-nav .mbn-item.active, .mobile-active-accent { color: ${t.accent} !important; }
        .mm-opt.active, .vip-icon-tile.active, .vip-theme-chip.active, .vip-cloud-item.active {
          border-color: ${t.accent} !important;
          box-shadow: 0 0 0 1px ${t.accent}55 !important;
        }
        .mm-opt.active .mm-badge, .btn-theme-accent, #gcDrawer .gc-tab.active {
          background: ${t.accent} !important;
          color: ${ink} !important;
        }
        #gcDrawer.gc-drawer { background: ${t.bg} !important; border-left-color: ${border} !important; }
        #gcDrawer .gc-head, #gcDrawer .gc-foot { background: ${card} !important; border-color: ${border} !important; }
        #gcDrawer .gc-feed { background: ${t.bg} !important; }
        #gcDrawer .gc-send-btn { background: ${t.accent} !important; border-color: ${t.accent} !important; color: ${ink} !important; }
      `;
      if (persist) {
        try { localStorage.setItem('clipify_mobile_theme_v1', JSON.stringify(t)); } catch (_) { }
      }
      try {
        if (window.AndroidBridge && window.AndroidBridge.setSystemBarColors) {
          window.AndroidBridge.setSystemBarColors(t.bar || t.bg);
        }
      } catch (_) { }
    }

    function loadSavedMobileTheme() {
      // Strictly gate saved custom themes behind VIP/Admin — non-VIP always keeps the clean default theme untouched!
      if (!getVipStateMobile().vip_active) {
        applyMobileTheme(MOBILE_THEME_PRESETS[0], false);
        return MOBILE_THEME_PRESETS[0];
      }
      try {
        const raw = localStorage.getItem('clipify_mobile_theme_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.bg && parsed.accent) {
            applyMobileTheme(parsed, false);
            return parsed;
          }
        }
      } catch (_) { }
      return MOBILE_THEME_PRESETS[0];
    }

    // 1. Switch Android Engine Modal (accessible from More -> Switch Android Engine)
    window.openSwitchEngineModal = function () {
      const old = document.getElementById('mobileSwitchEngineModal');
      if (old) old.remove();
      const cur = getEngineMode();
      const ov = document.createElement('div');
      ov.id = 'mobileSwitchEngineModal';
      ov.style.cssText = 'position:fixed;inset:0;z-index:100020;background:rgba(0,0,0,0.88);display:flex;align-items:center;justify-content:center;padding:16px;';
      ov.innerHTML = `
        <div style="width:100%;max-width:400px;background:#09090b;border:1px solid rgba(255,255,255,0.16);border-radius:16px;padding:18px;color:#fff;box-shadow:0 24px 64px rgba(0,0,0,0.9);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
            <div>
              <strong style="font-size:16px;display:block;">Switch Android Engine</strong>
              <small style="color:#a1a1aa;font-size:12px;">Standalone Mobile AI is recommended &amp; default</small>
            </div>
            <button type="button" id="seCloseBtn" style="width:32px;height:32px;border-radius:9px;background:#18181b;border:1px solid rgba(255,255,255,0.14);color:#fff;padding:0;font-size:14px;">✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;margin-bottom:14px;">
            ${Object.entries(ENGINE_META).map(([k, info]) => `
              <button type="button" data-engine-choice="${k}" class="mm-opt ${cur === k ? 'active' : ''}" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 13px;border-radius:12px;background:${cur === k ? '#141418' : '#0c0c10'};border:1px solid ${cur === k ? '#ffffff' : 'rgba(255,255,255,0.12)'};color:#fff;text-align:left;cursor:pointer;">
                <div>
                  <b style="display:block;font-size:14px;">${info.label}</b>
                  <small style="display:block;font-size:12px;color:#a1a1aa;margin-top:2px;">${info.sub}</small>
                </div>
                <span class="mm-badge" style="font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;background:${cur === k ? '#fafafa' : 'rgba(255,255,255,0.1)'};color:${cur === k ? '#09090b' : '#e4e4e7'};white-space:nowrap;">${k === 'standalone' ? 'BEST' : info.badge}</span>
              </button>
            `).join('')}
          </div>
          <div id="seNote" style="font-size:11px;color:#a1a1aa;line-height:1.45;">
            Switching to <b>Desktop Sync</b> lets you connect via Wi-Fi / USB in <b>More → Connect PC</b>.
          </div>
        </div>
      `;
      document.body.appendChild(ov);
      ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
      ov.querySelector('#seCloseBtn').onclick = () => ov.remove();
      ov.querySelectorAll('[data-engine-choice]').forEach((btn) => {
        btn.onclick = () => {
          const picked = setEngineMode(btn.dataset.engineChoice);
          if (window.AndroidBridge && window.AndroidBridge.showToast) {
            window.AndroidBridge.showToast(`Engine: ${ENGINE_META[picked].label}`);
          }
          ov.remove();
          if (picked === 'desktop' && typeof window.openConnectPcModal === 'function') {
            window.openConnectPcModal();
          }
        };
      });
    };

    // 2. Refresh & Mount Mobile AI Models + Delete + Live Ollama + VIP Cloud Models (Top 10) inside #models
    function renderMobileModelsCard() {
      const modelsSec = document.getElementById('models');
      if (!modelsSec) return;
      const cur = getMobileModel();
      const snap = getLocalModelsSnapshotSafe();
      const gbDone = (Number(snap.gguf_bytes || 0) / (1024 * 1024 * 1024)).toFixed(2);
      const gbPart = (Number(snap.part_bytes || 0) / (1024 * 1024 * 1024)).toFixed(2);
      const expected = Number(snap.expected_bytes || 2497280256);
      const partPct = snap.part_bytes > 0 ? Math.min(99, Math.round((snap.part_bytes * 100) / expected)) : 0;
      const qwenReady = !!snap.gguf_installed || (Array.isArray(snap.ollama_models) && snap.ollama_models.some((x) => String(x).toLowerCase().startsWith('qwen3:4b')));
      const qwenDownloading = !!snap.downloading;
      const hasPart = Number(snap.part_bytes || 0) > 1024;
      const qwenStatusText = qwenDownloading
        ? (snap.dl_status || `Downloading ${snap.dl_progress || 0}%…`)
        : qwenReady
          ? (snap.gguf_installed ? `Installed locally · ${gbDone} GB GGUF` : 'Installed in local Ollama')
          : hasPart
            ? `Paused · ${partPct}% (${gbPart} GB saved)`
            : (snap.ollama_up ? 'Ollama connected · tap Download to install' : 'Not installed · 2.5 GB direct download');
      const qwenBadgeText = qwenDownloading ? `${snap.dl_progress || 0}%` : (qwenReady ? 'READY' : (hasPart ? 'PAUSED' : 'GET'));

      const extraOllama = (Array.isArray(snap.ollama_models) ? snap.ollama_models : [])
        .filter((n) => !String(n).toLowerCase().startsWith('qwen3:4b'));

      let card = document.getElementById('mobileModelSwitcherCard');
      if (!card) {
        card = document.createElement('div');
        card.id = 'mobileModelSwitcherCard';
        const header = modelsSec.querySelector('header');
        if (header && header.nextSibling) modelsSec.insertBefore(card, header.nextSibling);
        else modelsSec.prepend(card);
      }
      card.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <div>
            <span style="font-size:0.68rem;font-weight:800;letter-spacing:0.12em;color:#a1a1aa;text-transform:uppercase;">ON-DEVICE ENGINE</span>
            <h3 style="margin:2px 0 0;font-size:1.1rem;color:#ffffff;">Mobile AI Models</h3>
          </div>
          <span style="font-size:0.68rem;font-weight:700;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);color:#fafafa;">${snap.ollama_up ? 'Ollama Live' : 'Standalone'}</span>
        </div>
        <div class="mm-opt-list">
          ${MOBILE_MODELS.map((m) => `
            <div class="mm-opt ${cur === m.id ? 'active' : ''}" data-model-id="${m.id}" role="button" tabindex="0">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <b>${m.name}</b>
                  <span class="mm-badge" id="${m.id === 'qwen3:4b' ? 'mmQwenBadge' : ''}">${m.id === 'qwen3:4b' ? qwenBadgeText : m.badge}</span>
                </div>
                <small>${m.desc}</small>
                ${m.id === 'qwen3:4b' ? `
                  <small id="mmQwenStatus" style="color:#d4d4d8;font-family:ui-monospace,monospace;margin-top:5px;word-break:break-word;">${qwenStatusText}</small>
                  <div id="mmQwenProgressWrap" style="display:${qwenDownloading || hasPart ? 'block' : 'none'};width:100%;height:5px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;margin-top:6px;">
                    <div id="mmQwenProgressBar" style="height:100%;width:${qwenDownloading ? Math.max(2, snap.dl_progress || 0) : partPct}%;background:#ffffff;border-radius:999px;transition:width 0.25s ease;"></div>
                  </div>
                  <div class="mm-actions-row">
                    ${qwenDownloading
            ? `<button type="button" class="mm-action-btn" id="mmQwenPauseBtn">Pause</button>`
            : (!qwenReady
              ? `<button type="button" class="mm-action-btn is-primary" id="mmQwenDlBtn">${hasPart ? 'Resume' : 'Download'}</button>`
              : `<button type="button" class="mm-action-btn" id="mmQwenUseBtn">${cur === 'qwen3:4b' ? 'Selected' : 'Use Model'}</button>`)
          }
                    ${(qwenReady || hasPart)
            ? `<button type="button" class="mm-action-btn is-danger" id="mmQwenDeleteBtn">Delete</button>`
            : ''
          }
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('')}
          ${extraOllama.map((name) => `
            <div class="mm-opt ${cur === name ? 'active' : ''}" data-model-id="${name}" role="button" tabindex="0">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <b>${name}</b>
                  <span class="mm-badge">OLLAMA</span>
                </div>
                <small>Detected in your local Termux/Ollama installation.</small>
                <div class="mm-actions-row">
                  <button type="button" class="mm-action-btn" data-ollama-use="${name}">${cur === name ? 'Selected' : 'Use Model'}</button>
                  <button type="button" class="mm-action-btn is-danger" data-ollama-del="${name}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <label class="mm-perf-row">
          <div>
            <b>Low-End Performance Mode</b>
            <small>Reduces animations &amp; heavy effects for smoother switching</small>
          </div>
          <input type="checkbox" id="mmLowEndToggle" ${document.documentElement.classList.contains('low-end-mode') ? 'checked' : ''} />
        </label>
      `;

      // Bind model selection
      card.querySelectorAll('.mm-opt').forEach((row) => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          setMobileModel(row.dataset.modelId, false);
        });
      });
      card.querySelector('#mmQwenDlBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const startDownload = () => {
          setMobileModel('qwen3:4b', true);
          const bgPill = ensureBgPullPill();
          const onModels = document.getElementById('models')?.classList.contains('visible');
          bgPill.classList.toggle('is-visible', !onModels);
          bgPill.textContent = '[↓] qwen3:4b · starting…';
          setTimeout(renderMobileModelsCard, 350);
        };
        const netType = (window.AndroidBridge && window.AndroidBridge.getNetworkType) ? window.AndroidBridge.getNetworkType() : 'wifi';
        if (netType === 'cellular') {
          showCellularPopup(startDownload, null);
        } else {
          startDownload();
        }
      });
      card.querySelector('#mmQwenPauseBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        try { window.AndroidBridge?.cancelModelDownload?.(); } catch (_) { }
        setTimeout(renderMobileModelsCard, 350);
      });
      card.querySelector('#mmQwenUseBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        setMobileModel('qwen3:4b', false);
        renderMobileModelsCard();
      });
      card.querySelector('#mmQwenDeleteBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!confirm('Delete Qwen3: 4B model files from this phone? You can re-download anytime from Models.')) return;
        try {
          const res = JSON.parse(window.AndroidBridge?.deleteLocalModel?.('qwen3:4b') || '{}');
          localStorage.removeItem('clipify_qwen3_ready');
          if (window.AndroidBridge?.showToast) {
            window.AndroidBridge.showToast(res.ok ? `Deleted qwen3:4b (${res.freed_mb || 'freed'})` : 'Model cleared');
          }
        } catch (_) { }
        syncModelSelectDropdown();
        renderMobileModelsCard();
      });
      card.querySelectorAll('[data-ollama-use]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          setMobileModel(b.dataset.ollamaUse, false);
          renderMobileModelsCard();
        });
      });
      card.querySelectorAll('[data-ollama-del]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const m = b.dataset.ollamaDel;
          if (!confirm(`Delete ${m} from local Ollama?`)) return;
          try {
            window.AndroidBridge?.deleteLocalModel?.(m);
            if (window.AndroidBridge?.showToast) window.AndroidBridge.showToast(`Deleted ${m}`);
          } catch (_) { }
          syncModelSelectDropdown();
          renderMobileModelsCard();
        });
      });
      card.querySelector('#mmLowEndToggle')?.addEventListener('change', (e) => {
        applyLowEndMode(e.target.checked);
        if (window.AndroidBridge?.showToast) {
          window.AndroidBridge.showToast(e.target.checked ? 'Low-End Performance Mode ON' : 'Low-End Performance Mode OFF');
        }
      });

      // VIP Cloud Models (Top 10) card directly inside #models
      renderVipCloudModelsCard(modelsSec);
    }

    function renderVipCloudModelsCard(modelsSec) {
      if (!modelsSec) return;
      const vip = getVipStateMobile();
      let wrap = document.getElementById('mobileVipCloudModelsCard');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'mobileVipCloudModelsCard';
        const anchor = document.getElementById('mobileModelSwitcherCard');
        if (anchor && anchor.nextSibling) modelsSec.insertBefore(wrap, anchor.nextSibling);
        else modelsSec.appendChild(wrap);
      }
      wrap.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <div>
            <span style="font-size:0.68rem;font-weight:800;letter-spacing:0.12em;color:#a1a1aa;text-transform:uppercase;">VIP CLOUD MODELS</span>
            <h3 style="margin:2px 0 0;font-size:1.05rem;color:#ffffff;">Top 10 Cloud Models</h3>
          </div>
          <span class="mm-badge" style="${vip.vip_active ? 'background:#fafafa;color:#09090b;' : ''}">${vip.vip_active ? 'UNLOCKED' : 'VIP ONLY'}</span>
        </div>
        <div class="vip-cloud-list">
          ${VIP_CLOUD_MODELS_LIST.map((m) => `
            <button type="button" class="vip-cloud-item ${vip.vip_active && vip.cloud_model === m.id ? 'active' : ''} ${vip.vip_active ? '' : 'is-locked'}" data-vip-cloud-id="${m.id}">
              <div style="min-width:0;text-align:left;">
                <b>${m.label}</b>
                <small>${m.id}</small>
              </div>
              <span class="mm-badge">${vip.vip_active ? (vip.cloud_model === m.id ? 'ACTIVE' : m.tag) : 'VIP'}</span>
            </button>
          `).join('')}
        </div>
        ${vip.vip_active ? '' : `
          <button type="button" id="modelsOpenVipBtn" class="btn-theme-accent" style="width:100%;height:40px;margin-top:10px;border-radius:10px;border:none;font-weight:800;font-size:0.84rem;background:#fafafa;color:#09090b;cursor:pointer;">Activate VIP to Unlock Cloud Models →</button>
        `}
      `;
      const goSec = (secId) => {
        if (typeof window.navigateTo === 'function') window.navigateTo(secId);
        else if (typeof window.showSection === 'function') window.showSection(secId);
        else document.querySelector(`[data-section="${secId}"], [data-target="${secId}"]`)?.click();
      };
      wrap.querySelector('#modelsOpenVipBtn')?.addEventListener('click', () => goSec('vip'));
      wrap.querySelectorAll('.vip-cloud-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const st = getVipStateMobile();
          if (!st.vip_active) {
            if (window.AndroidBridge?.showToast) window.AndroidBridge.showToast('Activate VIP to use Top 10 Cloud Models');
            goSec('vip');
            return;
          }
          try {
            const accts = JSON.parse(localStorage.getItem('clipify_mobile_vip_accounts_v1') || '{}') || {};
            const key = st.uname;
            accts[key] = Object.assign({}, accts[key], { vip_active: true, cloud_models_enabled: true, cloud_model: btn.dataset.vipCloudId });
            localStorage.setItem('clipify_mobile_vip_accounts_v1', JSON.stringify(accts));
          } catch (_) { }
          if (window.AndroidBridge?.showToast) window.AndroidBridge.showToast(`Cloud model: ${btn.querySelector('b')?.textContent || btn.dataset.vipCloudId}`);
          renderVipCloudModelsCard(modelsSec);
        });
      });
    }

    // 3. Replace Following Animal & Cursor FX in Mobile #vip with VIP-GATED Change App Icon + Edit App Theme
    function replaceMobileVipPersonalization() {
      const vipSec = document.getElementById('vip');
      if (!vipSec) return;
      const vipSt = getVipStateMobile();
      const isVip = !!vipSt.vip_active;
      let oldPanel = document.getElementById('mobileVipPersonalizePanel');
      if (!oldPanel) {
        oldPanel = document.getElementById('vipCompanionSelect')?.closest('.panel');
        if (!oldPanel) return;
        oldPanel.id = 'mobileVipPersonalizePanel';
      }

      const currentIcon = (window.AndroidBridge && window.AndroidBridge.getAppIcon) ? (window.AndroidBridge.getAppIcon() || 'default') : 'default';
      const savedTheme = loadSavedMobileTheme();
      vipSec.querySelectorAll('p').forEach((p) => {
        if (/following animals|cursor animations/i.test(p.textContent || '')) {
          p.innerHTML = 'Unlock <strong>UNLIMITED AI Video generation</strong> and <strong>UNLIMITED Animated Stories generation</strong> (zero 1-hour cooldown), Top 10 Cloud AI Models, Custom App Icon, Full App &amp; Chat Theme Editor, Custom Chat Bubble Backgrounds, and 24-hour Top Pin in Promote Clips.';
        }
      });
      oldPanel.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span style="font-size:0.68rem;font-weight:800;letter-spacing:0.12em;color:#a1a1aa;text-transform:uppercase;">PERSONALIZATION</span>
            <h3 style="margin:3px 0 0;font-size:1.1rem;color:#fafafa;">App Icon &amp; Theme Editor</h3>
          </div>
          <span class="mm-badge" style="background:${isVip ? '#fafafa' : 'rgba(255,255,255,0.1)'};color:${isVip ? '#09090b' : '#a1a1aa'};">${isVip ? 'UNLOCKED' : 'VIP ONLY'}</span>
        </div>

        <div class="vip-sub-block">
          <div style="font-size:0.84rem;font-weight:700;color:#fafafa;margin-bottom:8px;">Change App Icon ${isVip ? '' : '<span style="font-size:0.7rem;color:#a1a1aa;font-weight:600;">· 🔒 VIP</span>'}</div>
          <div class="vip-icon-grid">
            ${ICON_PRESETS.map((ic) => `
              <button type="button" class="vip-icon-tile ${currentIcon === ic.key ? 'active' : ''}" data-icon-key="${ic.key}" style="${!isVip && ic.key !== 'default' ? 'opacity:0.6;' : ''}">
                <span class="vip-icon-swatch" style="background:${ic.bg};border-color:${ic.ring};color:${ic.fg};">${!isVip && ic.key !== 'default' ? '🔒' : 'C7'}</span>
                <small>${ic.name}</small>
              </button>
            `).join('')}
          </div>
          <div class="vip-upload-row">
            <input type="file" id="vipCustomIconFile" accept="image/*" style="display:none;" ${isVip ? '' : 'disabled'} />
            <input type="text" id="vipCustomIconLabel" value="Clipify AI" maxlength="16" placeholder="Shortcut name" ${isVip ? '' : 'disabled'} />
            <button type="button" id="vipUploadCustomIconBtn" style="${isVip ? '' : 'opacity:0.6;'}">${isVip ? 'Upload Custom Icon' : '🔒 Upload Custom Icon'}</button>
          </div>
          <small style="display:block;color:#a1a1aa;font-size:0.72rem;margin-top:6px;">${isVip ? 'Presets switch the real Clipify launcher icon. Custom images pin a launcher shortcut.' : 'Default Classic icon active · Activate VIP to unlock custom launcher icons.'}</small>
        </div>

        <div class="vip-sub-block" style="margin-top:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
            <span style="font-size:0.84rem;font-weight:700;color:#fafafa;">App &amp; Chat Theme ${isVip ? '' : '<span style="font-size:0.7rem;color:#a1a1aa;font-weight:600;">· 🔒 VIP</span>'}</span>
            <button type="button" id="vipThemeResetBtn" class="mm-action-btn">Reset Default</button>
          </div>
          <div class="vip-theme-grid">
            ${MOBILE_THEME_PRESETS.map((th) => `
              <button type="button" class="vip-theme-chip ${savedTheme.id === th.id ? 'active' : ''}" data-theme-id="${th.id}" style="${!isVip && !th.isDefault ? 'opacity:0.6;' : ''}">
                <span class="vip-theme-dot" style="background:${th.accent};box-shadow:inset 0 0 0 2px ${th.bg};"></span>
                <span>${!isVip && !th.isDefault ? '🔒 ' : ''}${th.name}</span>
              </button>
            `).join('')}
          </div>
          <div class="vip-color-pick-row" style="flex-wrap:wrap;gap:10px;margin-top:10px;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.76rem;color:#d4d4d8;">Accent <input type="color" id="vipAccentColorInput" value="${savedTheme.accent || '#ffffff'}" ${isVip ? '' : 'disabled'} style="width:40px;min-width:40px;height:30px;padding:2px!important;border-radius:6px;box-sizing:border-box;${isVip ? '' : 'opacity:0.45;'}" /></label>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.76rem;color:#d4d4d8;">Surface <input type="color" id="vipSurfaceColorInput" value="${savedTheme.surface || '#0c0c10'}" ${isVip ? '' : 'disabled'} style="width:40px;min-width:40px;height:30px;padding:2px!important;border-radius:6px;box-sizing:border-box;${isVip ? '' : 'opacity:0.45;'}" /></label>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.76rem;color:#d4d4d8;">Background <input type="color" id="vipBgColorInput" value="${savedTheme.bg || '#000000'}" ${isVip ? '' : 'disabled'} style="width:40px;min-width:40px;height:30px;padding:2px!important;border-radius:6px;box-sizing:border-box;${isVip ? '' : 'opacity:0.45;'}" /></label>
          </div>
          <small id="vipPersonalizeMsg" style="display:block;color:#a1a1aa;font-size:0.72rem;margin-top:6px;">${isVip ? 'Customize app, navigation bar & chat drawer colors freely. Reset restores exact Default Obsidian.' : 'Activate VIP to unlock custom App & Chat themes.'}</small>
        </div>
      `;

      const showLockToast = (label) => {
        const msgEl = oldPanel.querySelector('#vipPersonalizeMsg');
        if (msgEl) { msgEl.style.color = '#fca5a5'; msgEl.textContent = `🔒 VIP required to use ${label}.`; }
        if (window.AndroidBridge?.showToast) window.AndroidBridge.showToast(`VIP required for ${label}`);
      };

      oldPanel.querySelectorAll('.vip-icon-tile').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.iconKey;
          if (key !== 'default' && !getVipStateMobile().vip_active) {
            showLockToast('custom app icons');
            return;
          }
          let ok = false;
          try { ok = !!(window.AndroidBridge && window.AndroidBridge.setAppIcon && window.AndroidBridge.setAppIcon(key)); } catch (_) { }
          oldPanel.querySelectorAll('.vip-icon-tile').forEach((x) => x.classList.toggle('active', x.dataset.iconKey === key));
          if (window.AndroidBridge?.showToast) {
            window.AndroidBridge.showToast(ok ? `App icon changed to ${key.toUpperCase()} (launcher updates shortly)` : 'Icon updated');
          }
        });
      });

      const fileIn = oldPanel.querySelector('#vipCustomIconFile');
      oldPanel.querySelector('#vipUploadCustomIconBtn')?.addEventListener('click', () => {
        if (!getVipStateMobile().vip_active) {
          showLockToast('custom icon upload');
          return;
        }
        fileIn?.click();
      });
      fileIn?.addEventListener('change', () => {
        if (!getVipStateMobile().vip_active) {
          showLockToast('custom icon upload');
          fileIn.value = '';
          return;
        }
        const file = fileIn.files && fileIn.files[0];
        if (!file) return;
        const label = (oldPanel.querySelector('#vipCustomIconLabel')?.value || 'Clipify AI').trim().slice(0, 16);
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 192;
            canvas.height = 192;
            const ctx = canvas.getContext('2d');
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 192, 192);
            const dataUrl = canvas.toDataURL('image/png');
            let ok = false;
            try { ok = !!(window.AndroidBridge && window.AndroidBridge.pinCustomAppIconShortcut && window.AndroidBridge.pinCustomAppIconShortcut(dataUrl, label)); } catch (_) { }
            if (window.AndroidBridge?.showToast) {
              window.AndroidBridge.showToast(ok ? `Custom icon "${label}" sent to launcher` : 'Could not pin custom icon');
            }
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
        fileIn.value = '';
      });

      oldPanel.querySelectorAll('.vip-theme-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const preset = MOBILE_THEME_PRESETS.find((t) => t.id === chip.dataset.themeId);
          if (!preset) return;
          if (!preset.isDefault && !getVipStateMobile().vip_active) {
            showLockToast('custom themes');
            return;
          }
          applyMobileTheme(preset, true);
          oldPanel.querySelectorAll('.vip-theme-chip').forEach((c) => c.classList.toggle('active', c.dataset.themeId === preset.id));
          const acc = oldPanel.querySelector('#vipAccentColorInput');
          const sur = oldPanel.querySelector('#vipSurfaceColorInput');
          const bg = oldPanel.querySelector('#vipBgColorInput');
          if (acc) acc.value = preset.accent;
          if (sur) sur.value = preset.surface;
          if (bg) bg.value = preset.bg;
          const msgEl = oldPanel.querySelector('#vipPersonalizeMsg');
          if (msgEl) { msgEl.style.color = '#4ade80'; msgEl.textContent = `✓ Theme applied: ${preset.name}`; }
          if (window.AndroidBridge?.showToast) window.AndroidBridge.showToast(`Theme: ${preset.name}`);
        });
      });

      const applyCustomColors = () => {
        if (!getVipStateMobile().vip_active) {
          showLockToast('custom theme colors');
          return;
        }
        const accent = oldPanel.querySelector('#vipAccentColorInput')?.value || '#ffffff';
        const surface = oldPanel.querySelector('#vipSurfaceColorInput')?.value || '#0c0c10';
        const bg = oldPanel.querySelector('#vipBgColorInput')?.value || '#000000';
        applyMobileTheme({ id: 'custom', name: 'Custom', bg, surface, card: surface, border: accent + '44', accent, text: '#fafafa', muted: '#a1a1aa', bar: bg }, true);
        oldPanel.querySelectorAll('.vip-theme-chip').forEach((c) => c.classList.remove('active'));
      };
      oldPanel.querySelector('#vipAccentColorInput')?.addEventListener('input', applyCustomColors);
      oldPanel.querySelector('#vipSurfaceColorInput')?.addEventListener('input', applyCustomColors);
      oldPanel.querySelector('#vipBgColorInput')?.addEventListener('input', applyCustomColors);

      oldPanel.querySelector('#vipThemeResetBtn')?.addEventListener('click', () => {
        applyMobileTheme(MOBILE_THEME_PRESETS[0], true);
        oldPanel.querySelectorAll('.vip-theme-chip').forEach((c) => c.classList.toggle('active', c.dataset.themeId === 'default'));
        const acc = oldPanel.querySelector('#vipAccentColorInput');
        const sur = oldPanel.querySelector('#vipSurfaceColorInput');
        const bg = oldPanel.querySelector('#vipBgColorInput');
        if (acc) acc.value = '#ffffff';
        if (sur) sur.value = '#0c0c10';
        if (bg) bg.value = '#000000';
        const msgEl = oldPanel.querySelector('#vipPersonalizeMsg');
        if (msgEl) { msgEl.style.color = '#a1a1aa'; msgEl.textContent = 'Reset to exact Default Obsidian theme.'; }
        if (window.AndroidBridge?.showToast) window.AndroidBridge.showToast('Theme reset to Default');
      });
    }
    window.addEventListener('clipify:sessionChanged', () => {
      loadSavedMobileTheme();
      replaceMobileVipPersonalization();
    });

    // 4. Smart Boot Splash:
    //    - First launch after install & model missing (not deferred): show download bar + cellular popup ("Later" persists forever!)
    //    - Every other launch (or model ready / deferred): ONLY show "Setting up Clipify Engine 7" for 1 second!
    function ensureBgPullPill() {
      let pill = document.getElementById('e7BgPullPill');
      if (pill) return pill;
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'e7BgPullPill';
      pill.textContent = '[↓] qwen3:4b · downloading…';
      pill.addEventListener('click', () => {
        if (typeof window.navigateTo === 'function') window.navigateTo('models');
        else if (typeof window.showSection === 'function') window.showSection('models');
        else document.querySelector('[data-section="models"], [data-target="models"]')?.click();
      });
      (document.body || document.documentElement).appendChild(pill);
      return pill;
    }

    function showCellularPopup(onConfirm, onLater) {
      const old = document.getElementById('e7CellularModal');
      if (old) old.remove();
      const ov = document.createElement('div');
      ov.id = 'e7CellularModal';
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.78);display:flex;align-items:center;justify-content:center;padding:24px;';
      ov.innerHTML = `
        <div style="width:min(320px,90vw);background:#101014;border:1px solid rgba(255,255,255,0.16);border-radius:14px;padding:18px 18px 14px;color:#fff;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.85);">
          <div style="font-size:15px;font-weight:700;margin-bottom:6px;">Download on cellular data?</div>
          <div style="font-size:12.5px;color:#a1a1aa;line-height:1.45;margin-bottom:16px;">Qwen3: 4B is about 2.5 GB.</div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="e7CellLater" style="flex:1;height:38px;border-radius:9px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;font-size:13px;font-weight:600;cursor:pointer;">Later</button>
            <button type="button" id="e7CellYes" style="flex:1;height:38px;border-radius:9px;background:#ffffff;border:1px solid #ffffff;color:#09090b;font-size:13px;font-weight:700;cursor:pointer;">Download</button>
          </div>
        </div>
      `;
      (document.body || document.documentElement).appendChild(ov);
      ov.querySelector('#e7CellYes').onclick = () => { ov.remove(); if (onConfirm) onConfirm(); };
      ov.querySelector('#e7CellLater').onclick = () => { ov.remove(); if (onLater) onLater(); };
    }

    function mountBootSplash() {
      const bindGlobalProgress = (splashRef, finishFn) => {
        window.onMobileModelPullProgress = function (model, state, pct, msg) {
          const text = msg || state;
          const pctNum = Math.max(0, Math.min(100, Number(pct) || 0));

          const stEl = document.getElementById('mmQwenStatus');
          if (stEl) stEl.textContent = text;
          const pWrap = document.getElementById('mmQwenProgressWrap');
          const pBar = document.getElementById('mmQwenProgressBar');
          const qBadge = document.getElementById('mmQwenBadge');
          const liveLine = document.getElementById('e7ConsoleLine');
          const topBar = splashRef ? splashRef.querySelector('.e7-bar') : null;
          const bgPill = ensureBgPullPill();

          if (state === 'checking') {
            window._e7PullActive = true;
            if (liveLine) liveLine.textContent = 'Checking qwen3:4b…';
            if (qBadge) qBadge.textContent = 'CHECK';
            if (pWrap) pWrap.style.display = 'none';
          } else if (state === 'pulling') {
            window._e7PullActive = true;
            const showPct = Math.max(2, pctNum);
            if (liveLine) liveLine.textContent = text;
            if (topBar) { topBar.style.animation = 'none'; topBar.style.width = `${showPct}%`; }
            if (pWrap) pWrap.style.display = 'block';
            if (pBar) pBar.style.width = `${showPct}%`;
            if (qBadge) qBadge.textContent = `${showPct}%`;
            const onModels = document.getElementById('models')?.classList.contains('visible');
            if ((window._e7SplashSkipped || !splashRef) && !onModels) {
              bgPill.classList.add('is-visible');
              bgPill.textContent = `[↓] qwen3:4b · ${showPct}%`;
            } else if (onModels) {
              bgPill.classList.remove('is-visible');
            }
          } else if (state === 'ready') {
            window._e7PullActive = false;
            try { localStorage.setItem('clipify_qwen3_ready', '1'); } catch (_) { }
            try { window.AndroidBridge?.markFirstBootDone?.(); } catch (_) { }
            if (liveLine) liveLine.textContent = `✓ ${text}`;
            if (topBar) { topBar.style.animation = 'none'; topBar.style.width = '100%'; }
            if (pWrap) pWrap.style.display = 'block';
            if (pBar) pBar.style.width = '100%';
            if (qBadge) qBadge.textContent = 'READY';
            bgPill.classList.remove('is-visible');
            syncModelSelectDropdown();
            renderMobileModelsCard();
            if (finishFn && !window._e7SplashSkipped) setTimeout(finishFn, 600);
          } else {
            window._e7PullActive = false;
            if (liveLine) liveLine.textContent = text;
            if (qBadge) qBadge.textContent = state === 'error' ? 'RETRY' : 'PAUSED';
            bgPill.classList.remove('is-visible');
            renderMobileModelsCard();
          }
        };
      };

      // Show "Setting up Clipify Engine 7" visual ONLY on the very first launch after install.
      // Never repeat it on subsequent app launches.
      const bootState = getStartupState();
      const firstBootAlreadyDone = (() => {
        if (bootState && bootState.first_boot_done) return true;
        try {
          if (localStorage.getItem('clipify_e7_first_boot_done') === '1') return true;
        } catch (_) { }
        return false;
      })();

      const markEngine7BootComplete = () => {
        window.__clipifyEngine7BootDone = true;
        try { window.dispatchEvent(new CustomEvent('clipify:engine7BootDone')); } catch (_) { }
      };

      const shouldOfferDownload =
        !firstBootAlreadyDone &&
        !bootState.qwen_deferred &&
        !bootState.qwen_installed &&
        !bootState.downloading &&
        getMobileModel() === 'qwen3:4b';

      try { sessionStorage.setItem('clipify_e7_session_booted', '1'); } catch (_) { }
      try { window.AndroidBridge?.markSessionBooted?.(); } catch (_) { }

      if (firstBootAlreadyDone) {
        bindGlobalProgress(null, null);
        if (bootState.downloading && !document.getElementById('models')?.classList.contains('visible')) {
          const pill = ensureBgPullPill();
          pill.classList.add('is-visible');
          pill.textContent = `[↓] qwen3:4b · ${bootState.dl_progress || 0}%`;
        }
        markEngine7BootComplete();
        return;
      }

      if (document.getElementById('clipifyEngine7Boot')) return;
      window.__clipifyEngine7BootDone = false;
      const splash = document.createElement('div');
      splash.id = 'clipifyEngine7Boot';
      const symbolArt = [
        '  /\\____/\\     ',
        ' (  o  o  )  7 ',
        '  \\  ==  /  >>>',
        '  CLIPIFY AI   '
      ].join('\n');

      // Solid opaque first-time setup overlay; sign-in waits until this finishes
      splash.innerHTML = `
        <pre class="e7-symbol-logo" aria-hidden="true">${symbolArt}</pre>
        <div class="e7-title">Setting up Clipify Engine 7</div>
        <div class="e7-track" style="width:min(220px,68vw);height:4px;margin-top:14px;"><div class="e7-bar"></div></div>
      `;
      (document.body || document.documentElement).appendChild(splash);
      bindGlobalProgress(splash, null);

      const dismissNow = () => {
        try { localStorage.setItem('clipify_e7_first_boot_done', '1'); } catch (_) { }
        try { window.AndroidBridge?.markFirstBootDone?.(); } catch (_) { }
        splash.classList.add('is-done');
        setTimeout(() => {
          splash.remove();
          markEngine7BootComplete();
        }, 260);
      };
      setTimeout(dismissNow, 3000);

      if (!shouldOfferDownload) {
        if (bootState.downloading && !document.getElementById('models')?.classList.contains('visible')) {
          const pill = ensureBgPullPill();
          pill.classList.add('is-visible');
          pill.textContent = `[↓] qwen3:4b · ${bootState.dl_progress || 0}%`;
        }
        return;
      }

      const startPull = () => {
        try { localStorage.setItem('clipify_e7_first_boot_done', '1'); } catch (_) { }
        try { window.AndroidBridge?.markFirstBootDone?.(); } catch (_) { }
        if (window.AndroidBridge && window.AndroidBridge.checkAndPullOllamaModel) {
          try { window.AndroidBridge.checkAndPullOllamaModel('qwen3:4b'); } catch (_) { }
        }
      };

      setTimeout(() => {
        const netType = (window.AndroidBridge && window.AndroidBridge.getNetworkType)
          ? window.AndroidBridge.getNetworkType()
          : 'wifi';
        if (netType === 'cellular') {
          showCellularPopup(
            () => startPull(),
            () => {
              try { localStorage.setItem('clipify_e7_qwen_deferred', '1'); } catch (_) { }
              try { localStorage.setItem('clipify_e7_first_boot_done', '1'); } catch (_) { }
              try { window.AndroidBridge?.setQwenDeferred?.(true); } catch (_) { }
            }
          );
        } else {
          startPull();
        }
      }, 420);
    }

    // Push callback invoked by MainActivity when async background Ollama probe detects a change
    window.onMobileModelsRefreshed = function () {
      syncModelSelectDropdown();
      if (document.getElementById('models')?.classList.contains('visible')) {
        renderMobileModelsCard();
      }
    };

    const onReady = () => {
      loadSavedMobileTheme();
      setEngineMode(getEngineMode());
      mountBootSplash();
      syncModelSelectDropdown();
      // Only build Models / VIP heavy DOM eagerly if already on those sections; otherwise lazy-build on navigateTo
      const activeId = document.querySelector('.page-section.visible')?.id || (location.hash || '').slice(1);
      if (activeId === 'models') renderMobileModelsCard();
      if (activeId === 'vip') replaceMobileVipPersonalization();
      // Keep Models & VIP sections fresh whenever user navigates to them
      const origNav = window.navigateTo;
      if (typeof origNav === 'function' && !origNav._e7Wrapped) {
        const wrapped = function (id, ...rest) {
          const out = origNav.call(this, id, ...rest);
          try { window.AndroidBridge?.syncActiveTab?.(id); } catch (_) { }
          if (id === 'models') {
            renderMobileModelsCard();
            document.getElementById('e7BgPullPill')?.classList.remove('is-visible');
          } else if (window._e7PullActive) {
            document.getElementById('e7BgPullPill')?.classList.add('is-visible');
          }
          if (id === 'vip') replaceMobileVipPersonalization();
          return out;
        };
        wrapped._e7Wrapped = true;
        window.navigateTo = wrapped;
      }
      // Single delayed sync in case app.js loadOptions finishes after DOMContentLoaded
      setTimeout(syncModelSelectDropdown, 1500);
      window.addEventListener('clipify:sessionChanged', () => {
        loadSavedMobileTheme();
        replaceMobileVipPersonalization();
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
    else onReady();
  })();

})();
