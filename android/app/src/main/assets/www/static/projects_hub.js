/* W2: Projects Hub — 6 responsive 9:16 category tiles with keyboard & touch support */
(function () {
  'use strict';

  const CATEGORIES = [
    {
      id: 'create_instant',
      title: 'Create & Instant',
      icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>',
    },
    {
      id: 'live',
      title: 'Live Stream Clips',
      icon: '<circle cx="12" cy="12" r="3"></circle><path d="M19.07 4.93a10 10 0 0 0-14.14 0M16.24 7.76a6 6 0 0 0-8.48 0M4.93 19.07a10 10 0 0 0 14.14 0M7.76 16.24a6 6 0 0 0 8.48 0"></path>',
    },
    {
      id: 'sludge',
      title: 'Sludge Clips',
      icon: '<rect x="4" y="3" width="16" height="18" rx="2"></rect><line x1="4" y1="12" x2="20" y2="12"></line>',
    },
    {
      id: 'narrate',
      title: 'Narration',
      icon: '<path d="M12 3a5 5 0 0 0-5 5v4a5 5 0 0 0 10 0V8a5 5 0 0 0-5-5Z"></path><path d="M4 11h2a6 6 0 0 0 12 0h2"></path>',
    },
    {
      id: 'stories',
      title: 'Animated Stories',
      icon: '<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14l-4-2.5L12 19l-4-2.5L4 19V5z"></path>',
    },
    {
      id: 'ai_video',
      title: 'AI Videos',
      icon: '<rect x="2" y="5" width="15" height="14" rx="2"></rect><polygon points="17 9 22 6 22 18 17 15"></polygon>',
    },
  ];

  let activeCategory = 'all';
  let bucketData = {};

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

  function classifyProject(p) {
    const id = String(p.id || '').toLowerCase();
    const src = String(p.source || p.name || '').toLowerCase();
    const mode = String(p.mode || p.type || p.category || '').toLowerCase();
    if (id === '_stories' || mode.includes('stor')) return 'stories';
    if (id.includes('sludge') || mode.includes('sludge') || src.includes('sludge')) return 'sludge';
    if (id.includes('narrat') || mode.includes('narrat') || src.includes('narrat')) return 'narrate';
    if (id.includes('live') || mode.includes('live') || src.includes('live')) return 'live';
    if (id.includes('aiv') || mode.includes('ai_video')) return 'ai_video';
    return 'create_instant';
  }

  function resolveMedia(id, out) {
    const raw = String(out || '');
    if (!raw) return '';
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('file://') || raw.startsWith('blob:') || raw.startsWith('data:')) {
      return raw;
    }
    if (raw.startsWith('/storage/') || raw.startsWith('/sdcard/')) return 'file://' + raw;
    if (raw.startsWith('/')) {
      if (window.AndroidBridge || window.location.protocol === 'file:') {
        return (window.CLIPPY_DESKTOP_HOST || 'http://127.0.0.1:5000') + raw;
      }
      return raw;
    }
    if (typeof window.resolveClipMediaUrl === 'function') {
      return window.resolveClipMediaUrl(id, raw);
    }
    return `/media/${encodeURIComponent(id)}/${encodeURIComponent(raw)}`;
  }

  function escapeText(v) {
    return String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function fetchBuckets() {
    const buckets = {
      create_instant: [],
      live: [],
      sludge: [],
      narrate: [],
      stories: [],
      ai_video: [],
    };
    const safeJson = async (url, headers) => {
      try {
        const r = await fetch(url, { cache: 'no-store', headers: headers || {} });
        if (!r.ok) return null;
        return await r.json();
      } catch (_) {
        return null;
      }
    };

    const projPromise = (window.__clipifyProjectsCache && Array.isArray(window.__clipifyProjectsCache.projects))
      ? Promise.resolve(window.__clipifyProjectsCache)
      : safeJson('/api/projects');
    const [projRes, storyRes, aivRes, sludgeRes] = await Promise.all([
      projPromise,
      safeJson('/api/stories', { 'X-Clipify-User': getStoryUserHeader() }),
      safeJson('/api/ai-video/jobs'),
      safeJson('/api/sludge/projects'),
    ]);

    const projects = (projRes && Array.isArray(projRes.projects)) ? projRes.projects : [];
    projects.forEach((p) => {
      if (!p.outputs || !p.outputs.length) return;
      const cat = classifyProject(p);
      if (cat === 'stories') return; // populated cleanly from /api/stories below when available
      const firstOut = p.outputs[0];
      const url = resolveMedia(p.id, firstOut);
      const metaObj = (p.output_metadata && p.output_metadata[firstOut]) || {};
      const rawTs = p.dateModified || (p.created_at ? p.created_at * 1000 : 0);
      buckets[cat].push({
        id: p.id,
        output: firstOut,
        title: metaObj.title || p.name || p.source || p.id,
        description: metaObj.description || 'Generated by Clipify AI.',
        meta: `${p.outputs.length} clip(s)`,
        dateLabel: rawTs ? new Date(rawTs).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : `${p.outputs.length} clip(s)`,
        videoUrl: url,
        thumbUrl: p.thumbUrl || '',
        duration: p.duration || 30,
      });
    });

    const stories = (storyRes && Array.isArray(storyRes.stories)) ? storyRes.stories : [];
    if (stories.length) {
      stories.forEach((s) => {
        const rawVid = s.video_url || '';
        const resolvedVid = rawVid ? resolveMedia('_stories', rawVid) : '';
        const derivedThumb = s.thumb_url || s.thumbUrl || s.poster_url || (resolvedVid.includes('/media?path=') ? resolvedVid.replace('/media?path=', '/thumb?path=') : '');
        const storyTitle = s.title || s.idea || 'Animated Story';
        const storyIdea = s.idea && s.idea !== storyTitle ? `Prompt: "${s.idea}" · ` : '';
        buckets.stories.push({
          id: s.project_id || '_stories',
          storyId: s.id,
          output: s.filename || (s.id ? `${s.id}.mp4` : ''),
          title: storyTitle,
          description: `${storyIdea}${s.visual_style || s.mood || 'story'} · ${s.scene_count || 0} animated scenes`,
          meta: `${s.visual_style || s.mood || 'story'} · ${s.scene_count || 0} scenes`,
          dateLabel: s.created_at ? new Date(s.created_at * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Animated Story',
          videoUrl: resolvedVid,
          thumbUrl: derivedThumb,
        });
      });
    } else {
      // Fallback: show _stories job folder clips if /api/stories user bucket is empty
      projects.filter((p) => p.id === '_stories' && p.outputs && p.outputs.length).forEach((p) => {
        p.outputs.forEach((out) => {
          const om = (p.output_metadata && p.output_metadata[out]) || {};
          buckets.stories.push({
            id: p.id,
            storyId: out.replace(/\.mp4$/i, ''),
            output: out,
            title: om.title || out.replace(/\.mp4$/i, ''),
            description: om.description || 'Saved animated story video.',
            meta: om.mood ? `${om.mood} · ${om.scene_count || 0} scenes` : 'Saved story',
            videoUrl: resolveMedia(p.id, out),
            thumbUrl: p.thumbUrl || '',
          });
        });
      });
    }

    const aivJobs = (aivRes && Array.isArray(aivRes.jobs)) ? aivRes.jobs : [];
    aivJobs.filter((j) => j.status === 'done' && (j.video_url || j.output_path)).forEach((j) => {
      const vUrl = j.video_url || `/api/ai-video/jobs/${encodeURIComponent(j.id)}/video`;
      buckets.ai_video.push({
        id: j.id,
        title: j.prompt || j.model_id || 'AI Video',
        meta: `${j.aspect_ratio || '9:16'} · ${j.duration_sec || 0}s`,
        videoUrl: vUrl,
        thumbUrl: j.thumb_url || j.thumbUrl || '',
      });
    });

    const sludgeItems = (sludgeRes && (sludgeRes.projects || sludgeRes.items || sludgeRes.clips)) || [];
    if (Array.isArray(sludgeItems)) {
      sludgeItems.forEach((s) => {
        const vUrl = s.video_url || s.output_url || (s.outputs && s.outputs[0] && s.outputs[0].url) || '';
        const tUrl = s.thumbUrl || s.thumb_url || (s.outputs && s.outputs[0] && s.outputs[0].thumb) || (vUrl.includes('/media?path=') ? vUrl.replace('/media?path=', '/thumb?path=') : '');
        buckets.sludge.push({
          id: s.id || '',
          title: s.title || s.name || 'Sludge Clip',
          meta: s.duration_label || 'Dual-panel clip',
          videoUrl: vUrl,
          thumbUrl: tUrl,
        });
      });
    }

    return buckets;
  }

  function renderHub() {
    const grid = document.getElementById('projectsHubGrid');
    const clearBtn = document.getElementById('projectsHubClearBtn');
    const filteredWrap = document.getElementById('projectsHubFilteredWrap');
    const stdWrap = document.getElementById('projectsStandardWrap');
    const sludgeWrap = document.getElementById('projectsSludgeWrap');
    if (!grid) return;

    if (clearBtn) clearBtn.style.display = activeCategory === 'all' ? 'none' : 'inline-flex';

    grid.innerHTML = CATEGORIES.map((cat) => {
      const items = bucketData[cat.id] || [];
      const latest = items[0];
      const isAct = activeCategory === cat.id;
      const fallbackBg = `<div class="proj-hub-empty-bg"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${cat.icon}</svg></div>`;
      const posterHtml = (latest && latest.thumbUrl)
        ? `${fallbackBg}<img class="proj-hub-poster" src="${escapeText(latest.thumbUrl)}" alt="" loading="lazy" decoding="async" onerror="this.remove();">`
        : fallbackBg;
      return `
        <button type="button" class="proj-hub-tile${isAct ? ' active' : ''}" data-hub-cat="${cat.id}" aria-pressed="${isAct ? 'true' : 'false'}">
          ${posterHtml}
          <div class="proj-hub-scrim"></div>
          <div class="proj-hub-meta">
            <span class="proj-hub-title">${escapeText(cat.title)}</span>
            <span class="proj-hub-count">${items.length === 0 ? 'Empty' : `${items.length} ${items.length === 1 ? 'item' : 'items'}`}</span>
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.proj-hub-tile').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.getAttribute('data-hub-cat');
        activeCategory = (activeCategory === cat) ? 'all' : cat;
        renderHub();
      });
    });

    // Toggle filtered category list vs default existing list (keeping Editor untouched below!)
    if (!filteredWrap) return;
    if (activeCategory === 'all') {
      filteredWrap.style.display = 'none';
      if (stdWrap) stdWrap.style.display = '';
      if (sludgeWrap) sludgeWrap.style.display = 'none';
      return;
    }

    if (activeCategory === 'sludge' && sludgeWrap && sludgeWrap.innerHTML.trim() && !(bucketData.sludge || []).length) {
      filteredWrap.style.display = 'none';
      if (stdWrap) stdWrap.style.display = 'none';
      sludgeWrap.style.display = '';
      return;
    }

    const items = bucketData[activeCategory] || [];
    const catMeta = CATEGORIES.find((c) => c.id === activeCategory);
    if (stdWrap) stdWrap.style.display = 'none';
    if (sludgeWrap) sludgeWrap.style.display = 'none';
    filteredWrap.style.display = 'block';
    if (!items.length) {
      filteredWrap.innerHTML = `<div class="empty-state" style="padding:28px 16px;text-align:center;border:1px dashed #262626;border-radius:12px;">No projects in <strong>${escapeText(catMeta ? catMeta.title : activeCategory)}</strong> yet.</div>`;
      return;
    }
    const hubLimit = window._projHubLimit || 18;
    const shownItems = items.slice(0, hubLimit);
    filteredWrap.innerHTML = `<div class="proj-hub-filtered-list">${shownItems.map((it, idx) => `
      <article class="proj-row" data-hub-idx="${idx}">
        <div class="proj-row-date">
          <span>${escapeText(it.dateLabel || it.meta || 'Recent Clip')}</span>
          <span>${escapeText(catMeta ? catMeta.title : activeCategory)}</span>
        </div>
        <div class="proj-row-main">
          <div class="proj-row-media" role="button" tabindex="0" data-act="preview">
            ${it.thumbUrl
              ? `<img src="${escapeText(it.thumbUrl)}" loading="lazy" decoding="async" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.opacity='0.2';"><div class="proj-row-play"><span>▶</span></div>`
              : (it.videoUrl
                  ? `<video muted playsinline preload="metadata" src="${escapeText(it.videoUrl)}#t=0.5" style="width:100%;height:100%;object-fit:cover;display:block;"></video><div class="proj-row-play"><span>▶</span></div>`
                  : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#52525b;">✦</div>`)}
          </div>
          <div class="proj-row-info">
            <div class="proj-copy-block">
              <div class="proj-row-title">${escapeText(it.title)}</div>
              <button type="button" class="proj-copy-btn" data-act="copy-title">Copy</button>
            </div>
            <div class="proj-copy-block">
              <div class="proj-row-desc">${escapeText(it.description || it.meta || 'Generated by Clipify AI.')}</div>
              <button type="button" class="proj-copy-btn" data-act="copy-desc">Copy</button>
            </div>
          </div>
        </div>
        <div class="proj-row-actions">
          <button type="button" class="proj-act-btn primary" data-act="edit">Edit</button>
          ${it.videoUrl ? `<a class="proj-act-btn" href="${escapeText(it.videoUrl)}${it.videoUrl.includes('?') ? '&' : '?'}download=1" download>Save</a>` : `<button type="button" class="proj-act-btn" disabled>Save</button>`}
          <button type="button" class="proj-act-btn" data-act="publish">Publish</button>
          <button type="button" class="proj-act-btn danger" data-act="delete">Delete</button>
        </div>
      </article>
      <hr class="proj-row-divider">
    `).join('')}${items.length > shownItems.length ? `<button type="button" class="proj-act-btn" id="projHubMoreBtn" style="width:100%;height:40px;margin:10px 0 6px;border-radius:10px;">Show more (${items.length - shownItems.length} remaining)</button>` : ''}</div>`;
    filteredWrap.querySelector('#projHubMoreBtn')?.addEventListener('click', () => {
      window._projHubLimit = hubLimit + 24;
      renderHub();
    });

    filteredWrap.querySelectorAll('.proj-row').forEach((row) => {
      const item = items[Number(row.dataset.hubIdx)];
      if (!item) return;
      const copyText = (txt, btn) => {
        try { navigator.clipboard?.writeText(String(txt || '')); } catch (_) {}
        const o = btn.textContent;
        btn.textContent = '✓';
        if (window.AndroidBridge && window.AndroidBridge.showToast) window.AndroidBridge.showToast('Copied to clipboard');
        setTimeout(() => { btn.textContent = o; }, 1200);
      };
      row.querySelector('[data-act="copy-title"]')?.addEventListener('click', (e) => copyText(item.title, e.currentTarget));
      row.querySelector('[data-act="copy-desc"]')?.addEventListener('click', (e) => copyText(item.description || item.meta || '', e.currentTarget));
      row.querySelector('[data-act="preview"]')?.addEventListener('click', () => {
        if (typeof window.openClipifyProjectPreviewModal === 'function' && item.videoUrl) {
          window.openClipifyProjectPreviewModal({
            projectId: item.id,
            output: item.output || item.videoUrl,
            title: item.title,
            description: item.description || item.meta || '',
            url: item.videoUrl,
            duration: item.duration || 30,
          });
        } else if (typeof window.selectReview === 'function' && item.id && (item.output || item.videoUrl)) {
          window.selectReview(item.id, item.output || item.videoUrl);
        }
      });
      row.querySelector('[data-act="edit"]')?.addEventListener('click', () => {
        if (typeof window.selectReview === 'function' && item.id && (item.output || item.videoUrl)) {
          window.selectReview(item.id, item.output || item.videoUrl);
        }
      });
      row.querySelector('[data-act="publish"]')?.addEventListener('click', () => {
        if (typeof window.openPublishModal === 'function') {
          window.openPublishModal(item.id, item.output || item.videoUrl || 'short_01.mp4', item.title || '', item.description || '');
        }
      });
      row.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        if (item.storyId) {
          if (!confirm('Delete this animated story?')) return;
          const r = await fetch(`/api/stories/${encodeURIComponent(item.storyId)}`, {
            method: 'DELETE',
            headers: { 'X-Clipify-User': getStoryUserHeader() },
          });
          if (r.ok) {
            if (window.invalidateClipifyProjectsCache) window.invalidateClipifyProjectsCache();
            await refreshProjectsHub(true);
            if (typeof window.loadProjects === 'function') window.loadProjects();
          }
          return;
        }
        if (!confirm('Move this project to Recently deleted?')) return;
        const r = await fetch(`/api/projects/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        if (r.ok) {
          await refreshProjectsHub();
          if (typeof window.loadProjects === 'function') window.loadProjects();
        }
      });
    });
  }

  let _hubFetchedAt = 0;
  async function refreshProjectsHub(force = false) {
    if (!force && (Date.now() - _hubFetchedAt) < 12000 && Object.keys(bucketData).length) {
      renderHub();
      return;
    }
    bucketData = await fetchBuckets();
    _hubFetchedAt = Date.now();
    renderHub();
  }

  function initProjectsHub() {
    const clearBtn = document.getElementById('projectsHubClearBtn');
    if (clearBtn && !clearBtn.dataset.bound) {
      clearBtn.dataset.bound = '1';
      clearBtn.addEventListener('click', () => { activeCategory = 'all'; renderHub(); });
    }
    const refreshBtn = document.getElementById('refreshProjects');
    if (refreshBtn && !refreshBtn.dataset.hubBound) {
      refreshBtn.dataset.hubBound = '1';
      refreshBtn.addEventListener('click', () => {
        if (window.invalidateClipifyProjectsCache) window.invalidateClipifyProjectsCache();
        refreshProjectsHub(true);
      });
    }
    // Only fetch eagerly if the user opened directly on #projects / #editor
    const h = (window.location.hash || '').slice(1).toLowerCase();
    if (h === 'projects' || h === 'editor') {
      refreshProjectsHub(false);
    }
  }

  window.initProjectsHub = initProjectsHub;
  window.refreshProjectsHub = refreshProjectsHub;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProjectsHub);
  } else {
    initProjectsHub();
  }
})();
