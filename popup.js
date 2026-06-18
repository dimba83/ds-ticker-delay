/* derStandard Liveticker Delay — popup */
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

const $ = (id) => document.getElementById(id);

function load() {
  chrome.storage.sync.get(DEFAULTS, (s) => {
    $('enabled').checked = s.enabled;
    $('delay').value = s.delaySec;
    $('delayVal').textContent = s.delaySec;
    $('freezeTitle').checked = s.freezeTitle;
    $('neutraliseH1').checked = s.neutraliseH1;
    $('hideInfobox').checked = s.hideInfobox;
    $('showCountdown').checked = s.showCountdown;
    $('matchAware').checked = s.matchAware;
    $('showHud').checked = s.showHud;
  });
  refreshStatus();
}

/* Save to storage AND tell the open ticker tab to re-apply immediately,
   so changes take effect without relying solely on the storage event. */
function save(patch) {
  chrome.storage.sync.set(patch, () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'apply' }, () => void chrome.runtime.lastError);
    });
  });
}

function refreshStatus() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab) return setStatus(null, false, 0, 'unknown');
    chrome.tabs.sendMessage(tab.id, { type: 'getStatus' }, (res) => {
      if (chrome.runtime.lastError || !res) return setStatus(null, false, 0, 'unknown');
      setStatus(true, res.active, res.buffered, res.matchState);
    });
  });
}

function setStatus(reachable, active, buffered, matchState) {
  const dot = $('dot');
  const txt = $('statusText');
  $('buf').textContent = buffered ?? 0;
  const m = matchState === 'live' ? 'läuft' : matchState === 'ended' ? 'beendet' : 'unklar';
  $('matchText').textContent = 'Spiel: ' + m;
  if (reachable === null) { dot.classList.remove('on'); txt.textContent = 'kein Ticker-Tab'; return; }
  dot.classList.toggle('on', !!active);
  txt.textContent = active ? 'aktiv' : 'suche Ticker…';
}

/* bindings */
$('enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
$('delay').addEventListener('input', (e) => {
  $('delayVal').textContent = e.target.value;
  save({ delaySec: Number(e.target.value) });
});
$('freezeTitle').addEventListener('change', (e) => save({ freezeTitle: e.target.checked }));
$('neutraliseH1').addEventListener('change', (e) => save({ neutraliseH1: e.target.checked }));
$('hideInfobox').addEventListener('change', (e) => save({ hideInfobox: e.target.checked }));
$('showCountdown').addEventListener('change', (e) => save({ showCountdown: e.target.checked }));
$('matchAware').addEventListener('change', (e) => save({ matchAware: e.target.checked }));
$('showHud').addEventListener('change', (e) => save({ showHud: e.target.checked }));

$('flush').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'flush' }, () => { void chrome.runtime.lastError; refreshStatus(); });
  });
});

setInterval(refreshStatus, 1500);
load();

/* ---------- hover tooltips (clamped inside the popup window) ---------- */
(() => {
  const tip = $('tip');
  if (!tip) return;
  let activeEl = null;

  function show(el) {
    const text = el.getAttribute('data-tip');
    if (!text) return;
    activeEl = el;
    tip.textContent = text;
    tip.classList.add('show');
    position(el);
  }
  function hide(el) {
    if (el && el !== activeEl) return;
    activeEl = null;
    tip.classList.remove('show');
  }
  function position(el) {
    const r = el.getBoundingClientRect();
    const pad = 8;
    // measure after text is set
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = r.left;
    let top = r.bottom + 6;                       // default: below the element
    if (top + th + pad > window.innerHeight) top = r.top - th - 6; // flip above if no room
    if (top < pad) top = pad;
    left = Math.min(left, window.innerWidth - tw - pad);
    left = Math.max(pad, left);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  document.querySelectorAll('[data-tip]').forEach((el) => {
    el.addEventListener('mouseenter', () => show(el));
    el.addEventListener('mouseleave', () => hide(el));
    el.addEventListener('focus', () => show(el));
    el.addEventListener('blur', () => hide(el));
  });
})();
