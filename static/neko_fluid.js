/* Clipify AI (Windows/Desktop) - Classy Studio Cursor FX & Connected Silhouette Companions */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.AndroidBridge) return;
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) {
    return;
  }
  if (window.__clipifyNekoFluidInit) return;
  window.__clipifyNekoFluidInit = true;

  const PREF_KEY = 'clipify_cursor_companion_v1';
  const BEST_KEY = 'clipify.runner.best';
  const CODE_KEY = 'clipify_fx_code_unlocked';
  const MASTER_CODE = 'WILDWATERMELON2027';
  const DISCORD_URL = 'https://discord.gg/rtzXTuC42R';

  const DEFAULT_PREFS = {
    companionEnabled: false,
    companionType: 'cat',
    pointerEnabled: false,
    pointerStyle: 'liquid'
  };

  const COMPANION_TIERS = {
    cat: 0, dog: 500, fox: 1000, horse: 1500, spider: 2000, wolf: 2500, dragon: 3000,
    rabbit: 3500, owl: 4000, frog: 4500, turtle: 5000, penguin: 5500, panda: 6000,
    deer: 6500, shark: 7000, butterfly: 7500, octopus: 8000, eagle: 8500, tiger: 9000,
    kitsune: 9500, phoenix: 10000
  };
  const POINTER_TIERS = {
    liquid: 0, dot: 0, neon: 500, starlight: 1000, reticle: 1500, plasma: 2000,
    ember: 2500, galaxy: 3000, prism: 3500, lightning: 4000, aurora: 4500,
    sakura: 5000, dna: 5500, radar: 6000, snow: 6500, holo: 7000, matrix: 7500,
    rainbow: 8000, void: 8500, crown: 9000, quantum: 9500, supernova: 10000
  };
  const ALL_MILESTONES = [
    500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000,
    5500, 6000, 6500, 7000, 7500, 8000, 8500, 9000, 9500, 10000
  ];

  const LOCK_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
  const DISCORD_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>';

  function getBestScore() {
    try { return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0); } catch (_) { return 0; }
  }
  function hasCodeUnlock() {
    if (typeof window.ClipifyIsVipActive === 'function') {
      return !!window.ClipifyIsVipActive();
    }
    return false;
  }
  function isTierUnlocked(req, best) {
    return hasCodeUnlock() || best >= req;
  }
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) return Object.assign({}, DEFAULT_PREFS, JSON.parse(raw));
    } catch (_) {}
    return Object.assign({}, DEFAULT_PREFS);
  }
  function pushServerProgress(extra) {
    if (typeof fetch !== 'function') return;
    const body = Object.assign({
      best_score: getBestScore(),
      code_unlocked: hasCodeUnlock(),
      prefs: prefs,
    }, extra || {});
    fetch('/api/game/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {});
  }
  function savePrefs(p, skipRemote) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (_) {}
    if (!skipRemote) pushServerProgress({ prefs: p });
  }

  let prefs = loadPrefs();
  let clickPulse = 0;
  const particles = [];
  const trailHistory = [];
  const shockwaves = [];

  function sanitizeUnlockedPrefs() {
    if (!(prefs.companionType in COMPANION_TIERS)) prefs.companionType = 'cat';
    if (!(prefs.pointerStyle in POINTER_TIERS)) prefs.pointerStyle = 'liquid';
  }
  sanitizeUnlockedPrefs();

  function drawRibbonTrail(ctx, trail, widthMax, colorFn) {
    if (trail.length < 3) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const f = i / trail.length;
      ctx.strokeStyle = colorFn(f);
      ctx.lineWidth = Math.max(0.7, f * widthMax);
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ==================== 22 CLASSY STUDIO CURSOR FX ====================
  function drawPointerStyle(ctx, style, blobCenter, nodes, speed, moveAngle, t, dt, clickPulseVal, trail, spawnParticle) {
    const x = blobCenter.x, y = blobCenter.y;
    if (style === 'liquid') {
      const N_PTS = nodes.length, BASE_R = 11;
      for (let i = 0; i < N_PTS; i++) {
        const n = nodes[i], prev = nodes[(i - 1 + N_PTS) % N_PTS], next = nodes[(i + 1) % N_PTS];
        const align = Math.cos(n.angle - moveAngle);
        const targetR = BASE_R + Math.min(5.5, speed * 0.012) * (align * align * 1.4 - 0.35) + Math.sin(t + n.phase + i * 0.7) * 1.1;
        n.vr += ((targetR - n.r) * 145 + ((prev.r + next.r) * 0.5 - n.r) * 95 - n.vr * 11) * dt;
        n.r = Math.max(5.5, Math.min(22, n.r + n.vr * dt));
      }
      const pts = nodes.map(n => ({ x: x + Math.cos(n.angle) * n.r, y: y + Math.sin(n.angle) * n.r }));
      ctx.beginPath();
      ctx.moveTo((pts[N_PTS - 1].x + pts[0].x) * 0.5, (pts[N_PTS - 1].y + pts[0].y) * 0.5);
      for (let i = 0; i < N_PTS; i++) {
        const nx = pts[(i + 1) % N_PTS];
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + nx.x) * 0.5, (pts[i].y + nx.y) * 0.5);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'; ctx.stroke();
      return;
    }
    if (style === 'dot') {
      ctx.save(); ctx.strokeStyle = `rgba(255,255,255,${0.22 + clickPulseVal * 0.25})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, 9.5 + clickPulseVal * 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(x, y, 3.2 + clickPulseVal * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore(); return;
    }
    if (style === 'neon') {
      const r = 12.5 + Math.sin(t * 2) * 0.9 + clickPulseVal * 6; ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)'; ctx.lineWidth = 1.25; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)'; ctx.beginPath(); ctx.arc(x, y, r, t * 2, t * 2 + Math.PI * 0.75); ctx.stroke();
      ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(x + Math.cos(t * 2) * r, y + Math.sin(t * 2) * r, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (style === 'starlight') {
      drawRibbonTrail(ctx, trail, 2.2, f => `rgba(254, 240, 138, ${f * 0.28})`);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.7); ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)'; ctx.lineWidth = 1.1;
      const r = 10 + clickPulseVal * 4; ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0); ctx.quadraticCurveTo(0, 0, 0, -r); ctx.stroke(); ctx.restore();
    } else if (style === 'reticle') {
      const r = 12 - clickPulseVal * 3; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.45);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)'; ctx.lineWidth = 1.2;
      for (let q = 0; q < 4; q++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.arc(0, 0, r, -0.32, 0.32); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (style === 'plasma') {
      const r = 14 + Math.sin(t * 2) * 1.2 + clickPulseVal * 5; const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.48)'); g.addColorStop(0.55, 'rgba(167, 139, 250, 0.16)'); g.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    } else if (style === 'ember') {
      if (speed > 20) spawnParticle(x + (Math.random() - 0.5) * 4, y, (Math.random() - 0.5) * 10, -20 - Math.random() * 14, 1.6, 'rgba(251, 146, 60, 0.75)', 0.6);
      const r = 10.5 + Math.sin(t * 2.5) * 1 + clickPulseVal * 4; ctx.save(); ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)'; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (style === 'galaxy') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.85); ctx.strokeStyle = 'rgba(196, 181, 253, 0.55)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(0, 0, 14 + clickPulseVal * 4, 5.5, 0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 14 + clickPulseVal * 4, 5.5, -0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f4f4f5'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (style === 'prism') {
      ctx.save(); ctx.translate(x, y); const r = 11.5 + clickPulseVal * 4, spin = Math.cos(t * 1.4) * 0.65;
      ctx.strokeStyle = 'rgba(244, 244, 245, 0.68)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * spin, 0); ctx.lineTo(0, r); ctx.stroke(); ctx.restore();
    } else if (style === 'lightning') {
      ctx.save(); ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)'; ctx.lineWidth = 1.15;
      for (let b = 0; b < 3; b++) {
        const ang = (b * Math.PI * 2) / 3 + t * 2.2; ctx.beginPath(); ctx.moveTo(x, y);
        const mx = x + Math.cos(ang) * 6 + (Math.random() - 0.5) * 3, my = y + Math.sin(ang) * 6 + (Math.random() - 0.5) * 3;
        ctx.lineTo(mx, my); ctx.lineTo(x + Math.cos(ang) * 12, y + Math.sin(ang) * 12); ctx.stroke();
      }
      ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (style === 'aurora') {
      drawRibbonTrail(ctx, trail, 4.5, f => `hsla(${165 + f * 75}, 65%, 70%, ${f * 0.34})`);
      ctx.fillStyle = 'rgba(153, 246, 228, 0.85)'; ctx.beginPath(); ctx.arc(x, y, 3.2 + clickPulseVal * 3, 0, Math.PI * 2); ctx.fill();
    } else if (style === 'sakura') {
      if (speed > 22) spawnParticle(x, y, -10, 14 + Math.random() * 10, 2.0, 'rgba(249, 168, 212, 0.7)', 0.75);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.55); ctx.strokeStyle = 'rgba(249, 168, 212, 0.72)'; ctx.lineWidth = 1.1;
      for (let p = 0; p < 5; p++) { ctx.rotate((Math.PI * 2) / 5); ctx.beginPath(); ctx.ellipse(0, -6.5 - clickPulseVal * 2, 2.3, 4.2, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    } else if (style === 'dna') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(moveAngle);
      for (let i = -3; i <= 3; i++) {
        const px = i * 3.6, py = Math.sin(t * 3 + i * 0.8) * (5.5 + clickPulseVal * 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, -py); ctx.stroke();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.82)'; ctx.beginPath(); ctx.arc(px, py, 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.82)'; ctx.beginPath(); ctx.arc(px, -py, 1.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (style === 'radar') {
      const r = 13.5 + clickPulseVal * 4; ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      const ang = t * 1.9; ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(0, 0, r, ang - 0.8, ang); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r); ctx.stroke(); ctx.restore();
    } else if (style === 'snow') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.5); const r = 11 + clickPulseVal * 4; ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)'; ctx.lineWidth = 1.1;
      for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.moveTo(0, -r * 0.55); ctx.lineTo(-2.5, -r * 0.78); ctx.moveTo(0, -r * 0.55); ctx.lineTo(2.5, -r * 0.78); ctx.stroke(); }
      ctx.restore();
    } else if (style === 'holo') {
      ctx.save(); ctx.translate(x, y); const r = 13.5 + clickPulseVal * 4;
      for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(t * (0.7 + i * 0.35) * (i % 2 === 0 ? 1 : -1) + i); ctx.strokeStyle = `rgba(226, 232, 240, ${0.28 + i * 0.14})`; ctx.lineWidth = 1.05; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      ctx.restore();
    } else if (style === 'matrix') {
      ctx.save(); ctx.translate(x, y); const s = 9.5 + clickPulseVal * 4; ctx.strokeStyle = 'rgba(134, 239, 172, 0.72)'; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(-s * 0.4, -s); ctx.lineTo(-s, -s); ctx.lineTo(-s, s); ctx.lineTo(-s * 0.4, s);
      ctx.moveTo(s * 0.4, -s); ctx.lineTo(s, -s); ctx.lineTo(s, s); ctx.lineTo(s * 0.4, s); ctx.stroke(); ctx.restore();
    } else if (style === 'rainbow') {
      drawRibbonTrail(ctx, trail, 3.2, f => `hsla(${(t * 110 + f * 140) % 360}, 70%, 72%, ${f * 0.35})`);
      ctx.save(); const r = 11.5 + clickPulseVal * 4;
      for (let i = 0; i < 3; i++) { const a = t * 2.1 + (i * Math.PI * 2) / 3; ctx.fillStyle = `hsla(${(t * 110 + i * 120) % 360}, 75%, 72%, 0.85)`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 2.0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    } else if (style === 'void') {
      const r = 13 + clickPulseVal * 4; ctx.save(); ctx.translate(x, y); ctx.strokeStyle = 'rgba(216, 180, 254, 0.55)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = 'rgba(9, 9, 11, 0.88)'; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore();
    } else if (style === 'crown') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.55); const r = 12.5 + clickPulseVal * 4; ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)'; ctx.lineWidth = 1.15;
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.lineTo(Math.cos(a) * (i % 2 === 0 ? r : r * 0.72), Math.sin(a) * (i % 2 === 0 ? r : r * 0.72)); ctx.stroke(); }
      ctx.fillStyle = 'rgba(254, 240, 138, 0.85)'; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (style === 'quantum') {
      ctx.save(); ctx.translate(x, y); const rx = 14 + clickPulseVal * 4, ry = 5.2;
      for (let i = 0; i < 3; i++) {
        ctx.save(); ctx.rotate((i * Math.PI) / 3 + t * 0.2); ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)'; ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        const ea = t * 3.8 + i * 2.1; ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(Math.cos(ea) * rx, Math.sin(ea) * ry, 1.9, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (style === 'supernova') {
      drawRibbonTrail(ctx, trail, 3.2, f => `rgba(255, 255, 255, ${f * 0.34})`);
      ctx.save(); ctx.translate(x, y); const r = 13.5 + clickPulseVal * 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(0, 0, r, t * 1.4, t * 1.4 + Math.PI * 1.35); ctx.stroke();
      ctx.rotate(-t * 0.8); ctx.strokeStyle = 'rgba(215, 187, 148, 0.82)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(2.4, -2.4); ctx.lineTo(9, 0); ctx.lineTo(2.4, 2.4); ctx.lineTo(0, 9); ctx.lineTo(-2.4, 2.4); ctx.lineTo(-9, 0); ctx.lineTo(-2.4, -2.4); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  function init() {
    if (!document.body) return;

    const canvas = document.createElement('canvas');
    canvas.id = 'clipifyNekoFluidCanvas';
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483646';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d', { alpha: true });
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = window.innerWidth, H = window.innerHeight;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    let mousePosX = W * 0.5, mousePosY = H * 0.5, mouseActive = false;
    const N_PTS = 14, BASE_R = 11;
    const blobCenter = { x: W * 0.5, y: H * 0.5, vx: 0, vy: 0 };
    const nodes = [];
    for (let i = 0; i < N_PTS; i++) nodes.push({ angle: (i / N_PTS) * Math.PI * 2, r: BASE_R, vr: 0, phase: Math.random() * Math.PI * 2 });

    let lastMouseEventAt = 0, rafRunning = false;
    function wakePointer() {
      lastMouseEventAt = performance.now();
      if (!rafRunning && !document.hidden && prefs.pointerEnabled) {
        rafRunning = true; lastT = performance.now(); requestAnimationFrame(renderPointer);
      }
    }

    window.addEventListener('mousemove', (e) => {
      mousePosX = e.clientX; mousePosY = e.clientY;
      if (!mouseActive) { blobCenter.x = mousePosX; blobCenter.y = mousePosY; mouseActive = true; }
      wakePointer();
    }, { passive: true });

    window.addEventListener('mousedown', () => {
      clickPulse = 1;
      for (let i = 0; i < N_PTS; i++) nodes[i].vr += (i % 2 === 0 ? 45 : -24);
      shockwaves.push({ x: blobCenter.x, y: blobCenter.y, r: 6, maxR: 24, life: 1 });
      wakePointer();
    }, { passive: true });

    function spawnParticle(x, y, vx, vy, r, color, life = 1) {
      if (particles.length < 32) particles.push({ x, y, vx, vy, r, color, life, maxLife: life });
    }

    let lastT = performance.now();
    function renderPointer(now) {
      if (ctx) {
        const dt = Math.min(0.04, Math.max(0.001, (now - lastT) / 1000));
        lastT = now;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        if (mouseActive && prefs.pointerEnabled) {
          const ax = (mousePosX - blobCenter.x) * 280 - blobCenter.vx * 22;
          const ay = (mousePosY - blobCenter.y) * 280 - blobCenter.vy * 22;
          blobCenter.vx += ax * dt; blobCenter.vy += ay * dt; blobCenter.x += blobCenter.vx * dt; blobCenter.y += blobCenter.vy * dt;
          trailHistory.push({ x: blobCenter.x, y: blobCenter.y });
          if (trailHistory.length > 14) trailHistory.shift();
          const speed = Math.hypot(blobCenter.vx, blobCenter.vy);
          const moveAngle = Math.atan2(blobCenter.vy, blobCenter.vx);
          const t = now * 0.003;
          clickPulse = Math.max(0, clickPulse - dt * 2.8);
          const style = prefs.pointerStyle || 'liquid';
          for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i]; sw.life -= dt * 3.2;
            if (sw.life <= 0) { shockwaves.splice(i, 1); continue; }
            const rad = sw.r + (sw.maxR - sw.r) * (1 - sw.life);
            ctx.save(); ctx.globalAlpha = sw.life * 0.35; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(sw.x, sw.y, rad, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
          }
          for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i]; p.vx *= 0.96; p.vy *= 0.96; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.9;
            if (p.life <= 0) { particles.splice(i, 1); continue; }
            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.globalAlpha = alpha; ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, p.r * alpha), 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;
          }
          drawPointerStyle(ctx, style, blobCenter, nodes, speed, moveAngle, t, dt, clickPulse, trailHistory, spawnParticle);
        }
      }
      if (!prefs.pointerEnabled || document.hidden || !mouseActive || (now - lastMouseEventAt > 1500 && Math.hypot(mousePosX - blobCenter.x, mousePosY - blobCenter.y) < 0.5 && particles.length === 0 && shockwaves.length === 0)) {
        rafRunning = false; return;
      }
      requestAnimationFrame(renderPointer);
    }

    // 2. Authentic Oneko Pixel Cat + 20 Real Sprite-Sheet Companions
    const nekoEl = document.createElement('div');
    nekoEl.id = 'oneko'; nekoEl.ariaHidden = 'true';
    let nekoPosX = Math.max(32, Math.round(W * 0.22));
    let nekoPosY = Math.max(32, Math.round(H * 0.78));
    let activeCellSize = 32;

    nekoEl.style.cssText = [
      'width:32px', 'height:32px', 'position:fixed', 'pointer-events:none', 'image-rendering:pixelated',
      `left:${nekoPosX - 16}px`, `top:${nekoPosY - 16}px`, 'z-index:2147483647',
      "background-image:url('/static/oneko.gif?v=6.0.15.8')"
    ].join(';');
    document.body.appendChild(nekoEl);

    const nekoSpeed = 10;
    let frameCount = 0, idleTime = 0, idleAnimation = null, idleAnimationFrame = 0;

    const spriteSets = {
      idle: [[-3, -3]], alert: [[-7, -3]], scratchSelf: [[-5, 0], [-6, 0], [-7, 0]],
      scratchWallN: [[0, 0], [0, -1]], scratchWallS: [[-7, -1], [-6, -2]],
      scratchWallE: [[-2, -2], [-2, -3]], scratchWallW: [[-4, 0], [-4, -1]],
      tired: [[-3, -2]], sleeping: [[-2, 0], [-2, -1]],
      N: [[-1, -2], [-1, -3]], NE: [[0, -2], [0, -3]], E: [[-3, 0], [-3, -1]],
      SE: [[-5, -1], [-5, -2]], S: [[-6, -3], [-7, -2]], SW: [[-5, -3], [-6, -1]],
      W: [[-4, -2], [-4, -3]], NW: [[-1, 0], [-1, -1]]
    };

    function setSprite(name, frameIdx) {
      const set = spriteSets[name] || spriteSets.idle;
      const sprite = set[frameIdx % set.length];
      nekoEl.style.backgroundPosition = `${sprite[0] * activeCellSize}px ${sprite[1] * activeCellSize}px`;
    }

    function syncCompanionVisibility() {
      const show = !!prefs.companionEnabled;
      const cType = prefs.companionType || 'cat';
      activeCellSize = (cType === 'cat') ? 32 : 40;
      nekoEl.style.display = show ? 'block' : 'none';
      nekoEl.style.width = `${activeCellSize}px`;
      nekoEl.style.height = `${activeCellSize}px`;
      nekoEl.style.backgroundSize = `${activeCellSize * 8}px ${activeCellSize * 4}px`;
      nekoEl.style.backgroundImage = cType === 'cat'
        ? "url('/static/oneko.gif?v=6.0.15.8')"
        : `url('/static/pets/${encodeURIComponent(cType)}.png?v=6.0.21')`;
      canvas.style.display = prefs.pointerEnabled ? 'block' : 'none';
    }
    syncCompanionVisibility();

    function ensureCodeBarPresent() {}

    function buildCustomMenu(selId, dropId, btnId, menuId, tierMap, currentVal, onSelect) {
      const sel = document.getElementById(selId), drop = document.getElementById(dropId), btn = document.getElementById(btnId), menu = document.getElementById(menuId);
      if (!sel || !drop || !btn || !menu) return;
      const best = getBestScore();
      const labelSpan = btn.querySelector('.clipify-fx-trigger-label');
      menu.innerHTML = '';

      Array.from(sel.options).forEach((opt) => {
        const req = Number(opt.getAttribute('data-unlock') || tierMap[opt.value] || 0);
        if (!opt.dataset.baseLabel) opt.dataset.baseLabel = opt.textContent.replace(/^🔒\s*/, '');
        const cleanName = opt.dataset.baseLabel.replace(/\s*\([^)]*pts\)\s*$/i, '');
        const unlocked = isTierUnlocked(req, best);
        const isActive = opt.value === currentVal;
        opt.disabled = !unlocked;
        opt.textContent = opt.dataset.baseLabel;
        if (isActive && labelSpan) labelSpan.textContent = cleanName;

        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'clipify-fx-item' + (isActive ? ' active' : '') + (unlocked ? '' : ' locked');
        item.disabled = !unlocked;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', isActive ? 'true' : 'false');

        const leftWrap = document.createElement('span');
        leftWrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
        if (!unlocked) {
          const lockWrap = document.createElement('span');
          lockWrap.className = 'clipify-fx-lock';
          lockWrap.innerHTML = LOCK_SVG;
          leftWrap.appendChild(lockWrap);
        }
        const nameEl = document.createElement('span'); nameEl.textContent = cleanName; leftWrap.appendChild(nameEl);
        const tierEl = document.createElement('span'); tierEl.className = 'clipify-fx-tier';
        tierEl.textContent = req === 0 ? 'Default' : (unlocked ? (hasCodeUnlock() ? 'VIP ✓' : `${req} pts ✓`) : `${req} pts`);

        item.appendChild(leftWrap); item.appendChild(tierEl);
        if (unlocked) {
          item.addEventListener('click', (e) => {
            e.stopPropagation(); sel.value = opt.value; drop.classList.remove('open'); onSelect(opt.value);
          });
        }
        menu.appendChild(item);
      });
    }

    let lastNotifiedBest = getBestScore();
    function refreshUnlockUI(scoreOverride) {
      const best = Math.max(getBestScore(), Number(scoreOverride) || 0);
      const codeUnlocked = hasCodeUnlock();
      const nextTier = codeUnlocked ? null : ALL_MILESTONES.find(t => best < t);

      const badge = document.getElementById('runnerUnlockBadge');
      const bar = document.getElementById('runnerUnlockProgressBar');
      const nextTxt = document.getElementById('runnerUnlockNextText');
      if (badge) badge.textContent = codeUnlocked ? 'VIP Code Active • All 43 Unlocked' : (nextTier ? `Best: ${best} pts` : `All 43 Unlocked! (${best} pts)`);
      if (bar) bar.style.width = (codeUnlocked || !nextTier) ? '100%' : `${Math.min(100, Math.round(((best % 500) / 500) * 100))}%`;
      if (nextTxt) nextTxt.textContent = codeUnlocked ? 'All Unlocked' : (nextTier ? `Next: ${nextTier} pts` : 'Max Tier!');

      const codeInput = document.getElementById('fxUnlockCodeInput'), codeBtn = document.getElementById('btnFxUnlockCode');
      if (codeUnlocked && codeInput && codeBtn) {
        codeInput.value = 'WILDWATERMELON2027 ✓'; codeInput.disabled = true;
        codeBtn.textContent = 'Unlocked'; codeBtn.disabled = true; codeBtn.style.opacity = '0.6';
      }

      buildCustomMenu('selectCompanionPet', 'dropdownCompanionPet', 'btnCompanionPetMenu', 'menuCompanionPet', COMPANION_TIERS, prefs.companionType || 'cat', (val) => {
        window.ClipifyCompanionPrefs.set({ companionType: val });
      });
      buildCustomMenu('selectPointerDesign', 'dropdownPointerDesign', 'btnPointerDesignMenu', 'menuPointerDesign', POINTER_TIERS, prefs.pointerStyle || 'liquid', (val) => {
        window.ClipifyCompanionPrefs.set({ pointerStyle: val });
      });

      if (best > lastNotifiedBest && !codeUnlocked) {
        const newlyUnlocked = ALL_MILESTONES.filter(t => lastNotifiedBest < t && best >= t);
        lastNotifiedBest = best;
        if (newlyUnlocked.length && typeof window.showToast === 'function') {
          window.showToast(`🎉 Unlocked new Companion & Pointer FX (${newlyUnlocked[newlyUnlocked.length - 1]} pts)!`);
        }
      }
    }

    window.ClipifyCompanionPrefs = {
      get: () => Object.assign({}, prefs),
      set: (patch) => {
        if (!hasCodeUnlock()) {
          if (patch && (patch.companionEnabled || patch.pointerEnabled)) {
            if (typeof window.showToast === 'function') {
              window.showToast('VIP required to enable Following Animal & Cursor FX.');
            }
          }
          patch = Object.assign({}, patch || {}, { companionEnabled: false, pointerEnabled: false });
        }
        prefs = Object.assign({}, prefs, patch || {});
        sanitizeUnlockedPrefs(); savePrefs(prefs); syncCompanionVisibility(); refreshUnlockUI();
        window.dispatchEvent(new CustomEvent('clipify:vipFxChanged', { detail: { vip: hasCodeUnlock(), prefs: Object.assign({}, prefs) } }));
        if (prefs.pointerEnabled) wakePointer();
        else if (ctx) ctx.clearRect(0, 0, W, H);
      },
      unlockVip: (enableDefaults = true) => {
        if (enableDefaults) {
          prefs.companionEnabled = true;
          prefs.pointerEnabled = true;
        }
        sanitizeUnlockedPrefs(); savePrefs(prefs); syncCompanionVisibility(); refreshUnlockUI();
        if (prefs.pointerEnabled) wakePointer();
        window.dispatchEvent(new CustomEvent('clipify:vipFxChanged', { detail: { vip: true, prefs: Object.assign({}, prefs) } }));
      },
      lockVip: () => {
        prefs.companionEnabled = false;
        prefs.pointerEnabled = false;
        savePrefs(prefs, true); syncCompanionVisibility(); refreshUnlockUI();
        if (ctx) ctx.clearRect(0, 0, W, H);
        window.dispatchEvent(new CustomEvent('clipify:vipFxChanged', { detail: { vip: false, prefs: Object.assign({}, prefs) } }));
      },
      isVip: () => hasCodeUnlock(),
    };

    function handleCodeRedeem() {
      const inp = document.getElementById('fxUnlockCodeInput');
      if (!inp) return;
      const val = (inp.value || '').trim().toUpperCase();
      if (val === MASTER_CODE) {
        try { localStorage.setItem(CODE_KEY, '1'); } catch (_) {}
        pushServerProgress({ code_unlocked: true });
        refreshUnlockUI();
        if (typeof window.showToast === 'function') window.showToast('🍉 Code accepted! All 21 Companions & 22 Pointer FX unlocked!');
      } else {
        inp.style.borderColor = '#ef4444'; setTimeout(() => { inp.style.borderColor = ''; }, 900);
        if (typeof window.showToast === 'function') window.showToast('Invalid unlock code. Check our Discord for codes!');
      }
    }

    function syncServerRewards() {
      if (typeof fetch !== 'function') return;
      fetch('/api/game/progress').then((r) => r.json()).then((d) => {
        if (!d || !d.ok) return;
        const localBest = getBestScore();
        const srvBest = Math.max(0, Number(d.best_score) || 0);
        if (srvBest > localBest) {
          try { localStorage.setItem(BEST_KEY, String(srvBest)); } catch (_) {}
        } else if (localBest > srvBest) {
          pushServerProgress({ best_score: localBest });
        }
        if (d.code_unlocked && !hasCodeUnlock()) {
          try { localStorage.setItem(CODE_KEY, '1'); } catch (_) {}
        }
        if (d.prefs && typeof d.prefs === 'object') {
          prefs = Object.assign({}, prefs, d.prefs);
          sanitizeUnlockedPrefs();
          savePrefs(prefs, true);
        } else {
          sanitizeUnlockedPrefs();
        }
        syncCompanionVisibility();
        refreshUnlockUI();
      }).catch(() => {});
    }

    function bindControls() {
      syncServerRewards();
      ensureCodeBarPresent();
      const fChk = document.getElementById('toggleCompanionFollow'), fSel = document.getElementById('selectCompanionPet');
      const pChk = document.getElementById('togglePointerDesign'), pSel = document.getElementById('selectPointerDesign');
      const fDrop = document.getElementById('dropdownCompanionPet'), fBtn = document.getElementById('btnCompanionPetMenu');
      const pDrop = document.getElementById('dropdownPointerDesign'), pBtn = document.getElementById('btnPointerDesignMenu');
      const codeBtn = document.getElementById('btnFxUnlockCode'), codeInp = document.getElementById('fxUnlockCodeInput');

      if (fBtn && fDrop) fBtn.addEventListener('click', (e) => { e.stopPropagation(); if (pDrop) pDrop.classList.remove('open'); fDrop.classList.toggle('open'); });
      if (pBtn && pDrop) pBtn.addEventListener('click', (e) => { e.stopPropagation(); if (fDrop) fDrop.classList.remove('open'); pDrop.classList.toggle('open'); });
      document.addEventListener('click', () => { if (fDrop) fDrop.classList.remove('open'); if (pDrop) pDrop.classList.remove('open'); });
      if (codeBtn) codeBtn.addEventListener('click', handleCodeRedeem);
      if (codeInp) codeInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleCodeRedeem(); } });

      refreshUnlockUI();
      if (fChk) { fChk.checked = !!prefs.companionEnabled; fChk.addEventListener('change', () => window.ClipifyCompanionPrefs.set({ companionEnabled: !!fChk.checked })); }
      if (fSel) { fSel.value = prefs.companionType || 'cat'; fSel.addEventListener('change', () => window.ClipifyCompanionPrefs.set({ companionType: fSel.value || 'cat' })); }
      if (pChk) { pChk.checked = !!prefs.pointerEnabled; pChk.addEventListener('change', () => window.ClipifyCompanionPrefs.set({ pointerEnabled: !!pChk.checked })); }
      if (pSel) { pSel.value = prefs.pointerStyle || 'liquid'; pSel.addEventListener('change', () => window.ClipifyCompanionPrefs.set({ pointerStyle: pSel.value || 'liquid' })); }
    }
    bindControls();
    window.addEventListener('clipify:runnerScore', (e) => refreshUnlockUI(e?.detail?.best));

    function resetIdleAnimation() { idleAnimation = null; idleAnimationFrame = 0; }
    function idleStep() {
      idleTime += 1;
      if (idleTime > 55 && idleAnimation == null) {
        idleAnimation = 'sleeping';
      } else if (idleTime > 12 && Math.floor(Math.random() * 180) === 0 && idleAnimation == null) {
        const available = ['sleeping', 'scratchSelf'];
        if (nekoPosX < 32) available.push('scratchWallW');
        if (nekoPosY < 32) available.push('scratchWallN');
        if (nekoPosX > window.innerWidth - 32) available.push('scratchWallE');
        if (nekoPosY > window.innerHeight - 32) available.push('scratchWallS');
        idleAnimation = available[Math.floor(Math.random() * available.length)];
      }
      switch (idleAnimation) {
        case 'sleeping':
          if (idleAnimationFrame < 6) { setSprite('tired', 0); break; }
          setSprite('sleeping', Math.floor(idleAnimationFrame / 5));
          if (idleAnimationFrame > 240 && idleTime <= 55) resetIdleAnimation();
          break;
        case 'scratchWallN': case 'scratchWallS': case 'scratchWallE': case 'scratchWallW': case 'scratchSelf':
          setSprite(idleAnimation, idleAnimationFrame);
          if (idleAnimationFrame > 9) resetIdleAnimation();
          break;
        default:
          setSprite('idle', 0);
          return;
      }
      idleAnimationFrame += 1;
    }

    function frame() {
      if (!prefs.companionEnabled) return;
      frameCount += 1;
      if (!mouseActive) { idleStep(); return; }

      const restX = Math.min(Math.max(24, mousePosX - 44), window.innerWidth - 24);
      const restY = Math.min(Math.max(24, mousePosY + 36), window.innerHeight - 24);
      const diffX = nekoPosX - restX, diffY = nekoPosY - restY;
      const distance = Math.hypot(diffX, diffY);

      if (distance < nekoSpeed || distance < 16) { idleStep(); return; }

      idleAnimation = null; idleAnimationFrame = 0;
      if (idleTime > 1) {
        setSprite('alert', 0);
        idleTime = Math.min(idleTime, 7) - 1;
        return;
      }

      let direction = '';
      direction += diffY / distance > 0.5 ? 'N' : '';
      direction += diffY / distance < -0.5 ? 'S' : '';
      direction += diffX / distance > 0.5 ? 'W' : '';
      direction += diffX / distance < -0.5 ? 'E' : '';
      setSprite(direction, frameCount);

      nekoPosX = Math.min(Math.max(16, nekoPosX - (diffX / distance) * nekoSpeed), window.innerWidth - 16);
      nekoPosY = Math.min(Math.max(16, nekoPosY - (diffY / distance) * nekoSpeed), window.innerHeight - 16);

      const half = activeCellSize * 0.5;
      nekoEl.style.left = `${Math.round(nekoPosX - half)}px`;
      nekoEl.style.top = `${Math.round(nekoPosY - half)}px`;
    }

    setSprite('idle', 0);
    let nekoTimer = null;
    function scheduleNekoTick() {
      if (!nekoEl.isConnected) return;
      if (nekoTimer) clearTimeout(nekoTimer);
      const delay = document.hidden || !prefs.companionEnabled ? 1000 : 120;
      nekoTimer = setTimeout(() => {
        if (!nekoEl.isConnected) return;
        if (!document.hidden && prefs.companionEnabled) {
          frame();
        }
        scheduleNekoTick();
      }, delay);
    }
    scheduleNekoTick();
  }

  if (window.isAndroidApp || window.AndroidBridge) return;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
