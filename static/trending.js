/**
 * Trending & Live Streams Controller
 * Supports YouTube, Twitch & Kick live streams and trending gameplay videos.
 * Features one-click "Clip This" actions into Live Studio or Create Studio.
 */
(function() {
  'use strict';

  let currentPlatform = 'youtube';
  let currentQuery = '';
  let currentRegion = 'US';
  let currentPage = 1;
  let accumulatedYtLive = [];
  let accumulatedYtVideos = [];
  let accumulatedGeneric = [];
  let searchDebounceTimer = null;
  let isLoading = false;
  let activeFetchSeq = 0;
  let activeFetchController = null;

  // DOM Elements cache
  let platformBtns = null;
  let searchInput = null;
  let refreshBtn = null;
  let regionSelect = null;
  let lastUpdatedEl = null;
  let errorBannerEl = null;
  let paginationWrap = null;
  let loadMoreBtn = null;
  let chipBtns = null;
  let ytLiveContainer = null;
  let ytVideosContainer = null;
  let genericStreamsContainer = null;
  let ytViewBlock = null;
  let genericViewBlock = null;
  let genericSectionTitle = null;

  function init() {
    platformBtns = document.querySelectorAll('.trending-tab-btn');
    searchInput = document.getElementById('trendingSearchInput');
    refreshBtn = document.getElementById('trendingRefreshBtn');
    regionSelect = document.getElementById('trendingRegionSelect');
    lastUpdatedEl = document.getElementById('trendingLastUpdated');
    errorBannerEl = document.getElementById('trendingErrorBanner');
    paginationWrap = document.getElementById('trendingPaginationWrap');
    loadMoreBtn = document.getElementById('trendingLoadMoreBtn');
    chipBtns = document.querySelectorAll('.trending-chip-btn');
    ytLiveContainer = document.getElementById('trendingYtLiveGrid');
    ytVideosContainer = document.getElementById('trendingYtVideosGrid');
    genericStreamsContainer = document.getElementById('trendingGenericStreamsGrid');
    ytViewBlock = document.getElementById('trendingYtView');
    genericViewBlock = document.getElementById('trendingGenericView');
    genericSectionTitle = document.getElementById('trendingGenericTitle');
    if (regionSelect && regionSelect.value) {
      currentRegion = regionSelect.value;
    }

    setupEventListeners();
  }

  function setupEventListeners() {
    // 1. Platform switcher tabs
    platformBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const platform = btn.dataset.platform;
        if (platform === currentPlatform && !isLoading) return;
        switchPlatform(platform);
      });
    });

    // 2. Search input
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        currentQuery = (e.target.value || '').trim();
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
          currentPage = 1;
          fetchTrendingData(false, false);
        }, 400);
      });

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(searchDebounceTimer);
          currentQuery = (searchInput.value || '').trim();
          currentPage = 1;
          fetchTrendingData(false, false);
        }
      });
    }

    // 3. Quick Chips
    chipBtns.forEach(chip => {
      chip.addEventListener('click', () => {
        chipBtns.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const tag = chip.dataset.tag || '';
        currentQuery = tag === 'all' ? '' : tag;
        if (searchInput) searchInput.value = currentQuery;
        currentPage = 1;
        fetchTrendingData(false, false);
      });
    });

    // 4. Region selector
    if (regionSelect) {
      regionSelect.addEventListener('change', () => {
        currentRegion = regionSelect.value || 'US';
        currentPage = 1;
        fetchTrendingData(true, false);
      });
    }

    // 5. Refresh button
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        currentPage = 1;
        fetchTrendingData(true, false);
      });
    }

    // 6. Load More pagination button
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => {
        if (isLoading) return;
        currentPage += 1;
        fetchTrendingData(false, true);
      });
    }
  }

  function switchPlatform(platform) {
    currentPlatform = platform;
    platformBtns.forEach(b => {
      b.classList.toggle('active', b.dataset.platform === platform);
    });

    // Toggle platform layout views
    if (platform === 'youtube') {
      if (ytViewBlock) ytViewBlock.style.display = 'flex';
      if (genericViewBlock) genericViewBlock.style.display = 'none';
    } else {
      if (ytViewBlock) ytViewBlock.style.display = 'none';
      if (genericViewBlock) genericViewBlock.style.display = 'flex';
      if (genericSectionTitle) {
        if (platform === 'twitch') {
          genericSectionTitle.innerHTML = `<span class="trending-live-dot" style="background:#9146FF;box-shadow:0 0 10px #9146FF;"></span> Top Live Broadcasts on Twitch`;
        } else {
          genericSectionTitle.innerHTML = `<span class="trending-live-dot" style="background:#22C55E;box-shadow:0 0 10px #22C55E;"></span> Featured Live Broadcasts on Kick`;
        }
      }
    }

    currentPage = 1;
    fetchTrendingData(false, false);
  }

  function mergeUniqueByUrl(existing, incoming) {
    const out = Array.isArray(existing) ? [...existing] : [];
    const seen = new Set(out.map(item => (item && (item.url || item.id)) || ''));
    for (const item of (incoming || [])) {
      const key = (item && (item.url || item.id)) || '';
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  }

  function updateMetaStatus(data) {
    if (lastUpdatedEl) {
      let timeStr = 'Just now';
      if (data && data.last_updated) {
        const dt = new Date(data.last_updated);
        if (!Number.isNaN(dt.getTime())) {
          timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
      }
      const modeLabel = data && data.cached ? 'Cached' : 'Live';
      const regionLabel = (data && (data.region_label || data.region)) ? ` • ${data.region_label || data.region}` : '';
      const topicsNote = (data && Array.isArray(data.trending_topics) && data.trending_topics.length && !currentQuery)
        ? ` • Hot: ${data.trending_topics.slice(0, 3).join(', ')}`
        : '';
      lastUpdatedEl.textContent = `Last updated: ${timeStr} (${modeLabel}${regionLabel})${topicsNote}`;
    }
    if (errorBannerEl) {
      if (data && data.error) {
        errorBannerEl.textContent = data.error;
        errorBannerEl.style.display = 'inline-block';
      } else {
        errorBannerEl.textContent = '';
        errorBannerEl.style.display = 'none';
      }
    }
    if (paginationWrap) {
      const hasNext = Boolean(data && data.next_page);
      paginationWrap.style.display = hasNext ? 'flex' : 'none';
    }
  }

  async function fetchTrendingData(forceSpin = false, appendMode = false) {
    if (appendMode && isLoading) return;
    if (!appendMode && activeFetchController) {
      try { activeFetchController.abort(); } catch (_) {}
      activeFetchController = null;
    }
    const fetchSeq = ++activeFetchSeq;
    const reqPlatform = currentPlatform;
    const reqQuery = currentQuery;
    const reqRegion = currentRegion;
    const reqPage = currentPage;
    isLoading = true;

    if (refreshBtn) refreshBtn.classList.add('spinning');
    if (loadMoreBtn && appendMode) {
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Loading more...';
    } else if (!appendMode) {
      accumulatedYtLive = [];
      accumulatedYtVideos = [];
      accumulatedGeneric = [];
      renderSkeletons();
    }

    const controller = new AbortController();
    activeFetchController = controller;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { controller.abort(); } catch (_) {}
    }, 15000);

    try {
      const refreshParam = forceSpin ? `&refresh=1&_t=${Date.now()}` : '';
      const url = `/api/trending/${reqPlatform}?q=${encodeURIComponent(reqQuery)}&region=${encodeURIComponent(reqRegion)}&page=${reqPage}${refreshParam}`;
      const resp = await fetch(url, { signal: controller.signal }).catch(() => null);
      clearTimeout(timer);

      if (fetchSeq !== activeFetchSeq) return;

      if (resp && resp.ok) {
        const data = await resp.json();
        if (fetchSeq !== activeFetchSeq) return;
        updateMetaStatus(data);
        if (reqPlatform === 'youtube') {
          if (appendMode) {
            accumulatedYtLive = mergeUniqueByUrl(accumulatedYtLive, data.live_streams);
            accumulatedYtVideos = mergeUniqueByUrl(accumulatedYtVideos, data.gameplay_videos);
            renderYouTubeData({ live_streams: accumulatedYtLive, gameplay_videos: accumulatedYtVideos });
          } else {
            accumulatedYtLive = data.live_streams || [];
            accumulatedYtVideos = data.gameplay_videos || [];
            renderYouTubeData(data);
          }
        } else {
          if (appendMode) {
            accumulatedGeneric = mergeUniqueByUrl(accumulatedGeneric, data.live_streams);
            renderGenericData({ live_streams: accumulatedGeneric });
          } else {
            accumulatedGeneric = data.live_streams || [];
            renderGenericData(data);
          }
        }
      } else {
        const errMsg = timedOut
          ? `Live ${reqPlatform} discovery timed out. Try refreshing.`
          : (resp ? `HTTP ${resp.status} while fetching live ${reqPlatform} discovery.` : `Network timeout or server unreachable for ${reqPlatform}.`);
        updateMetaStatus({ error: errMsg, cached: false, region: reqRegion, next_page: null });
        if (!appendMode) renderErrorState(errMsg);
      }
    } catch (err) {
      if (fetchSeq !== activeFetchSeq) return;
      console.warn('Could not load trending data:', err);
      const msg = (err && err.name === 'AbortError')
        ? `Live ${reqPlatform} discovery timed out. Try refreshing.`
        : (err && err.message) || 'Could not load trending data.';
      updateMetaStatus({ error: msg, cached: false, region: reqRegion, next_page: null });
      if (!appendMode) renderErrorState(msg);
    } finally {
      clearTimeout(timer);
      if (fetchSeq === activeFetchSeq) {
        isLoading = false;
        activeFetchController = null;
        if (loadMoreBtn) {
          loadMoreBtn.disabled = false;
          loadMoreBtn.textContent = 'Load More Trending Results';
        }
        if (refreshBtn) {
          setTimeout(() => refreshBtn.classList.remove('spinning'), 300);
        }
      }
    }
  }

  function renderSkeletons() {
    const skeletonHtml = Array(4).fill(0).map(() => `
      <div class="trending-skeleton-card"></div>
    `).join('');

    if (currentPlatform === 'youtube') {
      if (ytLiveContainer) ytLiveContainer.innerHTML = skeletonHtml;
      if (ytVideosContainer) ytVideosContainer.innerHTML = skeletonHtml;
    } else {
      if (genericStreamsContainer) genericStreamsContainer.innerHTML = skeletonHtml;
    }
  }

  function renderYouTubeData(data) {
    const liveStreams = data.live_streams || [];
    const videos = data.gameplay_videos || [];

    // 1. Render YouTube Live Streams
    if (ytLiveContainer) {
      if (liveStreams.length === 0) {
        ytLiveContainer.innerHTML = `<div class="trending-empty-state" style="grid-column: 1/-1;">No live streams found for "${escapeHtml(currentQuery)}". Try searching another game or creator!</div>`;
      } else {
        ytLiveContainer.innerHTML = liveStreams.map(s => renderStreamCard(s, 'youtube')).join('');
      }
    }

    // 2. Render Trending Gameplay Videos
    if (ytVideosContainer) {
      if (videos.length === 0) {
        ytVideosContainer.innerHTML = `<div class="trending-empty-state" style="grid-column: 1/-1;">No gameplay videos found for "${escapeHtml(currentQuery)}".</div>`;
      } else {
        ytVideosContainer.innerHTML = videos.map(v => renderVideoCard(v)).join('');
      }
    }

    attachCardActions();
  }

  function renderGenericData(data) {
    const liveStreams = data.live_streams || [];
    if (genericStreamsContainer) {
      if (liveStreams.length === 0) {
        genericStreamsContainer.innerHTML = `<div class="trending-empty-state" style="grid-column: 1/-1;">No live broadcasts found for "${escapeHtml(currentQuery)}" on ${currentPlatform.toUpperCase()}.</div>`;
      } else {
        genericStreamsContainer.innerHTML = liveStreams.map(s => renderStreamCard(s, currentPlatform)).join('');
      }
    }
    attachCardActions();
  }

  function extractVideoId(url) {
    if (!url) return '';
    const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|live\/|shorts\/))([\w-]{11})/);
    return m ? m[1] : '';
  }

  let activeHoverTimer = null;
  let activeHoverPlayer = null;

  function formatPublishedTime(raw) {
    if (!raw) return '';
    const str = String(raw).trim();
    if (/^\d{8}$/.test(str)) {
      return `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)}`;
    }
    const dt = new Date(str);
    if (Number.isNaN(dt.getTime())) return str;
    const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
    if (diffSec >= 0 && diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))}m ago`;
    if (diffSec >= 0 && diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec >= 0 && diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return dt.toLocaleDateString();
  }

  function renderStreamCard(stream, platform) {
    const badgeClass = platform === 'twitch' ? 'trending-badge-live-twitch' : (platform === 'kick' ? 'trending-badge-live-kick' : '');
    const pulseDotColor = platform === 'twitch' ? '#9146FF' : (platform === 'kick' ? '#22C55E' : '#ef4444');
    const vidId = stream.id || extractVideoId(stream.url);
    const viewersBadge = stream.viewers
      ? `<span class="trending-badge-viewers">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            ${escapeHtml(stream.viewers)}
          </span>`
      : '';
    const pubLabel = formatPublishedTime(stream.published_at);
    const subTag = [stream.game || 'Live Stream', pubLabel].filter(Boolean).join(' • ');

    return `
      <div class="trending-card" data-url="${escapeHtml(stream.url)}" data-is-live="true" data-platform="${escapeHtml(platform)}" data-stream-id="${escapeHtml(vidId)}" data-channel="${escapeHtml(stream.channel || '')}">
        <div class="trending-thumb-wrap">
          <img class="trending-thumb-img" src="${escapeHtml(stream.thumbnail)}" alt="" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1542751371-adc38448a05e?w=640&q=80'">
          <div class="trending-thumb-gradient"></div>
          <span class="trending-badge-live ${badgeClass}">
            <span class="trending-live-dot" style="background:${pulseDotColor};box-shadow:0 0 6px ${pulseDotColor};"></span> LIVE
          </span>
          ${viewersBadge}
        </div>
        <div class="trending-card-body">
          <h4 class="trending-card-title" title="${escapeHtml(stream.title)}">${escapeHtml(stream.title)}</h4>
          <div class="trending-creator-row">
            <img class="trending-creator-avatar" src="${escapeHtml(stream.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80&q=80')}" alt="" onerror="this.src='https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80&q=80'">
            <div class="trending-creator-info">
              <span class="trending-creator-name">${escapeHtml(stream.channel)}</span>
              <span class="trending-game-tag">${escapeHtml(subTag)}</span>
            </div>
          </div>
          <div class="trending-card-actions">
            <button type="button" class="trending-btn-clip btn-clip-stream" data-stream-url="${escapeHtml(stream.url)}" data-stream-title="${escapeHtml(stream.title)}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              Clip This Stream
            </button>
            <a href="${escapeHtml(stream.url)}" target="_blank" rel="noopener noreferrer" class="trending-btn-watch" title="Watch stream externally">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>
            </a>
          </div>
        </div>
      </div>
    `;
  }

  function renderVideoCard(video) {
    const vidId = video.id || extractVideoId(video.url);
    const durationBadge = video.duration
      ? `<span class="trending-badge-duration">${escapeHtml(video.duration)}</span>`
      : '';
    const viewsBadge = video.views
      ? `<span class="trending-badge-viewers"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> ${escapeHtml(video.views)}</span>`
      : '';
    const pubLabel = formatPublishedTime(video.published_at);
    const subTag = [video.game || 'Video', pubLabel].filter(Boolean).join(' • ');
    return `
      <div class="trending-card" data-url="${escapeHtml(video.url)}" data-is-live="false" data-platform="youtube" data-video-id="${escapeHtml(vidId)}" data-channel="${escapeHtml(video.channel || '')}">
        <div class="trending-thumb-wrap">
          <img class="trending-thumb-img" src="${escapeHtml(video.thumbnail)}" alt="" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=640&q=80'">
          <div class="trending-thumb-gradient"></div>
          ${durationBadge}
          
        </div>
        <div class="trending-card-body">
          <h4 class="trending-card-title" title="${escapeHtml(video.title)}">${escapeHtml(video.title)}</h4>
          <div class="trending-creator-row">
            <div class="trending-creator-info">
              <span class="trending-creator-name">${escapeHtml(video.channel)}</span>
              <span class="trending-game-tag">${escapeHtml(subTag)}</span>
            </div>
          </div>
          <div class="trending-card-actions">
            <button type="button" class="trending-btn-clip btn-clip-video" data-video-url="${escapeHtml(video.url)}" data-video-title="${escapeHtml(video.title)}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
              Clip This Video
            </button>
            <a href="${escapeHtml(video.url)}" target="_blank" rel="noopener noreferrer" class="trending-btn-watch" title="Watch video on YouTube">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>
            </a>
          </div>
        </div>
      </div>
    `;
  }

  function attachCardActions() {
    // 1. Live stream clip buttons -> Opens Live Studio with stream running ready to clip
    document.querySelectorAll('.btn-clip-stream').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = btn.dataset.streamUrl;
        const title = btn.dataset.streamTitle || '';
        if (url && window.clipTrendingLive) {
          window.clipTrendingLive(url, title);
        }
      });
    });

    // 2. Video clip buttons -> Opens Create section with video imported
    document.querySelectorAll('.btn-clip-video').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = btn.dataset.videoUrl;
        const title = btn.dataset.videoTitle || '';
        if (url && window.clipTrendingVideo) {
          window.clipTrendingVideo(url, title);
        }
      });
    });

    // 3. Hover-to-play video preview listeners
    setupCardHoverPreviews();
  }

  function setupCardHoverPreviews() {
    document.querySelectorAll('.trending-card').forEach(card => {
      if (card.dataset.hoverWired === 'true') return;
      card.dataset.hoverWired = 'true';

      card.addEventListener('mouseenter', () => {
        clearTimeout(activeHoverTimer);
        activeHoverTimer = setTimeout(() => {
          startHoverPreview(card);
        }, 220);
      });

      card.addEventListener('mouseleave', () => {
        clearTimeout(activeHoverTimer);
        stopHoverPreview(card);
      });
    });
  }

  function startHoverPreview(card) {
    if (!card) return;
    const thumbWrap = card.querySelector('.trending-thumb-wrap');
    if (!thumbWrap) return;

    if (activeHoverPlayer && activeHoverPlayer.parentElement) {
      activeHoverPlayer.remove();
      activeHoverPlayer = null;
    }

    const platform = card.dataset.platform || 'youtube';
    const videoId = card.dataset.videoId || card.dataset.streamId;
    const channel = card.dataset.channel;

    let iframeSrc = '';
    if (platform === 'youtube' && videoId) {
      iframeSrc = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&controls=0&modestbranding=1&loop=1&playlist=${videoId}&playsinline=1`;
    } else if (platform === 'twitch' && channel) {
      const cleanCh = channel.replace(/^@/, '');
      iframeSrc = `https://player.twitch.tv/?channel=${cleanCh}&parent=localhost&parent=127.0.0.1&muted=true&autoplay=true`;
    }

    if (!iframeSrc) return;

    const iframe = document.createElement('iframe');
    iframe.className = 'trending-hover-player';
    iframe.src = iframeSrc;
    iframe.setAttribute('allow', 'autoplay; encrypted-media');
    iframe.setAttribute('allowfullscreen', 'true');
    iframe.setAttribute('title', 'Video Preview');
    iframe.style.position = 'absolute';
    iframe.style.inset = '0';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = 'none';
    iframe.style.borderRadius = '12px';
    iframe.style.zIndex = '3';
    iframe.style.pointerEvents = 'none';
    iframe.style.objectFit = 'cover';
    iframe.style.opacity = '0';
    iframe.style.transition = 'opacity 0.28s ease';

    iframe.onload = () => {
      iframe.style.opacity = '1';
    };

    thumbWrap.appendChild(iframe);
    activeHoverPlayer = iframe;
    card.classList.add('has-hover-preview');
  }

  function stopHoverPreview(card) {
    if (card) {
      card.classList.remove('has-hover-preview');
      const player = card.querySelector('.trending-hover-player');
      if (player) {
        player.remove();
      }
    }
    if (activeHoverPlayer) {
      activeHoverPlayer.remove();
      activeHoverPlayer = null;
    }
  }

  function renderErrorState(message) {
    const safeMsg = escapeHtml(message || 'Check your internet connection or try refreshing.');
    const errorHtml = `
      <div class="trending-empty-state" style="grid-column: 1/-1;">
        <p style="margin-bottom:8px;color:#ffffff;font-weight:600;">Could not load live trending streams</p>
        <small style="color:rgba(255,255,255,0.55);">${safeMsg}</small>
      </div>
    `;
    if (currentPlatform === 'youtube') {
      if (ytLiveContainer) ytLiveContainer.innerHTML = errorHtml;
      if (ytVideosContainer) ytVideosContainer.innerHTML = errorHtml;
    } else {
      if (genericStreamsContainer) genericStreamsContainer.innerHTML = errorHtml;
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Global functions
  window.loadTrending = function() {
    if (!platformBtns) init();
    fetchTrendingData();
  };

  document.addEventListener('DOMContentLoaded', () => {
    init();
  });
})();

