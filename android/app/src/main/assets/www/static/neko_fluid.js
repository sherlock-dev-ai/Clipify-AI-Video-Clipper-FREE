/* Clipify AI (Windows/Desktop) - Minimal Amoeba Water-Drop Pointer & Authentic Oneko Cat */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.AndroidBridge) return;
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) {
    return;
  }
  if (window.__clipifyNekoFluidInit) return;
  window.__clipifyNekoFluidInit = true;

  function init() {
    if (!document.body) return;

    // 1. Minimal Amoeba / Water-Drop Pointer Overlay (no texture, pure organic physics)
    const canvas = document.createElement('canvas');
    canvas.id = 'clipifyNekoFluidCanvas';
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483646';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d', { alpha: true });
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = window.innerWidth;
    let H = window.innerHeight;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    let mousePosX = W * 0.5;
    let mousePosY = H * 0.5;
    let mouseActive = false;

    // Amoeba / water-drop spring-coupled radial nodes (14 points)
    const N_PTS = 14;
    const BASE_R = 11;
    const blobCenter = { x: W * 0.5, y: H * 0.5, vx: 0, vy: 0 };
    const nodes = [];
    for (let i = 0; i < N_PTS; i++) {
      const a = (i / N_PTS) * Math.PI * 2;
      nodes.push({
        angle: a,
        r: BASE_R,
        vr: 0,
        phase: Math.random() * Math.PI * 2
      });
    }

    let lastMouseEventAt = 0;
    let rafRunning = false;
    function wakeAmoeba() {
      lastMouseEventAt = performance.now();
      if (!rafRunning && !document.hidden) {
        rafRunning = true;
        lastT = performance.now();
        requestAnimationFrame(renderAmoeba);
      }
    }

    window.addEventListener('mousemove', (e) => {
      mousePosX = e.clientX;
      mousePosY = e.clientY;
      if (!mouseActive) {
        blobCenter.x = mousePosX;
        blobCenter.y = mousePosY;
        mouseActive = true;
      }
      wakeAmoeba();
    }, { passive: true });

    window.addEventListener('mousedown', () => {
      // Gentle surface-tension ripple around the amoeba on click
      for (let i = 0; i < N_PTS; i++) {
        nodes[i].vr += (i % 2 === 0 ? 55 : -30);
      }
      wakeAmoeba();
    }, { passive: true });

    let lastT = performance.now();
    function renderAmoeba(now) {
      if (ctx) {
        const dt = Math.min(0.04, Math.max(0.001, (now - lastT) / 1000));
        lastT = now;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        if (mouseActive) {
          // Spring-damper center tracking
          const ax = (mousePosX - blobCenter.x) * 280 - blobCenter.vx * 22;
          const ay = (mousePosY - blobCenter.y) * 280 - blobCenter.vy * 22;
          blobCenter.vx += ax * dt;
          blobCenter.vy += ay * dt;
          blobCenter.x += blobCenter.vx * dt;
          blobCenter.y += blobCenter.vy * dt;

          const speed = Math.hypot(blobCenter.vx, blobCenter.vy);
          const moveAngle = Math.atan2(blobCenter.vy, blobCenter.vx);
          const t = now * 0.003;

          // Update each vertex with radial spring + neighbor surface tension + velocity stretch
          for (let i = 0; i < N_PTS; i++) {
            const n = nodes[i];
            const prev = nodes[(i - 1 + N_PTS) % N_PTS];
            const next = nodes[(i + 1) % N_PTS];

            // Subtle organic amoeba breathing + directional hydrodynamic stretch
            const align = Math.cos(n.angle - moveAngle);
            const stretchBias = Math.min(5.5, speed * 0.012) * (align * align * 1.4 - 0.35);
            const organicWobble = Math.sin(t + n.phase + i * 0.7) * 1.25;
            const targetR = BASE_R + stretchBias + organicWobble;

            const neighborAvg = (prev.r + next.r) * 0.5;
            const springF = (targetR - n.r) * 140;
            const tensionF = (neighborAvg - n.r) * 95;
            const dampF = -n.vr * 11;

            n.vr += (springF + tensionF + dampF) * dt;
            n.r += n.vr * dt;
            n.r = Math.max(5.5, Math.min(22, n.r));
          }

          // Compute Cartesian coordinates
          const pts = new Array(N_PTS);
          for (let i = 0; i < N_PTS; i++) {
            const n = nodes[i];
            pts[i] = {
              x: blobCenter.x + Math.cos(n.angle) * n.r,
              y: blobCenter.y + Math.sin(n.angle) * n.r
            };
          }

          // Draw flat, clean, textureless amoeba curve
          ctx.beginPath();
          const midLastX = (pts[N_PTS - 1].x + pts[0].x) * 0.5;
          const midLastY = (pts[N_PTS - 1].y + pts[0].y) * 0.5;
          ctx.moveTo(midLastX, midLastY);
          for (let i = 0; i < N_PTS; i++) {
            const next = pts[(i + 1) % N_PTS];
            const mx = (pts[i].x + next.x) * 0.5;
            const my = (pts[i].y + next.y) * 0.5;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
          ctx.stroke();
        }
      }
      if (document.hidden || !mouseActive || (now - lastMouseEventAt > 1500 && Math.hypot(mousePosX - blobCenter.x, mousePosY - blobCenter.y) < 0.5)) {
        rafRunning = false;
        return;
      }
      requestAnimationFrame(renderAmoeba);
    }

    // 2. Authentic Oneko Pixel Cat (exact 32x32 8x4 sprite sheet state machine)
    const nekoEl = document.createElement('div');
    nekoEl.id = 'oneko';
    nekoEl.ariaHidden = 'true';
    let nekoPosX = Math.max(32, Math.round(W * 0.22));
    let nekoPosY = Math.max(32, Math.round(H * 0.78));

    nekoEl.style.cssText = [
      'width:32px',
      'height:32px',
      'position:fixed',
      'pointer-events:none',
      'image-rendering:pixelated',
      `left:${nekoPosX - 16}px`,
      `top:${nekoPosY - 16}px`,
      'z-index:2147483647',
      "background-image:url('/static/oneko.gif?v=6.0.15.8')"
    ].join(';');
    document.body.appendChild(nekoEl);

    const nekoSpeed = 10;
    let frameCount = 0;
    let idleTime = 0;
    let idleAnimation = null;
    let idleAnimationFrame = 0;

    const spriteSets = {
      idle: [[-3, -3]],
      alert: [[-7, -3]],
      scratchSelf: [[-5, 0], [-6, 0], [-7, 0]],
      scratchWallN: [[0, 0], [0, -1]],
      scratchWallS: [[-7, -1], [-6, -2]],
      scratchWallE: [[-2, -2], [-2, -3]],
      scratchWallW: [[-4, 0], [-4, -1]],
      tired: [[-3, -2]],
      sleeping: [[-2, 0], [-2, -1]],
      N: [[-1, -2], [-1, -3]],
      NE: [[0, -2], [0, -3]],
      E: [[-3, 0], [-3, -1]],
      SE: [[-5, -1], [-5, -2]],
      S: [[-6, -3], [-7, -2]],
      SW: [[-5, -3], [-6, -1]],
      W: [[-4, -2], [-4, -3]],
      NW: [[-1, 0], [-1, -1]]
    };

    function setSprite(name, frame) {
      const set = spriteSets[name] || spriteSets.idle;
      const sprite = set[frame % set.length];
      nekoEl.style.backgroundPosition = `${sprite[0] * 32}px ${sprite[1] * 32}px`;
    }

    function resetIdleAnimation() {
      idleAnimation = null;
      idleAnimationFrame = 0;
    }

    function idle() {
      idleTime += 1;
      if (idleTime > 10 && Math.floor(Math.random() * 200) === 0 && idleAnimation == null) {
        const available = ['sleeping', 'scratchSelf'];
        if (nekoPosX < 32) available.push('scratchWallW');
        if (nekoPosY < 32) available.push('scratchWallN');
        if (nekoPosX > window.innerWidth - 32) available.push('scratchWallE');
        if (nekoPosY > window.innerHeight - 32) available.push('scratchWallS');
        idleAnimation = available[Math.floor(Math.random() * available.length)];
      }

      switch (idleAnimation) {
        case 'sleeping':
          if (idleAnimationFrame < 8) {
            setSprite('tired', 0);
            break;
          }
          setSprite('sleeping', Math.floor(idleAnimationFrame / 4));
          if (idleAnimationFrame > 192) resetIdleAnimation();
          break;
        case 'scratchWallN':
        case 'scratchWallS':
        case 'scratchWallE':
        case 'scratchWallW':
        case 'scratchSelf':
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
      frameCount += 1;
      if (!mouseActive) {
        idle();
        return;
      }

      // Keep cat resting slightly near the pointer (never directly on top of it)
      const restX = Math.min(Math.max(24, mousePosX - 44), window.innerWidth - 24);
      const restY = Math.min(Math.max(24, mousePosY + 36), window.innerHeight - 24);
      const diffX = nekoPosX - restX;
      const diffY = nekoPosY - restY;
      const distance = Math.sqrt(diffX * diffX + diffY * diffY);

      if (distance < nekoSpeed || distance < 16) {
        idle();
        return;
      }

      idleAnimation = null;
      idleAnimationFrame = 0;

      if (idleTime > 1) {
        setSprite('alert', 0);
        idleTime = Math.min(idleTime, 7);
        idleTime -= 1;
        return;
      }

      let direction = '';
      direction += diffY / distance > 0.5 ? 'N' : '';
      direction += diffY / distance < -0.5 ? 'S' : '';
      direction += diffX / distance > 0.5 ? 'W' : '';
      direction += diffX / distance < -0.5 ? 'E' : '';
      setSprite(direction, frameCount);

      nekoPosX -= (diffX / distance) * nekoSpeed;
      nekoPosY -= (diffY / distance) * nekoSpeed;

      nekoPosX = Math.min(Math.max(16, nekoPosX), window.innerWidth - 16);
      nekoPosY = Math.min(Math.max(16, nekoPosY), window.innerHeight - 16);

      nekoEl.style.left = `${Math.round(nekoPosX - 16)}px`;
      nekoEl.style.top = `${Math.round(nekoPosY - 16)}px`;
    }

    setSprite('idle', 0);
    let lastFrameTime = 0;
    function onAnimationFrame(timestamp) {
      if (!nekoEl.isConnected) return;
      if (!lastFrameTime) lastFrameTime = timestamp;
      if (timestamp - lastFrameTime > 100) {
        lastFrameTime = timestamp;
        frame();
      }
      window.requestAnimationFrame(onAnimationFrame);
    }
    window.requestAnimationFrame(onAnimationFrame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
