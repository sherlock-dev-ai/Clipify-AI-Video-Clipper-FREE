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

  function syncVipCompanionControls() {
    const vip = !!vipState.vip_active || !!(window.ClipifyCompanionPrefs && window.ClipifyCompanionPrefs.isVip && window.ClipifyCompanionPrefs.isVip());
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
    return Object.assign(u ? { 'X-Clipify-User': u } : {}, extra);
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
    window.addEventListener('clipify:vipFxChanged', syncVipCompanionControls);
    window.addEventListener('clipify:sessionChanged', () => {
      refreshVipStatus();
      if (typeof window.initAnimatedStoriesView === 'function') window.initAnimatedStoriesView();
    });
    refreshVipStatus();
  });
})();
