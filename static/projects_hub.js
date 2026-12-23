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
        if (parsed && parsed.username) return String(parsed.username);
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

    const [projRes, storyRes, aivRes, sludgeRes] = await Promise.all([
      safeJson('/api/projects'),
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
      const url = `/media/${encodeURIComponent(p.id)}/${encodeURIComponent(firstOut)}`;
      buckets[cat].push({
        id: p.id,
        title: (p.output_metadata && p.output_metadata[firstOut] && p.output_metadata[firstOut].title) || p.name || p.source || p.id,
        meta: `${p.outputs.length} clip(s)`,
        videoUrl: url,
      });
    });

    const stories = (storyRes && Array.isArray(storyRes.stories)) ? storyRes.stories : [];
    if (stories.length) {
      stories.forEach((s) => {
        buckets.stories.push({
          id: s.id,
          title: s.idea || s.title || 'Animated Story',
          meta: `${s.visual_style || 'story'} · ${s.scene_count || 0} scenes`,
          videoUrl: s.video_url || '',
        });
      });
    } else {
      // Fallback: show _stories job folder clips if /api/stories user bucket is empty
      projects.filter((p) => p.id === '_stories' && p.outputs && p.outputs.length).forEach((p) => {
        p.outputs.forEach((out, idx) => {
          buckets.stories.push({
            id: `${p.id}_${idx}`,
            title: (p.output_metadata && p.output_metadata[out] && p.output_metadata[out].title) || out.replace(/\.mp4$/i, ''),
            meta: 'Saved story',
            videoUrl: `/media/${encodeURIComponent(p.id)}/${encodeURIComponent(out)}`,
          });
        });
      });
    }

    const aivJobs = (aivRes && Array.isArray(aivRes.jobs)) ? aivRes.jobs : [];
    aivJobs.filter((j) => j.status === 'done' && (j.video_url || j.output_path)).forEach((j) => {
      buckets.ai_video.push({
        id: j.id,
        title: j.prompt || j.model_id || 'AI Video',
        meta: `${j.aspect_ratio || '9:16'} · ${j.duration_sec || 0}s`,
        videoUrl: j.video_url || `/api/ai-video/jobs/${encodeURIComponent(j.id)}/video`,
      });
    });

    const sludgeItems = (sludgeRes && (sludgeRes.projects || sludgeRes.items || sludgeRes.clips)) || [];
    if (Array.isArray(sludgeItems)) {
      sludgeItems.forEach((s) => {
        buckets.sludge.push({
          id: s.id || '',
          title: s.title || s.name || 'Sludge Clip',
          meta: s.duration_label || 'Dual-panel clip',
          videoUrl: s.video_url || s.output_url || '',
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
      const posterHtml = (latest && latest.videoUrl)
        ? `<video class="proj-hub-poster" muted playsinline preload="none" data-src="${escapeText(latest.videoUrl)}#t=0.5"></video>`
        : `<div class="proj-hub-empty-bg"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${cat.icon}</svg></div>`;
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

    // Lazy-load poster previews when visible
    grid.querySelectorAll('video[data-src]').forEach((v) => {
      const src = v.getAttribute('data-src');
      if (!src) return;
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries, obs) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              v.src = src;
              v.preload = 'metadata';
              obs.disconnect();
            }
          });
        }, { rootMargin: '120px' });
        io.observe(v);
      } else {
        v.src = src;
      }
    });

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
    filteredWrap.innerHTML = `<div class="proj-hub-filtered-list">${items.map((it) => `
      <article class="proj-hub-item-card">
        ${it.videoUrl ? `<video controls playsinline preload="metadata" src="${escapeText(it.videoUrl)}"></video>` : ''}
        <div class="proj-hub-item-body">
          <div style="font-size:0.84rem;font-weight:700;color:#fafafa;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeText(it.title)}</div>
          <div style="font-size:0.72rem;color:#a3a3a3;font-family:ui-monospace,monospace;">${escapeText(it.meta)}</div>
          ${it.videoUrl ? `<a href="${escapeText(it.videoUrl)}${it.videoUrl.includes('?') ? '&' : '?'}download=1" download class="ghost" style="display:inline-flex;align-items:center;justify-content:center;padding:6px 10px;border-radius:8px;font-size:0.76rem;text-decoration:none;border:1px solid #333;">Download ↓</a>` : ''}
        </div>
      </article>
    `).join('')}</div>`;
  }

  async function refreshProjectsHub() {
    bucketData = await fetchBuckets();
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
      refreshBtn.addEventListener('click', refreshProjectsHub);
    }
    refreshProjectsHub();
  }

  window.initProjectsHub = initProjectsHub;
  window.refreshProjectsHub = refreshProjectsHub;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProjectsHub);
  } else {
    initProjectsHub();
  }
})();
