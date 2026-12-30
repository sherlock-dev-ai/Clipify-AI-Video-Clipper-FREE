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

      // Try desktop bridge connection asynchronously if available
      if (window.AndroidBridge && (window.AndroidBridge.callApiAsync || window.AndroidBridge.callApi)) {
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

      window.onMobileImportProgress = function (progress, stage, filePath, title, err) {
        const pct = Math.max(0, Math.min(100, Number(progress) || 0));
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
              const fUrl = filePath.startsWith('file://') ? filePath : ('file://' + filePath);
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
        const fileUrl = hasOutput ? (outputPath.startsWith('file://') ? outputPath : 'file://' + outputPath) : '';
        let allOutputs = [];
        try {
          const parsedOuts = outputsJson ? JSON.parse(outputsJson) : [];
          if (Array.isArray(parsedOuts) && parsedOuts.length > 0) allOutputs = parsedOuts;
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
        if (window.AndroidBridge && window.AndroidBridge.startYouTubeImportWithQuality) {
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
        const dur = Math.max(5, Math.min(180, Number(reqBody.max_duration || reqBody.duration || 30)));
        const isSplit = reqBody.layout === 'split' || reqBody.split_screen === '1' || reqBody.gaming_split === '1';
        const layoutMode = isSplit ? 'split' : 'center';
        const captionsOn = reqBody.captions !== 'no' && reqBody.disable_captions !== '1' && reqBody.captions_enabled !== '0';
        const count = Math.max(1, Math.min(10, Number(reqBody.clips || reqBody.clips_count || reqBody.num_clips || 1)));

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
            textOverlayText: textOverlayText,
            textOverlayX: textOverlayX,
            textOverlayY: textOverlayY,
            textOverlaySize: textOverlaySize,
            textOverlayColor: textOverlayColor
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

        const count = Math.max(1, Math.min(10, Number(reqBody.clips || reqBody.clips_count || reqBody.num_clips || 1)));
        const pgState = window.captionPlaygroundState || {};
        if (window.AndroidBridge && window.AndroidBridge.startRenderWithOptions) {
          window.AndroidBridge.startRenderWithOptions(JSON.stringify({
            uriStr: srcUri,
            durationSec: dur,
            layout: reqBody.layout || 'center',
            captionsEnabled: reqBody.captions !== 'no',
            clipsCount: count,
            maxHeight: parseInt(window._mobileSelectedImportQuality || '4320', 10) || 4320,
            captionStyle: pgState.styleId || 'dynamic',
            captionFont: document.getElementById('fontSelect')?.value || 'Montserrat Extra Bold',
            captionSize: pgState.fontSize || 44,
            captionYPct: pgState.yPercent || 75,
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
          } catch (_) {}
        }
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

        let reply = "I'm here to help you create viral Shorts in Clipify AI v6.0.15! You can use the **Pro Video Editor**, pick from **8 Multi-Color Caption Styles & 13+ Fonts**, clip from **Trending**, or import YouTube/local videos.";
        if (prompt.includes("new") || prompt.includes("6.0.15") || prompt.includes("latest") || prompt.includes("feature")) {
          reply = "✨ **What's New in Clipify AI v6.0.15 (Desktop & Mobile):**\n1. 🎬 **Pro Video Editor & Visual Cropper** (`Beta` tab): Trim, Split, Delete Left/Right, Visual Crop, Aspect Ratios (9:16, 16:9, 1:1, 4:5), Rotate/Flip, Filters (Vivid, B&W, Warm, Cool, Cinema), Text Overlay & Captions.\n2. 🎨 **Dynamic Multi-Color Captions & 13+ Font Styles**: Choose from 8 styles (Dynamic Multi-Color, Hormozi, Retro, Cyan, etc.) and 13+ fonts in Create Studio.\n3. 🚀 **Unified Create UI**: Quality selector (4K/1080p/720p), Upscale quality, Hindi/Hinglish & 10+ languages, and on-device Media3 rendering.";
        } else if (prompt.includes("pro") || prompt.includes("editor") || prompt.includes("crop") || prompt.includes("filter") || prompt.includes("trim") || prompt.includes("split")) {
          reply = "[NAVIGATE:beta]\nI've opened the **Pro Video Editor & Visual Cropper**! You can upload/import a video, trim or split segments, apply Visual Crop or aspect ratios (9:16, 16:9, 1:1, 4:5), rotate/flip, add filters (Vivid, B&W, Warm, Cool, Cinema), and export directly to your Gallery.";
        } else if (prompt.includes("font") || prompt.includes("style") || prompt.includes("color") || prompt.includes("multi-color")) {
          reply = "[NAVIGATE:create]\nIn **Create Studio**, scroll to **Caption font** (13+ fonts like Montserrat Extra Bold, Impact, Georgia, Courier, or No Captions) and **Choose Caption Design** (8 styles including Dynamic Multi-Color Viral Mix, Hormozi, Cyan Pop, and Retro). You can also drag and resize captions on the 9:16 preview stage!";
        } else if (prompt.includes("campaign") || prompt.includes("bount") || prompt.includes("earn")) {
          reply = "[NAVIGATE:campaigns]\nTop picks for clipper bounties:\n1. 🏆 **Content Rewards** (#1 Pick: India + International, pays per view)\n2. 🥈 **Vyro** (Major creators, MrBeast ecosystem)\n3. 🥉 **Clipster** (Worldwide streamers & gaming)";
        } else if (prompt.includes("caption") || prompt.includes("disable")) {
          reply = "You can disable captions anytime by selecting **🚫 No Captions (Clean Footage)** in the Caption font menu in Create Studio!";
        } else if (prompt.includes("trend")) {
          reply = "[NAVIGATE:trending]\nIn **Trending**, browse live streams and viral gameplay across YouTube, Twitch, and Kick, then tap **Clip This** to import directly into Create Studio!";
        } else if (prompt.includes("huh") || prompt.includes("what")) {
          reply = "I'm your Clipify AI v6.0.15 assistant! Pick a video from your gallery, choose one from Trending, or paste a YouTube URL to generate a 9:16 Short or edit in Pro Video Editor.";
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
        try {
          if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
            clips = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
          }
        } catch (_) { }
        const projects = clips.map((c, idx) => {
          const fileUrl = c.path && c.path.startsWith('file://') ? c.path : ('file://' + c.path);
          return {
            id: 'mobile_proj_' + idx + '_' + (c.dateModified || Date.now()),
            name: c.name || ('Clipify Short ' + (idx + 1)),
            source: c.name || 'Mobile Short',
            status: 'done',
            outputs: c.path ? [fileUrl] : [],
            output_metadata: c.path ? {
              [fileUrl]: {
                title: (c.name || 'Clipify Short').replace(/\.mp4$/i, ''),
                description: `${c.formattedSize || 'MP4'} · Saved in Movies/ClipifyAI`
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

      // 13. Standalone Mobile Narrate Voices, Clips, Preview & Generate (matching Windows narrate clips & narrate download)
      const MOBILE_BG_CLIPS = [
        { id: 'win_mc_parkour_63', name: 'Minecraft Parkour Vertical 63', duration: 780, duration_label: '13:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/mc_parkour_63.jpg', path: './static/narrate_thumbs/mc_parkour_63.jpg' },
        { id: 'win_gta5_stunts_27', name: 'GTA 5 - Jump Stunts EP.27', duration: 600, duration_label: '10:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/gta5_stunts_27.jpg', path: './static/narrate_thumbs/gta5_stunts_27.jpg' },
        { id: 'win_mc_blockvista_4k', name: 'Minecraft Parkour (4K BlockVista)', duration: 480, duration_label: '8:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/mc_blockvista_4k.jpg', path: './static/narrate_thumbs/mc_blockvista_4k.jpg' },
        { id: 'win_mc_majeey_2k', name: 'MINECRAFT PARKOUR 2K (Majeey)', duration: 420, duration_label: '7:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/mc_majeey_2k.jpg', path: './static/narrate_thumbs/mc_majeey_2k.jpg' }
      ];
      const EXTRA_BG_CLIPS = [
        { id: 'win_tiktok_parkour_35', name: 'TikTok Format Minecraft Parkour 1440p 60FPS', duration: 600, duration_label: '10:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/tiktok_parkour_35.jpg', path: './static/narrate_thumbs/tiktok_parkour_35.jpg' },
        { id: 'win_vert_parkour_11', name: 'Vertical Minecraft Parkour 5 Min', duration: 300, duration_label: '5:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/vert_parkour_11.jpg', path: './static/narrate_thumbs/vert_parkour_11.jpg' },
        { id: 'win_vidssave_parkour_2k', name: 'Minecraft Parkour Gameplay 2K', duration: 480, duration_label: '8:00 · Gameplay', width: 1080, height: 1920, thumbnail_url: './static/narrate_thumbs/vidssave_parkour_2k.jpg', path: './static/narrate_thumbs/vidssave_parkour_2k.jpg' }
      ];

      if (endpoint.includes('/api/narrate/voices')) {
        const voices = [
          { id: 'android_en_us_male', name: 'Marcus (Deep Narrator)', category: 'Creator', language: 'English (US)', gender: 'Male', engine: 'Android TTS' },
          { id: 'android_en_us_female', name: 'Aria (Crisp Storyteller)', category: 'Story', language: 'English (US)', gender: 'Female', engine: 'Android TTS' },
          { id: 'android_en_gb_male', name: 'Oliver (Documentary)', category: 'Documentary', language: 'English (UK)', gender: 'Male', engine: 'Android TTS' },
          { id: 'android_hi_in_male', name: 'Aarav (Hindi / Hinglish)', category: 'Regional', language: 'Hindi (IN)', gender: 'Male', engine: 'Android TTS' }
        ];
        return new Response(JSON.stringify({ ok: true, voices }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/videos')) {
        const baseList = window._mobileNarrateExtraUnlocked ? MOBILE_BG_CLIPS.concat(EXTRA_BG_CLIPS) : MOBILE_BG_CLIPS;
        const videos = baseList.map(c => Object.assign({}, c));
        try {
          if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
            const localClips = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
            localClips.forEach((c, idx) => {
              const fileUrl = c.path && c.path.startsWith('file://') ? c.path : ('file://' + c.path);
              videos.unshift({
                id: 'local_' + idx + '_' + (c.name || 'clip'),
                name: (c.name || 'Mobile Short').replace(/\.mp4$/i, ''),
                duration: 30,
                duration_label: c.formattedSize || 'MP4 Short',
                width: 720,
                height: 1280,
                generated: true,
                path: fileUrl,
                thumbnail_url: fileUrl + '#t=0.5'
              });
            });
          }
        } catch (_) {}
        return new Response(JSON.stringify({ ok: true, videos }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/download-extra-status')) {
        const st = window._mobileNarrateExtraState || { status: 'idle', progress: 0, current_file: '', downloaded_count: 0, total_count: EXTRA_BG_CLIPS.length };
        return new Response(JSON.stringify({ ok: true, state: st }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/download-extra')) {
        window._mobileNarrateExtraState = { status: 'downloading', progress: 25, current_file: EXTRA_BG_CLIPS[0].name, downloaded_count: 1, total_count: EXTRA_BG_CLIPS.length };
        setTimeout(() => {
          window._mobileNarrateExtraState = { status: 'downloading', progress: 65, current_file: EXTRA_BG_CLIPS[1].name, downloaded_count: 2, total_count: EXTRA_BG_CLIPS.length };
        }, 700);
        setTimeout(() => {
          window._mobileNarrateExtraUnlocked = true;
          window._mobileNarrateExtraState = { status: 'completed', progress: 100, current_file: 'Ready!', downloaded_count: EXTRA_BG_CLIPS.length, total_count: EXTRA_BG_CLIPS.length };
        }, 1500);
        return new Response(JSON.stringify({ ok: true, started: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/random-script') || endpoint.includes('/api/narrate/script') || endpoint.includes('/api/narrate/improve')) {
        let reqBody = {};
        try { reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {}); } catch (_) {}
        const starters = [
          "Nobody believed what happened when I opened that door at 3 AM. The hallway was completely silent, except for a faint ticking sound coming from inside the wall.",
          "Here is the one editing trick that took my Shorts from 200 views to 2 million in 48 hours. Watch the first 1.5 seconds closely.",
          "I tried surviving 100 days in hardcore mode with only one heart—and what happened on day 47 almost ended the entire run."
        ];
        const txt = (reqBody.script || '').trim();
        const outScript = txt
          ? (txt.endsWith('.') ? txt : txt + '.') + ' Wait until you see the final twist!'
          : (reqBody.prompt ? `${reqBody.prompt.trim()} — here is the shocking part nobody talks about until the very end.` : starters[Math.floor(Math.random() * starters.length)]);
        return new Response(JSON.stringify({ ok: true, script: outScript, improved: outScript, used_ai: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/upload') || endpoint.includes('/api/narrate/library')) {
        return new Response(JSON.stringify({ ok: true, videos: MOBILE_BG_CLIPS, video_id: MOBILE_BG_CLIPS[0].id }), {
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
              const fileUrl = c.path && c.path.startsWith('file://') ? c.path : ('file://' + c.path);
              history.push({
                id: 'hist_' + idx + '_' + (c.dateModified || Date.now()),
                title: (c.name || 'Clipify Short').replace(/\.mp4$/i, ''),
                duration: 30,
                voice: 'Mobile Studio',
                url: fileUrl
              });
            });
          }
        } catch (_) {}
        return new Response(JSON.stringify({ ok: true, history }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/preview-voice')) {
        if (window.AndroidBridge && window.AndroidBridge.speakText) {
          window.AndroidBridge.speakText('Welcome to Clipify AI Narrate Studio. Your story sounds crisp and ready.');
        }
        return new Response(JSON.stringify({ ok: true, use_native_tts: true, url: '' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/generate')) {
        let reqBody = {};
        try {
          reqBody = typeof options.body === 'string' ? JSON.parse(options.body) : (options.body || {});
        } catch (_) {}
        let targetPath = window._lastAndroidUri || '';
        if (reqBody.video && String(reqBody.video).startsWith('yt_')) {
          targetPath = `https://www.youtube.com/watch?v=${String(reqBody.video).slice(3)}`;
        } else {
          try {
            if (window.AndroidBridge && window.AndroidBridge.getRecentProjectsJson) {
              const localClips = JSON.parse(window.AndroidBridge.getRecentProjectsJson() || '[]');
              const match = localClips.find((c, idx) => ('local_' + idx + '_' + (c.name || 'clip')) === reqBody.video);
              if (match && match.path) targetPath = match.path;
              else if (!targetPath && localClips[0]?.path) targetPath = localClips[0].path;
            }
          } catch (_) {}
        }
        const nId = 'mobile_narrate_' + Date.now();
        window._activeNarrateJob = {
          ok: true,
          job_id: nId,
          status: 'running',
          progress: 8,
          stage: 'Rendering narrated Short...',
          detail: 'Hardware Media3 MP4 export',
          output: '',
          duration: 30,
          metadata: { title: (reqBody.script || 'Narrated Short').slice(0, 48) }
        };
        if (window.AndroidBridge && window.AndroidBridge.startRenderWithCount) {
          try { window.AndroidBridge.startRenderWithCount(targetPath, 30, 'center', true, 1); } catch (_) {}
        } else if (window.AndroidBridge && window.AndroidBridge.startRender) {
          try { window.AndroidBridge.startRender(targetPath, 30, 'center', true); } catch (_) {}
        }
        return new Response(JSON.stringify({ ok: true, job_id: nId }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (endpoint.includes('/api/narrate/status/')) {
        const cur = window._activeNarrateJob || { ok: true, status: 'done', progress: 100, output: '' };
        if (window._activeMobileRenderJob) {
          cur.progress = window._activeMobileRenderJob.progress || cur.progress;
          cur.stage = window._activeMobileRenderJob.stage || cur.stage;
          if (window._activeMobileRenderJob.status === 'done') {
            cur.status = 'done';
            cur.output = window._activeMobileRenderJob.outputs?.[0] || '';
            const pv = document.getElementById('narratePreview');
            if (pv && cur.output) { pv.src = cur.output; pv.load(); }
          }
        }
        return new Response(JSON.stringify(cur), {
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
      // Pass Global Chat & Account Profile API routes straight through to the live backend (LAN / adb reverse)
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
        if (src === 'playstore') {
          return new Response(JSON.stringify({
            ok: true,
            update_source: 'playstore',
            current_version: curVer,
            latest_version: curVer,
            update_available: false,
            release_url: 'market://details?id=dev.sherlock.clipify',
            fallback_url: 'https://play.google.com/store/apps/details?id=dev.sherlock.clipify',
            release_name: 'Google Play Store Update'
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        try {
          const gh = await fetch('https://api.github.com/repos/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest', { cache: 'no-store' });
          if (gh.ok) {
            const rel = await gh.json();
            const latestTag = String(rel.tag_name || curVer).trim();
            const norm = (v) => String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
            const c = norm(curVer), l = norm(latestTag);
            let avail = false;
            for (let i = 0; i < Math.max(c.length, l.length); i++) {
              if ((l[i] || 0) > (c[i] || 0)) { avail = true; break; }
              if ((l[i] || 0) < (c[i] || 0)) break;
            }
            return new Response(JSON.stringify({
              ok: true,
              update_source: 'github',
              current_version: curVer,
              latest_version: latestTag,
              update_available: avail,
              release_url: rel.html_url || 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest',
              release_name: rel.name || latestTag,
              body: rel.body || ''
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
        } catch (_) {}
        return new Response(JSON.stringify({
          ok: true,
          update_source: 'github',
          current_version: curVer,
          latest_version: curVer,
          update_available: false,
          release_url: 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/latest'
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
          <button type="button" class="mobile-drawer-item" data-drawer-action="game-stilt">
            <span class="drawer-icon">🦩</span>
            <span class="drawer-copy"><b>Stilt Walker</b><small>Balance &amp; walk on wooden stilts</small></span>
            <span class="drawer-pill" style="background:rgba(121,201,71,0.2);color:#bbf7d0;border:1px solid rgba(121,201,71,0.4);">NEW</span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="game-forest">
            <span class="drawer-icon">🌲</span>
            <span class="drawer-copy"><b>Forest Runner</b><small>Jump over woodland hazards</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="connect-pc">
            <span class="drawer-icon">🖥️</span>
            <span class="drawer-copy"><b>Connect PC (Ollama AI)</b><small>Use your laptop/PC Ollama models &amp; GPU</small></span>
            <span class="drawer-pill purple">PC</span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="clear-cache">
            <span class="drawer-icon">🗑️</span>
            <span class="drawer-copy"><b>Clear Cache</b><small>Free temp video &amp; WebView cache</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-nav="models">
            <span class="drawer-icon">⚡</span>
            <span class="drawer-copy"><b>AI Models</b><small>Cloud Hugging Face &amp; PC Ollama</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-nav="guide">
            <span class="drawer-icon">✨</span>
            <span class="drawer-copy"><b>App Guide</b><small>Interactive Studio walkthrough</small></span>
          </button>
          <button type="button" class="mobile-drawer-item" data-drawer-action="discord-community">
            <span class="drawer-icon">💬</span>
            <span class="drawer-copy"><b>Discord Server</b><small>Community, help &amp; updates</small></span>
          </button>
          <a class="mobile-drawer-item" href="https://github.com/sherlock-dev-ai" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit;">
            <span class="drawer-icon">↗</span>
            <span class="drawer-copy"><b>GitHub</b><small>Releases &amp; source code</small></span>
          </a>
        </div>`;
      document.body.appendChild(backdrop);
      document.body.appendChild(sheet);

      sheet.querySelector('.mobile-drawer-close').onclick = window.closeMobileMoreDrawer;
      sheet.querySelectorAll('[data-drawer-action="game-stilt"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.openClipifyMiniGame === 'function') window.openClipifyMiniGame('stilt');
          else window.location.href = 'index.html#stilt';
        });
      });
      sheet.querySelectorAll('[data-drawer-action="game-forest"]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.closeMobileMoreDrawer();
          if (typeof window.openClipifyMiniGame === 'function') window.openClipifyMiniGame('forest');
          else window.location.href = 'index.html#forest';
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
    'montserrat extra bold': "'Montserrat', 'Arial Black', sans-serif",
    'montserrat black': "'Montserrat', 'Arial Black', sans-serif",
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
    'poppins': "'Poppins', sans-serif",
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
          <button type="button" id="mSelClose" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#fff;width:30px;height:30px;border-radius:8px;font-size:15px;">✕</button>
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
      if (mappedFont) leftSpan.style.fontFamily = mappedFont;

      const rightWrap = document.createElement('span');
      rightWrap.style.cssText = 'display:flex;align-items:center;gap:8px;flex-shrink:0;';
      if (isFontSelect && opt.value !== 'none') {
        const previewAa = document.createElement('span');
        previewAa.textContent = 'Aa';
        previewAa.style.cssText = `padding:2px 8px;border-radius:6px;font-size:13px;border:1px solid ${selected ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.18)'};font-weight:${isBoldFont ? '900' : '700'};`;
        if (mappedFont) previewAa.style.fontFamily = mappedFont;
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
        border: 1px solid rgba(129, 140, 248, 0.5) !important;
        background: rgba(129, 140, 248, 0.08) !important;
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
        z-index: 99990 !important;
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
        z-index: 99995 !important;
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
        background: rgba(129, 140, 248, 0.2) !important;
        color: #a5b4fc !important;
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
        ov.style.cssText = 'position:fixed;inset:0;z-index:100002;background:rgba(5,5,9,0.92);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;';
        ov.innerHTML = `
          <div style="width:100%;max-width:410px;background:#0e0f14;border:1px solid rgba(255,255,255,0.15);border-radius:20px;padding:18px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.85);">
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
            <div style="background:#14141a;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:14px;margin-bottom:14px;text-align:center;">
              <svg viewBox="0 0 280 70" width="100%" height="64" style="max-width:260px;">
                <rect x="10" y="10" width="44" height="50" rx="8" fill="#18181f" stroke="#818cf8" stroke-width="2"/>
                <text x="32" y="40" text-anchor="middle" fill="#fff" font-size="18">📱</text>
                <line x1="64" y1="35" x2="210" y2="35" stroke="#818cf8" stroke-width="2" stroke-dasharray="5 4"/>
                <circle cx="137" cy="35" r="14" fill="#18181f" stroke="#10b981" stroke-width="2"/>
                <text x="137" y="40" text-anchor="middle" fill="#10b981" font-size="11" font-weight="bold">AI</text>
                <rect x="216" y="12" width="54" height="42" rx="6" fill="#18181f" stroke="#a1a1aa" stroke-width="2"/>
                <line x1="208" y1="58" x2="276" y2="58" stroke="#a1a1aa" stroke-width="3" stroke-linecap="round"/>
                <text x="243" y="38" text-anchor="middle" fill="#fff" font-size="18">💻</text>
              </svg>
              <div style="font-size:12px;color:#a1a1aa;line-height:1.45;margin-top:6px;text-align:left;">
                <b>1.</b> Start <b>Clipify AI</b> &amp; <b>Ollama</b> on your Windows PC.<br>
                <b>2.</b> Connect phone &amp; PC to the same Wi-Fi (or USB <code style="color:#c7d2fe;">adb reverse tcp:5000 tcp:5000</code>).<br>
                <b>3.</b> Enter your PC IP (e.g. <code style="color:#c7d2fe;">http://192.168.1.10:5000</code>) below.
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

})();
