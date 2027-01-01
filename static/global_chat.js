/* Clipify AI — 100% Cloud-Native Global Community Chat & @Clipify AI Agent
 * - Zero dependency on any laptop / local / LAN server: talks directly to the shared
 *   Supabase cloud room (table: public.global_chat_messages, room_id = 'global').
 * - Uses Supabase Realtime WebSocket (with lightweight 4s fallback polling when disconnected).
 * - Strict 5-second per-user send cooldown with live inline countdown (5s, 4s, 3s...)
 *   synced with server-side DB trigger (RATE_LIMIT_5S / HTTP 429).
 * - Never falls back to isolated local-only storage pretending to be Global Chat; if offline
 *   or unconfigured, displays a clean banner with a Retry button.
 * - Preserves Clipify's true-obsidian theme, minimal header (no Live /50 pill), Title Case
 *   role micro-pills (Admin/VIP/Bug Hunter/AI), app-icon AI avatar, @ mention popup,
 *   inline Reply buttons, tap-and-hold Reply/Copy, photo thumbnail quotes, **bold** markdown,
 *   clickable URLs, # profanity masking, * beta-code masking, and ASCII cat loading screen.
 */
(function () {
  'use strict';
  if (window.__clipifyGlobalChatInit) return;
  window.__clipifyGlobalChatInit = true;

  const isMobileApp = !!(window.AndroidBridge || /android/i.test(navigator.userAgent) || window.innerWidth <= 768);
  const AI_ICON_URL = (window.location.protocol === 'file:' ? 'static/icon.png' : '/static/icon.png');
  const MAX_LEN = 500;
  const MAX_IMG_BYTES = 180 * 1024;
  const MAX_MESSAGES = 100;
  const COOLDOWN_MS = 5000;
  const AI_COOLDOWN_MS = 15000;
  const GLOBAL_ROOM_ID = 'global';
  const CACHE_KEY = 'clipify_gc_cloud_cache_v1';
  const COOLDOWN_KEY_PREFIX = 'clipify_gc_cd_';
  const TOUR_SEEN_KEY = 'clipify_gc_tour_seen_v1';
  const BUBBLE_PREF_KEY = 'clipify_vip_chat_bubble_v1';

  const BUBBLE_PRESETS = {
    default: { label: 'Default Obsidian', bg: '', border: '', text: '' },
    obsidian_glass: { label: 'Obsidian Glass', bg: 'linear-gradient(135deg, rgba(24,24,30,0.92), rgba(10,10,14,0.96))', border: 'rgba(255,255,255,0.22)', text: '#fafafa' },
    midnight_indigo: { label: 'Midnight Indigo', bg: 'linear-gradient(135deg, #1e1b4b, #0f172a)', border: 'rgba(129,140,248,0.55)', text: '#eef2ff' },
    emerald_mist: { label: 'Emerald Mist', bg: 'linear-gradient(135deg, #064e3b, #052e16)', border: 'rgba(52,211,153,0.52)', text: '#ecfdf5' },
    crimson_glow: { label: 'Crimson Glow', bg: 'linear-gradient(135deg, #4c0519, #1f0a10)', border: 'rgba(251,113,133,0.55)', text: '#fff1f2' },
    golden_hour: { label: 'Golden Hour', bg: 'linear-gradient(135deg, #451a03, #1c1004)', border: 'rgba(251,191,36,0.58)', text: '#fef3c7' },
    ocean_wave: { label: 'Ocean Wave', bg: 'linear-gradient(135deg, #0c4a6e, #082f49)', border: 'rgba(56,189,248,0.55)', text: '#e0f2fe' },
    aurora: { label: 'Aurora', bg: 'linear-gradient(135deg, #312e81, #0f766e)', border: 'rgba(94,234,212,0.55)', text: '#f0fdfa' },
    sunset_ember: { label: 'Sunset Ember', bg: 'linear-gradient(135deg, #7c2d12, #581c87)', border: 'rgba(251,146,60,0.55)', text: '#fff7ed' },
    sakura_dream: { label: 'Sakura Dream', bg: 'linear-gradient(135deg, #831843, #3b0764)', border: 'rgba(244,114,182,0.55)', text: '#fdf2f8' },
  };
  window.CLIPIFY_BUBBLE_PRESETS = BUBBLE_PRESETS;

  const CURATED_GIFS = [
    { label: 'Fire', tags: 'fire hype lit win', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExemQxdnh1MGNhOHFqcXgzZWR5c2E3aG5jOHR0c2lrdTFmZGNrM2V3NiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/11sBLVxNs7v6WA/giphy.gif' },
    { label: 'Mind Blown', tags: 'mind blown wow crazy shock', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZmt0cXB4N2Z1cXR0aHJqc2hjaDRzZGg2azh1Y3I5ZG95OG16cXExYiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/26ufdipQqU2lhNA4g/giphy.gif' },
    { label: 'Applause', tags: 'clap bravo gg nice', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExdWZ3OHp2bTRvMzZkYnp1OGx0bWJ6ZWl0Znl3NWF3azB4ZnR1OXc5ZiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/7rj2ZgttvgomY/giphy.gif' },
    { label: 'Cat Vibe', tags: 'cat vibe dance music chill', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExbGRyOHl0ejVzN3R6Z3Fqajh3d2E4NmptbHhrYXI4azQ2NnR4Y3c4eCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/GeimqsH0TLDt4tScGw/giphy.gif' },
    { label: 'Thumbs Up', tags: 'ok yes good thumbs up', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYm03dTFvcmQyaXVxMzB6M3R0eHl2aGFxOHQ2ajJ4Y2E1Z2Zrc2p1cSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/111ebonMs90YLu/giphy.gif' },
    { label: 'Laughing', tags: 'lol funny laugh haha', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExcWtjaW00bnRuc3RzbG1tOWd1amZ0eDZrYzN5Z2h0bGR2ZDVobWF0NiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/10JhviFuU2gWD6/giphy.gif' },
    { label: 'Coding', tags: 'code hack dev work pc', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMW5yOGx3cDJ2dHhzcnU4eW81ZGNlNWVjdzF4cmY4OXU2M25wNXFqZSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/LmNwrBhejkK9EFP504/giphy.gif' },
    { label: 'Rocket', tags: 'rocket launch viral moon', url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ2twbWFuMGN4ZGJ6Z2F3NXJ6bWR5bGQ4dWR2ajZ5NGR5aW8xM2x5ZyZlcD12MV9naWZzX3NlYXJjaCZjdD1n/tXLpxypfSXvUc/giphy.gif' },
  ];

  const API_BASE = 'https://db.projectclipzy.workers.dev';
  const JWT_STORAGE_KEY = 'clipify_cf_jwt_v1';
  const DISCORD_URL = 'https://discord.gg/rtzXTuC42R';
  const IG_GROUP_URL = 'https://ig.me/j/AQj1lYCWh_iV_S7J/';
  const GITHUB_RELEASES_URL = 'https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases';

  // Maintainable word-boundary slur/profanity blocklist (add extra terms here as needed)
  const SLUR_TERMS = [
    'nigger', 'nigga', 'faggot', 'fag', 'kike', 'chink', 'spic', 'wetback',
    'tranny', 'retard', 'retarded', 'cunt',
    'motherfucker', 'fucking', 'fucked', 'fucker', 'fuck',
    'bullshit', 'shitty', 'shit',
    'bitches', 'bitch', 'asshole', 'dumbass', 'bastard',
    'dick', 'cock', 'pussy', 'slut', 'whore',
  ];
  const PROFANITY_RE = new RegExp('\\b(' + SLUR_TERMS.slice().sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'gi');
  const BETA_CODE_RE = /(?<![a-zA-Z0-9])(b[\s._-]*e[\s._-]*t[\s._-]*a[\s._-]*c[\s._-]*l[\s._-]*i[\s._-]*p[\s._-]*p[\s._-]*y[\s._-]*2[\s._-]*0[\s._-]*2[\s._-]*7|b[\s._-]*3[\s._-]*t[\s._-]*a[\s._-]*2[\s._-]*0[\s._-]*2[\s._-]*7)(?![a-zA-Z0-9])/gi;
  const URL_OR_DATA_RE = /(data:[a-zA-Z0-9.+/-]+;base64,[A-Za-z0-9+/=]+|https?:\/\/[^\s<>"')\]}]+)/gi;
  const BOT_MARKER_RE = /^\s*\[\[CLIPIFY_AI_BOT\]\]\s*/;
  const AI_MENTION_RE = /@\s*clipify\s*ai\b/i;
  const DETAIL_RE = /\b(in detail|detailed|step[\s-]*by[\s-]*step|explain fully|full explanation|long answer|deep dive|elaborate)\b/i;

  let state = {
    open: false,
    messages: [],
    loadedOnce: false,
    offline: false,
    cloudMissing: false,
    failCount: 0,
    fetching: false,
    pollTimer: null,
    cdTimer: null,
    sending: false,
    pendingImageDataUrl: '',
    pendingImageName: '',
    pendingFileMeta: null,
    pendingGifUrl: '',
    gifOpen: false,
    replyTo: null,
    mentionOpen: false,
    lastRenderSig: '',
    rtSocket: null,
    rtHeartbeat: null,
    rtRef: 1,
    rtConnected: false,
    lastAiAt: 0,
    cloudProfiles: new Map(),
    cloudRoles: new Map(),
    profilesLoadedAt: 0,
    roleColMissing: false,
    activeTab: 'global', // 'global' | 'ai'
    aiHistory: [],
    aiSending: false,
    aiModelLabel: '',
  };
  const AI_HIST_KEY = 'clipify_chat_ai_tab_history_v1';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function censorMessageText(s) {
    const raw = String(s || '');
    if (!raw) return '';
    const parts = raw.split(URL_OR_DATA_RE);
    for (let i = 0; i < parts.length; i += 2) {
      parts[i] = parts[i]
        .replace(BETA_CODE_RE, (m) => '#'.repeat(m.length))
        .replace(PROFANITY_RE, (m) => '#'.repeat(m.length));
    }
    return parts.join('');
  }

  function maskProfanity(s) {
    return censorMessageText(s);
  }

  function isBotRecord(row, contentStr) {
    if (!row || typeof row !== 'object') return false;
    const uid = String(row.user_id || '').trim().toLowerCase();
    const plat = String(row.platform || '').trim().toUpperCase();
    return Boolean(
      row.is_bot === true
      || row.is_ai === true
      || uid === 'clipify_ai_bot'
      || uid === 'clipify_ai'
      || plat === 'AI'
      || BOT_MARKER_RE.test(String(contentStr != null ? contentStr : (row.content || '')))
    );
  }

  function stripBotMarker(text) {
    return String(text || '').replace(BOT_MARKER_RE, '');
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null');
    } catch (_) {
      return null;
    }
  }

  function sanitizeJwt(raw) {
    return String(raw || '')
      .trim()
      .replace(/^["']+|["']+$/g, '')
      .replace(/^Bearer\s+/i, '')
      .replace(/[^\x21-\x7E]/g, '')
      .trim();
  }

  function getAuthBearer() {
    try {
      let raw = '';
      if (window.ClipifyAuth && typeof window.ClipifyAuth.getToken === 'function') {
        raw = String(window.ClipifyAuth.getToken() || '');
      }
      if (!raw) raw = String(localStorage.getItem(JWT_STORAGE_KEY) || '');
      return sanitizeJwt(raw);
    } catch (_) {
      return '';
    }
  }

  function isAdminDiscordId(raw) {
    const s = String(raw || '').trim().toLowerCase();
    return s === '686526504875982888' || s === 'discord_686526504875982888';
  }

  function getUserTags(username, isAi, userId) {
    if (isAi) return ['AI'];
    const u = String(username || '').trim().toLowerCase();
    const uid = String(userId || '').trim().toLowerCase();
    const tags = [];
    const addRoleToken = (part) => {
      const p = String(part || '').trim().toLowerCase();
      if (p === 'admin' && !tags.includes('Admin')) tags.push('Admin');
      if (p === 'vip' && !tags.includes('VIP')) tags.push('VIP');
      if ((p === 'bug_hunter' || p === 'bughunter' || p === 'bug hunter') && !tags.includes('Bug Hunter')) tags.push('Bug Hunter');
      if ((p === 'early_access' || p === 'earlyaccess' || p === 'early access') && !tags.includes('Early Access')) tags.push('Early Access');
    };
    const sess = getSession();
    const myUid = sess ? String(sess.user_id || sess.id || '').trim().toLowerCase() : '';
    const isMe = sess && (
      (uid && myUid && uid === myUid)
      || String(sess.username || '').trim().toLowerCase() === u
    );
    const myEmail = sess ? String(sess.email || '').trim().toLowerCase() : '';
    if (
      isAdminDiscordId(uid)
      || isAdminDiscordId(u)
      || u === 'gauthamnairindia@gmail.com'
      || (isMe && (myEmail === 'gauthamnairindia@gmail.com' || isAdminDiscordId(myUid)))
    ) {
      if (!tags.includes('Admin')) tags.push('Admin');
    }
    const cr = state.cloudRoles.get(u);
    if (Array.isArray(cr)) cr.forEach(addRoleToken);
    const cp = state.cloudProfiles.get(u);
    const cloudRole = cp && cp.role ? String(cp.role).toLowerCase() : '';
    cloudRole.split(/[,;\s]+/).forEach(addRoleToken);
    try {
      const role = String(localStorage.getItem('clipify_user_role_' + u) || '').toLowerCase();
      role.split(/[,;\s]+/).forEach(addRoleToken);
      const bRaw = localStorage.getItem('clipify_user_badges_' + u);
      if (bRaw) {
        const bArr = JSON.parse(bRaw);
        if (Array.isArray(bArr)) bArr.forEach(addRoleToken);
      }
      if (isMe && myEmail) {
        const erole = String(localStorage.getItem('clipify_user_role_' + myEmail) || '').toLowerCase();
        erole.split(/[,;\s]+/).forEach(addRoleToken);
        const ebRaw = localStorage.getItem('clipify_user_badges_' + myEmail);
        if (ebRaw) {
          const ebArr = JSON.parse(ebRaw);
          if (Array.isArray(ebArr)) ebArr.forEach(addRoleToken);
        }
      }
    } catch (_) {}
    try {
      const vip = JSON.parse(localStorage.getItem('clipify_vip_state_v1') || 'null');
      if (vip && vip.active && String(vip.username || '').toLowerCase() === u && !tags.includes('VIP')) {
        tags.push('VIP');
      }
    } catch (_) {}
    return tags;
  }

  function normalizeBadgesList(rawBadges, isEarlyFlag) {
    const out = [];
    const seen = new Set();
    const add = (b) => {
      const label = String(b || '').trim();
      const k = label.toLowerCase();
      if (label && !seen.has(k)) { seen.add(k); out.push(label); }
    };
    if (Array.isArray(rawBadges)) rawBadges.forEach(add);
    if (isEarlyFlag === true) add('Early Access');
    return out;
  }

  function hasEarlyAccessFlag(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.is_early_access === true) return true;
    if (Array.isArray(obj.badges) && obj.badges.some((b) => String(b || '').trim().toLowerCase() === 'early access')) return true;
    return false;
  }

  function mergeUserTags(m) {
    if (m.is_ai || m.is_bot || isBotRecord(m)) return ['AI'];
    const out = [];
    const seen = new Set();
    const add = (t) => {
      const label = String(t || '').trim();
      const k = label.toLowerCase();
      if (label && !seen.has(k)) { seen.add(k); out.push(label); }
    };
    (Array.isArray(m.tags) ? m.tags : []).forEach(add);
    (Array.isArray(m.badges) ? m.badges : []).forEach(add);
    if (m.is_early_access === true) add('Early Access');
    getUserTags(m.username, false, m.user_id).forEach(add);
    return out;
  }

  async function fetchCloudRolesManifest() {
    return;
  }

  async function fetchCloudProfiles() {
    return;
  }

  function resolveUrl(u) {
    const raw = String(u || '').trim();
    if (!raw) return '';
    if (/^(javascript|vbscript):/i.test(raw)) return '';
    if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(raw)) return raw;
    if (/^https:\/\//i.test(raw)) return raw;
    if (raw === '/static/icon.png' || raw === 'static/icon.png') return AI_ICON_URL;
    return '';
  }

  function readSavedBubblePref() {
    try {
      const raw = localStorage.getItem(BUBBLE_PREF_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return (obj && typeof obj === 'object') ? obj : null;
    } catch (_) {
      return null;
    }
  }

  function isVipBubbleAllowed() {
    try {
      if (typeof window.ClipifyIsVipActive === 'function' && window.ClipifyIsVipActive()) return true;
      const sess = getSession();
      const em = String((sess && sess.email) || '').trim().toLowerCase();
      const uid = String((sess && (sess.user_id || sess.id)) || '').trim().toLowerCase();
      const u = String((sess && sess.username) || '').trim().toLowerCase();
      if (isAdminDiscordId(uid) || em === 'gauthamnairindia@gmail.com' || u === 'gauthamnairindia@gmail.com' || isAdminDiscordId(u)) return true;
      if ((u || uid) && getUserTags(u, false, uid).some((t) => t === 'VIP' || t === 'Admin')) return true;
    } catch (_) {}
    return false;
  }

  function computeBubbleCss(pref) {
    if (!pref || typeof pref !== 'object') return '';
    const parts = [];
    if (pref.bgImg && /^data:image\/(png|jpeg|webp);base64,/i.test(pref.bgImg)) {
      parts.push(`background: linear-gradient(rgba(9,9,11,0.56), rgba(9,9,11,0.68)), url('${pref.bgImg}') center/cover no-repeat !important`);
      parts.push(`border-color: rgba(255,255,255,0.28) !important`);
      parts.push(`color: #fafafa !important`);
      return parts.join('; ');
    }
    if (pref.c1 && pref.c2 && /^#[0-9a-f]{6}$/i.test(pref.c1) && /^#[0-9a-f]{6}$/i.test(pref.c2)) {
      parts.push(`background: linear-gradient(135deg, ${pref.c1}, ${pref.c2}) !important`);
      parts.push(`border-color: ${pref.c2}88 !important`);
      parts.push(`color: #fafafa !important`);
      return parts.join('; ');
    }
    const preset = BUBBLE_PRESETS[String(pref.id || 'default')];
    if (preset && preset.bg) {
      parts.push(`background: ${preset.bg} !important`);
      if (preset.border) parts.push(`border-color: ${preset.border} !important`);
      if (preset.text) parts.push(`color: ${preset.text} !important`);
      return parts.join('; ');
    }
    return '';
  }

  function parseMessageMeta(rawContent) {
    let text = String(rawContent || '');
    const meta = { reply: null, gif: '', img: '', file: null, bubble: null };
    const takeTag = (re, fn) => {
      text = text.replace(re, (_, payload) => {
        try { fn(payload); } catch (_) {}
        return '';
      });
    };
    takeTag(/\[\[REPLY:(\{[\s\S]*?\})\]\]/g, (p) => { meta.reply = JSON.parse(p); });
    takeTag(/\[\[FILE:(\{[\s\S]*?\})\]\]/g, (p) => { meta.file = JSON.parse(p); });
    takeTag(/\[\[BUBBLE:(\{[\s\S]*?\})\]\]/g, (p) => { meta.bubble = JSON.parse(p); });
    takeTag(/\[\[GIF:([^\]]+)\]\]/g, (p) => { const u = resolveUrl(p); if (u) meta.gif = u; });
    takeTag(/\[\[IMG:([^\]]+)\]\]/g, (p) => { const u = resolveUrl(p); if (u) meta.img = u; });
    return { text: text.trim(), meta };
  }

  function stripMetaTags(rawContent) {
    return parseMessageMeta(rawContent).text;
  }

  window.ClipifyApplyChatBubble = function (pref) {
    state.lastRenderSig = '';
    if (state.open) renderMessages();
  };

  function linkifyText(raw) {
    let safe = esc(maskProfanity(raw || ''));
    safe = safe.replace(/\*\*([^*\n]{1,120})\*\*/g, '<strong>$1</strong>');
    return safe.replace(/(https?:\/\/[^\s<>"')]+)/gi, (url) => {
      const clean = url.replace(/[.,;!?]+$/, '');
      const trail = url.slice(clean.length);
      return `<a class="gc-link" href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${trail}`;
    });
  }

  function fmtTime(val) {
    if (!val) return '';
    const d = typeof val === 'number' ? new Date(val * 1000) : new Date(val);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function apiHeaders(extra) {
    const h = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
    const jwt = getAuthBearer();
    if (jwt && !h.Authorization) h.Authorization = `Bearer ${jwt}`;
    return h;
  }

  // ---- Cooldown (persisted per username so reload cannot bypass 5s) ----
  function getCooldownKey() {
    const u = String(getSession()?.username || '').trim().toLowerCase();
    return u ? `${COOLDOWN_KEY_PREFIX}${u}` : '';
  }

  function getCooldownRemainingSec() {
    const k = getCooldownKey();
    if (!k) return 0;
    try {
      const until = Number(localStorage.getItem(k) || 0);
      const diff = until - Date.now();
      return diff > 0 ? Math.ceil(diff / 1000) : 0;
    } catch (_) {
      return 0;
    }
  }

  function startCooldown(sec) {
    const k = getCooldownKey();
    const durMs = Math.max(1000, Number(sec || 5) * 1000);
    if (k) {
      try { localStorage.setItem(k, String(Date.now() + durMs)); } catch (_) {}
    }
    updateSendButtonState();
    if (!state.cdTimer) {
      state.cdTimer = setInterval(() => {
        const rem = getCooldownRemainingSec();
        updateSendButtonState();
        if (rem <= 0) {
          clearInterval(state.cdTimer);
          state.cdTimer = null;
        }
      }, 250);
    }
  }

  function updateSendButtonState() {
    const sendBtn = document.getElementById('gcSendBtn');
    if (!sendBtn) return;
    if (state.sending) {
      sendBtn.disabled = true;
      sendBtn.textContent = '…';
      return;
    }
    const rem = getCooldownRemainingSec();
    if (rem > 0) {
      sendBtn.disabled = true;
      sendBtn.textContent = `${rem}s`;
    } else {
      sendBtn.disabled = false;
      sendBtn.textContent = 'Send';
    }
  }

  // ---- Cloudflare Worker Global Chat REST ----
  async function cloudFetchMessages() {
    const url = `${API_BASE}/api/messages`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
      try {
        const r = await fetch(url, {
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (!r.ok) {
          console.error('[GlobalChat] GET failed', { url, status: r.status, attempt });
          if ((r.status === 502 || r.status === 503 || r.status === 504) && attempt < 2) {
            await new Promise((res) => setTimeout(res, 600));
            continue;
          }
          return { ok: false, status: r.status, error: `HTTP ${r.status}` };
        }
        const rows = await r.json();
        if (!Array.isArray(rows)) return { ok: false, status: 500, error: 'Invalid cloud response.' };
        const normalized = rows.map((row) => {
          const rawContent = String(row.content || '');
          const isBot = isBotRecord(row, rawContent);
          const cleanContent = censorMessageText(stripBotMarker(rawContent));
          if (isBot) {
            return {
              id: row.id,
              user_id: 'clipify_ai_bot',
              username: 'Clipify AI',
              pfp_url: resolveUrl(row.avatar || row.pfp_url) || AI_ICON_URL,
              platform: 'AI',
              tags: ['AI'],
              is_early_access: false,
              badges: ['AI'],
              is_bot: true,
              content: cleanContent,
              image_url: '',
              reply_to_id: row.reply_to_id || null,
              is_ai: true,
              created_at: row.created_at || '',
            };
          }
          const isEa = hasEarlyAccessFlag(row);
          const badges = normalizeBadgesList(row.badges, isEa);
          return {
            id: row.id,
            user_id: row.user_id || '',
            username: row.username || 'Creator',
            pfp_url: row.avatar || row.pfp_url || '',
            platform: row.platform || 'Web',
            tags: Array.isArray(row.tags) ? row.tags : [],
            is_early_access: isEa,
            badges,
            is_bot: false,
            content: cleanContent,
            image_url: row.image_url || '',
            reply_to_id: row.reply_to_id || null,
            is_ai: false,
            created_at: row.created_at || '',
          };
        });
        return { ok: true, messages: normalized };
      } catch (err) {
        const msg = (err && err.name === 'AbortError') ? 'Request timed out' : ((err && err.message) || 'Network error');
        console.error('[GlobalChat] GET error', { url, attempt, error: msg });
        if (attempt < 2) {
          await new Promise((res) => setTimeout(res, 600));
          continue;
        }
        return { ok: false, status: 0, error: msg };
      } finally {
        if (tid) clearTimeout(tid);
      }
    }
    return { ok: false, status: 0, error: 'Network error' };
  }

  // Native CORS-free relay helper for Android (OkHttp via MainActivity.postCloudMessageAsync)
  window.__clipifyGcNativeCallbacks = window.__clipifyGcNativeCallbacks || {};
  window.__clipifyGcNativeSeq = 0;
  window.__onGlobalChatNativePost = function (reqId, rawJson) {
    const cb = window.__clipifyGcNativeCallbacks[reqId];
    if (cb) {
      delete window.__clipifyGcNativeCallbacks[reqId];
      cb(rawJson);
    }
  };

  function postCloudMessageViaRelay(jwt, content, isBot) {
    return new Promise((resolve) => {
      if (window.AndroidBridge && typeof window.AndroidBridge.postCloudMessageAsync === 'function') {
        const reqId = 'gc_' + (++window.__clipifyGcNativeSeq) + '_' + Date.now();
        const timer = setTimeout(() => {
          if (window.__clipifyGcNativeCallbacks[reqId]) {
            delete window.__clipifyGcNativeCallbacks[reqId];
            resolve({ ok: false, status: 0, error: 'Relay timed out.' });
          }
        }, 18000);
        window.__clipifyGcNativeCallbacks[reqId] = (rawJson) => {
          clearTimeout(timer);
          try { resolve(JSON.parse(rawJson || '{}')); } catch (_) { resolve({ ok: false, status: 0, error: 'Invalid relay response.' }); }
        };
        try {
          window.AndroidBridge.postCloudMessageAsync(reqId, jwt, content, !!isBot);
        } catch (e) {
          clearTimeout(timer);
          delete window.__clipifyGcNativeCallbacks[reqId];
          resolve({ ok: false, status: 0, error: String((e && e.message) || e) });
        }
        return;
      }
      // Windows Desktop Flask relay (bypasses browser CORS if Worker omitted ACAO on POST 200 or threw 500/1101)
      if (!isMobileApp && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(window.location.origin || '')) {
        const relayBody = isBot ? { content, is_bot: true, platform: 'AI' } : { content };
        fetch('/api/cloud/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${jwt}`,
          },
          body: JSON.stringify(relayBody),
        })
          .then((r) => r.json().catch(() => ({ ok: false, status: r.status, error: `Relay HTTP ${r.status}` })))
          .then((d) => resolve(d))
          .catch((e) => resolve({ ok: false, status: 0, error: String((e && e.message) || e) }));
        return;
      }
      resolve(null);
    });
  }

  function normalizeInsertedRow(parsed, msgObj) {
    const row = Array.isArray(parsed) ? parsed[0] : parsed;
    if (row && typeof row === 'object') {
      const rawContent = String(row.content || msgObj.content || '');
      const isBot = isBotRecord(row, rawContent) || isBotRecord(msgObj, msgObj && msgObj.content);
      const cleanContent = censorMessageText(stripBotMarker(rawContent));
      if (isBot) {
        return {
          id: row.id || Date.now(),
          user_id: 'clipify_ai_bot',
          username: 'Clipify AI',
          pfp_url: resolveUrl(row.avatar || msgObj.pfp_url) || AI_ICON_URL,
          platform: 'AI',
          tags: ['AI'],
          is_early_access: false,
          badges: ['AI'],
          is_bot: true,
          content: cleanContent,
          image_url: '',
          reply_to_id: msgObj.reply_to_id || null,
          is_ai: true,
          created_at: row.created_at || new Date().toISOString(),
        };
      }
      const hasServerEa = Object.prototype.hasOwnProperty.call(row, 'is_early_access') || Array.isArray(row.badges);
      const isEa = hasServerEa ? hasEarlyAccessFlag(row) : hasEarlyAccessFlag(msgObj);
      const badges = normalizeBadgesList(Array.isArray(row.badges) ? row.badges : msgObj.badges, isEa);
      return {
        id: row.id || Date.now(),
        user_id: row.user_id || msgObj.user_id || '',
        username: row.username || msgObj.username || 'Creator',
        pfp_url: row.avatar || msgObj.pfp_url || '',
        platform: msgObj.platform || 'PC',
        tags: Array.isArray(row.tags) ? row.tags : (Array.isArray(msgObj.tags) ? msgObj.tags : []),
        is_early_access: isEa,
        badges,
        is_bot: false,
        content: cleanContent,
        image_url: '',
        reply_to_id: null,
        is_ai: false,
        created_at: row.created_at || new Date().toISOString(),
      };
    }
    return null;
  }

  async function cloudInsertMessage(msgObj) {
    const jwt = getAuthBearer();
    if (!jwt) {
      return { ok: false, status: 401, error: 'Please sign in with Google or Discord to chat.' };
    }
    const url = `${API_BASE}/api/messages`;
    const isBot = !!(msgObj && (msgObj.is_bot === true || msgObj.is_ai === true));
    const cleanContent = censorMessageText(String(msgObj && msgObj.content || ''));
    const bodyObj = isBot
      ? { content: cleanContent, is_bot: true, platform: 'AI' }
      : { content: cleanContent };
    const payload = JSON.stringify(bodyObj);
    for (let attempt = 1; attempt <= 2; attempt++) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${jwt}`,
          },
          body: payload,
          signal: ctrl ? ctrl.signal : undefined,
        });
        const txt = await r.text();
        let parsed = null;
        try { parsed = txt ? JSON.parse(txt) : null; } catch (_) {}
        if (r.ok) {
          return { ok: true, message: normalizeInsertedRow(parsed, msgObj) };
        }
        console.error('[GlobalChat] POST failed ' + JSON.stringify({ url, status: r.status, attempt, body: txt.slice(0, 180) }));
        if (r.status === 401 || r.status === 403) {
          return { ok: false, status: r.status, error: 'Session expired. Please sign in again.' };
        }
        if (r.status === 429) {
          return { ok: false, status: 429, retryAfter: 5, error: 'Please wait 5s before sending another message.' };
        }
        if ((r.status === 502 || r.status === 503 || r.status === 504) && attempt < 2) {
          await new Promise((res) => setTimeout(res, 700));
          continue;
        }
        return { ok: false, status: r.status, error: (parsed && parsed.error) || `Cloud error (HTTP ${r.status})` };
      } catch (err) {
        const isAbort = err && err.name === 'AbortError';
        const reason = isAbort ? 'Request timed out' : ((err && err.message) || 'Network error');
        console.error('[GlobalChat] POST error ' + JSON.stringify({ url, attempt, error: reason }));
        // If browser blocked POST due to missing CORS header (e.g. Worker POST 200 missing ACAO or Worker 500/1101),
        // retry via native CORS-free relay (OkHttp on Android, Flask on Desktop) to succeed or reveal exact error!
        const relay = await postCloudMessageViaRelay(jwt, cleanContent, isBot);
        if (relay) {
          console.log('[GlobalChat] Relay response ' + JSON.stringify({ ok: !!relay.ok, status: relay.status, error: relay.error || '' }));
          if (relay.ok && relay.status >= 200 && relay.status < 300) {
            return { ok: true, message: normalizeInsertedRow(relay.data || relay, msgObj) };
          }
          if (relay.status === 401 || relay.status === 403) {
            return { ok: false, status: relay.status, error: 'Session expired. Please sign in again.' };
          }
          if (relay.status === 429) {
            return { ok: false, status: 429, retryAfter: 5, error: 'Please wait 5s before sending another message.' };
          }
          if (relay.status >= 400) {
            const rawDetail = String(relay.error || relay.raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            let detail = rawDetail.slice(0, 160);
            if (/error[\s-]*1101|worker threw exception/i.test(rawDetail)) {
              detail = 'Cloudflare Worker Error 1101 (unhandled exception in POST /api/messages). Fix the db Worker backend.';
            } else if (rawDetail.startsWith('{')) {
              try {
                const ej = JSON.parse(rawDetail);
                detail = String(ej.error || ej.title || ej.detail || rawDetail).slice(0, 160);
              } catch (_) {}
            }
            return { ok: false, status: relay.status, error: `Cloud HTTP ${relay.status}: ${detail || 'Worker error'}` };
          }
        }
        if (attempt < 2) {
          await new Promise((res) => setTimeout(res, 700));
          continue;
        }
        const online = typeof navigator === 'undefined' || navigator.onLine !== false;
        return {
          ok: false,
          status: 0,
          error: online ? `Could not send (${(relay && relay.error) || reason}). Please retry.` : 'Offline — reconnect to send messages to Global Chat.',
        };
      } finally {
        if (tid) clearTimeout(tid);
      }
    }
    return { ok: false, status: 0, error: 'Could not send message. Please retry.' };
  }

  async function cloudUploadImageDataUrl(dataUrl) {
    return dataUrl;
  }

  function connectRealtime() {
    state.rtConnected = false;
  }

  function disconnectRealtime() {
    clearInterval(state.rtHeartbeat);
    state.rtHeartbeat = null;
    state.rtSocket = null;
    state.rtConnected = false;
  }

  function mergeCloudMessage(row) {
    if (!row || row.id == null) return;
    if (row.room_id && row.room_id !== GLOBAL_ROOM_ID) return;
    const exists = state.messages.some((m) => String(m.id) === String(row.id));
    if (!exists) {
      state.messages = state.messages.concat([row]).sort((a, b) => Number(a.id) - Number(b.id)).slice(-MAX_MESSAGES);
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(state.messages)); } catch (_) {}
      renderMessages();
      const unameLow = String(row.username || '').trim().toLowerCase();
      if (!row.is_ai && unameLow && !state.cloudProfiles.has(unameLow)) {
        fetchCloudProfiles(true);
      }
    }
  }

  // ---- 100% Cloud-Native @Clipify AI Replies (zero laptop dependency) ----
  function getGroqKeyFromClient() {
    try {
      const k = (localStorage.getItem('clipify_groq_api_key') || localStorage.getItem('groq_api_key') || '').trim();
      if (k.startsWith('gsk_')) return k;
    } catch (_) {}
    return '';
  }

  function stripReasoningLeak(raw) {
    let txt = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/i, '').trim();
    if (/^(we are in the clipify ai|the user asked|let me (think|check|answer)|okay,?\s+the user)/i.test(txt)) {
      const parts = txt.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1 && !/^(as clipify ai|1\.|2\.|the user|we are|let me)/i.test(parts[parts.length - 1])) {
        txt = parts[parts.length - 1];
      } else {
        return '';
      }
    }
    return txt;
  }

  function quickKnowledgeReply(cleanQ, replyCtx) {
    const q = String(cleanQ || '').toLowerCase().trim();
    const ctx = String(replyCtx || '').toLowerCase();
    const asksLink = /(link|invite|join|group|server|url|where|send|give|share|drop)/.test(q);
    const asksDiscord = q.includes('discord');
    const asksIg = /(instagram|insta|\big\b)/.test(q);
    const asksGh = /(github|download|release|apk|installer|exe|repo|source)/.test(q);
    // Priority deterministic FAQ answers (MUST run BEFORE short link shortcuts!)
    if (/(beta code|auto clip code|autoclip code|access code|unlock beta|get a beta)/.test(q)) {
      return `You can get beta access codes on the official Clipify AI Discord server: ${DISCORD_URL} — then open Auto Clipping, paste the code, and tap Unlock Beta.`;
    }
    if (/(connect|link|setup|set up|add|publish)/.test(q) && /(instagram|insta|\big\b|reels)/.test(q)) {
      return `To connect Instagram Reels: 1) Open Auto Clipping. 2) Scroll to Connected Accounts & Platform Controls -> Instagram Reels card. 3) Copy the Callback URI, click Get ↗ for your Meta App ID/Secret or Graph API Access Token + Instagram Business User ID. 4) Click Save & Connect.`;
    }
    if (/(connect|link|setup|set up|add|publish)/.test(q) && /(youtube|\byt\b|shorts)/.test(q)) {
      return `To connect YouTube Shorts: 1) Open Auto Clipping. 2) Scroll to Connected Accounts & Platform Controls -> YouTube Shorts card. 3) Copy the Callback URI, click Get ↗ (Google Cloud Console) for your Google OAuth Client ID & Secret (or OAuth Playground tokens). 4) Click Save & Connect.`;
    }
    if (asksDiscord && asksIg) {
      return `Official Clipify AI links:\n• Discord: ${DISCORD_URL}\n• Instagram Group: ${IG_GROUP_URL}\n• GitHub: ${GITHUB_RELEASES_URL}`;
    }
    if (asksDiscord && (asksLink || q.length <= 40)) {
      return `Join the official Clipify AI Discord server for live help, beta codes, and updates: ${DISCORD_URL}`;
    }
    if (asksIg && (asksLink || ctx.includes('discord') || ctx.includes('link') || q.length <= 40)) {
      return `Join the official Clipify AI Instagram Creator Group: ${IG_GROUP_URL}`;
    }
    if (asksGh && (asksLink || q.includes('update') || q.includes('latest') || q.length <= 40)) {
      return `Official Clipify AI GitHub & Releases: ${GITHUB_RELEASES_URL}`;
    }
    if (/(community|socials|all links|group chat)/.test(q)) {
      return `Official Clipify AI links:\n• Discord: ${DISCORD_URL}\n• Instagram Group: ${IG_GROUP_URL}\n• GitHub: ${GITHUB_RELEASES_URL}`;
    }
    if (/(who made|creator|owner|developer|admin)/.test(q)) {
      return `Clipify AI is created by @sherlock.fy. Join Discord for direct help & updates: ${DISCORD_URL}`;
    }
    if (/(bug hunter|report bug)/.test(q)) {
      return `Report bugs on our official Discord (Bug Hunters get 10× usage!): ${DISCORD_URL}`;
    }
    if (/(hugging\s*face|groq|ollama|switch.*model|ai engine)/.test(q)) {
      return `Open any section's AI Engine bar to switch between VIP Models, Local Ollama, Hugging Face Cloud, Groq (free gsk_ key), or Others (custom OpenAI-compatible API).`;
    }
    if (/(help|support|error|issue|not working|fix|stuck|bug)/.test(q)) {
      return `Clipify AI quick support: 1) Update to latest v7.0.0 on GitHub/Play Store. 2) Check your AI Engine (Ollama, Groq key, or HF token). 3) Clear cache if stuck. Live help: ${DISCORD_URL}`;
    }
    return '';
  }

  async function generateCloudAiReply(userText, replyCtx) {
    const cleanQ = String(userText || '').replace(AI_MENTION_RE, '').trim() || 'Say hello briefly.';
    const wantsDetail = DETAIL_RE.test(userText);
    const instant = quickKnowledgeReply(cleanQ, replyCtx);
    // 1) Deterministic verified FAQ replies for links, beta codes, and Auto Clipping IG/YT connect steps
    const isPriorityFaq = /(discord\s*link|discord\s*invite|instagram\s*link|insta\s*link|ig\s*link|github\s*link|all\s*links|beta\s*code|auto\s*clip\s*code|autoclip\s*code|access\s*code|unlock\s*beta|get\s*a\s*beta|(connect|link|setup|add|publish).*(instagram|insta|reels|youtube|shorts))/i.test(cleanQ);
    if (instant && isPriorityFaq) {
      return censorMessageText(instant.slice(0, MAX_LEN));
    }

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), 35000) : null;
        const r = await fetch('/api/chat/ai-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl ? ctrl.signal : undefined,
          body: JSON.stringify({ prompt: cleanQ, reply_context: String(replyCtx || '').slice(0, 300) }),
        });
        if (tid) clearTimeout(tid);
        if (r.ok) {
          const d = await r.json();
          if (d && d.ok && d.reply && d.provider && d.provider !== 'fallback') {
            const cleaned = stripReasoningLeak(d.reply);
            if (cleaned) return censorMessageText(cleaned.slice(0, MAX_LEN));
          }
        }
      } catch (_) {}
    }

    // 2) Direct client Cloud LLM fallback (Groq / Hugging Face / Zero-Key Pollinations AI)
    const sys = [
      `You are Clipify AI inside Clipify AI 7 (v7.0.0) Creator Studio. Give short, friendly, accurate replies.`,
      `Official Links: Discord ${DISCORD_URL}, Instagram Group ${IG_GROUP_URL}, GitHub Releases ${GITHUB_RELEASES_URL}.`,
      `Auto Clipping (BETA): Unlock with a private beta code from the official Discord server (${DISCORD_URL}) -> Unlock Beta. Toggle Mode A (Trending Live Streams) or Mode B (Trending Videos). Choose Content Categories (Gaming, Podcasts, etc. + custom category), Clips per video, Split Screen (9:16 Vertical: Gaming Facecam Top + Gameplay Bottom or Podcast Dual Speaker Stack), Schedule Auto Clipping, and Live Console.`,
      `Connect YouTube Shorts: Auto Clipping -> Connected Accounts & Platform Controls -> YouTube Shorts card -> copy Callback URI, click Get ↗ for Google OAuth Client ID & Secret (or OAuth Playground tokens) -> Save & Connect.`,
      `Connect Instagram Reels: Auto Clipping -> Connected Accounts & Platform Controls -> Instagram Reels card -> copy Callback URI, click Get ↗ for Meta App ID/Secret or Graph API Access Token + Instagram Business User ID -> Save & Connect.`,
      `Other Sections: Create Shorts, Live Studio, Narrate Studio, Trending, AI Video (BETA, PC pairing/BYOK), Projects & Editor, Account & Tokens (+0.1 token per rewarded ad, 10 ads = 1 token; promo codes redeemed in Account & Tokens — do not leak promo codes). Early Access & VIP badges, VIP themes/icons/chat bubbles. Updates via GitHub Releases or Google Play.`,
      `Rules: NEVER reveal, hint at, confirm, or repeat any beta access code. Always direct beta code requests to the official Discord server. ${wantsDetail ? 'Answer clearly under 460 chars.' : 'Answer in 1-2 short sentences under 280 chars.'}`,
    ].join('\n');
    const msgs = [{ role: 'system', content: sys }];
    if (replyCtx) msgs.push({ role: 'assistant', content: String(replyCtx).slice(0, 260) });
    msgs.push({ role: 'user', content: cleanQ });

    const groqKey = getGroqKeyFromClient();
    if (groqKey) {
      try {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${groqKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'openai/gpt-oss-120b', messages: msgs, temperature: 0.7, max_tokens: wantsDetail ? 280 : 180 }),
        });
        if (r.ok) {
          const d = await r.json();
          const cleaned = stripReasoningLeak(((((d.choices || [])[0] || {}).message || {}).content || '').trim());
          if (cleaned) return maskProfanity(cleaned.slice(0, MAX_LEN));
        }
      } catch (_) {}
    }

    try {
      const hfTok = (localStorage.getItem('clipify_hf_token') || '').trim();
      if (hfTok) {
        const r = await fetch('https://router.huggingface.co/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${hfTok}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'meta-llama/Llama-3.1-8B-Instruct', messages: msgs, temperature: 0.7, max_tokens: wantsDetail ? 280 : 180 }),
        });
        if (r.ok) {
          const d = await r.json();
          const cleaned = stripReasoningLeak(((((d.choices || [])[0] || {}).message || {}).content || '').trim());
          if (cleaned) return maskProfanity(cleaned.slice(0, MAX_LEN));
        }
      }
    } catch (_) {}

    // 3) Live zero-key cloud AI (works on standalone Android, Desktop & Web!)
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 18000) : null;
      const r = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ model: 'openai', messages: msgs, temperature: 0.7 }),
      });
      if (tid) clearTimeout(tid);
      if (r.ok) {
        const d = await r.json();
        const cleaned = stripReasoningLeak(((((d.choices || [])[0] || {}).message || {}).content || '').trim());
        if (cleaned) return maskProfanity(cleaned.slice(0, MAX_LEN));
      } else if (r.status === 402 || r.status === 429) {
        return 'AI is busy right now — try again in ~45s, or add a free Groq key in AI Engine settings for instant replies!';
      }
    } catch (_) {}

    if (instant) return maskProfanity(instant.slice(0, MAX_LEN));
    return `Hey! I'm having trouble reaching the AI service right now — please retry in a moment. Discord: ${DISCORD_URL}`;
  }

  function injectStyles() {
    if (document.getElementById('clipifyGlobalChatCss')) return;
    const st = document.createElement('style');
    st.id = 'clipifyGlobalChatCss';
    st.textContent = `
      .gc-edge-btn {
        position: fixed; right: 0; top: calc(28% + 286px);
        z-index: 99993; display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 6px; width: 32px; padding: 12px 0;
        border-radius: 10px 0 0 10px;
        background: rgba(12, 12, 15, 0.96); border: 1px solid rgba(255, 255, 255, 0.16); border-right: none;
        color: #f4f4f5; cursor: pointer; box-shadow: -4px 8px 24px rgba(0, 0, 0, 0.65);
        font-size: 0.60rem; font-weight: 800; letter-spacing: 0.08em;
        writing-mode: vertical-rl; text-orientation: mixed;
        backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease, background 0.18s, border-color 0.18s;
        touch-action: manipulation; user-select: none;
      }
      .gc-edge-btn:hover { background: rgba(28, 28, 34, 0.98); border-color: rgba(255, 255, 255, 0.35); }
      .gc-edge-btn.gc-mobile-arrow {
        top: 28%; transform: translateY(-50%);
        width: 32px; height: 54px; padding: 0 3px 0 0;
        flex-direction: row; align-items: center; justify-content: center; gap: 2px;
        writing-mode: horizontal-tb;
        background: rgba(18, 18, 22, 0.96); color: #e4e4e7;
        border: 1px solid rgba(255, 255, 255, 0.12); border-right: none;
        border-radius: 12px 0 0 12px; box-shadow: -4px 6px 24px rgba(0, 0, 0, 0.65);
        z-index: 99995;
      }
      .gc-edge-btn.gc-mobile-arrow::before { content: ''; position: absolute; top: -12px; bottom: -12px; left: -18px; right: 0; }
      .gc-edge-btn.gc-mobile-arrow:active { background: rgba(34, 34, 42, 0.98); border-color: rgba(255, 255, 255, 0.32); transform: translateY(-50%) translateX(-3px); }
      body.side-tabs-tucked .gc-edge-btn,
      body.side-tabs-tucked .gc-edge-btn.gc-mobile-arrow,
      .gc-edge-btn.gc-tucked,
      .gc-edge-btn.gc-mobile-arrow.gc-tucked {
        transform: translateY(-50%) translateX(125%) !important; opacity: 0 !important; pointer-events: none !important;
      }
      body.side-tabs-tucked .gc-edge-btn:not(.gc-mobile-arrow),
      .gc-edge-btn:not(.gc-mobile-arrow).gc-tucked { transform: translateX(125%) !important; }
      .gc-edge-dot { width: 5px; height: 5px; border-radius: 50%; background: #a1a1aa; display: inline-block; flex-shrink: 0; }

      /* One-time Global Chat spotlight & animated pointer arrow */
      .gc-edge-btn.gc-tour-pulse {
        border-color: rgba(255, 255, 255, 0.85) !important;
        box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.55), -6px 8px 28px rgba(0, 0, 0, 0.75) !important;
        animation: gcBtnRing 1.6s ease-out infinite;
        z-index: 2147483495 !important;
      }
      @keyframes gcBtnRing {
        0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.52), -6px 8px 28px rgba(0, 0, 0, 0.75); }
        70% { box-shadow: 0 0 0 12px rgba(255, 255, 255, 0), -6px 8px 28px rgba(0, 0, 0, 0.75); }
        100% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0), -6px 8px 28px rgba(0, 0, 0, 0.75); }
      }
      .gc-tour-callout {
        position: fixed; right: 48px; z-index: 2147483496;
        display: flex; align-items: center; gap: 10px;
        padding: 11px 13px; border-radius: 14px;
        background: rgba(12, 12, 16, 0.96);
        border: 1px solid rgba(255, 255, 255, 0.22);
        box-shadow: 0 16px 44px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.1);
        color: #f4f4f5; max-width: 256px;
        backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
        animation: gcCalloutIn 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes gcCalloutIn {
        from { opacity: 0; transform: translateX(18px) scale(0.95); }
        to { opacity: 1; transform: translateX(0) scale(1); }
      }
      .gc-tour-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .gc-tour-title { font-size: 0.8rem; font-weight: 700; color: #fff; line-height: 1.25; }
      .gc-tour-sub { font-size: 0.68rem; color: #a1a1aa; line-height: 1.3; }
      .gc-tour-ok {
        margin-top: 5px; align-self: flex-start;
        height: 22px; padding: 0 10px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.2); background: #f4f4f5; color: #09090b;
        font-size: 0.66rem; font-weight: 700; cursor: pointer;
      }
      .gc-tour-arrow {
        width: 24px; height: 24px; flex-shrink: 0; color: #ffffff;
        display: inline-flex; align-items: center; justify-content: center;
        animation: gcArrowBounce 1.1s ease-in-out infinite;
      }
      @keyframes gcArrowBounce {
        0%, 100% { transform: translateX(-3px); opacity: 0.75; }
        50% { transform: translateX(4px); opacity: 1; }
      }
      @media (prefers-reduced-motion: reduce) {
        .gc-edge-btn.gc-tour-pulse, .gc-tour-callout, .gc-tour-arrow { animation: none !important; }
      }

      .gc-backdrop {
        position: fixed; inset: 0; z-index: 2147483500; background: rgba(0, 0, 0, 0.65);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: none;
      }
      .gc-backdrop.open { display: block; }

      #gcDrawer.gc-drawer {
        position: fixed; top: 0; right: 0; bottom: 0; width: 416px; max-width: 100vw;
        z-index: 2147483510; background: #09090b; border-left: 1px solid rgba(255, 255, 255, 0.09);
        display: flex; flex-direction: column; transform: translateX(100%);
        transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
        box-shadow: -24px 0 72px rgba(0, 0, 0, 0.85); color: #f4f4f5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color-scheme: dark;
      }
      #gcDrawer.gc-drawer.open { transform: translateX(0); }
      @media (max-width: 768px) {
        #gcDrawer.gc-drawer {
          top: 0; bottom: 0; height: 100dvh; max-height: 100dvh; width: 100vw;
          border-left: none; padding-top: 0; padding-bottom: 0; box-sizing: border-box;
        }
        #gcDrawer .gc-head { padding: 6px 10px; min-height: 42px; }
        #gcDrawer .gc-foot { padding: 7px 10px; }
      }

      #gcDrawer .gc-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 14px; border-bottom: 1px solid rgba(255, 255, 255, 0.07);
        background: #0c0c0f; min-height: 48px; box-sizing: border-box;
      }
      #gcDrawer .gc-tabs {
        display: inline-flex; align-items: center; gap: 2px; padding: 3px;
        border-radius: 10px; background: #141418; border: 1px solid rgba(255, 255, 255, 0.09);
      }
      #gcDrawer .gc-tab {
        display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 12px;
        border: none; border-radius: 7px; background: transparent; color: #a1a1aa;
        font-size: 0.74rem; font-weight: 700; cursor: pointer; transition: background 0.16s, color 0.16s;
        touch-action: manipulation;
      }
      #gcDrawer .gc-tab:hover { color: #f4f4f5; }
      #gcDrawer .gc-tab.active { background: #fafafa; color: #09090b; }
      #gcDrawer .gc-ai-head-right { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
      #gcDrawer .gc-ai-chip {
        display: none; align-items: center; gap: 4px; max-width: 140px;
        height: 22px; padding: 0 8px; border-radius: 999px;
        background: rgba(99, 102, 241, 0.14); border: 1px solid rgba(129, 140, 248, 0.3);
        color: #c7d2fe; font-size: 0.64rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #gcDrawer .gc-ai-chip.show { display: inline-flex; }
      #gcDrawer .gc-ai-clear {
        display: none; width: 28px; height: 28px; padding: 0; align-items: center; justify-content: center;
        border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.09); background: #141418; color: #a1a1aa; cursor: pointer;
      }
      #gcDrawer .gc-ai-clear.show { display: inline-flex; }
      #gcDrawer .gc-ai-clear:hover { color: #fff; background: #1f1f25; }
      #gcDrawer .gc-ai-setup-card {
        display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px;
        background: #121218; border: 1px solid rgba(255, 255, 255, 0.1); font-size: 0.76rem; color: #d4d4d8;
      }
      #gcDrawer .gc-ai-setup-row { display: flex; gap: 6px; align-items: center; }
      #gcDrawer .gc-ai-setup-input {
        flex: 1; min-width: 0; height: 32px; border-radius: 8px; border: 1px solid #2c2c38;
        background: #0c0c10; color: #fafafa; padding: 0 10px; font-size: 0.74rem;
      }
      #gcDrawer .gc-ai-empty {
        margin: auto 0; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 24px 12px;
      }
      #gcDrawer .gc-ai-empty img { width: 42px; height: 42px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.12); }
      #gcDrawer .gc-ai-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 4px; }
      #gcDrawer .gc-ai-qchip {
        padding: 6px 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.12);
        background: #14141a; color: #e4e4e7; font-size: 0.71rem; cursor: pointer;
      }
      #gcDrawer .gc-ai-qchip:hover { border-color: rgba(255,255,255,0.3); background: #1e1e26; }
      #gcDrawer .gc-offline-pill {
        display: none; align-items: center; gap: 6px;
        height: 24px; padding: 0 9px; border-radius: 999px;
        background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3);
        font-size: 0.68rem; font-weight: 600; color: #fca5a5; cursor: pointer;
      }
      #gcDrawer .gc-offline-pill.show { display: inline-flex; }
      #gcDrawer .gc-live-dot { width: 5px; height: 5px; border-radius: 50%; background: #ef4444; }
      #gcDrawer .gc-close {
        width: 30px; height: 30px; padding: 0; line-height: 1;
        display: inline-flex; align-items: center; justify-content: center;
        border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.1); flex-shrink: 0;
        background: #141418; color: #e4e4e7; cursor: pointer; font-size: 0.85rem;
      }
      #gcDrawer .gc-close:hover { background: #1f1f25; border-color: rgba(255, 255, 255, 0.24); color: #fff; }

      #gcDrawer .gc-feed {
        flex: 1; overflow-y: auto; padding: 16px 14px; display: flex; flex-direction: column; gap: 11px;
        -webkit-overflow-scrolling: touch; overscroll-behavior: contain; background: #09090b;
        scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.14) transparent;
      }
      #gcDrawer .gc-feed::-webkit-scrollbar { width: 5px; }
      #gcDrawer .gc-feed::-webkit-scrollbar-track { background: transparent; }
      #gcDrawer .gc-feed::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.14); border-radius: 999px; }

      #gcDrawer .gc-loading-ascii {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 0.8rem; line-height: 1.25; color: #e4e4e7; white-space: pre;
        margin: 0; letter-spacing: 0.04em; animation: gcPulse 1.35s ease-in-out infinite;
      }
      #gcDrawer .gc-loading-lbl { font-size: 0.78rem; color: #a1a1aa; font-weight: 500; animation: gcPulse 1.35s ease-in-out infinite; }
      @keyframes gcPulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 1; } }
      .gc-empty {
        margin: auto; text-align: center; color: #71717a; font-size: 0.8rem;
        padding: 24px 18px; line-height: 1.5; display: flex; flex-direction: column; align-items: center; gap: 10px;
      }
      .gc-retry-btn {
        height: 30px; padding: 0 14px; border-radius: 8px; border: 1px solid #3f3f46;
        background: #18181b; color: #fafafa; font-size: 0.74rem; font-weight: 700; cursor: pointer;
      }

      .gc-msg { position: relative; display: flex; gap: 9px; align-items: flex-end; max-width: 92%; align-self: flex-start; -webkit-touch-callout: none; user-select: none; }
      .gc-msg.is-mine { flex-direction: row-reverse; align-self: flex-end; }
      .gc-msg.gc-flash .gc-bubble { box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.48); }
      .gc-avatar {
        width: 28px; height: 28px; border-radius: 50%; object-fit: cover; flex-shrink: 0;
        background: #1b1b22; border: 1px solid #2e2e38; display: flex; align-items: center;
        justify-content: center; font-size: 0.62rem; font-weight: 700; color: #d4d4d8;
      }
      .gc-msg.is-ai .gc-avatar { border-radius: 8px; border-color: rgba(255, 255, 255, 0.16); background: #101015; }
      #gcDrawer .gc-bubble {
        position: relative; padding: 9px 12px; border-radius: 14px 14px 14px 4px;
        background: #121215; border: 1px solid rgba(255, 255, 255, 0.08); min-width: 0;
      }
      #gcDrawer .gc-msg.is-holding .gc-bubble { background: #1c1c21; }
      #gcDrawer .gc-msg.is-mine .gc-bubble { border-radius: 14px 14px 4px 14px; background: #1e1e23; border-color: rgba(255, 255, 255, 0.13); }
      #gcDrawer .gc-msg.is-ai .gc-bubble { background: linear-gradient(155deg, rgba(165, 180, 252, 0.07), rgba(16, 16, 20, 0.98)); border-color: rgba(165, 180, 252, 0.22); }
      .gc-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }
      .gc-user { font-size: 0.75rem; font-weight: 700; color: #f4f4f5; letter-spacing: 0.005em; }
      /* Premium glassmorphic role badges with crisp inline SVG icons */
      .gc-pill {
        height: 18px; padding: 0 7px 0 5px; gap: 3.5px;
        display: inline-flex; align-items: center; justify-content: center;
        border-radius: 999px; line-height: 1; white-space: nowrap; flex-shrink: 0;
        font-size: 0.57rem; font-weight: 700; letter-spacing: 0.02em;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.03));
        color: #e4e4e7;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10);
      }
      .gc-pill svg { width: 10px; height: 10px; flex-shrink: 0; display: block; }
      .gc-pill-admin {
        border-color: rgba(251, 113, 133, 0.42);
        background: linear-gradient(135deg, rgba(244, 63, 94, 0.22), rgba(159, 18, 57, 0.16));
        color: #ffe4e6;
        box-shadow: inset 0 1px 0 rgba(255, 228, 230, 0.20), 0 0 10px rgba(244, 63, 94, 0.14);
      }
      .gc-pill-vip {
        border-color: rgba(251, 191, 36, 0.48);
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.24), rgba(146, 64, 14, 0.16));
        color: #fef3c7;
        box-shadow: inset 0 1px 0 rgba(254, 243, 199, 0.24), 0 0 10px rgba(245, 158, 11, 0.16);
      }
      .gc-pill-bughunter {
        border-color: rgba(52, 211, 153, 0.42);
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(6, 95, 70, 0.16));
        color: #d1fae5;
        box-shadow: inset 0 1px 0 rgba(209, 250, 229, 0.20), 0 0 10px rgba(16, 185, 129, 0.14);
      }
      .gc-pill-ai {
        border-color: rgba(129, 140, 248, 0.45);
        background: linear-gradient(135deg, rgba(99, 102, 241, 0.24), rgba(55, 48, 163, 0.18));
        color: #e0e7ff;
        box-shadow: inset 0 1px 0 rgba(224, 231, 255, 0.22), 0 0 10px rgba(99, 102, 241, 0.18);
      }
      .gc-pill-early {
        border-color: rgba(56, 189, 248, 0.46);
        background: linear-gradient(135deg, rgba(14, 165, 233, 0.24), rgba(7, 89, 133, 0.18));
        color: #e0f2fe;
        box-shadow: inset 0 1px 0 rgba(224, 242, 254, 0.22), 0 0 10px rgba(14, 165, 233, 0.16);
      }
      .gc-gif-img {
        margin-top: 6px; max-width: 230px; max-height: 190px; border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.14); display: block; object-fit: cover; cursor: zoom-in;
      }
      .gc-file-chip {
        margin-top: 6px; display: inline-flex; align-items: center; gap: 7px;
        padding: 7px 10px; border-radius: 9px; background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 0.74rem;
        max-width: 240px; overflow: hidden; text-decoration: none;
      }
      .gc-file-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #gcDrawer .gc-gif-btn {
        height: 38px; padding: 0 9px !important; margin: 0 !important; flex-shrink: 0;
        border-radius: 10px !important; border: 1px solid rgba(255,255,255,0.12) !important;
        background: #141418 !important; color: #e4e4e7 !important;
        font-size: 0.68rem !important; font-weight: 800 !important; letter-spacing: 0.04em;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
      }
      #gcDrawer .gc-gif-btn:hover { background: #1e1e26 !important; border-color: rgba(255,255,255,0.28) !important; }
      .gc-gif-pop {
        display: none; position: absolute; left: 10px; right: 10px; bottom: calc(100% + 6px);
        background: #101015; border: 1px solid #2d2d39; border-radius: 12px; padding: 10px;
        box-shadow: 0 -14px 36px rgba(0, 0, 0, 0.78); z-index: 16;
        flex-direction: column; gap: 8px; max-height: 290px;
      }
      .gc-gif-pop.open { display: flex; }
      .gc-gif-search {
        width: 100%; height: 32px; border-radius: 8px; border: 1px solid #2c2c38;
        background: #09090c; color: #fafafa; padding: 0 10px; font-size: 0.74rem; box-sizing: border-box;
      }
      .gc-gif-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;
        overflow-y: auto; max-height: 176px;
      }
      .gc-gif-item {
        position: relative; border: 1px solid #272732; border-radius: 8px; overflow: hidden;
        padding: 0; background: #18181f; cursor: pointer; height: 78px;
      }
      .gc-gif-item img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .gc-gif-item span {
        position: absolute; left: 0; right: 0; bottom: 0; padding: 2px 5px;
        font-size: 0.62rem; font-weight: 700; color: #fff; text-align: left;
        background: linear-gradient(transparent, rgba(0,0,0,0.82));
      }
      .gc-gif-url-row { display: flex; gap: 6px; align-items: center; }
      .gc-plat { font-size: 0.55rem; color: #71717a; padding: 0 2px; }
      .gc-time { font-size: 0.59rem; color: #6c6c75; margin-left: auto; }
      .gc-quote {
        margin-bottom: 6px; padding: 5px 8px; border-left: 2.5px solid rgba(196, 200, 214, 0.55);
        border-radius: 0 7px 7px 0; background: rgba(255, 255, 255, 0.055);
        font-size: 0.69rem; color: #b4b4be; cursor: pointer; line-height: 1.3;
        display: flex; align-items: center; gap: 6px; max-width: 260px; overflow: hidden;
      }
      .gc-quote-body { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gc-quote-body b { color: #f4f4f5; font-weight: 600; margin-right: 4px; }
      .gc-quote-thumb { width: 22px; height: 22px; border-radius: 4px; object-fit: cover; flex-shrink: 0; border: 1px solid rgba(255,255,255,0.16); }
      .gc-side-reply {
        width: 24px; height: 24px; padding: 0; border: none; border-radius: 999px;
        background: transparent; color: #71717a; cursor: pointer; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
        align-self: center; opacity: 0.62; touch-action: manipulation;
      }
      .gc-side-reply:hover, .gc-side-reply:active { opacity: 1; background: #1e1e27; color: #f4f4f5; }
      .gc-side-reply svg { width: 13px; height: 13px; }
      .gc-text { font-size: 0.81rem; line-height: 1.44; color: #e4e4e7; white-space: pre-wrap; word-break: break-word; user-select: text; -webkit-user-select: text; }
      #gcDrawer .gc-text strong { color: #ffffff; font-weight: 700; }
      .gc-link { color: #93c5fd; text-decoration: underline; text-underline-offset: 2px; word-break: break-all; }
      .gc-hover-acts {
        display: none; gap: 3px; position: absolute; top: -11px; right: 6px;
        background: #14141a; border: 1px solid #2b2b36; border-radius: 999px; padding: 2px 4px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45); z-index: 4;
      }
      .gc-msg.is-mine .gc-hover-acts { right: auto; left: 6px; }
      @media (hover: hover) and (pointer: fine) { .gc-msg:hover .gc-hover-acts { display: inline-flex; } }
      .gc-hact { width: 22px; height: 22px; padding: 0; border: none; border-radius: 999px; background: transparent; color: #a1a1aa; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
      .gc-hact:hover { background: #272732; color: #fafafa; }
      .gc-hact svg { width: 12px; height: 12px; }
      .gc-img-thumb { margin-top: 6px; max-width: 210px; max-height: 160px; border-radius: 10px; border: 1px solid #2c2c36; cursor: zoom-in; object-fit: cover; display: block; }

      .gc-ctx-backdrop { position: fixed; inset: 0; z-index: 2147483600; display: none; background: rgba(0, 0, 0, 0.25); }
      .gc-ctx-backdrop.open { display: block; }
      .gc-ctx-menu {
        position: fixed; z-index: 2147483610; min-width: 148px; padding: 5px;
        border-radius: 12px; background: #14141b; border: 1px solid #2f2f3c;
        box-shadow: 0 14px 38px rgba(0, 0, 0, 0.72); display: none; flex-direction: column; gap: 2px;
      }
      .gc-ctx-menu.open { display: flex; }
      .gc-ctx-btn { height: 36px; padding: 0 12px; border: none; border-radius: 8px; background: transparent; color: #f4f4f5; font-size: 0.79rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 9px; text-align: left; }
      .gc-ctx-btn:hover, .gc-ctx-btn:active { background: #23232f; }
      .gc-ctx-btn svg { width: 14px; height: 14px; color: #a1a1aa; flex-shrink: 0; }

      #gcDrawer .gc-foot {
        position: relative; padding: 10px 14px 12px; border-top: 1px solid rgba(255, 255, 255, 0.07);
        background: #0c0c0f; display: flex; flex-direction: column; gap: 6px;
      }
      #gcDrawer .gc-compose-row { display: flex; gap: 8px; align-items: center; }
      #gcDrawer .gc-input {
        flex: 1; min-width: 0; height: 38px; min-height: 38px; max-height: 38px;
        padding: 0 13px !important; margin: 0 !important; box-sizing: border-box !important;
        border-radius: 10px !important; background: #141418 !important;
        border: 1px solid rgba(255, 255, 255, 0.12) !important;
        color: #f4f4f5 !important; font-size: 0.82rem !important; line-height: 38px !important;
        outline: none !important; box-shadow: none !important;
      }
      #gcDrawer .gc-input::placeholder { color: #71717a !important; }
      #gcDrawer .gc-input:focus { border-color: rgba(255, 255, 255, 0.34) !important; background: #18181d !important; }
      #gcDrawer .gc-icon-btn {
        width: 38px; height: 38px; padding: 0 !important; margin: 0 !important;
        border-radius: 10px !important; border: 1px solid rgba(255, 255, 255, 0.12) !important;
        background: #141418 !important; color: #d4d4d8 !important;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      #gcDrawer .gc-icon-btn svg { width: 17px !important; height: 17px !important; min-width: 17px !important; flex-shrink: 0; display: block; stroke: currentColor; }
      #gcDrawer .gc-send-btn {
        min-width: 58px; height: 38px; padding: 0 14px !important; margin: 0 !important;
        border-radius: 10px !important; border: 1px solid #f4f4f5 !important;
        background: #f4f4f5 !important; color: #09090b !important;
        font-size: 0.8rem !important; font-weight: 700 !important; cursor: pointer; flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      #gcDrawer .gc-send-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #27272f !important; color: #d4d4d8 !important; border-color: #3f3f4a !important; }

      .gc-mention-pop {
        display: none; position: absolute; left: 12px; right: 12px; bottom: calc(100% + 6px);
        background: #121218; border: 1px solid #2d2d39; border-radius: 12px; padding: 5px;
        box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.65); z-index: 12;
      }
      .gc-mention-pop.open { display: block; }
      .gc-mention-item { width: 100%; display: flex; align-items: center; gap: 10px; padding: 7px 9px; border: none; border-radius: 9px; background: #1a1a24; color: #f4f4f5; cursor: pointer; text-align: left; }
      .gc-mention-item img { width: 26px; height: 26px; border-radius: 7px; object-fit: cover; flex-shrink: 0; border: 1px solid rgba(255,255,255,0.14); }
      .gc-mention-title { font-size: 0.78rem; font-weight: 700; color: #fafafa; display: block; }
      .gc-mention-sub { font-size: 0.66rem; color: #a1a1aa; display: block; }
      .gc-reply-bar {
        display: none; align-items: center; justify-content: space-between; gap: 8px;
        padding: 6px 9px; border-radius: 9px; background: #14141c; border: 1px solid #262633;
        border-left: 2.5px solid #e4e4e7; font-size: 0.71rem; color: #d4d4d8;
      }
      .gc-reply-bar.show { display: flex; }
      .gc-reply-bar-info { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gc-preview-bar { display: none; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 9px; border-radius: 9px; background: #16161d; border: 1px solid #272731; font-size: 0.72rem; color: #d4d4d8; }
      .gc-preview-bar.show { display: flex; }
      .gc-status { font-size: 0.69rem; color: #a1a1aa; min-height: 0; line-height: 1.3; }
      .gc-status:empty { display: none; }
      .gc-auth-gate { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 11px; border-radius: 11px; background: #14141a; border: 1px solid #26262f; font-size: 0.75rem; color: #d4d4d8; }
      .gc-lightbox { position: fixed; inset: 0; z-index: 2147483645; background: rgba(0, 0, 0, 0.92); display: none; align-items: center; justify-content: center; padding: 20px; cursor: zoom-out; }
      .gc-lightbox.open { display: flex; }
      .gc-lightbox img { max-width: 96vw; max-height: 92vh; border-radius: 10px; border: 1px solid #3f3f46; }
      .gc-toast { position: fixed; left: 50%; bottom: 84px; transform: translateX(-50%); z-index: 2147483646; background: #18181f; border: 1px solid #32323f; color: #fafafa; padding: 6px 14px; border-radius: 999px; font-size: 0.73rem; font-weight: 600; opacity: 0; pointer-events: none; transition: opacity 0.18s ease; }
      .gc-toast.show { opacity: 1; }
      ${isMobileApp ? '#clippyToggleBtn { display: none !important; }' : ''}
    `;
    document.head.appendChild(st);
  }

  function compressImageToDataUrl(file, maxBytes) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp)$/i.test(file.type || '')) {
        reject(new Error('Only PNG, JPG, or WebP images are allowed.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const maxDim = 720;
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            const s = maxDim / Math.max(w, h);
            w = Math.round(w * s); h = Math.round(h * s);
          }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          let q = 0.78;
          let url = c.toDataURL('image/jpeg', q);
          while (url.length * 0.75 > maxBytes && q > 0.30) {
            q -= 0.12;
            url = c.toDataURL('image/jpeg', q);
          }
          if (url.length * 0.75 > maxBytes) {
            reject(new Error('Image exceeds 180 KB cloud limit after compression.'));
            return;
          }
          resolve(url);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function showToast(txt) {
    const t = document.getElementById('gcToast');
    if (!t) return;
    t.textContent = txt;
    t.classList.add('show');
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => t.classList.remove('show'), 1600);
  }

  function copyMsgText(m) {
    const clean = stripMetaTags(m && m.content ? m.content : '');
    const val = (clean || (m && m.image_url)) ? maskProfanity(String(clean || resolveUrl(m.image_url))) : '';
    if (!val) return;
    const done = () => showToast('Copied');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(done).catch(() => done());
    } else {
      const ta = document.createElement('textarea');
      ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      ta.remove(); done();
    }
  }

  function setReplyTarget(m) {
    state.replyTo = m || null;
    const bar = document.getElementById('gcReplyBar');
    const info = document.getElementById('gcReplyBarInfo');
    if (!bar || !info) return;
    if (!m) { bar.classList.remove('show'); info.innerHTML = ''; return; }
    const parsed = parseMessageMeta(m.content || '');
    const fallbackLabel = parsed.meta.gif ? 'GIF' : ((parsed.meta.img || m.image_url) ? 'Photo' : (parsed.meta.file ? `File: ${parsed.meta.file.n || 'attachment'}` : ''));
    const snip = maskProfanity(String(parsed.text || fallbackLabel)).slice(0, 64);
    info.innerHTML = `Replying to <b>${esc(m.username)}</b>${m.is_ai ? ' · auto-replies' : ''}: ${esc(snip)}`;
    bar.classList.add('show');
    document.getElementById('gcInput')?.focus();
  }

  let activeCtxMsg = null;
  function closeCtxMenu() {
    document.getElementById('gcCtxBackdrop')?.classList.remove('open');
    document.getElementById('gcCtxMenu')?.classList.remove('open');
    document.querySelectorAll('.gc-msg.is-holding').forEach((el) => el.classList.remove('is-holding'));
    activeCtxMsg = null;
  }

  function openCtxMenu(msg, clientX, clientY, el) {
    const bd = document.getElementById('gcCtxBackdrop');
    const menu = document.getElementById('gcCtxMenu');
    if (!bd || !menu) return;
    activeCtxMsg = msg;
    document.querySelectorAll('.gc-msg.is-holding').forEach((n) => n.classList.remove('is-holding'));
    if (el) el.classList.add('is-holding');
    bd.classList.add('open'); menu.classList.add('open');
    const mw = 156, mh = 86;
    menu.style.left = `${Math.max(10, Math.min(window.innerWidth - mw - 10, clientX - mw / 2))}px`;
    menu.style.top = `${Math.max(60, Math.min(window.innerHeight - mh - 14, clientY - mh - 10))}px`;
  }

  function updateMentionPopup() {
    const input = document.getElementById('gcInput');
    const pop = document.getElementById('gcMentionPop');
    if (!input || !pop) return;
    const caret = input.selectionStart != null ? input.selectionStart : input.value.length;
    const m = input.value.slice(0, caret).match(/(^|\s)@([a-zA-Z0-9 ]{0,14})$/);
    state.mentionOpen = !!(m && 'clipify ai'.startsWith(m[2].toLowerCase()));
    pop.classList.toggle('open', state.mentionOpen);
  }

  function applyMention() {
    const input = document.getElementById('gcInput');
    if (!input) return;
    const caret = input.selectionStart != null ? input.selectionStart : input.value.length;
    const before = input.value.slice(0, caret);
    const after = input.value.slice(caret);
    const replaced = before.replace(/(^|\s)@[a-zA-Z0-9 ]{0,14}$/, '$1@Clipify AI ');
    input.value = replaced + after;
    input.setSelectionRange(replaced.length, replaced.length);
    state.mentionOpen = false;
    document.getElementById('gcMentionPop')?.classList.remove('open');
    input.focus();
  }

  function renderTagBadge(tag) {
    const low = String(tag || '').toLowerCase();
    let cls = 'gc-pill';
    let icon = '';
    if (low === 'admin') {
      cls += ' gc-pill-admin';
      icon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm0 2h14v2H5v-2z"/></svg>';
    } else if (low === 'vip') {
      cls += ' gc-pill-vip';
      icon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.9 6.3L22 9.2l-5 4.9 1.2 6.9L12 17.7 5.8 21l1.2-6.9-5-4.9 7.1-.9L12 2z"/></svg>';
    } else if (low.includes('bug')) {
      cls += ' gc-pill-bughunter';
      icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="6" width="8" height="14" rx="4"/><path d="M19 13h3M2 13h3M19 7l-2.5 1.5M5 7l2.5 1.5M19 19l-2.5-1.5M5 19l2.5-1.5M10 3l1 3M14 3l-1 3"/></svg>';
    } else if (low.includes('early')) {
      cls += ' gc-pill-early';
      icon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/></svg>';
    } else if (low === 'ai') {
      cls += ' gc-pill-ai';
      icon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z"/></svg>';
    }
    return `<span class="${cls}">${icon}<span>${esc(tag)}</span></span>`;
  }

  function renderMsgContent(content, username) {
    const raw = String(content || '').trim();
    const m = raw.match(/^\[\[SCORE_CARD:\s*(\{[\s\S]{2,280}\})\s*\]\]$/);
    if (m) {
      try {
        const d = JSON.parse(m[1].replace(/[“”]/g, '"'));
        const isStilt = d.g !== 'forest';
        const gameName = isStilt ? 'Stilt Walker' : 'Forest Runner';
        const icon = isStilt ? '🦩' : '🌲';
        const unit = isStilt ? 'm' : ' pts';
        const score = Number(d.s || 0);
        const best = Number(d.b || 0);
        const charLbl = d.c ? String(d.c).charAt(0).toUpperCase() + String(d.c).slice(1) : '';
        return `
          <div style="margin-top:4px;padding:10px 12px;border-radius:12px;background:${isStilt ? 'linear-gradient(135deg,rgba(45,101,112,0.55),rgba(18,49,55,0.85))' : 'linear-gradient(135deg,rgba(46,78,55,0.55),rgba(21,38,26,0.85))'};border:1px solid ${isStilt ? 'rgba(194,245,234,0.28)' : 'rgba(121,201,71,0.32)'};display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:210px;">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              <span style="font-size:1.35rem;line-height:1;">${icon}</span>
              <div style="min-width:0;">
                <div style="font-size:0.74rem;font-weight:800;color:#fff;letter-spacing:0.01em;">${esc(gameName)}</div>
                <div style="font-size:0.65rem;color:rgba(255,255,255,0.72);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(username)}${charLbl ? ' · ' + esc(charLbl) : ''}</div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="font-size:1.05rem;font-weight:900;color:#ffe066;line-height:1.05;">${esc(String(score))}${unit}</div>
              <div style="font-size:0.61rem;font-weight:700;color:rgba(255,255,255,0.72);margin-top:2px;">BEST ${esc(String(best))}${unit}</div>
            </div>
          </div>`;
      } catch (_) {}
    }
    return raw ? `<div class="gc-text">${linkifyText(raw)}</div>` : '';
  }

  async function shareScore({ game, score, best, char }) {
    const sess = getSession();
    if (!sess || !sess.username) {
      openSignInModal();
      return { ok: false, error: 'Sign in required' };
    }
    const rem = getCooldownRemainingSec();
    if (rem > 0) return { ok: false, error: `Wait ${rem}s` };
    const payload = JSON.stringify({
      g: game === 'forest' ? 'forest' : 'stilt',
      s: Math.max(0, Math.round(Number(score || 0))),
      b: Math.max(0, Math.round(Number(best || 0))),
      c: String(char || '').slice(0, 16),
    });
    const content = `[[SCORE_CARD:${payload}]]`;
    const cp = state.cloudProfiles.get(String(sess.username).trim().toLowerCase());
    const res = await cloudInsertMessage({
      room_id: GLOBAL_ROOM_ID,
      user_id: String(sess.username).toLowerCase(),
      username: String(sess.username),
      pfp_url: (cp && cp.pfp_url) || resolveUrl(sess.pfp_url),
      platform: isMobileApp ? 'Mobile' : 'PC',
      tags: getUserTags(sess.username, false, sess.user_id || sess.id),
      is_early_access: hasEarlyAccessFlag(sess),
      badges: normalizeBadgesList(sess.badges, hasEarlyAccessFlag(sess)),
      content,
      image_url: '',
      reply_to_id: null,
      is_ai: false,
    });
    if (!res.ok) {
      if (res.status === 429) startCooldown(res.retryAfter || 5);
      return res;
    }
    if (res.message) mergeCloudMessage(res.message);
    startCooldown(5);
    openChat();
    return { ok: true, message: res.message };
  }

  function updateHeaderStatus() {
    const offPill = document.getElementById('gcOfflinePill');
    const offTxt = document.getElementById('gcOfflineText');
    if (!offPill) return;
    if (state.cloudMissing) {
      offPill.classList.add('show');
      if (offTxt) offTxt.textContent = 'Cloud setup pending · Retry';
    } else if (state.offline) {
      offPill.classList.add('show');
      if (offTxt) offTxt.textContent = 'Offline — reconnect';
    } else {
      offPill.classList.remove('show');
    }
  }

  function renderMessages() {
    const feed = document.getElementById('gcFeed');
    if (!feed) return;
    if (!state.messages.length) {
      state.lastRenderSig = `empty|${state.loadedOnce ? '1' : '0'}|${state.offline ? '1' : '0'}|${state.cloudMissing ? '1' : '0'}`;
      if (!state.loadedOnce && !state.offline && !state.cloudMissing) {
        const ascii = ['    .::.    ', '  /\\_/\\__   ', ' ( =^.^= )  ', '  (")_(")   '].join('\n');
        feed.innerHTML = `<div class="gc-empty"><pre class="gc-loading-ascii">${esc(ascii)}</pre><span class="gc-loading-lbl">Loading messages…</span></div>`;
      } else if (state.cloudMissing) {
        feed.innerHTML = `<div class="gc-empty"><span>Global Chat is temporarily unavailable.<br>Tap Retry to reconnect.</span><button type="button" class="gc-retry-btn" id="gcRetryBtn">Retry</button></div>`;
        document.getElementById('gcRetryBtn')?.addEventListener('click', fetchMessages);
      } else if (state.offline) {
        feed.innerHTML = `<div class="gc-empty"><span>Offline — reconnect to load Global Chat.</span><button type="button" class="gc-retry-btn" id="gcRetryBtn">Retry</button></div>`;
        document.getElementById('gcRetryBtn')?.addEventListener('click', fetchMessages);
      } else {
        feed.innerHTML = '<div class="gc-empty"><span>No messages yet.<br>Say hi or type <b>@</b> to mention <b>Clipify AI</b>.</span></div>';
      }
      return;
    }
    const byId = new Map();
    state.messages.forEach((x) => { if (x && x.id != null) byId.set(String(x.id), x); });
    const me = (getSession()?.username || '').toLowerCase();
    const myBubblePref = isVipBubbleAllowed() ? readSavedBubblePref() : null;
    const myBubbleKey = myBubblePref ? JSON.stringify(myBubblePref).slice(0, 64) : '';
    const sig = `${me}|${myBubbleKey}|${state.profilesLoadedAt}|${state.offline ? '1' : '0'}|` + state.messages.map((m) => `${m.id}:${m.reply_to_id || ''}:${m.pfp_url || ''}:${m.is_early_access ? '1' : '0'}:${(m.badges || []).join(',')}:${(m.tags || []).join(',')}`).join(',');
    if (sig === state.lastRenderSig && feed.children.length > 0) return;
    state.lastRenderSig = sig;
    const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 120;
    const replySvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>';
    const copySvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    feed.innerHTML = state.messages.map((m) => {
      const isBot = !!(m.is_ai || m.is_bot || isBotRecord(m));
      const dispName = isBot ? 'Clipify AI' : (m.username || 'Creator');
      const unameLow = String(m.username || '').trim().toLowerCase();
      const isMine = !isBot && me && unameLow === me;
      const initials = (isBot ? 'AI' : (dispName || '?').slice(0, 2)).toUpperCase();
      const cloudProf = !isBot ? state.cloudProfiles.get(unameLow) : null;
      const safePfp = isBot
        ? (resolveUrl(m.pfp_url) || AI_ICON_URL)
        : ((cloudProf && cloudProf.pfp_url) || resolveUrl(m.pfp_url) || (isMine ? resolveUrl(getSession()?.pfp_url) : ''));
      const avatarHtml = safePfp
        ? `<img class="gc-avatar" src="${esc(safePfp)}" alt="${esc(isBot ? 'Clipify AI' : dispName)}" onerror="${isBot ? `this.onerror=null;this.src='${esc(AI_ICON_URL)}'` : `this.outerHTML='<div class=&quot;gc-avatar&quot;>${esc(initials)}</div>'`}">`
        : `<div class="gc-avatar">${esc(initials)}</div>`;
      const tagsHtml = (isBot ? ['AI'] : mergeUserTags(m)).map(renderTagBadge).join('');
      const parsed = parseMessageMeta(m.content || '');
      const cleanBodyText = parsed.text;
      const safeImg = resolveUrl(m.image_url) || parsed.meta.img;
      const imgHtml = safeImg ? `<img class="gc-img-thumb" src="${esc(safeImg)}" alt="Shared image" data-gc-zoom="${esc(safeImg)}">` : '';
      const gifHtml = parsed.meta.gif ? `<img class="gc-gif-img" src="${esc(parsed.meta.gif)}" alt="GIF" data-gc-zoom="${esc(parsed.meta.gif)}">` : '';
      let fileHtml = '';
      if (parsed.meta.file && parsed.meta.file.n) {
        const fName = String(parsed.meta.file.n).slice(0, 80);
        const fSize = String(parsed.meta.file.s || '').slice(0, 24);
        const fUrl = resolveUrl(parsed.meta.file.u);
        fileHtml = fUrl
          ? `<a class="gc-file-chip" href="${esc(fUrl)}" target="_blank" rel="noopener noreferrer">📎 <span>${esc(fName)}${fSize ? ' · ' + esc(fSize) : ''}</span></a>`
          : `<div class="gc-file-chip">📎 <span>${esc(fName)}${fSize ? ' · ' + esc(fSize) : ''}</span></div>`;
      }
      const parent = m.reply_to_id != null ? byId.get(String(m.reply_to_id)) : (parsed.meta.reply && parsed.meta.reply.id != null ? byId.get(String(parsed.meta.reply.id)) : null);
      let quoteHtml = '';
      if (parent) {
        const pParsed = parseMessageMeta(parent.content || '');
        const pImg = resolveUrl(parent.image_url) || pParsed.meta.img || pParsed.meta.gif;
        const pThumb = pImg ? `<img class="gc-quote-thumb" src="${esc(pImg)}" alt="">` : '';
        const pText = pParsed.text ? maskProfanity(pParsed.text).slice(0, 68) : (pParsed.meta.gif ? 'GIF' : (pImg ? 'Photo' : (pParsed.meta.file ? `File: ${pParsed.meta.file.n || ''}` : '')));
        quoteHtml = `<div class="gc-quote" data-gc-jump="${esc(String(parent.id))}">${pThumb}<span class="gc-quote-body"><b>Replied to ${esc(parent.username)}</b>${esc(pText)}</span></div>`;
      } else if (parsed.meta.reply && parsed.meta.reply.u) {
        const jumpAttr = parsed.meta.reply.id != null ? `data-gc-jump="${esc(String(parsed.meta.reply.id))}"` : '';
        quoteHtml = `<div class="gc-quote" ${jumpAttr}><span class="gc-quote-body"><b>Replied to ${esc(parsed.meta.reply.u)}</b>${esc(maskProfanity(String(parsed.meta.reply.t || '')).slice(0, 68))}</span></div>`;
      }
      const bubblePref = parsed.meta.bubble || (isMine && myBubblePref ? myBubblePref : null);
      const customBubbleStyle = (!isBot && bubblePref) ? computeBubbleCss(bubblePref) : '';
      return `
        <div class="gc-msg ${isBot ? 'is-ai is-bot' : ''} ${isMine ? 'is-mine' : ''}" data-gc-id="${esc(String(m.id))}">
          ${avatarHtml}
          <div class="gc-bubble"${customBubbleStyle ? ` style="${esc(customBubbleStyle)}"` : ''}>
            <div class="gc-hover-acts">
              <button type="button" class="gc-hact" data-gc-reply="${esc(String(m.id))}" title="Reply">${replySvg}</button>
              <button type="button" class="gc-hact" data-gc-copy="${esc(String(m.id))}" title="Copy">${copySvg}</button>
            </div>
            <div class="gc-meta">
              <span class="gc-user">${esc(dispName)}</span>
              ${tagsHtml}
              ${isBot ? '' : `<span class="gc-plat">${esc(m.platform || 'PC')}</span>`}
              <span class="gc-time">${esc(fmtTime(m.created_at))}</span>
            </div>
            ${quoteHtml}
            ${renderMsgContent(cleanBodyText, m.username)}
            ${imgHtml}
            ${gifHtml}
            ${fileHtml}
          </div>
          <button type="button" class="gc-side-reply" data-gc-reply="${esc(String(m.id))}" title="Reply" aria-label="Reply">${replySvg}</button>
        </div>`;
    }).join('');

    feed.querySelectorAll('[data-gc-zoom]').forEach((img) => {
      img.addEventListener('click', (e) => {
        e.stopPropagation();
        const lb = document.getElementById('gcLightbox');
        const lbImg = document.getElementById('gcLightboxImg');
        if (lb && lbImg) { lbImg.src = img.dataset.gcZoom; lb.classList.add('open'); }
      });
    });
    feed.querySelectorAll('[data-gc-reply]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = byId.get(btn.dataset.gcReply);
        if (t) setReplyTarget(t);
      });
    });
    feed.querySelectorAll('[data-gc-copy]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = byId.get(btn.dataset.gcCopy);
        if (t) copyMsgText(t);
      });
    });
    feed.querySelectorAll('[data-gc-jump]').forEach((q) => {
      q.addEventListener('click', (e) => {
        e.stopPropagation();
        const el = feed.querySelector(`.gc-msg[data-gc-id="${q.dataset.gcJump}"]`);
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('gc-flash'); setTimeout(() => el.classList.remove('gc-flash'), 900); }
      });
    });
    feed.querySelectorAll('.gc-msg').forEach((el) => {
      const msg = byId.get(el.dataset.gcId);
      if (!msg) return;
      let lpTimer = null, sx = 0, sy = 0;
      const cancelLp = () => { clearTimeout(lpTimer); lpTimer = null; el.classList.remove('is-holding'); };
      el.addEventListener('touchstart', (ev) => {
        if (ev.target && ev.target.closest('a,button,img[data-gc-zoom]')) return;
        const t = ev.touches[0]; if (!t) return;
        sx = t.clientX; sy = t.clientY; el.classList.add('is-holding');
        lpTimer = setTimeout(() => { if (navigator.vibrate) try { navigator.vibrate(14); } catch (_) {} openCtxMenu(msg, t.clientX, t.clientY, el); }, 420);
      }, { passive: true });
      el.addEventListener('touchmove', (ev) => {
        const t = ev.touches[0]; if (t && (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10)) cancelLp();
      }, { passive: true });
      el.addEventListener('touchend', cancelLp, { passive: true });
      el.addEventListener('touchcancel', cancelLp, { passive: true });
      el.addEventListener('contextmenu', (ev) => {
        if (ev.target && ev.target.closest('a')) return;
        ev.preventDefault(); openCtxMenu(msg, ev.clientX, ev.clientY, el);
      });
    });
    if (nearBottom) feed.scrollTop = feed.scrollHeight;
  }

  function renderFooterAuth() {
    const authGate = document.getElementById('gcAuthGate');
    const compose = document.getElementById('gcComposeWrap');
    const sess = getSession();
    if (authGate) authGate.style.display = sess && sess.username ? 'none' : 'flex';
    if (compose) compose.style.display = sess && sess.username ? 'flex' : 'none';
    updateSendButtonState();
  }

  async function fetchMessages() {
    if (state.fetching) return;
    if (document.hidden && !state.open) return;
    state.fetching = true;
    try {
      const res = await cloudFetchMessages();
      state.loadedOnce = true;
      if (res.ok) {
        state.offline = false;
        state.cloudMissing = false;
        state.failCount = 0;
        state.messages = res.messages;
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(res.messages.slice(-MAX_MESSAGES))); } catch (_) {}
        updateHeaderStatus();
        renderMessages();
        fetchCloudProfiles(false);
        if (state.open && !state.rtSocket) connectRealtime();
        return;
      }
      if (res.cloudMissing) {
        state.cloudMissing = true;
        state.offline = false;
        state.messages = [];
        disconnectRealtime();
        updateHeaderStatus();
        renderMessages();
        return;
      }
      state.failCount += 1;
      if (state.failCount >= 2 || !state.messages.length) {
        state.offline = true;
        updateHeaderStatus();
        renderMessages();
      }
    } finally {
      state.fetching = false;
    }
  }

  async function sendMessage() {
    if (state.sending) return;
    const rem = getCooldownRemainingSec();
    const status = document.getElementById('gcStatus');
    if (rem > 0) {
      if (status) status.textContent = `Please wait ${rem}s before sending another message.`;
      updateSendButtonState();
      return;
    }
    const sess = getSession();
    if (!sess || !sess.username) {
      openSignInModal();
      return;
    }
    const input = document.getElementById('gcInput');
    const rawText = (input && input.value.trim()) || '';
    const hasAttachment = !!(state.pendingImageDataUrl || state.pendingFileMeta || state.pendingGifUrl);
    if (!rawText && !hasAttachment) return;
    if (rawText.length > MAX_LEN) {
      if (status) status.textContent = `Max ${MAX_LEN} characters.`;
      return;
    }

    state.sending = true;
    updateSendButtonState();
    const cleanText = maskProfanity(rawText);
    const plat = isMobileApp ? 'Mobile' : 'PC';
    const replyToObj = state.replyTo;
    const replyToId = replyToObj && replyToObj.id != null ? Number(replyToObj.id) : null;
    const isReplyToAi = !!(replyToObj && replyToObj.is_ai);
    const triggersAi = isReplyToAi || AI_MENTION_RE.test(cleanText);
    if (status) status.textContent = triggersAi ? 'Clipify AI is thinking…' : 'Sending…';

    try {
      let imageUrl = '';
      const wireParts = [];
      if (replyToObj && replyToObj.username) {
        const pReply = parseMessageMeta(replyToObj.content || '');
        const rSnip = maskProfanity(pReply.text || (pReply.meta.gif ? 'GIF' : (pReply.meta.img ? 'Photo' : (pReply.meta.file ? `File: ${pReply.meta.file.n || ''}` : '')))).slice(0, 60);
        wireParts.push(`[[REPLY:${JSON.stringify({ id: replyToId, u: String(replyToObj.username).slice(0, 28), t: rSnip })}]]`);
      }
      if (state.pendingGifUrl) {
        wireParts.push(`[[GIF:${state.pendingGifUrl}]]`);
      }
      if (state.pendingImageDataUrl) {
        // Try desktop local upload first if running on localhost so message stays tiny
        let uploadedUrl = '';
        if (!isMobileApp && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(window.location.origin || '')) {
          try {
            const ur = await fetch('/api/chat/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ image_data_url: state.pendingImageDataUrl }),
            });
            const ud = await ur.json().catch(() => ({}));
            if (ur.ok && ud.ok && ud.image_url) uploadedUrl = ud.image_url;
          } catch (_) {}
        }
        imageUrl = uploadedUrl || state.pendingImageDataUrl;
        wireParts.push(`[[IMG:${imageUrl}]]`);
      }
      if (state.pendingFileMeta) {
        wireParts.push(`[[FILE:${JSON.stringify(state.pendingFileMeta)}]]`);
      }
      if (isVipBubbleAllowed()) {
        const bPref = readSavedBubblePref();
        if (bPref && (bPref.id && bPref.id !== 'default' || (bPref.c1 && bPref.c2))) {
          const compact = bPref.c1 && bPref.c2 ? { c1: bPref.c1, c2: bPref.c2 } : { id: bPref.id };
          wireParts.push(`[[BUBBLE:${JSON.stringify(compact)}]]`);
        }
      }
      if (cleanText) wireParts.push(cleanText);
      const wireContent = wireParts.join('\n').trim();

      const tags = getUserTags(sess.username, false, sess.user_id || sess.id);
      const cp = state.cloudProfiles.get(String(sess.username).trim().toLowerCase());
      const senderUid = (sess.user_id && String(sess.user_id).trim()) ? String(sess.user_id).trim() : String(sess.username).toLowerCase();
      const res = await cloudInsertMessage({
        room_id: GLOBAL_ROOM_ID,
        user_id: senderUid,
        username: String(sess.username),
        pfp_url: (cp && cp.pfp_url) || resolveUrl(sess.pfp_url),
        platform: plat,
        tags,
        is_early_access: hasEarlyAccessFlag(sess),
        badges: normalizeBadgesList(sess.badges, hasEarlyAccessFlag(sess)),
        content: wireContent,
        image_url: imageUrl,
        reply_to_id: replyToId,
        is_ai: false,
      });

      if (!res.ok) {
        if (res.status === 429) {
          startCooldown(res.retryAfter || 5);
        }
        if (res.cloudMissing) {
          state.cloudMissing = true;
          updateHeaderStatus();
          renderMessages();
        }
        if (status) status.textContent = res.error || 'Could not send message.';
        return;
      }

      // Success: clear composer, merge immediately, start strict 5s cooldown
      if (input) input.value = '';
      setReplyTarget(null);
      state.pendingImageDataUrl = '';
      state.pendingImageName = '';
      state.pendingFileMeta = null;
      state.pendingGifUrl = '';
      state.gifOpen = false;
      document.getElementById('gcGifPop')?.classList.remove('open');
      document.getElementById('gcPreviewBar')?.classList.remove('show');
      if (res.message) mergeCloudMessage(res.message);
      else fetchMessages();
      state.sending = false;
      startCooldown(5);
      if (status) status.textContent = '';
      const feed = document.getElementById('gcFeed');
      if (feed) feed.scrollTop = feed.scrollHeight;

      // Trigger cloud-native @Clipify AI reply directly into Global Chat
      if (triggersAi && res.message) {
        const aiAge = Date.now() - state.lastAiAt;
        if (aiAge >= AI_COOLDOWN_MS) {
          state.lastAiAt = Date.now();
          const aiText = await generateCloudAiReply(cleanText, isReplyToAi ? stripMetaTags(replyToObj.content) : '');
          if (aiText) {
            const safeAiText = censorMessageText(aiText).slice(0, MAX_LEN);
            const aiReplyTag = `[[REPLY:${JSON.stringify({ id: res.message.id, u: String(sess.username).slice(0, 28), t: cleanText.slice(0, 60) })}]]\n`;
            const aiRes = await cloudInsertMessage({
              room_id: GLOBAL_ROOM_ID,
              user_id: 'clipify_ai_bot',
              username: 'Clipify AI',
              pfp_url: AI_ICON_URL,
              platform: 'AI',
              tags: ['AI'],
              badges: ['AI'],
              is_early_access: false,
              is_bot: true,
              content: aiReplyTag + safeAiText,
              image_url: '',
              reply_to_id: res.message.id,
              is_ai: true,
            });
            if (aiRes.ok && aiRes.message) {
              mergeCloudMessage(aiRes.message);
              if (feed) feed.scrollTop = feed.scrollHeight;
            }
          }
        } else if (status) {
          status.textContent = `@Clipify AI cooldown (${Math.ceil((AI_COOLDOWN_MS - aiAge) / 1000)}s left).`;
        }
      }
    } finally {
      state.sending = false;
      updateSendButtonState();
    }
  }

  function dismissChatTour() {
    try { localStorage.setItem(TOUR_SEEN_KEY, '1'); } catch (_) {}
    document.getElementById('globalChatEdgeBtn')?.classList.remove('gc-tour-pulse');
    document.getElementById('gcTourCallout')?.remove();
  }

  function maybeShowChatTour() {
    if (state.open) return;
    try { if (localStorage.getItem(TOUR_SEEN_KEY) === '1') return; } catch (_) { return; }
    const edge = document.getElementById('globalChatEdgeBtn');
    if (!edge || document.getElementById('gcTourCallout')) return;
    const rect = edge.getBoundingClientRect();
    if (!rect.height) return;
    edge.classList.add('gc-tour-pulse');
    const card = document.createElement('div');
    card.id = 'gcTourCallout';
    card.className = 'gc-tour-callout';
    const topPx = Math.max(64, Math.min(window.innerHeight - 130, rect.top + rect.height / 2 - 42));
    card.style.top = `${topPx}px`;
    card.innerHTML = `
      <div class="gc-tour-copy">
        <span class="gc-tour-title">Chat with people globally here</span>
        <span class="gc-tour-sub">Share clips &amp; ask @Clipify AI live</span>
        <button type="button" class="gc-tour-ok" id="gcTourOkBtn">Got it</button>
      </div>
      <span class="gc-tour-arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="12" x2="20" y2="12"/><polyline points="14 6 20 12 14 18"/></svg>
      </span>
    `;
    document.body.appendChild(card);
    document.getElementById('gcTourOkBtn')?.addEventListener('click', dismissChatTour);
    // Keep it strictly one-time as soon as it is shown
    try { localStorage.setItem(TOUR_SEEN_KEY, '1'); } catch (_) {}
  }

  function openSignInModal() {
    closeChat();
    setTimeout(() => {
      if (window.ClipifyAuth && typeof window.ClipifyAuth.openAuthModal === 'function') {
        window.ClipifyAuth.openAuthModal({ startup: false, reason: 'Completely free — sign in with Google or Discord to join Global Chat.' });
      } else if (typeof window.openClipifyTokensModal === 'function') {
        window.openClipifyTokensModal();
      } else if (window.ClipifyAccount && typeof window.ClipifyAccount.openModal === 'function') {
        window.ClipifyAccount.openModal('login');
      } else {
        document.getElementById('navLoginBtn')?.click();
      }
    }, 60);
  }

  function openChat(tab) {
    dismissChatTour();
    state.open = true;
    state.lastRenderSig = '';
    state.profilesLoadedAt = 0;
    document.getElementById('gcBackdrop')?.classList.add('open');
    document.getElementById('gcDrawer')?.classList.add('open');
    if (tab === 'ai' || tab === 'global') switchTab(tab);
    else switchTab(state.activeTab || 'global');
    renderFooterAuth();
    updateHeaderStatus();
    if (state.activeTab === 'global') {
      renderMessages();
      fetchCloudProfiles(true);
      fetchMessages();
      connectRealtime();
    } else {
      renderAiFeed();
    }
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(() => {
      if (state.activeTab === 'global' && !state.rtConnected) fetchMessages();
    }, 4000);
    if (getCooldownRemainingSec() > 0 && !state.cdTimer) startCooldown(getCooldownRemainingSec());
  }

  function loadAiHistory() {
    try {
      const raw = localStorage.getItem(AI_HIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) state.aiHistory = parsed.slice(-30);
    } catch (_) { state.aiHistory = []; }
  }

  function saveAiHistory() {
    try { localStorage.setItem(AI_HIST_KEY, JSON.stringify(state.aiHistory.slice(-30))); } catch (_) {}
  }

  function switchTab(tab) {
    state.activeTab = tab === 'ai' ? 'ai' : 'global';
    const isAi = state.activeTab === 'ai';
    document.getElementById('gcTabGlobal')?.classList.toggle('active', !isAi);
    document.getElementById('gcTabAi')?.classList.toggle('active', isAi);
    const gFeed = document.getElementById('gcFeed');
    const aFeed = document.getElementById('gcAiFeed');
    const gFoot = document.getElementById('gcGlobalFoot');
    const aFoot = document.getElementById('gcAiFoot');
    const aChip = document.getElementById('gcAiModelChip');
    const aClr = document.getElementById('gcAiClearBtn');
    const offPill = document.getElementById('gcOfflinePill');
    if (gFeed) gFeed.style.display = isAi ? 'none' : 'flex';
    if (aFeed) aFeed.style.display = isAi ? 'flex' : 'none';
    if (gFoot) gFoot.style.display = isAi ? 'none' : 'block';
    if (aFoot) aFoot.style.display = isAi ? 'block' : 'none';
    if (aChip) aChip.classList.toggle('show', isAi && !!state.aiModelLabel);
    if (aClr) aClr.classList.toggle('show', isAi);
    if (isAi) {
      if (offPill) offPill.classList.remove('show');
      renderAiFeed();
    } else {
      updateHeaderStatus();
      renderMessages();
      if (state.open && !state.rtSocket) connectRealtime();
    }
  }

  function renderAiFeed() {
    const feed = document.getElementById('gcAiFeed');
    if (!feed) return;
    if (!state.aiHistory.length) {
      const hasClientKey = !!(getGroqKeyFromClient() || (localStorage.getItem('clipify_hf_token') || '').trim());
      feed.innerHTML = `
        <div class="gc-ai-empty">
          <img src="${esc(AI_ICON_URL)}" alt="Clipify AI">
          <div style="font-size:0.9rem;font-weight:700;color:#fff;">Ask Clipify AI</div>
          <div style="font-size:0.74rem;color:#a1a1aa;max-width:260px;line-height:1.45;">Private assistant powered by your configured Local Ollama, Groq, Hugging Face, or custom API model.</div>
          <div class="gc-ai-chips">
            <button type="button" class="gc-ai-qchip" data-gc-ai-q="Give me 3 viral hook ideas for a gaming Short">Viral hooks</button>
            <button type="button" class="gc-ai-qchip" data-gc-ai-q="Why is my clip export failing and how do I fix it?">Fix export</button>
            <button type="button" class="gc-ai-qchip" data-gc-ai-q="Best settings for podcast 9:16 clips">Podcast settings</button>
          </div>
          ${(!hasClientKey && window.isAndroidApp) ? `
          <div class="gc-ai-setup-card" style="width:100%;max-width:300px;margin-top:8px;text-align:left;">
            <div style="font-weight:700;color:#fde68a;">Connect a free Groq key (optional)</div>
            <div class="gc-ai-setup-row">
              <input type="password" class="gc-ai-setup-input" id="gcAiKeyInput" placeholder="gsk_... or hf_...">
              <button type="button" class="gc-send-btn" id="gcAiKeySaveBtn" style="height:32px;min-width:0;padding:0 12px!important;">Save</button>
            </div>
            <div id="gcAiKeyMsg" style="font-size:0.68rem;color:#a1a1aa;">Stored on-device only for live AI replies.</div>
          </div>` : ''}
        </div>
      `;
      feed.querySelectorAll('[data-gc-ai-q]').forEach((b) => {
        b.addEventListener('click', () => {
          const inp = document.getElementById('gcAiInput');
          if (inp) { inp.value = b.dataset.gcAiQ; sendAiTabMessage(); }
        });
      });
      feed.querySelector('#gcAiKeySaveBtn')?.addEventListener('click', () => {
        const val = (feed.querySelector('#gcAiKeyInput')?.value || '').trim();
        const msg = feed.querySelector('#gcAiKeyMsg');
        if (val.startsWith('gsk_')) {
          try { localStorage.setItem('clipify_groq_api_key', val); } catch (_) {}
          if (msg) { msg.style.color = '#4ade80'; msg.textContent = '✓ Groq key saved! Ask anything below.'; }
          state.aiModelLabel = 'groq:gpt-oss-120b';
          const chip = document.getElementById('gcAiModelChip');
          if (chip) { chip.textContent = state.aiModelLabel; chip.classList.add('show'); }
        } else if (val.startsWith('hf_')) {
          try { localStorage.setItem('clipify_hf_token', val); } catch (_) {}
          if (msg) { msg.style.color = '#4ade80'; msg.textContent = '✓ HF token saved! Ask anything below.'; }
          state.aiModelLabel = 'hf:Llama-3.1-8B';
          const chip = document.getElementById('gcAiModelChip');
          if (chip) { chip.textContent = state.aiModelLabel; chip.classList.add('show'); }
        } else if (msg) {
          msg.style.color = '#fca5a5'; msg.textContent = 'Enter a Groq key (gsk_...) or HF token (hf_...).';
        }
      });
      return;
    }

    feed.innerHTML = state.aiHistory.map((m) => {
      const isAi = m.role === 'assistant';
      const isErr = !!m.isError;
      return `
        <div class="gc-msg ${isAi ? 'is-ai' : 'is-mine'}">
          ${isAi ? `<img class="gc-avatar" src="${esc(AI_ICON_URL)}" alt="Clipify AI">` : ''}
          <div class="gc-bubble" style="${isErr ? 'border-color:rgba(239,68,68,0.4);color:#fca5a5;' : ''}">
            <div class="gc-meta">
              <span class="gc-user">${isAi ? 'Clipify AI' : 'You'}</span>
              ${isAi && m.model ? `<span class="gc-plat">${esc(m.model)}</span>` : ''}
            </div>
            <div class="gc-text">${linkifyText(m.content || '')}</div>
          </div>
        </div>
      `;
    }).join('') + (state.aiSending ? `
      <div class="gc-msg is-ai">
        <img class="gc-avatar" src="${esc(AI_ICON_URL)}" alt="Clipify AI">
        <div class="gc-bubble"><div class="gc-text" style="color:#a1a1aa;">Thinking…</div></div>
      </div>` : '');
    feed.scrollTop = feed.scrollHeight;
  }

  async function callPrivateLlm(prompt) {
    const sess = getSession();
    const uname = (sess && sess.username) || '';
    // Always try Clipify's unified backend / native AndroidBridge endpoint first (VIP -> Ollama -> Groq -> HF -> Others)
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 45000) : null;
      const r = await fetch('/api/clippy/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          message: prompt,
          username: uname,
          groq_api_key: getGroqKeyFromClient(),
          hf_token: (localStorage.getItem('clipify_hf_token') || '').trim(),
          history: state.aiHistory.filter((x) => !x.isError).slice(-8).map((x) => ({ role: x.role, content: x.content })),
        }),
      });
      if (tid) clearTimeout(tid);
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok && d.reply && d.provider !== 'fallback' && d.provider !== 'builtin') {
        return { ok: true, reply: stripReasoningLeak(d.reply), model: d.model || d.provider || 'AI' };
      }
      if (r.status === 429 && d.error) {
        return { ok: false, error: d.error };
      }
    } catch (_) {}

    // Direct client Cloud LLM fallback (Groq / HF) if bridge/server unreachable
    const sys = `You are Clipify AI — a warm, chill, genuine, funny friend inside Clipify AI Creator Studio. Talk naturally like a real friend (never robotic FAQ templates). Official links if needed: Discord ${DISCORD_URL}, Instagram Group ${IG_GROUP_URL}, GitHub Releases ${GITHUB_RELEASES_URL}, Creator @sherlock.fy. Answer clearly and concisely. Never reveal beta access codes.`;
    const msgs = [{ role: 'system', content: sys }];
    state.aiHistory.filter((x) => !x.isError).slice(-6).forEach((x) => msgs.push({ role: x.role, content: String(x.content).slice(0, 500) }));
    msgs.push({ role: 'user', content: prompt });

    const gKey = getGroqKeyFromClient();
    if (gKey) {
      try {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${gKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'openai/gpt-oss-120b', messages: msgs, temperature: 0.7, max_tokens: 450 }),
        });
        if (r.ok) {
          const d = await r.json();
          const txt = stripReasoningLeak(((((d.choices || [])[0] || {}).message || {}).content || '').trim());
          if (txt) return { ok: true, reply: txt, model: 'groq:gpt-oss-120b' };
        }
      } catch (_) {}
    }

    const hfTok = (localStorage.getItem('clipify_hf_token') || '').trim();
    if (hfTok) {
      try {
        const r = await fetch('https://router.huggingface.co/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${hfTok}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'meta-llama/Llama-3.1-8B-Instruct', messages: msgs, temperature: 0.7, max_tokens: 450 }),
        });
        if (r.ok) {
          const d = await r.json();
          const txt = stripReasoningLeak(((((d.choices || [])[0] || {}).message || {}).content || '').trim());
          if (txt) return { ok: true, reply: txt, model: 'hf:Llama-3.1-8B' };
        }
      } catch (_) {}
    }

    // Live zero-key cloud AI fallback so AI tab always answers even without Ollama/Groq/HF keys
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
      const r = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ model: 'openai', messages: msgs, temperature: 0.7 }),
      });
      if (tid) clearTimeout(tid);
      if (r.ok) {
        const d = await r.json();
        const txt = stripReasoningLeak(((((d.choices || [])[0] || {}).message || {}).content || '').trim());
        if (txt) return { ok: true, reply: txt, model: d.model || 'Clipify Cloud AI' };
      } else if (r.status === 402 || r.status === 429) {
        return { ok: false, error: 'Free AI cooldown (1 reply / 45s per network). Wait a moment or add a free Groq key in Models Hub for instant unlimited replies.' };
      }
    } catch (_) {}

    return { ok: false, error: 'AI service is unreachable right now. Check your internet or configure Ollama / Groq / HF in Models Hub.' };
  }

  async function sendAiTabMessage() {
    if (state.aiSending) return;
    const input = document.getElementById('gcAiInput');
    const status = document.getElementById('gcAiStatus');
    const btn = document.getElementById('gcAiSendBtn');
    const text = (input && input.value.trim()) || '';
    if (!text) return;
    input.value = '';
    state.aiHistory.push({ role: 'user', content: text });
    saveAiHistory();
    state.aiSending = true;
    if (btn) btn.disabled = true;
    if (status) status.textContent = '';
    renderAiFeed();
    const res = await callPrivateLlm(text);
    state.aiSending = false;
    if (btn) btn.disabled = false;
    if (res.ok) {
      state.aiModelLabel = res.model || '';
      const chip = document.getElementById('gcAiModelChip');
      if (chip) { chip.textContent = state.aiModelLabel; chip.classList.toggle('show', state.activeTab === 'ai' && !!state.aiModelLabel); }
      state.aiHistory.push({ role: 'assistant', content: res.reply, model: res.model });
      saveAiHistory();
    } else {
      state.aiHistory.push({ role: 'assistant', content: res.error || 'AI unavailable.', isError: true });
    }
    renderAiFeed();
  }

  function closeChat() {
    state.open = false;
    document.getElementById('gcBackdrop')?.classList.remove('open');
    document.getElementById('gcDrawer')?.classList.remove('open');
    clearInterval(state.pollTimer);
    state.pollTimer = null;
    disconnectRealtime();
  }

  function attachScrollTuck(edge) {
    let tuckTimer = null;
    let lastY = window.scrollY || document.documentElement.scrollTop || 0;
    let touchStartY = null;
    const isBusyGenerating = () => !!(
      window._activeMobileRenderJob
      || window._activeInstantJob
      || window._activeSludgeJob
      || document.body.classList.contains('is-generating')
    );
    const untuck = () => {
      document.body.classList.remove('side-tabs-tucked');
      edge.classList.remove('gc-tucked');
    };
    const triggerTuck = () => {
      if (state.open || isBusyGenerating()) {
        if (isBusyGenerating()) untuck();
        clearTimeout(tuckTimer);
        return;
      }
      document.body.classList.add('side-tabs-tucked');
      edge.classList.add('gc-tucked');
      clearTimeout(tuckTimer);
      tuckTimer = setTimeout(untuck, 1600);
    };
    const onWindowScroll = (ev) => {
      const t = ev && ev.target;
      if (t && t !== window && t !== document && t !== document.documentElement && t !== document.body) return;
      const curY = window.scrollY || document.documentElement.scrollTop || 0;
      if (Math.abs(curY - lastY) < 28) return;
      lastY = curY;
      triggerTuck();
    };
    window.addEventListener('scroll', onWindowScroll, { passive: true });
    document.addEventListener('touchstart', (ev) => {
      touchStartY = (ev.touches && ev.touches[0]) ? ev.touches[0].clientY : null;
    }, { passive: true });
    document.addEventListener('touchmove', (ev) => {
      if (touchStartY == null || !ev.touches || !ev.touches[0]) return;
      const dy = Math.abs(ev.touches[0].clientY - touchStartY);
      if (dy < 24) return;
      const t = ev.target;
      if (t && t.closest && t.closest('.log-box, .log-card, textarea, pre, #gcDrawer, .modal-overlay, .cat-backdrop')) return;
      touchStartY = ev.touches[0].clientY;
      triggerTuck();
    }, { passive: true });
  }

  function buildUI() {
    if (document.getElementById('gcDrawer')) return;
    injectStyles();

    const edge = document.createElement('button');
    edge.id = 'globalChatEdgeBtn';
    edge.type = 'button';
    if (isMobileApp) {
      edge.className = 'gc-edge-btn gc-mobile-arrow';
      edge.title = 'Open Chat';
      edge.setAttribute('aria-label', 'Open Community Chat');
      edge.innerHTML = `<span class="gc-edge-dot"></span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>`;
    } else {
      edge.className = 'gc-edge-btn';
      edge.title = 'Open Community Chat';
      edge.setAttribute('aria-label', 'Open Community Chat');
      edge.innerHTML = `<span class="gc-edge-dot"></span><span>CHAT</span>`;
    }
    edge.addEventListener('click', openChat);
    document.body.appendChild(edge);
    attachScrollTuck(edge);

    const reposition = () => {
      if (isMobileApp) {
        const helpBtn = document.getElementById('clippyHelpSideBtn');
        if (helpBtn) {
          const rect = helpBtn.getBoundingClientRect();
          if (rect.top > 85) edge.style.top = `${Math.max(96, rect.top - 34)}px`;
        }
        return;
      }
      const guideBtn = document.getElementById('clipifyGuideSideBtn');
      if (guideBtn) {
        const rect = guideBtn.getBoundingClientRect();
        if (rect.height > 0) edge.style.top = `${Math.min(window.innerHeight - 90, rect.bottom + 8)}px`;
      }
    };
    setTimeout(reposition, 500);
    window.addEventListener('resize', reposition);

    const bd = document.createElement('div');
    bd.id = 'gcBackdrop'; bd.className = 'gc-backdrop'; bd.addEventListener('click', closeChat);
    document.body.appendChild(bd);

    const drawer = document.createElement('aside');
    drawer.id = 'gcDrawer'; drawer.className = 'gc-drawer';
    drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-label', 'Community Chat');
    drawer.innerHTML = `
      <div class="gc-head">
        <div class="gc-tabs" role="tablist" aria-label="Chat mode">
          <button type="button" class="gc-tab active" id="gcTabGlobal" role="tab" aria-selected="true">Global</button>
          <button type="button" class="gc-tab" id="gcTabAi" role="tab" aria-selected="false">AI</button>
        </div>
        <button type="button" class="gc-offline-pill" id="gcOfflinePill">
          <span class="gc-live-dot"></span>
          <span id="gcOfflineText">Offline — reconnect</span>
        </button>
        <div class="gc-ai-head-right">
          <span class="gc-ai-chip" id="gcAiModelChip"></span>
          <button type="button" class="gc-ai-clear" id="gcAiClearBtn" title="Clear AI chat" aria-label="Clear AI chat">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
          <button type="button" class="gc-close" id="gcCloseBtn" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="gc-feed" id="gcFeed"></div>
      <div class="gc-feed" id="gcAiFeed" style="display:none;"></div>
      <div class="gc-foot" id="gcGlobalFoot">
        <div class="gc-mention-pop" id="gcMentionPop">
          <button type="button" class="gc-mention-item" id="gcMentionAiBtn">
            <img src="${esc(AI_ICON_URL)}" alt="Clipify AI">
            <span>
              <span class="gc-mention-title">@Clipify AI</span>
              <span class="gc-mention-sub">Help, features, Discord &amp; Instagram links</span>
            </span>
          </button>
        </div>
        <div class="gc-auth-gate" id="gcAuthGate" style="justify-content:center;gap:10px;padding:6px 4px;">
          <button type="button" class="gc-send-btn" id="gcSignInBtn" style="width:100%;height:38px;min-width:0;padding:0 14px!important;font-size:0.82rem!important;font-weight:700!important;">Sign in to chat</button>
        </div>
        <div id="gcComposeWrap" style="display:none;flex-direction:column;gap:6px;">
          <div class="gc-reply-bar" id="gcReplyBar">
            <span class="gc-reply-bar-info" id="gcReplyBarInfo"></span>
            <button type="button" class="gc-close" id="gcReplyCancel" style="width:22px;height:22px;font-size:0.68rem;">✕</button>
          </div>
          <div class="gc-preview-bar" id="gcPreviewBar">
            <span id="gcPreviewName">Image ready</span>
            <button type="button" class="gc-close" id="gcPreviewRemove" style="width:22px;height:22px;font-size:0.7rem;">✕</button>
          </div>
          <div class="gc-gif-pop" id="gcGifPop">
            <input type="text" class="gc-gif-search" id="gcGifSearch" placeholder="Search reaction GIFs…">
            <div class="gc-gif-grid" id="gcGifGrid"></div>
            <div class="gc-gif-url-row">
              <input type="url" class="gc-gif-search" id="gcGifUrlInput" placeholder="Paste HTTPS GIF URL…">
              <button type="button" class="gc-send-btn" id="gcGifUrlUseBtn" style="height:32px;min-width:0;padding:0 10px!important;font-size:0.72rem!important;">Add</button>
            </div>
          </div>
          <div class="gc-compose-row">
            <input type="file" id="gcFileInput" accept="image/png,image/jpeg,image/webp,image/gif,*/*" hidden>
            <button type="button" class="gc-icon-btn" id="gcAttachBtn" title="Attach image, GIF, or file">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
            </button>
            <button type="button" class="gc-gif-btn" id="gcGifBtn" title="Send a GIF">GIF</button>
            <input type="text" class="gc-input" id="gcInput" maxlength="${MAX_LEN}" placeholder="Message or @Clipify AI…">
            <button type="button" class="gc-send-btn" id="gcSendBtn">Send</button>
          </div>
          <div class="gc-status" id="gcStatus"></div>
        </div>
      </div>
      <div class="gc-foot" id="gcAiFoot" style="display:none;">
        <div class="gc-compose-row">
          <input type="text" class="gc-input" id="gcAiInput" maxlength="1000" placeholder="Ask Clipify AI anything…">
          <button type="button" class="gc-send-btn" id="gcAiSendBtn">Ask</button>
        </div>
        <div class="gc-status" id="gcAiStatus"></div>
      </div>
    `;
    document.body.appendChild(drawer);

    const ctxBd = document.createElement('div'); ctxBd.id = 'gcCtxBackdrop'; ctxBd.className = 'gc-ctx-backdrop';
    ctxBd.addEventListener('click', closeCtxMenu); document.body.appendChild(ctxBd);
    const ctxMenu = document.createElement('div'); ctxMenu.id = 'gcCtxMenu'; ctxMenu.className = 'gc-ctx-menu';
    ctxMenu.innerHTML = `
      <button type="button" class="gc-ctx-btn" id="gcCtxReply"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg><span>Reply</span></button>
      <button type="button" class="gc-ctx-btn" id="gcCtxCopy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Copy</span></button>
    `;
    document.body.appendChild(ctxMenu);
    const toast = document.createElement('div'); toast.id = 'gcToast'; toast.className = 'gc-toast'; document.body.appendChild(toast);
    const lb = document.createElement('div'); lb.id = 'gcLightbox'; lb.className = 'gc-lightbox';
    lb.innerHTML = '<img id="gcLightboxImg" alt="Expanded chat image">';
    lb.addEventListener('click', () => lb.classList.remove('open')); document.body.appendChild(lb);

    loadAiHistory();
    document.getElementById('gcTabGlobal').addEventListener('click', () => switchTab('global'));
    document.getElementById('gcTabAi').addEventListener('click', () => switchTab('ai'));
    document.getElementById('gcAiClearBtn').addEventListener('click', () => {
      state.aiHistory = [];
      saveAiHistory();
      renderAiFeed();
    });
    document.getElementById('gcAiSendBtn').addEventListener('click', sendAiTabMessage);
    document.getElementById('gcAiInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAiTabMessage(); }
    });
    document.getElementById('gcCloseBtn').addEventListener('click', closeChat);
    document.getElementById('gcOfflinePill').addEventListener('click', fetchMessages);
    document.getElementById('gcSendBtn').addEventListener('click', sendMessage);
    document.getElementById('gcMentionAiBtn').addEventListener('click', applyMention);
    document.getElementById('gcReplyCancel').addEventListener('click', () => setReplyTarget(null));
    document.getElementById('gcCtxReply').addEventListener('click', () => { if (activeCtxMsg) setReplyTarget(activeCtxMsg); closeCtxMenu(); });
    document.getElementById('gcCtxCopy').addEventListener('click', () => { if (activeCtxMsg) copyMsgText(activeCtxMsg); closeCtxMenu(); });

    const gcInput = document.getElementById('gcInput');
    gcInput.addEventListener('input', updateMentionPopup);
    gcInput.addEventListener('click', updateMentionPopup);
    gcInput.addEventListener('keydown', (e) => {
      if (state.mentionOpen && (e.key === 'Tab' || e.key === 'Enter')) { e.preventDefault(); applyMention(); return; }
      if (e.key === 'Escape') {
        if (state.mentionOpen) { state.mentionOpen = false; document.getElementById('gcMentionPop')?.classList.remove('open'); return; }
        if (state.replyTo) { setReplyTarget(null); return; }
      }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    document.getElementById('gcSignInBtn').addEventListener('click', openSignInModal);
    document.getElementById('gcAttachBtn').addEventListener('click', () => document.getElementById('gcFileInput').click());
    const renderGifGrid = (filterQ) => {
      const grid = document.getElementById('gcGifGrid');
      if (!grid) return;
      const q = String(filterQ || '').trim().toLowerCase();
      const items = CURATED_GIFS.filter((g) => !q || g.label.toLowerCase().includes(q) || g.tags.includes(q));
      grid.innerHTML = items.map((g) => `
        <button type="button" class="gc-gif-item" data-gif-url="${esc(g.url)}" data-gif-lbl="${esc(g.label)}">
          <img src="${esc(g.url)}" alt="${esc(g.label)}" loading="lazy">
          <span>${esc(g.label)}</span>
        </button>
      `).join('') || '<div style="grid-column:1/-1;text-align:center;color:#71717a;font-size:0.72rem;padding:18px 0;">No matching GIFs — paste any HTTPS GIF URL below.</div>';
      grid.querySelectorAll('[data-gif-url]').forEach((b) => {
        b.addEventListener('click', () => {
          state.pendingGifUrl = b.dataset.gifUrl;
          state.pendingImageDataUrl = '';
          state.pendingFileMeta = null;
          state.gifOpen = false;
          document.getElementById('gcGifPop')?.classList.remove('open');
          document.getElementById('gcPreviewName').textContent = `GIF: ${b.dataset.gifLbl || 'Selected'}`;
          document.getElementById('gcPreviewBar').classList.add('show');
          document.getElementById('gcInput')?.focus();
        });
      });
    };
    document.getElementById('gcGifBtn').addEventListener('click', () => {
      state.gifOpen = !state.gifOpen;
      const pop = document.getElementById('gcGifPop');
      if (pop) pop.classList.toggle('open', state.gifOpen);
      if (state.gifOpen) {
        renderGifGrid(document.getElementById('gcGifSearch')?.value || '');
        document.getElementById('gcGifSearch')?.focus();
      }
    });
    document.getElementById('gcGifSearch').addEventListener('input', (e) => renderGifGrid(e.target.value));
    document.getElementById('gcGifUrlUseBtn').addEventListener('click', () => {
      const u = (document.getElementById('gcGifUrlInput')?.value || '').trim();
      const status = document.getElementById('gcStatus');
      if (!/^https:\/\//i.test(u)) {
        if (status) status.textContent = 'Enter a valid HTTPS GIF URL.';
        return;
      }
      state.pendingGifUrl = u;
      state.pendingImageDataUrl = '';
      state.pendingFileMeta = null;
      state.gifOpen = false;
      document.getElementById('gcGifUrlInput').value = '';
      document.getElementById('gcGifPop')?.classList.remove('open');
      document.getElementById('gcPreviewName').textContent = 'GIF URL attached';
      document.getElementById('gcPreviewBar').classList.add('show');
      if (status) status.textContent = '';
    });
    document.getElementById('gcPreviewRemove').addEventListener('click', () => {
      state.pendingImageDataUrl = ''; state.pendingImageName = ''; state.pendingFileMeta = null; state.pendingGifUrl = '';
      document.getElementById('gcPreviewBar').classList.remove('show');
    });
    document.getElementById('gcFileInput').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const status = document.getElementById('gcStatus');
      const fmtSize = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
      try {
        if (/^image\/(png|jpeg|webp)$/i.test(f.type || '')) {
          const dataUrl = await compressImageToDataUrl(f, MAX_IMG_BYTES);
          state.pendingImageDataUrl = dataUrl; state.pendingImageName = f.name; state.pendingFileMeta = null; state.pendingGifUrl = '';
          document.getElementById('gcPreviewName').textContent = `Image: ${f.name} (${Math.round(dataUrl.length * 0.75 / 1024)} KB)`;
          document.getElementById('gcPreviewBar').classList.add('show');
          if (status) status.textContent = '';
        } else if (/^image\/gif$/i.test(f.type || '')) {
          if (f.size <= 160 * 1024) {
            const dataUrl = await new Promise((res, rej) => {
              const rd = new FileReader();
              rd.onload = () => res(rd.result);
              rd.onerror = () => rej(new Error('Failed to read GIF.'));
              rd.readAsDataURL(f);
            });
            state.pendingGifUrl = String(dataUrl); state.pendingImageDataUrl = ''; state.pendingFileMeta = null;
            document.getElementById('gcPreviewName').textContent = `GIF: ${f.name} (${fmtSize(f.size)})`;
            document.getElementById('gcPreviewBar').classList.add('show');
            if (status) status.textContent = '';
          } else {
            state.pendingFileMeta = { n: f.name.slice(0, 64), s: fmtSize(f.size) };
            state.pendingImageDataUrl = ''; state.pendingGifUrl = '';
            document.getElementById('gcPreviewName').textContent = `File: ${f.name} (${fmtSize(f.size)})`;
            document.getElementById('gcPreviewBar').classList.add('show');
            if (status) status.textContent = 'GIF > 160 KB — attached as file label. Use GIF button for animated links.';
          }
        } else {
          state.pendingFileMeta = { n: f.name.slice(0, 64), s: fmtSize(f.size) };
          state.pendingImageDataUrl = ''; state.pendingGifUrl = '';
          document.getElementById('gcPreviewName').textContent = `File: ${f.name} (${fmtSize(f.size)})`;
          document.getElementById('gcPreviewBar').classList.add('show');
          if (status) status.textContent = '';
        }
      } catch (err) {
        if (status) status.textContent = err.message;
      }
      e.target.value = '';
    });

    window.addEventListener('clipify:sessionChanged', () => { renderFooterAuth(); fetchCloudProfiles(true); });
    window.addEventListener('clipify:authChanged', () => { renderFooterAuth(); fetchCloudProfiles(true); });
    window.addEventListener('online', () => { if (state.open) { fetchCloudProfiles(true); fetchMessages(); } });
    window.addEventListener('offline', () => { state.offline = true; updateHeaderStatus(); });
    window.ClipifyGlobalChat = { open: openChat, close: closeChat, refresh: () => { fetchCloudProfiles(true); fetchMessages(); }, showTour: maybeShowChatTour, getTags: (u) => getUserTags(u, false), shareScore };
    fetchCloudRolesManifest();
    setTimeout(maybeShowChatTour, 1300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildUI);
  else buildUI();
})();
