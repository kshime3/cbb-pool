// Motion for the page (owner's picks, Nov 29): "Cascade" tab changes with a gliding
// gold tab highlight, and "Gold flaps" airport-style flipping for scores.
// Everything here is decoration: if it fails, the page still works, and phones set
// to "reduce motion" get none of it.
'use strict';
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const DUR = 700; // ms for tab changes and each flap
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  document.body.classList.add('motion');

  // ---------- gliding gold highlight in the tab bar ----------
  const tabbar = $('.tabbar');
  const pill = document.createElement('span');
  pill.className = 'tab-pill';
  pill.setAttribute('aria-hidden', 'true');
  tabbar.prepend(pill);
  function movePill(instant) {
    const b = $('button[aria-selected="true"]', tabbar);
    if (!b) return;
    if (instant) pill.style.transition = 'none';
    pill.style.width = b.offsetWidth + 'px';
    pill.style.transform = `translateX(${b.offsetLeft}px)`;
    if (instant) { void pill.offsetWidth; pill.style.transition = ''; }
  }
  window.addEventListener('resize', () => movePill(true));
  if (document.fonts) document.fonts.ready.then(() => movePill(true));

  // ---------- Cascade: cards drop in one after another ----------
  let current = null;
  function cascade(name) {
    const panel = $('#tab-' + name);
    if (!panel) return;
    panel.classList.remove('cascade');
    $$(':scope > section, :scope > div > section', panel).forEach((s, i) => s.style.setProperty('--i', i));
    void panel.offsetWidth;
    panel.classList.add('cascade');
  }
  new MutationObserver(() => {
    const sel = $('button[aria-selected="true"]', tabbar);
    if (!sel) return;
    const name = sel.dataset.tab;
    if (name === current) return;
    const first = current === null;
    current = name;
    movePill(first);
    if (!first) { cascade(name); setTimeout(() => flipPanel(name, false), 120); }
  }).observe(tabbar, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });

  // ---------- Gold flaps: airport-sign characters ----------
  function cell(ch) {
    const el = document.createElement('span');
    el.className = 'sf';
    el.innerHTML = '<span class="sf-h sf-t"><i></i></span><span class="sf-h sf-b"><i></i></span><span class="sf-h sf-ft"><i></i></span><span class="sf-h sf-fb"><i></i></span>';
    const [t, b, ft, fb] = $$('i', el);
    t.textContent = b.textContent = ch;
    return { el, t, b, ft, fb, cur: ch };
  }
  function step(c, next) {
    if (c.cur === next) return;
    c.t.textContent = next; c.ft.textContent = c.cur; c.fb.textContent = next;
    c.el.classList.remove('go'); void c.el.offsetWidth; c.el.classList.add('go');
    c.cur = next;
    clearTimeout(c.tm);
    c.tm = setTimeout(() => { c.b.textContent = next; c.el.classList.remove('go'); }, DUR);
  }
  // Shrink the tiles if the text is wider than its box (long names, ties).
  function fit(el) {
    const tiles = $('.sf-tiles', el);
    if (!tiles || !el.dataset.fit) return;
    tiles.style.fontSize = '';
    const avail = el.clientWidth;
    const need = tiles.scrollWidth;
    if (avail > 0 && need > avail) {
      const size = parseFloat(getComputedStyle(tiles).fontSize);
      tiles.style.fontSize = Math.max(10, Math.floor(size * avail / need * 0.98)) + 'px';
    }
  }
  // Flip el to show `text`, starting from `from` (blank by default).
  function flip(el, text, from, delay) {
    text = String(text);
    const up = text.toUpperCase(), start = String(from || '').toUpperCase();
    el.dataset.sfText = text;
    el.classList.add('sf-wrap');
    el.innerHTML = `<span class="sr-only">${esc(text)}</span><span class="sf-tiles" aria-hidden="true"></span>`;
    const tiles = $('.sf-tiles', el);
    [...up].forEach((target, i) => {
      if (target === ' ') { const sp = document.createElement('span'); sp.className = 'sf-space'; tiles.appendChild(sp); return; }
      const c = cell(start[i] && start[i] !== ' ' ? start[i] : ' ');
      tiles.appendChild(c.el);
      setTimeout(() => step(c, target), delay + i * 45); // one flap, straight to the new character
    });
    fit(el);
  }
  const textOf = (el) => el.dataset.sfText || el.textContent.trim();
  window.addEventListener('resize', () => $$('.sf-wrap[data-fit]').forEach(fit));

  // previous game day's points, so the chart flips from yesterday to today
  const prevPts = {};
  fetch('data/standings.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json()).then((D) => {
    const n = D.history ? D.history.days.length : 0;
    if (n > 1) D.entries.forEach((e) => { prevPts[e.name] = String(D.history.pts[e.name][n - 2]); });
  }).catch(() => {});

  function flipHeader() {
    let d = 0;
    ['#t-reg', '#t-tour', '#t-entries', '#t-pot'].forEach((s) => {
      const el = $(s);
      if (!el || !textOf(el) || textOf(el) === '…') return;
      el.dataset.fit = '1';
      flip(el, textOf(el), '', (d++) * 60);
    });
  }
  function flipPanel(name, firstTime) {
    const panel = $('#tab-' + name);
    if (!panel) return;
    let d = 0;
    $$('.wb-who, .wb-val', panel).forEach((el) => { el.dataset.fit = '1'; flip(el, textOf(el), '', (d++) * 50); });
    $$('.bar-row', panel).forEach((row, i) => {
      const val = $('.bar-val', row);
      if (val) flip(val, textOf(val), prevPts[row.dataset.name] || '', 150 + i * 30);
    });
    if (name === 'tonight') flipScores(true);
    if (firstTime) flipHeader();
  }

  // Tonight: scores flip when they change on the live refresh.
  const lastScore = {};
  function flipScores(all) {
    $$('#night-games .game').forEach((g, gi) => {
      $$('.g-score', g).forEach((el, si) => {
        const key = g.dataset.game + ':' + si;
        const now = textOf(el);
        if (!now) return;
        if (all || lastScore[key] !== now) flip(el, now, all ? '' : lastScore[key] || '', gi * 60 + si * 30);
        else flip(el, now, now, 0); // unchanged (e.g. a card was tapped open): same gold tiles, no flip
        lastScore[key] = now;
      });
    });
  }
  const games = $('#night-games');
  if (games) new MutationObserver(() => { if (!games.querySelector('.sf-wrap')) flipScores(false); }).observe(games, { childList: true });

  // First flip once the standings have loaded.
  const wait = setInterval(() => {
    const el = $('#t-reg');
    if (el && el.textContent.trim() !== '…') {
      clearInterval(wait);
      movePill(true);
      const sel = $('button[aria-selected="true"]', tabbar);
      if (sel) cascade(sel.dataset.tab);
      flipPanel(sel ? sel.dataset.tab : 'standings', true);
    }
  }, 100);
  setTimeout(() => clearInterval(wait), 15000);
})();
