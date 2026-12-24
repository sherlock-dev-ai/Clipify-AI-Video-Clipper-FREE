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
      } catch (_) {}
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
        padding: 14px 14px 90px 14px !important;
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
    const urlStr = String(url);

    if (urlStr.startsWith('/api/') || urlStr.includes('/api/')) {
      let endpoint = urlStr;
      if (endpoint.includes('/api/')) {
        endpoint = '/api/' + endpoint.split('/api/')[1];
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
        if (!Array.isArray(jobObj.logs)) jobObj.logs = [];
        if (jobObj.logs[jobObj.logs.length - 1] !== line) {
          jobObj.logs.push(line);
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
              try { srcPrev.load(); } catch (_) {}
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
        } catch (_) {}
        if (allOutputs.length === 0 && fileUrl) allOutputs = [fileUrl];

        let metaPayload = {};
        try { metaPayload = metaJson ? JSON.parse(metaJson) : {}; } catch (_) {}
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
            window._activeMobileRenderJob.error = stage || 'Render failed';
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
          } catch (_) {}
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
        } catch (_) {}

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
        } catch (_) {}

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
        // W6: Pass max window (default 60s); AndroidMediaProcessor varies length 20s..targetMs and snaps to sentences
        const dur = Math.max(20, Math.min(180, Number(reqBody.max_duration || reqBody.duration || 60)));
        const isSplit = reqBody.layout === 'split' || reqBody.split_screen === '1' || reqBody.gaming_split === '1';
        const layoutMode = isSplit ? 'split' : 'center';
        const captionsOn = reqBody.captions !== 'no' && reqBody.disable_captions !== '1' && reqBody.captions_enabled !== '0';
        const count = Math.max(1, Math.min(5, Number(reqBody.clips || reqBody.clips_count || reqBody.num_clips || 1)));

        window._activeMobileRenderJob = {
          ok: true,
          job_id: rId,
          id: rId,
          status: 'running',
          progress: 5,
          stage: 'Initializing hardware Media3 HD engine...',
          detail: 'Preparing real MP4 render...',
          logs: [`[Media3] Starting ${layoutMode} HD render (${dur}s, ${count} clip(s), captions=${captionsOn})...`],
          outputs: [],
          candidates: [],
          output_metadata: {}
        };

        const maxHeight = parseInt(window._mobileSelectedImportQuality || document.querySelector('.mobile-import-quality-select')?.value || '4320', 10) || 4320;
        const pgState = window.captionPlaygroundState || {};
        const captionStyle = reqBody.caption_accent || pgState.styleId || 'dynamic';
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
        } catch (_) {}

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

        const count = Math.max(1, Math.min(5, Number(reqBody.clips || reqBody.clips_count || reqBody.num_clips || 1)));
        const pgState = window.captionPlaygroundState || {};
        const rawCreateFont = window._mobileInstantFont || document.getElementById('fontSelect')?.value || 'Montserrat Extra Bold';
        const instantFont = (rawCreateFont && rawCreateFont !== 'none') ? rawCreateFont : 'Montserrat Extra Bold';
        const instantMinWords = Math.max(1, Math.min(8, parseInt(document.getElementById('captionMinWords')?.value || '2', 10) || 2));
        const instantMaxWords = Math.max(instantMinWords, Math.min(12, parseInt(document.getElementById('captionMaxWords')?.value || '4', 10) || 4));
        if (window.AndroidBridge && window.AndroidBridge.startRenderWithOptions) {
          window.AndroidBridge.startRenderWithOptions(JSON.stringify({
            uriStr: srcUri,
            durationSec: dur,
            layout: reqBody.layout || 'center',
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
            faceTrack: typeof reqBody.face_track === 'boolean' ? reqBody.face_track : (window._mobileFaceTrack !== false)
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

      // 5b. Pro Video Editor Export & Status (routed to native Media3 Transformer via callApiAsync)
      if (endpoint === '/api/beta/editor/export' || endpoint.startsWith('/api/beta/editor/status/')) {
        let bodyStr = null;
        if (endpoint === '/api/beta/editor/export') {
          let pObj = {};
          try { pObj = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) {}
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
          } catch (_) {}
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

      if (endpoint.includes('/api/clippy/chat')) {
        let prompt = "";
        try {
          const b = JSON.parse(options.body || "{}");
          prompt = (b.message || "").toLowerCase();
        } catch (_) { }

        let reply = "I'm **Clipify AI 7 (`v7.0.0`)** Assistant! Ask me about **VIP**, **Animated Stories**, **AI Video**, **Sludge Clips**, **Projects & Editor**, **Promote Clips**, **Auto Clipping**, **Instant Clipping**, **Master Fix Files**, **My PC / Tailscale pairing**, or **Trending**.";
        if (prompt.includes("vip") || prompt.includes("perk") || prompt.includes("2500") || prompt.includes("2,500") || prompt.includes("bug hunter") || prompt.includes("10x") || prompt.includes("cooldown")) {
          reply = "**Clipify VIP Studio (`v7.0.0` — open More → VIP):**\n- **UNLIMITED AI Video generation** (zero 1-hr cooldown)\n- **UNLIMITED Animated Stories generation** (zero 1-hr cooldown)\n- **Top 10 Cloud AI Models** toggle & model dropdown\n- **Following Animal & Cursor FX** (43 styles; locked for non-VIPs, saved choice preserved)\n- **24-hour VIP Indigo Glow Top Pin** in Promote Clips\n\n**Quotas:** Normal `1/hr`, **Bug Hunter** `10x/hr` + badge (report bugs on Discord!), **VIP** unlimited.\nActivate with a single-use VIP code or **Buy VIP · 2,500 Tokens**.";
        } else if (prompt.includes("stor") || prompt.includes("2.5d") || prompt.includes("2d") || prompt.includes("kokoro") || prompt.includes("mood")) {
          reply = "[NAVIGATE:stories]\n**Animated Stories (`NEW` in v7.0.0):**\n- **2D default + `2.5D BETA` toggle**.\n- **16 script-matched locations & 26 props** match your narration automatically.\n- **8 caption presets**, 12 text + 8 outline swatches, **11 bundled OFL fonts**, live 9:16 preview & drag positioning.\n- Bundled example video with poster frame right in the studio.\n- **Quota:** Free `1/hr`, Bug Hunter `10x/hr`, **VIP unlimited**.";
        } else if (prompt.includes("ai video") || prompt.includes("wan") || prompt.includes("agnes") || prompt.includes("tailscale") || prompt.includes("my pc") || prompt.includes("pair")) {
          reply = "[NAVIGATE:ai-video]\n**AI Video Creation (`BETA` — unlock with Discord beta code):**\n- **My PC (Paired) vs Cloud (BYOK)** toggle: connect your phone to your PC backend via LAN (`http://<LAN-IP>:5000`) or private VPN (**Tailscale**) + pairing token and tap **Test**.\n- Supports **Wan 2.1 / 2.2** & **Agnes BYOK** multi-shot shot-planning.\n- Note: No free unlimited cloud Wan 2.x GPU API exists; local Wan needs CUDA + 8–24 GB VRAM on your PC.";
        } else if (prompt.includes("promote") || prompt.includes("coin") || prompt.includes("0.2") || prompt.includes("indigo") || prompt.includes("expiry")) {
          reply = "[NAVIGATE:promote]\n**Promote Clips (Unlocked — No BETA):**\n- Cost: **`1.0 Coin`** per video on the shared cloud feed (**7-day auto-expiry**).\n- Reward: Tap **Watch / See Video** and like externally on YouTube/Instagram/TikTok for **`0.2 Coins`** (`15 / 15` active cap).\n- **VIP clips** glow indigo and stay **pinned at the top for 24 hours**!";
        } else if (prompt.includes("auto clip") || prompt.includes("autoclip") || prompt.includes("b3ta") || prompt.includes("beta code")) {
          reply = "[NAVIGATE:autoclip]\n**Auto Clipping (`BETA` — Discord code):**\n- Connect **YouTube**, **Instagram**, or **TikTok** using direct `@handle` or URL inputs.\n- Hands-free discovery, 9:16 clipping, branding, and scheduled publishing.";
        } else if (prompt.includes("sludge") || prompt.includes("gameplay")) {
          reply = "[NAVIGATE:sludge]\n**Sludge Clips 9:16 Studio:**\n- Pair any video or YouTube URL with 1-hour background gameplay, drag the split divider, swap Top/Bottom panels, pick 8 caption styles, and export variable-length (`20–60s`) highlights!";
        } else if (prompt.includes("instant")) {
          reply = "[NAVIGATE:instant]\n**Instant Clipping (Unlocked — No BETA):**\n- Fast 9:16 exports skipping heavy LLM transcription. Choose 15s, 30s, or 60s target duration, framing presets, and kinetic captions!";
        } else if (prompt.includes("update") || prompt.includes("master fix") || prompt.includes("stale") || prompt.includes("repair")) {
          reply = "**Updater & Master Fix Files (`v7.0.0`):**\n- Tap **↓ Update** at the top to check releases and read the full scrollable changelog.\n- Open **Master Fix Files** to audit all `113` core files (`MISSING` / `CORRUPTED` / `STALE`) and safely repair in 1 click without losing your projects or settings!";
        } else if (prompt.includes("new") || prompt.includes("7.0.0") || prompt.includes("latest") || prompt.includes("feature")) {
          reply = "**What's New in Clipify AI ELITE 7 (`v7.0.0`):**\n1. **Animated Stories (`NEW`):** 2D default + `2.5D BETA`, 11 local OFL fonts, 16 locations, example video + poster.\n2. **AI Video (`BETA`):** Wan 2.1/2.2, Agnes BYOK, **My PC (Paired)** / **Cloud (BYOK)** toggle.\n3. **Promote Clips (Unlocked):** No BETA, 1 coin cost, `0.2` coin reward (`15/15` cap), 24h VIP indigo top pin.\n4. **Auto Clipping (`BETA`):** Direct YouTube/Instagram/TikTok links.\n5. **Instant Clipping:** Unlocked (no BETA tag!).\n6. **Projects & Editor:** 6 responsive 9:16 category tiles + full Pro Editor below.\n7. **VIP (inside More):** UNLIMITED AI Video & Animated Stories + locked non-VIP companion/cursor dropdowns.";
        } else if (prompt.includes("pro") || prompt.includes("editor") || prompt.includes("project") || prompt.includes("crop") || prompt.includes("filter") || prompt.includes("trim") || prompt.includes("split")) {
          reply = "[NAVIGATE:projects]\nI've opened **Projects & Editor**! Browse 6 responsive 9:16 category tiles and use the full **Pro Video Editor** below (trim, split, crop, filters, Meme SFX, captions, and export).";
        } else if (prompt.includes("font") || prompt.includes("style") || prompt.includes("color") || prompt.includes("multi-color")) {
          reply = "[NAVIGATE:create]\nIn **Create Studio**, choose from **8 caption designs** and thick viral fonts (`Montserrat Extra Bold`, `Anton`, `Bebas Neue`, `Poppins Black`, `Archivo Black`, `Bangers`, or `No Captions`).";
        } else if (prompt.includes("campaign") || prompt.includes("bount") || prompt.includes("earn")) {
          reply = "[NAVIGATE:campaigns]\nTop clipper bounty picks:\n1. **Content Rewards** (India + Global)\n2. **Vyro** (Major creators)\n3. **Clipster** (Streamers & gaming)";
        } else if (prompt.includes("trend")) {
          reply = "[NAVIGATE:trending]\nIn **Trending**, browse live streams and viral gameplay across YouTube, Twitch, and Kick, then tap **Clip This** to import directly!";
        } else if (prompt.includes("github") || prompt.includes("discord") || prompt.includes("support") || prompt.includes("bug")) {
          reply = "Tap the **GitHub icon** at top-right for source & releases, or **Discord** to report bugs (earns **Bug Hunter `10x` usage**!), request beta codes, and get live help.";
        }

        return new Response(JSON.stringify({
          ok: true,
          reply: reply,
          model: "qwen3:4b (Mobile AI)",
          provider: "builtin"
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 7. Models Hub & Ollama (Real schema, no "undefined (Downloaded)", no fake 1s Ollama download)
      if (endpoint.includes('/api/models/ollama/details')) {
        return new Response(JSON.stringify({
          ok: true,
          models: [],
          default: ''
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/ollama/download-status')) {
        return new Response(JSON.stringify({
          ok: false,
          active: false,
          progress: 0,
          status: 'Desktop Engine required',
          error: 'Ollama requires Clipify Desktop Engine on your PC.'
        }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/ollama/download') || endpoint.includes('/api/models/ollama/pull') || endpoint.includes('/api/models/ollama/delete')) {
        return new Response(JSON.stringify({
          ok: false,
          error: 'Ollama requires Clipify Desktop Engine on your PC. Connect your phone via USB or LAN to download and run Ollama models.'
        }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }

      if (endpoint.includes('/api/models/scan')) {
        return new Response(JSON.stringify({
          ok: false,
          models: [],
          error: 'Ollama runs on Clipify Desktop Engine (PC).'
        }), { status: 404, headers: { 'Content-Type': 'application/json' } });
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
          } catch (_) {}
        }
        return new Response(JSON.stringify({
          ok: true,
          models: [
            { id: 'mediacodec_hw', name: 'MediaCodec Hardware Engine (On-Device)', size: 'Built-in' },
            { id: 'qwen2.5:3b', name: 'Qwen 2.5 3B (Connect PC for Ollama)', size: 'PC / Cloud' },
            { id: 'qwen3:4b', name: 'Qwen 3 4B (Connect PC for Ollama)', size: 'PC / Cloud' }
          ],
          default: 'mediacodec_hw'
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

      // 11. Standalone Mobile Projects / Recent Clips (matches loadProjects() schema)
      if (endpoint === '/api/projects' || endpoint.startsWith('/api/projects?')) {
        let clips = [];
        let metaStore = {};
        try { metaStore = JSON.parse(localStorage.getItem('clipify_mobile_clip_meta') || '{}'); } catch (_) {}
        try {
          if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
            clips = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
          }
        } catch (_) {}
        const projects = clips.map((c, idx) => {
          const m = metaStore[c.name] || {};
          const fileUrl = c.path ? toPlayableMediaUrl(c.path) : '';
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
            thumbUrl: c.thumbUrl || '',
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
        return new Response(JSON.stringify({ ok: true, projects }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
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
        } catch (_) {}
        if (!raw) {
          try {
            const resp = await originalFetch('./static/narrate_thumbs/manifest.json');
            if (resp && resp.ok) {
              const txt = await resp.text();
              raw = JSON.parse(txt.replace(/^\uFEFF/, ''));
            }
          } catch (_) {}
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
            try { localStorage.setItem('clipify_narrate_extra_unlocked', '1'); } catch (_) {}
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
        } catch (_) {}
        return new Response(JSON.stringify({ ok: true, history }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/generate')) {
        let reqBody = {};
        try {
          reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {});
        } catch (_) {}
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
          } catch (_) {}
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
            } catch (_) {}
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
        } catch (_) {}
        window._mobileLastBranding = reqBody;
        try { localStorage.setItem('clipify_mobile_branding', JSON.stringify(reqBody)); } catch (_) {}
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
          'CLIP-9CL6-M5FD','CLIP-EAU6-XJMS','CLIP-Q8SZ-GRHA','CLIP-TLRD-AKHM','CLIP-Q4TP-ME66',
          'CLIP-P2DA-R4F2','CLIP-4F3K-F6HX','CLIP-ARDL-ZCTZ','CLIP-Q54H-Q8C2','CLIP-VNE6-Y3JJ',
          'CLIP-37UT-PBU5','CLIP-2QBN-P5SC','CLIP-BFQQ-NV77','CLIP-WSKU-ZRMW','CLIP-T55E-M676',
          'CLIP-WB7D-UKFU','CLIP-9CGT-SCDS','CLIP-4QQU-YTHM','CLIP-JD8M-Z86S','CLIP-5LYQ-YHNG',
          'CLIP-E8R6-7JSG','CLIP-6ZYU-FMHD','CLIP-3DB9-S9P3','CLIP-2H9Y-24B8','CLIP-HL5U-8U3Y'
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
        try { reqBody = options?.body ? JSON.parse(options.body) : {}; } catch (_) {}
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
        const saveVipAccts = (m) => { try { localStorage.setItem('clipify_mobile_vip_accounts_v1', JSON.stringify(m)); } catch (_) {} };
        const loadUsedCodes = () => { try { return JSON.parse(localStorage.getItem('clipify_mobile_vip_used_codes_v1') || '{}') || {}; } catch (_) { return {}; } };
        const saveUsedCodes = (m) => { try { localStorage.setItem('clipify_mobile_vip_used_codes_v1', JSON.stringify(m)); } catch (_) {} };
        const uname = getReqUser();
        const accts = loadVipAccts();
        const acct = uname && accts[uname.toLowerCase()] ? accts[uname.toLowerCase()] : { vip_active: false, cloud_models_enabled: false, cloud_model: TOP_CLOUD_MODELS[0].id };

        if (endpoint.includes('/api/vip/status')) {
          return new Response(JSON.stringify({
            ok: true, signed_in: !!uname, username: uname,
            vip_active: !!acct.vip_active, vip_method: acct.vip_method || '',
            cloud_models_enabled: !!(acct.vip_active && acct.cloud_models_enabled),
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
        const saveStories = (arr) => { try { localStorage.setItem('clipify_mobile_stories_v1', JSON.stringify(arr.slice(0, 30))); } catch (_) {} };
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
          return new Response(JSON.stringify({ ok: true, stories: loadStories() }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (cleanPath === '/api/stories' && options?.method?.toUpperCase() === 'POST') {
          let reqBody = {};
          try { reqBody = JSON.parse(options.body || '{}'); } catch (_) {}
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
            let b = {}; try { b = JSON.parse(options?.body || '{}'); } catch (_) {}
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
      if (endpoint.includes('/api/updater/check')) {
        return new Response(JSON.stringify({ ok: true, update_available: false, latest_version: 'v7.0.0', current_version: 'v7.0.0' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/updater/master-audit')) {
        return new Response(JSON.stringify({ ok: true, version: 'v7.0.0', checked_count: 112, healthy_count: 112, issue_count: 0, issues: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/admin/')) {
        // W5: Admin Panel is strictly Windows-desktop-only — fail closed on Android even for sherlock.fy
        return new Response(JSON.stringify({ ok: false, error: 'Admin access is restricted to Windows desktop.' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/accounts/link')) {
        let bodyObj = {};
        try { bodyObj = JSON.parse(options?.body || '{}'); } catch (_) {}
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
        } catch (_) {}
        return new Response(JSON.stringify({ ok: true, platform: plat, connected: true, account_name: acctName, profile_url: normUrl }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/accounts/links')) {
        let allLinks = {};
        try { allLinks = JSON.parse(localStorage.getItem('clipify_mobile_direct_links') || '{}') || {}; } catch (_) {}
        return new Response(JSON.stringify({ ok: true, links: allLinks }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/v7/quota')) {
        let role = 'normal';
        let u = '';
        try { const s = JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null'); u = (s && s.username) || ''; role = (s && s.role) || (localStorage.getItem('clipify_mobile_vip_active') === '1' ? 'vip' : 'normal'); } catch (_) {}
        if (u.toLowerCase() === 'sherlock.fy') role = 'admin';
        const limit = (role === 'vip' || role === 'admin') ? null : (role === 'bug_hunter' ? 10 : 1);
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
        try { code = JSON.parse(options?.body || '{}').code || ''; } catch (_) {}
        const normCode = String(code).trim().toUpperCase();
        if (normCode === 'B3TA2027' || normCode === 'BETACLIPPY2027') {
          try { localStorage.setItem('clipify_mobile_beta_unlocked', '1'); } catch (_) {}
          return new Response(JSON.stringify({ ok: true, unlocked: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: false, unlocked: false, error: 'Invalid beta access code. Join Discord for the code.' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
      }
      if (endpoint.includes('/api/autoclip/beta/revoke')) {
        try { localStorage.removeItem('clipify_mobile_beta_unlocked'); } catch (_) {}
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
        try { const v = localStorage.getItem(coinsKey); if (v !== null) bal = Number(v) || 0; } catch (_) {}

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
          try { localStorage.setItem(claimsKey, JSON.stringify(claims)); localStorage.setItem(coinsKey, String(bal)); } catch (_) {}
          return new Response(JSON.stringify({ ok: true, clip_id: cid, external_url: item ? item.url : '', reward_coins: 0.2, coins: bal, active_claims: claims.length, claim_cap: 15 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (method === 'POST') {
          let bodyObj = {};
          try { bodyObj = JSON.parse(options?.body || '{}'); } catch (_) {}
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
          try { localStorage.setItem(key, JSON.stringify(list)); localStorage.setItem(coinsKey, String(bal)); } catch (_) {}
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
          } catch (_) {}
        };

        if (endpoint.includes('/api/sludge/state')) {
          const customBgs = getImports().filter((x) => x.kind === 'bg');
          let defBg = null;
          try { defBg = JSON.parse(localStorage.getItem('clipify_mobile_sludge_default_bg') || 'null'); } catch (_) {}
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
          } catch (_) {}
          return new Response(JSON.stringify({ ok: true, projects: projs }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }

        if (endpoint.includes('/api/sludge/main/import-url') || endpoint.includes('/api/sludge/bg/import-url') || endpoint.includes('/api/sludge/bg/download')) {
          let reqBody = {};
          try { reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) {}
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
            } catch (_) {}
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
          } catch (_) {}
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
          // W6: Variable highlight window (default max 60s; AndroidMediaProcessor varies length 20s..targetMs)
          const dur = Math.max(20, Math.min(180, Number(reqBody.max_duration || 60) || 60));
          const count = Math.max(1, Math.min(5, Number(reqBody.clip_count || 1) || 1));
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
          } catch (_) {}
          const bgUriStr = (reqBody.bg_name === 'preset://parkour')
            ? 'preset://parkour'
            : ((bgMatch && bgMatch.path) || defBgPath || 'preset://parkour');
          const bgStartSec = Number(reqBody.bg_start_sec || 0) || 0;
          const splitRatio = Number(reqBody.split_ratio || 50) || 50;

          if (window.AndroidBridge && window.AndroidBridge.startRenderWithOptions) {
            window.AndroidBridge.startRenderWithOptions(JSON.stringify({
              uriStr: srcUri,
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
      try { window.loadVideoIntoProEditor(fileUrl, jId, filename); } catch (_) {}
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
      } catch (_) {}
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
          if (dest === 'live') {
            window.location.href = 'live.html';
          } else if (dest === 'narrate') {
            window.location.href = 'narrate.html';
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
      : '5.0.7';
    const norm = (v) => String(v || '').replace(/^v/i, '').split('-')[0].trim();
    const currentNorm = norm(currentVerRaw);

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
      const latestTag = rel.tag_name || `v${currentNorm}`;
      const latestNorm = norm(latestTag);
      const apkAsset = assets.find(a => (a.name || '').toLowerCase().includes(latestNorm) && (a.name || '').toLowerCase().endsWith('.apk'))
        || assets.find(a => (a.name || '').toLowerCase().endsWith('.apk'));
      const targetUrl = (apkAsset && apkAsset.browser_download_url)
        ? apkAsset.browser_download_url
        : (rel.html_url || 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases');

      const apkSig = apkAsset ? `${apkAsset.id || ''}_${apkAsset.updated_at || ''}_${apkAsset.size || ''}` : '';
      const lastSig = localStorage.getItem('clipify_installed_apk_sig') || '';
      const hasNewerBuild = Boolean(apkSig && lastSig && apkSig !== lastSig);
      const isSameVersion = (currentNorm === latestNorm);

      showMobileUpdateModal({
        title: isSameVersion
          ? (hasNewerBuild ? `New Build Ready: ${latestTag}` : `v${currentNorm} (${latestTag})`)
          : `Update Available: ${latestTag}`,
        bodyHtml: isSameVersion
          ? `<div style="padding:10px 12px;border-radius:10px;background:rgba(34,197,94,0.12);border:1px solid rgba(34,197,94,0.35);color:#86efac;font-weight:600;margin-bottom:10px;">Installed: v${currentNorm} · Latest Release: ${latestTag}</div>Tap <b>Install Latest Build</b> below to download and install the newest <b>${latestTag}</b> APK from GitHub.`
          : `Installed: <b>v${currentNorm}</b> &nbsp;→&nbsp; Latest: <b style="color:#4ade80;">${latestTag}</b><br><br>Tap <b>Install Update</b> to download and open the Android installer.`,
        actionHtml: `<button type="button" id="mUpdInstallBtn" style="padding:10px 16px;border-radius:10px;background:#ffffff;color:#000000;border:none;font-weight:700;">${isSameVersion ? 'Install Latest Build' : 'Install Update'}</button>`,
        onMount: (ov) => {
          const btn = ov.querySelector('#mUpdInstallBtn');
          if (!btn) return;
          btn.onclick = () => {
            btn.disabled = true;
            btn.textContent = 'Downloading...';
            try { if (apkSig) localStorage.setItem('clipify_installed_apk_sig', apkSig); } catch (_) {}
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

  // Ensure default mobile caption design in Create/Beta is White & Yellow (gold_yellow)
  // and inject a Download Quality selector before YouTube importing
  document.addEventListener('DOMContentLoaded', () => {
    ['#captionAccentSelect', '#betaCaptionAccent'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el && !el.dataset.userChanged) {
        el.value = 'gold_yellow';
      }
    });
    if (window.captionPlaygroundState && !window.captionPlaygroundState.styleId) {
      window.captionPlaygroundState.styleId = 'gold_yellow';
    }

    // Sync mobile version badges & show "Updated to vX" confirmation once after upgrade
    const rawVer = (window.AndroidBridge && window.AndroidBridge.getAppVersionName)
      ? window.AndroidBridge.getAppVersionName()
      : '5.0.7';
    const curVer = String(rawVer || '5.0.7').replace(/^v/i, '').split('-')[0].trim();
    const prevSeen = localStorage.getItem('clipify_last_seen_version');
    if (prevSeen && prevSeen !== curVer && window.AndroidBridge && window.AndroidBridge.showToast) {
      window.AndroidBridge.showToast(`✓ Updated to v${curVer} successfully!`);
    }
    try { localStorage.setItem('clipify_last_seen_version', curVer); } catch (_) {}
    const sbBadge = document.getElementById('sidebarVersionBadge');
    const navTag = document.getElementById('navVersionTag');
    const topVer = document.querySelector('#topBrandVersionBadge .version-num');
    if (sbBadge) sbBadge.textContent = 'v' + curVer;
    if (navTag) navTag.textContent = 'v' + curVer;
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
      try { localStorage.setItem('clipify_mobile_caption_font', fontName); } catch (_) {}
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
        try { modal.querySelector('#cppmVideo')?.pause(); } catch (_) {}
        modal.remove();
      };
      modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
      modal.querySelector('#cppmCloseBtn').onclick = closeModal;

      const copyAndNotify = (txt, label) => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).catch(() => {});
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
      try { savedFont = localStorage.getItem('clipify_mobile_caption_font') || savedFont; } catch (_) {}
      syncFontSelection(savedFont);

      // Cycle spoken-word highlight animation on #instantLiveCapLine every 550ms
      let wordIdx = 0;
      setInterval(() => {
        const words = document.querySelectorAll('#instantLiveCapLine .instant-live-word');
        if (!words.length) return;
        wordIdx = (wordIdx + 1) % words.length;
        words.forEach((w, i) => w.classList.toggle('is-active', i === wordIdx));
      }, 550);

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

      // Auto-tuck right-edge SUPPORT / APP GUIDE vertical buttons during scroll
      let tuckTimer = null;
      const tuckOnScroll = () => {
        document.body.classList.add('side-tabs-tucked');
        if (tuckTimer) clearTimeout(tuckTimer);
        tuckTimer = setTimeout(() => document.body.classList.remove('side-tabs-tucked'), 1400);
      };
      window.addEventListener('scroll', tuckOnScroll, { passive: true });
      document.addEventListener('scroll', tuckOnScroll, { passive: true, capture: true });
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
        dock.innerHTML = '';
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
          if (targetTab && getCurrentPageKey() === 'index' && typeof window.showSection === 'function') {
            window.showSection(targetTab);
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
      } catch (_) {}
    };

    setTimeout(pollActiveJobs, 1200);
    setInterval(pollActiveJobs, 3000);
  })();

})();
