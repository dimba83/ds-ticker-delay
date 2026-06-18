/* derStandard Liveticker Delay — content script */
(() => {
  'use strict';

  const DEBUG = false;
  const log = (...a) => { if (DEBUG) console.log('[TickerDelay]', ...a); };

  const DEFAULTS = {
    enabled: true,
    delaySec: 45,
    freezeTitle: true,
    neutraliseH1: true,
    hideInfobox: true,
    showCountdown: true,
    matchAware: false,
    showHud: true
  };

  let settings = { ...DEFAULTS };
  const bufferEntries = new Set();   // { node, prevDisplay, placeholder, revealAt, timer }
  let observer = null;
  let current = null;
  let hudEl = null;
  let titleObserver = null;
  let h1Observer = null;
  let infoboxStyle = null;
  let origH1Text = null;
  let countdownTimer = null;
  let matchState = 'unknown';        // 'live' | 'ended' | 'unknown'
  let lastEntryTime = 0;
  const FROZEN_TITLE = 'Liveticker';
  const H1_TEXT = 'Liveticker (verzögert)';
  const ENDED_RE = /schluss\s*pfiff|abpfiff|spielende|endstand|spiel\s*(ist\s*)?(aus|beendet|zu ende)|partie\s*(aus|beendet)|final\s*whistle/i;

  /* ---------- boot ---------- */
  injectGlobalStyle();
  chrome.storage.sync.get(DEFAULTS, (s) => {
    settings = { ...DEFAULTS, ...s };
    attach();
    apply();
    ensureCountdownTimer();
    updateMatchState();
    setInterval(() => { if (!current || !document.contains(current)) attach(); }, 3000);
    setInterval(updateMatchState, 5000);
  });

  // Channel 1: storage change (works across tabs)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const k in changes) settings[k] = changes[k].newValue;
    log('storage change', changes);
    apply();
  });

  // Channel 2: direct message from popup (belt-and-suspenders, applies instantly)
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'getStatus') {
      reply({ buffered: bufferEntries.size, active: !!current, matchState });
    } else if (msg.type === 'flush') {
      flushAll(); reply({ ok: true });
    } else if (msg.type === 'apply') {
      chrome.storage.sync.get(DEFAULTS, (s) => { settings = { ...DEFAULTS, ...s }; apply(); reply({ ok: true }); });
      return true; // async reply
    }
    return true;
  });

  /* ---------- ticker detection ----------
     Each editorial entry is <div class="comment" id="redContent_NNN"> (or a
     wrapper around one). The id comes from the page's own data-bind
     (attr: { id: 'redContent_' + id }), so it's stable. The feed list is the
     element whose direct children most often contain such an entry. */
  const ENTRY_SEL = '[id^="redContent_"]';

  function isEntry(node) {
    return node && node.nodeType === Node.ELEMENT_NODE &&
           (node.matches?.(ENTRY_SEL) || node.querySelector?.(ENTRY_SEL));
  }

  function findTicker() {
    const items = document.querySelectorAll(ENTRY_SEL);
    if (items.length < 3) return null;
    const candidates = new Set();
    for (const it of items) {
      let el = it.parentElement;
      while (el && el !== document.body) { candidates.add(el); el = el.parentElement; }
    }
    let best = null, bestScore = 0;
    for (const el of candidates) {
      let n = 0;
      for (const child of el.children) {
        if (child.matches?.(ENTRY_SEL) || child.querySelector?.(ENTRY_SEL)) n++;
      }
      if (n > bestScore) { bestScore = n; best = el; }
    }
    return bestScore >= 3 ? best : null;
  }

  function attach() {
    const list = findTicker();
    if (!list || list === current) { updateHud(); return; }
    if (observer) observer.disconnect();
    current = list;
    observer = new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) delayNode(n);
    });
    observer.observe(list, { childList: true });
    log('attached to ticker container', list);
    updateHud();
  }

  /* ---------- buffering ---------- */
  function delayNode(node) {
    if (!settings.enabled) return;
    if (!isEntry(node)) return;            // skip gaps, ads, reader comments, our own placeholders
    lastEntryTime = Date.now();
    // match-aware: once the game is over, stop holding entries back
    if (settings.matchAware && matchState === 'ended') return;

    const entry = {
      node,
      prevDisplay: node.style.display,
      placeholder: null,
      revealAt: Date.now() + settings.delaySec * 1000,
      timer: null
    };
    node.style.display = 'none';

    if (settings.showCountdown) {
      entry.placeholder = makePlaceholder();
      try { node.parentNode.insertBefore(entry.placeholder, node); } catch (e) { /* node detached */ }
    }

    entry.timer = setTimeout(() => reveal(entry), settings.delaySec * 1000);
    bufferEntries.add(entry);
    updateHud();
  }

  function reveal(entry) {
    if (!bufferEntries.has(entry)) return;
    clearTimeout(entry.timer);
    if (entry.placeholder) entry.placeholder.remove();
    entry.node.style.display = entry.prevDisplay;
    bufferEntries.delete(entry);
    updateHud();
  }

  function flushAll() {
    for (const e of [...bufferEntries]) reveal(e);
  }

  /* ---------- countdown placeholders ---------- */
  function makePlaceholder() {
    const d = document.createElement('div');
    d.className = 'dtd-placeholder';
    d.setAttribute('data-dtd', '1');
    d.innerHTML =
      '<span class="dtd-ph-dot"></span>' +
      '<span>Neuer Ticker-Eintrag in <b class="dtd-ph-time">…</b></span>' +
      '<span class="dtd-ph-bar"><i></i></span>';
    return d;
  }

  function fmt(sec) {
    if (sec >= 60) { const m = Math.floor(sec / 60); const s = sec % 60; return m + ':' + String(s).padStart(2, '0'); }
    return sec + 's';
  }

  function ensureCountdownTimer() {
    if (countdownTimer) return;
    countdownTimer = setInterval(() => {
      const now = Date.now();
      for (const e of bufferEntries) {
        if (!e.placeholder) continue;
        const remMs = Math.max(0, e.revealAt - now);
        const remS = Math.ceil(remMs / 1000);
        const t = e.placeholder.querySelector('.dtd-ph-time');
        if (t) t.textContent = fmt(remS);
        const bar = e.placeholder.querySelector('.dtd-ph-bar > i');
        if (bar) {
          const total = Math.max(1, settings.delaySec * 1000);
          bar.style.width = (100 * (1 - remMs / total)).toFixed(1) + '%';
        }
      }
    }, 250);
  }

  /* ---------- match state ---------- */
  function newestVisibleEntryText() {
    for (const e of document.querySelectorAll(ENTRY_SEL)) {
      if (e.offsetParent !== null) return e.textContent || '';
    }
    return '';
  }

  function hasLiveBadge() {
    const els = document.querySelectorAll('span, b, strong, em, i, div');
    for (const el of els) {
      if (el.children.length === 0 && el.textContent.trim().toUpperCase() === 'LIVE') return true;
    }
    return false;
  }

  function updateMatchState() {
    let next = 'unknown';
    // Only inspect entries the reader can already see, so we never flip to
    // "ended" off a buffered final-whistle entry before it's shown.
    if (ENDED_RE.test(newestVisibleEntryText())) next = 'ended';
    else if (hasLiveBadge()) next = 'live';
    else if (lastEntryTime && (Date.now() - lastEntryTime) < 5 * 60 * 1000) next = 'live';

    if (next !== matchState) {
      matchState = next;
      log('match state →', matchState);
      if (settings.matchAware && matchState === 'ended') flushAll();
      updateHud();
    }
  }

  /* ---------- apply settings ---------- */
  function apply() {
    if (!settings.enabled) flushAll();

    if (settings.enabled && settings.freezeTitle) startTitleFreeze();
    else stopTitleFreeze();

    if (settings.enabled && settings.neutraliseH1) neutraliseH1();
    else restoreH1();

    applyInfoboxHide(settings.enabled && settings.hideInfobox);

    if (settings.enabled && settings.showHud) ensureHud();
    else removeHud();

    updateHud();
  }

  /* ---------- spoiler: tab title ---------- */
  function startTitleFreeze() {
    if (titleObserver) return;
    document.title = FROZEN_TITLE;
    const titleEl = document.querySelector('title');
    if (!titleEl) return;
    titleObserver = new MutationObserver(() => {
      if (document.title !== FROZEN_TITLE) document.title = FROZEN_TITLE;
    });
    titleObserver.observe(titleEl, { childList: true });
  }
  function stopTitleFreeze() {
    if (titleObserver) { titleObserver.disconnect(); titleObserver = null; }
  }

  /* ---------- spoiler: H1 headline (overwrite ALL h1s, survive re-render) ---------- */
  function neutraliseH1() {
    const h1s = document.querySelectorAll('h1');
    if (origH1Text === null && h1s[0]) origH1Text = h1s[0].textContent;
    h1s.forEach((h) => { if (h.textContent !== H1_TEXT) h.textContent = H1_TEXT; });
    if (!h1Observer) {
      h1Observer = new MutationObserver(() => {
        document.querySelectorAll('h1').forEach((h) => {
          if (h.textContent !== H1_TEXT) h.textContent = H1_TEXT;
        });
      });
      h1Observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    }
  }
  function restoreH1() {
    if (h1Observer) { h1Observer.disconnect(); h1Observer = null; }
    const h1 = document.querySelector('h1');
    if (h1 && origH1Text !== null) h1.textContent = origH1Text;
  }

  /* ---------- spoiler: live score box (.toggle-infobox) ---------- */
  function applyInfoboxHide(hide) {
    if (hide) {
      if (infoboxStyle) return;
      infoboxStyle = document.createElement('style');
      infoboxStyle.id = 'dtd-hide-infobox';
      infoboxStyle.textContent = '.toggle-infobox,.scorepanel{display:none !important;}';
      document.documentElement.appendChild(infoboxStyle);
    } else if (infoboxStyle) {
      infoboxStyle.remove();
      infoboxStyle = null;
    }
  }

  /* ---------- global injected styles (HUD + placeholder) ---------- */
  function injectGlobalStyle() {
    if (document.getElementById('dtd-global-style')) return;
    const css = document.createElement('style');
    css.id = 'dtd-global-style';
    css.textContent =
      '#ds-ticker-delay-hud{position:fixed;bottom:14px;right:14px;z-index:2147483647;' +
      'background:#16181d;color:#fff;font:13px/1.4 system-ui,-apple-system,sans-serif;' +
      'padding:10px 12px;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.45);min-width:150px}' +
      '#ds-ticker-delay-hud .dtd-row{display:flex;align-items:center;gap:6px;margin-bottom:4px}' +
      '#ds-ticker-delay-hud .dtd-dot{width:8px;height:8px;border-radius:50%;background:#f55}' +
      '#ds-ticker-delay-hud.active .dtd-dot{background:#5d5}' +
      '#ds-ticker-delay-hud .dtd-sub{opacity:.75;font-size:12px}' +
      '#ds-ticker-delay-hud button{margin-top:6px;width:100%;border:0;border-radius:6px;' +
      'padding:6px 8px;background:#e00085;color:#fff;font-weight:600;cursor:pointer}' +
      '#ds-ticker-delay-hud button:hover{background:#c40075}' +
      '.dtd-placeholder{display:flex;align-items:center;gap:8px;margin:8px 0;padding:8px 12px;' +
      'border:1px dashed #b9b27a;border-radius:8px;background:rgba(255,255,255,.4);' +
      'font:13px/1.3 system-ui,-apple-system,sans-serif;color:#555}' +
      '.dtd-placeholder .dtd-ph-dot{width:9px;height:9px;border-radius:50%;background:#e0a800;' +
      'flex:0 0 auto;animation:dtdpulse 1.1s ease-in-out infinite}' +
      '.dtd-placeholder .dtd-ph-time{color:#222}' +
      '.dtd-placeholder .dtd-ph-bar{flex:1;height:4px;background:rgba(0,0,0,.12);' +
      'border-radius:3px;overflow:hidden;min-width:40px}' +
      '.dtd-placeholder .dtd-ph-bar>i{display:block;height:100%;width:0;background:#e00085}' +
      '@keyframes dtdpulse{0%,100%{opacity:1}50%{opacity:.3}}';
    (document.head || document.documentElement).appendChild(css);
  }

  /* ---------- on-page HUD ---------- */
  function ensureHud() {
    if (hudEl) return;
    hudEl = document.createElement('div');
    hudEl.id = 'ds-ticker-delay-hud';
    hudEl.innerHTML =
      '<div class="dtd-row"><span class="dtd-dot"></span><b id="dtd-state">…</b></div>' +
      '<div class="dtd-row dtd-sub">Spiel: <b id="dtd-match">—</b></div>' +
      '<div class="dtd-row">Im Puffer: <b id="dtd-buf">0</b></div>' +
      '<button id="dtd-flush">Jetzt anzeigen</button>';
    document.body.appendChild(hudEl);
    hudEl.querySelector('#dtd-flush').addEventListener('click', flushAll);
    updateHud();
  }
  function removeHud() {
    if (hudEl) { hudEl.remove(); hudEl = null; }
  }
  function updateHud() {
    if (!hudEl) return;
    hudEl.classList.toggle('active', !!current);
    hudEl.querySelector('#dtd-state').textContent =
      !settings.enabled ? 'pausiert' : current ? 'aktiv' : 'suche Ticker…';
    hudEl.querySelector('#dtd-match').textContent =
      matchState === 'live' ? 'läuft' : matchState === 'ended' ? 'beendet' : 'unklar';
    hudEl.querySelector('#dtd-buf').textContent = bufferEntries.size;
  }
})();
