/* W4: Image-4-style Caption Design Panel for Animated Stories
 * Renders live-preview preset cards, curated text/outline swatches, and 11 licence-safe font cards.
 * Keeps existing #story* form controls synchronized so animated_stories.js & /restyle work seamlessly.
 */
(function () {
  'use strict';

  const loaded = new Set();
  let activePresetId = '';

  async function ensureFont(key) {
    if (!key || loaded.has(key)) return;
    loaded.add(key);
    if (location.protocol === 'file:' || Boolean(window.AndroidBridge)) return;
    try {
      const f = new FontFace(`as-${key}`, `url(/api/stories/fonts/${encodeURIComponent(key)})`);
      await f.load();
      document.fonts.add(f);
    } catch (_) {}
  }

  function triggerChange(el) {
    if (!el) return;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function applyCaptionPreset(preset) {
    activePresetId = preset.id;
    const c = preset.caption || {};
    const setVal = (id, v) => {
      const node = document.getElementById(id);
      if (node && v !== undefined) {
        if (node.type === 'checkbox') node.checked = !!v;
        else node.value = v;
        triggerChange(node);
      }
    };
    setVal('storyFontSelect', c.font);
    setVal('storyFontSizeRange', c.size);
    setVal('storyBaseColor', c.color);
    setVal('storyStrokeColor', c.stroke_color);
    setVal('storyStrokeWidthRange', c.stroke_width);
    setVal('storyPosRange', c.y);
    setVal('storyWordsRange', c.words);
    setVal('storyUppercaseChk', c.uppercase);
    setVal('storyBoxChk', c.box);
    syncActiveStates();
  }

  function syncActiveStates() {
    const mount = document.getElementById('storyCaptionDesignMount');
    if (!mount) return;
    const curFont = (document.getElementById('storyFontSelect') || {}).value || '';
    const curText = ((document.getElementById('storyBaseColor') || {}).value || '').toUpperCase();
    const curStroke = ((document.getElementById('storyStrokeColor') || {}).value || '').toUpperCase();
    mount.querySelectorAll('.sc-preset-card').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-preset') === activePresetId);
    });
    mount.querySelectorAll('.sc-font-card').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-font') === curFont);
    });
    mount.querySelectorAll('[data-text-swatch]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-text-swatch').toUpperCase() === curText);
    });
    mount.querySelectorAll('[data-stroke-swatch]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-stroke-swatch').toUpperCase() === curStroke);
    });
  }

  async function initStoryCaptionDesign() {
    const mount = document.getElementById('storyCaptionDesignMount');
    if (!mount || mount.dataset.mounted === '1') return;
    mount.dataset.mounted = '1';

    let opts = null;
    try {
      const r = await fetch('/api/stories/options');
      if (r.ok) opts = await r.json();
    } catch (_) {}
    if (!opts) return;

    const presets = opts.caption_presets || [];
    const textSwatches = opts.text_swatches || [];
    const strokeSwatches = opts.outline_swatches || [];
    const fonts = opts.fonts || [];
    const licenses = opts.font_licenses || {};

    // Ensure hidden/native <select> has all 11 fonts so animated_stories.js picks them up
    const sel = document.getElementById('storyFontSelect');
    if (sel && fonts.length) {
      const prev = sel.value;
      sel.innerHTML = '';
      fonts.forEach((f) => sel.add(new Option(f.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()).replace(/\b2p\b/i, '2P'), f)));
      if (prev && fonts.includes(prev)) sel.value = prev;
    }

    mount.innerHTML = `
      <div>
        <div class="sc-section-label">Choose Caption Design (Live Preview)</div>
        <div class="sc-preset-grid">
          ${presets.map((p) => {
            const c = p.caption || {};
            const glow = p.accent && p.accent !== '#FFFFFF' ? `0 0 12px ${p.accent}66` : 'none';
            const bg = c.box ? 'rgba(0,0,0,0.8)' : 'transparent';
            return `
              <button type="button" class="sc-preset-card" data-preset="${p.id}">
                <div class="sc-preset-head">
                  <span class="sc-preset-title">${p.title}</span>
                  <span class="sc-preset-font">${p.font_label}</span>
                </div>
                <div class="sc-preset-sample" style="font-family:'as-${c.font}',sans-serif;color:${c.color};text-transform:${c.uppercase ? 'uppercase' : 'none'};background:${bg};text-shadow:${glow};paint-order:stroke fill;-webkit-text-stroke:2px ${c.stroke_color};">
                  ${p.sample}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="sc-section-label">Text Colour Swatches</div>
        <div class="sc-swatch-row">
          ${textSwatches.map((hex) => `<button type="button" class="sc-swatch" data-text-swatch="${hex}" title="${hex}" aria-label="Text colour ${hex}" style="background:${hex};"></button>`).join('')}
        </div>
      </div>

      <div>
        <div class="sc-section-label">Outline Colour Swatches</div>
        <div class="sc-swatch-row">
          ${strokeSwatches.map((hex) => `<button type="button" class="sc-swatch" data-stroke-swatch="${hex}" title="${hex}" aria-label="Outline colour ${hex}" style="background:${hex};"></button>`).join('')}
        </div>
      </div>

      <div>
        <div class="sc-section-label">Font Cards (Licence-Safe)</div>
        <div class="sc-font-grid">
          ${fonts.map((f) => {
            const label = f.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()).replace(/\b2p\b/i, '2P');
            const lic = licenses[f] || 'OFL-1.1';
            return `
              <button type="button" class="sc-font-card" data-font="${f}" title="${label} (${lic})">
                <span class="sc-font-sample" style="font-family:'as-${f}',sans-serif;">AaBb</span>
                <span class="sc-font-name">${label}</span>
                <span style="font-size:0.58rem;opacity:0.62;font-family:monospace;line-height:1;">${lic}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    mount.querySelectorAll('.sc-preset-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presets.find((x) => x.id === btn.getAttribute('data-preset'));
        if (p) applyCaptionPreset(p);
      });
    });
    mount.querySelectorAll('[data-text-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePresetId = '';
        const inp = document.getElementById('storyBaseColor');
        if (inp) { inp.value = btn.getAttribute('data-text-swatch'); triggerChange(inp); }
        syncActiveStates();
      });
    });
    mount.querySelectorAll('[data-stroke-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePresetId = '';
        const inp = document.getElementById('storyStrokeColor');
        if (inp) { inp.value = btn.getAttribute('data-stroke-swatch'); triggerChange(inp); }
        syncActiveStates();
      });
    });
    mount.querySelectorAll('.sc-font-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePresetId = '';
        const inp = document.getElementById('storyFontSelect');
        if (inp) { inp.value = btn.getAttribute('data-font'); triggerChange(inp); }
        syncActiveStates();
      });
    });

    ['storyFontSelect', 'storyBaseColor', 'storyStrokeColor'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', syncActiveStates);
    });

    syncActiveStates();
    // Lazy-load all 11 Google Fonts so every card shows its real typeface
    fonts.forEach((f) => ensureFont(f));
  }

  window.initStoryCaptionDesign = initStoryCaptionDesign;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initStoryCaptionDesign);
  else initStoryCaptionDesign();
})();
