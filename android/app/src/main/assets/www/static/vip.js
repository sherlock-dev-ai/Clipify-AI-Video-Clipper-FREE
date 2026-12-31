(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const DISCORD_URL = 'https://discord.gg/rtzXTuC42R';
  let vipState = {
    vip_active: false,
    cloud_models_enabled: false,
    cloud_model: 'Qwen/Qwen2.5-72B-Instruct',
    cloud_models: [],
    token_cost: 2500,
  };

  function setMsg(text, isErr = false) {
    const el = $('vipActionMsg');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.textContent = text;
    el.style.borderColor = isErr ? '#ef4444' : '#fafafa';
    el.style.color = isErr ? '#fca5a5' : '#fafafa';
  }

  const ALL_COMPANIONS = [
    ['cat', '🐱 Cat (Default)'], ['dog', '🐶 Golden Dog'], ['fox', '🦊 Red Fox'], ['horse', '🐴 Mustang Horse'],
    ['spider', '🕷️ Shadow Spider'], ['wolf', '🐺 Timber Wolf'], ['dragon', '🐉 Emerald Dragon'], ['rabbit', '🐰 Swift Rabbit'],
    ['owl', '🦉 Night Owl'], ['frog', '🐸 Emerald Frog'], ['turtle', '🐢 Crystal Turtle'], ['penguin', '🐧 Emperor Penguin'],
    ['panda', '🐼 Giant Panda'], ['deer', '🦌 Stag Deer'], ['shark', '🦈 Cyber Shark'], ['butterfly', '🦋 Monarch Butterfly'],
    ['octopus', '🐙 Kraken Octopus'], ['eagle', '🦅 Golden Eagle'], ['tiger', '🐯 Bengal Tiger'], ['kitsune', '🦊 Spirit Kitsune'],
    ['phoenix', '🔥 Celestial Phoenix']
  ];
  const ALL_POINTERS = [
    ['liquid', '💧 Liquid Drop (Default)'], ['dot', '⚪ Minimal Dot'], ['neon', '⭕ Neon Pulse Ring'], ['starlight', '✨ Starlight Comet'],
    ['reticle', '🎯 Cyber Reticle'], ['plasma', '🔮 Plasma Vortex'], ['ember', '🔥 Ember Flame'], ['galaxy', '🌌 Galaxy Portal'],
    ['prism', '💎 Prism Crystal'], ['lightning', '⚡ Tesla Arc'], ['aurora', '🌊 Aurora Ribbon'], ['sakura', '🌸 Sakura Blossom'],
    ['dna', '🧬 Cyber Helix'], ['radar', '📡 Sonar Sweep'], ['snow', '❄️ Frost Crystal'], ['holo', '🛸 Holo Gyro'],
    ['matrix', '💚 Matrix Glyph'], ['rainbow', '🌈 Chroma Orbit'], ['void', '🕳️ Event Horizon'], ['crown', '👑 Solar Crown'],
    ['quantum', '⚛️ Quantum Atom'], ['supernova', '🌟 Supernova Ascendant']
  ];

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

  function isVipOrAdminNow() {
    if (vipState.vip_active || vipState.is_admin) return true;
    try {
      const s = JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null');
      const em = String((s && s.email) || '').trim().toLowerCase();
      const uid = String((s && (s.user_id || s.id)) || '').trim().toLowerCase();
      const u = String((s && s.username) || '').trim().toLowerCase();
      if (uid === '686526504875982888' || uid === 'discord_686526504875982888' || em === 'gauthamnairindia@gmail.com' || u === 'gauthamnairindia@gmail.com') return true;
      if (u && ['vip', 'admin'].includes(String(localStorage.getItem('clipify_user_role_' + u) || '').toLowerCase())) return true;
      if (em && ['vip', 'admin'].includes(String(localStorage.getItem('clipify_user_role_' + em) || '').toLowerCase())) return true;
      if (uid && ['vip', 'admin'].includes(String(localStorage.getItem('clipify_user_role_' + uid) || '').toLowerCase())) return true;
    } catch (_) {}
    return !!(window.ClipifyCompanionPrefs && window.ClipifyCompanionPrefs.isVip && window.ClipifyCompanionPrefs.isVip());
  }

  function readBubblePref() {
    try { return JSON.parse(localStorage.getItem(BUBBLE_PREF_KEY) || 'null') || { id: 'default' }; } catch (_) { return { id: 'default' }; }
  }

  function applyBubblePreview(pref) {
    const pv = $('vipBubblePreview');
    if (!pv) return;
    pv.style.background = '#1e1e23';
    pv.style.borderColor = 'rgba(255,255,255,0.13)';
    pv.style.color = '#fafafa';
    if (!pref) return;
    if (pref.bgImg && /^data:image\/(png|jpeg|webp);base64,/i.test(pref.bgImg)) {
      pv.style.background = `linear-gradient(rgba(9,9,11,0.52), rgba(9,9,11,0.68)), url('${pref.bgImg}') center/cover no-repeat`;
      pv.style.borderColor = 'rgba(255,255,255,0.28)';
      return;
    }
    if (pref.c1 && pref.c2) {
      pv.style.background = `linear-gradient(135deg, ${pref.c1}, ${pref.c2})`;
      pv.style.borderColor = `${pref.c2}99`;
      return;
    }
    const p = BUBBLE_PRESETS[pref.id || 'default'];
    if (p && p.bg) {
      pv.style.background = p.bg;
      pv.style.borderColor = p.border || 'rgba(255,255,255,0.2)';
      pv.style.color = p.text || '#fafafa';
    }
  }

  function syncVipBubbleControls() {
    const vip = isVipOrAdminNow();
    const badge = $('vipBubbleLockBadge');
    if (badge) {
      badge.textContent = vip ? 'UNLOCKED' : 'VIP ONLY';
      badge.style.color = vip ? '#4ade80' : '#71717a';
      badge.style.borderColor = vip ? 'rgba(74,222,128,0.4)' : '#27272a';
    }
    const grid = $('vipBubblePresets');
    const cur = readBubblePref();
    if (grid) {
      grid.innerHTML = Object.entries(BUBBLE_PRESETS).map(([id, p]) => {
        const active = (cur.id === id && !cur.c1 && !cur.bgImg);
        const bgStyle = p.bg ? `background:${p.bg};` : 'background:#1e1e23;';
        const lock = (!vip && id !== 'default') ? '🔒 ' : '';
        return `<button type="button" data-bubble-id="${id}" style="height:36px;padding:0 10px;border-radius:9px;${bgStyle}border:1px solid ${active ? '#ffffff' : (p.border || '#27272a')};color:${p.text || '#fafafa'};font-size:0.72rem;font-weight:700;cursor:pointer;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${lock}${p.label}</button>`;
      }).join('');
      grid.querySelectorAll('[data-bubble-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.bubbleId;
          const st = $('vipBubbleStatus');
          if (!vip && id !== 'default') {
            if (st) { st.style.color = '#fca5a5'; st.textContent = '🔒 VIP membership required to use custom Global Chat bubble backgrounds.'; }
            setMsg('Activate VIP to customize your Global Chat bubble background.', true);
            return;
          }
          const next = { id };
          try { localStorage.setItem(BUBBLE_PREF_KEY, JSON.stringify(next)); } catch (_) {}
          applyBubblePreview(next);
          syncVipBubbleControls();
          if (typeof window.ClipifyApplyChatBubble === 'function') window.ClipifyApplyChatBubble(next);
          if (st) { st.style.color = '#4ade80'; st.textContent = `✓ Global Chat bubble set to ${BUBBLE_PRESETS[id]?.label || id}`; }
        });
      });
    }
    applyBubblePreview(vip ? cur : { id: 'default' });
  }

  function syncVipCompanionControls() {
    const vip = isVipOrAdminNow();
    const prefs = (window.ClipifyCompanionPrefs && window.ClipifyCompanionPrefs.get)
      ? window.ClipifyCompanionPrefs.get()
      : { companionEnabled: false, companionType: 'cat', pointerEnabled: false, pointerStyle: 'liquid' };

    const dstPet = $('vipCompanionSelect');
    if (dstPet && !dstPet.options.length) {
      ALL_COMPANIONS.forEach(([val, lbl]) => {
        const opt = new Option(lbl, val);
        opt.dataset.baseLabel = lbl;
        dstPet.add(opt);
      });
    }
    const dstPtr = $('vipPointerSelect');
    if (dstPtr && !dstPtr.options.length) {
      ALL_POINTERS.forEach(([val, lbl]) => {
        const opt = new Option(lbl, val);
        opt.dataset.baseLabel = lbl;
        dstPtr.add(opt);
      });
    }

    if (dstPet) {
      const petVal = vip ? (prefs.companionType || 'cat') : 'cat';
      const validPet = Array.from(dstPet.options).some((o) => o.value === petVal) ? petVal : 'cat';
      Array.from(dstPet.options).forEach((o) => {
        const base = o.dataset.baseLabel || o.textContent.replace(/^🔒\s*/, '');
        o.dataset.baseLabel = base;
        o.textContent = vip ? base : (o.value === 'cat' ? base : `🔒 ${base}`);
        // Keep the dropdown openable to preview all animals, but non-VIP cannot select any option
        o.disabled = !vip;
      });
      dstPet.value = validPet;
      dstPet.disabled = false;
      dstPet.dataset.locked = vip ? '0' : '1';
      dstPet.style.opacity = vip ? '1' : '0.88';
      dstPet.style.cursor = 'pointer';
      dstPet.title = vip ? 'Choose your Following Animal' : 'Preview all animals · Activate VIP to select';
    }
    if (dstPtr) {
      const ptrVal = vip ? (prefs.pointerStyle || 'liquid') : 'liquid';
      const validPtr = Array.from(dstPtr.options).some((o) => o.value === ptrVal) ? ptrVal : 'liquid';
      Array.from(dstPtr.options).forEach((o) => {
        const base = o.dataset.baseLabel || o.textContent.replace(/^🔒\s*/, '');
        o.dataset.baseLabel = base;
        o.textContent = vip ? base : (o.value === 'liquid' ? base : `🔒 ${base}`);
        // Keep the dropdown openable to preview all cursor animations, but non-VIP cannot select any option
        o.disabled = !vip;
      });
      dstPtr.value = validPtr;
      dstPtr.disabled = false;
      dstPtr.dataset.locked = vip ? '0' : '1';
      dstPtr.style.opacity = vip ? '1' : '0.88';
      dstPtr.style.cursor = 'pointer';
      dstPtr.title = vip ? 'Choose your Cursor Animation' : 'Preview all cursor animations · Activate VIP to select';
    }

    const compToggle = $('vipCompanionToggle');
    const ptrToggle = $('vipPointerToggle');
    if (compToggle) {
      compToggle.checked = vip ? !!prefs.companionEnabled : true;
      compToggle.title = vip ? 'Toggle Following Animal' : 'Default Cat is active · Activate VIP to customize';
    }
    if (ptrToggle) {
      ptrToggle.checked = vip ? !!prefs.pointerEnabled : true;
      ptrToggle.title = vip ? 'Toggle Cursor Animation FX' : 'Default Liquid Cursor is active · Activate VIP to customize';
    }

    const lockNote = $('vipFxLockNote');
    if (lockNote) {
      lockNote.textContent = vip
        ? 'VIP Active · UNLIMITED AI Video & Animated Stories + Following Animal & Cursor FX unlocked'
        : 'Default Cat & Liquid Cursor active · Open dropdowns to preview all styles (VIP required to select)';
    }
    syncVipBubbleControls();
  }

  function renderVipState() {
    const active = !!vipState.vip_active;
    const pill = $('vipStatusPill');
    if (pill) {
      pill.textContent = active ? '✦ VIP ACTIVE' : 'FREE TIER';
      pill.style.background = active ? '#fafafa' : '#18181b';
      pill.style.color = active ? '#09090b' : '#a1a1aa';
      pill.style.borderColor = active ? '#fafafa' : '#27272a';
    }

    const navBadge = $('navVipBadge');
    if (navBadge) {
      navBadge.textContent = active ? 'ACTIVE' : 'PRO';
      navBadge.style.background = active ? '#fafafa' : '#18181b';
      navBadge.style.color = active ? '#09090b' : '#d4d4d8';
    }

    const sess = typeof window.ClipifyGetAccountSession === 'function' ? window.ClipifyGetAccountSession() : null;
    const balEl = $('vipTokenBalanceLabel');
    if (balEl) {
      balEl.textContent = sess
        ? `@${sess.username} · ${Number(sess.tokens || 0).toFixed(1)} Tokens`
        : 'Sign in via Tokens to pay with 2,500 Tokens';
    }

    const cloudToggle = $('vipCloudToggle');
    const cloudSel = $('vipCloudModelSelect');
    const cloudBadge = $('vipCloudLockBadge');
    if (cloudSel && Array.isArray(vipState.cloud_models) && vipState.cloud_models.length) {
      const prev = cloudSel.value;
      if (cloudSel.options.length !== vipState.cloud_models.length) {
        cloudSel.innerHTML = '';
        vipState.cloud_models.forEach((m) => cloudSel.add(new Option(m.label || m.id, m.id)));
      }
      cloudSel.value = vipState.cloud_model || prev || vipState.cloud_models[0].id;
    }
    if (cloudToggle) cloudToggle.checked = active && !!vipState.cloud_models_enabled;
    if (cloudBadge) {
      cloudBadge.textContent = active ? (vipState.cloud_models_enabled ? 'CLOUD ON' : 'READY') : 'VIP ONLY';
      cloudBadge.style.color = active ? '#fafafa' : '#71717a';
    }

    const buyBtn = $('vipBuyTokensBtn');
    if (buyBtn) {
      buyBtn.disabled = active;
      buyBtn.textContent = active ? 'VIP Already Active ✓' : 'Buy VIP · 2,500 Tokens';
      buyBtn.style.opacity = active ? '0.6' : '1';
    }

    syncVipCompanionControls();
  }

  function getSignedInUsername() {
    try {
      const s = typeof window.ClipifyGetAccountSession === 'function' ? window.ClipifyGetAccountSession() : null;
      return s && s.username ? String(s.username).trim() : '';
    } catch (_) {
      return '';
    }
  }

  function vipHeaders(extra = {}) {
    const raw = getSignedInUsername();
    const u = raw ? (/^[\x20-\x7E]*$/.test(raw) ? raw : encodeURIComponent(raw)) : '';
    let em = '';
    try {
      const s = JSON.parse(localStorage.getItem('clipify_supabase_session_v1') || 'null');
      const rawEm = String((s && s.email) || '').trim().toLowerCase();
      if (rawEm) em = /^[\x20-\x7E]*$/.test(rawEm) ? rawEm : encodeURIComponent(rawEm);
    } catch (_) {}
    return Object.assign(
      u ? { 'X-Clipify-User': u } : {},
      em ? { 'X-Clipify-Email': em } : {},
      extra,
    );
  }

  async function refreshVipStatus() {
    try {
      const u = getSignedInUsername();
      const r = await fetch(`/api/vip/status${u ? `?user=${encodeURIComponent(u)}` : ''}`, {
        cache: 'no-store',
        headers: vipHeaders(),
      });
      if (!r.ok) return;
      const d = await r.json();
      vipState = Object.assign(vipState, d);
      if (vipState.vip_active && window.ClipifyCompanionPrefs && !window.ClipifyCompanionPrefs.isVip()) {
        window.ClipifyCompanionPrefs.unlockVip(false);
      } else if (!vipState.vip_active && window.ClipifyCompanionPrefs && window.ClipifyCompanionPrefs.isVip()) {
        window.ClipifyCompanionPrefs.lockVip();
      }
      renderVipState();
    } catch (_) {}
  }

  async function activateWithCode() {
    const u = getSignedInUsername();
    if (!u) {
      if (typeof window.openClipifyTokensModal === 'function') window.openClipifyTokensModal();
      setMsg('Sign in to your Clipify account first to claim VIP.', true);
      return;
    }
    const inp = $('vipCodeInput');
    const code = (inp ? inp.value : '').trim();
    if (!code) {
      setMsg('Enter a VIP code first.', true);
      return;
    }
    setMsg('Activating VIP code…');
    try {
      const r = await fetch('/api/vip/activate', {
        method: 'POST',
        headers: vipHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ method: 'code', code, username: u }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        setMsg(d.error || 'Invalid VIP code.', true);
        return;
      }
      vipState.vip_active = true;
      if (window.ClipifyCompanionPrefs) window.ClipifyCompanionPrefs.unlockVip(true);
      setMsg(`✦ VIP Activated on @${u}! Unlimited Animated Stories, Cloud Models, Companion FX & 24h Top Pin unlocked.`);
      renderVipState();
      if (typeof window.initAnimatedStoriesView === 'function') window.initAnimatedStoriesView();
    } catch (e) {
      setMsg(e.message || 'Failed to activate VIP.', true);
    }
  }

  async function buyWithTokens() {
    if (vipState.vip_active) return;
    if (typeof window.ClipifyAccountSpendTokens !== 'function') {
      setMsg('Account module unavailable. Sign in first.', true);
      return;
    }
    const sess = typeof window.ClipifyGetAccountSession === 'function' ? window.ClipifyGetAccountSession() : null;
    if (!sess) {
      if (typeof window.openClipifyTokensModal === 'function') window.openClipifyTokensModal();
      setMsg('Sign in to your account to buy VIP for 2,500 Tokens.', true);
      return;
    }
    const spend = await window.ClipifyAccountSpendTokens(2500);
    if (!spend.ok) {
      setMsg(spend.error || 'Not enough tokens (2,500 required).', true);
      return;
    }
    try {
      const r = await fetch('/api/vip/activate', {
        method: 'POST',
        headers: vipHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ method: 'tokens', username: sess.username }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        setMsg(d.error || 'Could not activate VIP.', true);
        return;
      }
      vipState.vip_active = true;
      if (window.ClipifyCompanionPrefs) window.ClipifyCompanionPrefs.unlockVip(true);
      setMsg('✦ VIP Purchased for 2,500 Tokens! All VIP perks are now active.');
      renderVipState();
      if (typeof window.initAnimatedStoriesView === 'function') window.initAnimatedStoriesView();
    } catch (e) {
      setMsg(e.message || 'Network error.', true);
    }
  }

  async function saveCloudSettings() {
    const cloudToggle = $('vipCloudToggle');
    const cloudSel = $('vipCloudModelSelect');
    if (!vipState.vip_active) {
      if (cloudToggle) cloudToggle.checked = false;
      setMsg('Activate VIP first to enable Cloud Models.', true);
      return;
    }
    try {
      const r = await fetch('/api/vip/settings', {
        method: 'POST',
        headers: vipHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          username: getSignedInUsername(),
          cloud_models_enabled: !!(cloudToggle && cloudToggle.checked),
          cloud_model: cloudSel ? cloudSel.value : vipState.cloud_model,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        if (cloudToggle) cloudToggle.checked = false;
        setMsg(d.error || 'VIP required.', true);
        return;
      }
      vipState.cloud_models_enabled = !!d.cloud_models_enabled;
      vipState.cloud_model = d.cloud_model;
      renderVipState();
      setMsg(vipState.cloud_models_enabled ? `Cloud Model enabled: ${vipState.cloud_model}` : 'Cloud Models disabled.');
    } catch (_) {}
  }

  window.initVipView = refreshVipStatus;
  window.ClipifyIsVipActive = () => !!vipState.vip_active;

  document.addEventListener('DOMContentLoaded', () => {
    $('vipActivateCodeBtn')?.addEventListener('click', activateWithCode);
    $('vipCodeInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); activateWithCode(); }
    });
    $('vipBuyTokensBtn')?.addEventListener('click', buyWithTokens);
    $('vipCloudToggle')?.addEventListener('change', saveCloudSettings);
    $('vipCloudModelSelect')?.addEventListener('change', () => {
      if (vipState.vip_active) saveCloudSettings();
    });

    $('vipCompanionToggle')?.addEventListener('change', (e) => {
      const vip = !!vipState.vip_active || !!(window.ClipifyCompanionPrefs?.isVip?.());
      if (!vip) {
        e.target.checked = true;
        setMsg('Default Cat is always active. Activate VIP to customize Following Animal.', true);
        return;
      }
      window.ClipifyCompanionPrefs?.set({ companionEnabled: !!e.target.checked });
    });
    $('vipPointerToggle')?.addEventListener('change', (e) => {
      const vip = !!vipState.vip_active || !!(window.ClipifyCompanionPrefs?.isVip?.());
      if (!vip) {
        e.target.checked = true;
        setMsg('Default Liquid Cursor is always active. Activate VIP to customize Cursor FX.', true);
        return;
      }
      window.ClipifyCompanionPrefs?.set({ pointerEnabled: !!e.target.checked });
    });
    $('vipCompanionSelect')?.addEventListener('change', (e) => {
      const vip = !!vipState.vip_active || !!(window.ClipifyCompanionPrefs?.isVip?.());
      if (!vip) {
        e.target.value = 'cat';
        setMsg('Activate VIP to select Following Animals.', true);
        return;
      }
      const next = e.target.value;
      if (next && ALL_COMPANIONS.some(([v]) => v === next)) {
        window.ClipifyCompanionPrefs?.set({ companionType: next });
      }
    });
    $('vipPointerSelect')?.addEventListener('change', (e) => {
      const vip = !!vipState.vip_active || !!(window.ClipifyCompanionPrefs?.isVip?.());
      if (!vip) {
        e.target.value = 'liquid';
        setMsg('Activate VIP to select Cursor Animations.', true);
        return;
      }
      const next = e.target.value;
      if (next && ALL_POINTERS.some(([v]) => v === next)) {
        window.ClipifyCompanionPrefs?.set({ pointerStyle: next });
      }
    });
    $('vipDiscordBtn')?.addEventListener('click', () => {
      if (typeof window.openClipifyDiscordModal === 'function') window.openClipifyDiscordModal(DISCORD_URL);
      else window.open(DISCORD_URL, '_blank', 'noopener,noreferrer');
    });
    $('vipOpenPromoteBtn')?.addEventListener('click', () => {
      if (typeof window.navigateTo === 'function') window.navigateTo('promote');
    });
    $('vipBubbleApplyGradBtn')?.addEventListener('click', () => {
      const st = $('vipBubbleStatus');
      if (!isVipOrAdminNow()) {
        if (st) { st.style.color = '#fca5a5'; st.textContent = '🔒 Activate VIP to apply custom chat bubble gradients.'; }
        setMsg('Activate VIP to customize your Global Chat bubble background.', true);
        return;
      }
      const c1 = $('vipBubbleColor1')?.value || '#1e1b4b';
      const c2 = $('vipBubbleColor2')?.value || '#0f172a';
      const next = { id: 'custom_grad', c1, c2 };
      try { localStorage.setItem(BUBBLE_PREF_KEY, JSON.stringify(next)); } catch (_) {}
      applyBubblePreview(next);
      syncVipBubbleControls();
      if (typeof window.ClipifyApplyChatBubble === 'function') window.ClipifyApplyChatBubble(next);
      if (st) { st.style.color = '#4ade80'; st.textContent = `✓ Custom gradient applied (${c1} → ${c2})`; }
    });
    $('vipBubbleUploadBtn')?.addEventListener('click', () => {
      const st = $('vipBubbleStatus');
      if (!isVipOrAdminNow()) {
        if (st) { st.style.color = '#fca5a5'; st.textContent = '🔒 Activate VIP to upload a custom chat bubble background image.'; }
        setMsg('Activate VIP to upload a custom chat bubble background image.', true);
        return;
      }
      $('vipBubbleBgFile')?.click();
    });
    $('vipBubbleBgFile')?.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      const st = $('vipBubbleStatus');
      if (!f || !isVipOrAdminNow()) return;
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 420;
          const sc = img.width > maxW ? (maxW / img.width) : 1;
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * sc));
          c.height = Math.max(1, Math.round(img.height * sc));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const dataUrl = c.toDataURL('image/jpeg', 0.65);
          const next = { id: 'custom_img', bgImg: dataUrl };
          try { localStorage.setItem(BUBBLE_PREF_KEY, JSON.stringify(next)); } catch (_) {}
          applyBubblePreview(next);
          syncVipBubbleControls();
          if (typeof window.ClipifyApplyChatBubble === 'function') window.ClipifyApplyChatBubble(next);
          if (st) { st.style.color = '#4ade80'; st.textContent = '✓ Custom bubble background image applied!'; }
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
      e.target.value = '';
    });
    $('vipBubbleResetBtn')?.addEventListener('click', () => {
      const next = { id: 'default' };
      try { localStorage.setItem(BUBBLE_PREF_KEY, JSON.stringify(next)); } catch (_) {}
      applyBubblePreview(next);
      syncVipBubbleControls();
      if (typeof window.ClipifyApplyChatBubble === 'function') window.ClipifyApplyChatBubble(next);
      const st = $('vipBubbleStatus');
      if (st) { st.style.color = '#a1a1aa'; st.textContent = 'Reset to default chat bubble.'; }
    });
    window.addEventListener('clipify:vipFxChanged', syncVipCompanionControls);
    window.addEventListener('clipify:sessionChanged', () => {
      refreshVipStatus();
      if (typeof window.initAnimatedStoriesView === 'function') window.initAnimatedStoriesView();
    });
    refreshVipStatus();
  });
})();
