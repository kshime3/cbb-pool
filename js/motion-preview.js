// PREVIEW ONLY (motion-preview.html): tab motion options + airport split-flap numbers.
// Not loaded by the real page. Pick an option in the bar at the top to try it.
'use strict';
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ORDER = ['standings', 'tonight', 'roster', 'teams', 'tourney', 'rules'];
  const get = (k, d) => { try { return sessionStorage.getItem('mp_' + k) || d; } catch (e) { return d; } };
  const put = (k, v) => { try { sessionStorage.setItem('mp_' + k, v); } catch (e) { /* ignore */ } };
  const S = { tab: get('tab', 'slide'), flip: get('flip', 'gold') };
  document.body.classList.add('mp-on');

  // ---------- control bar ----------
  const bar = document.createElement('div');
  bar.className = 'mp-bar';
  bar.innerHTML = `
    <div class="mp-row"><b>TABS</b>${['slide', 'cascade', 'zoom'].map((v) => `<button data-k="tab" data-v="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
    <div class="mp-row"><b>FLIP</b>${[['classic', 'Classic'], ['gold', 'Gold'], ['board', 'Board'], ['off', 'Off']].map(([v, l]) => `<button data-k="flip" data-v="${v}">${l}</button>`).join('')}<button class="mp-replay" data-replay>▶ Replay</button></div>
    ${reduce ? '<div class="mp-note">Your phone is set to reduce motion, so animations are off.</div>' : ''}`;
  document.body.prepend(bar);
  const paintBar = () => $$('button[data-k]', bar).forEach((b) => b.setAttribute('aria-pressed', String(S[b.dataset.k] === b.dataset.v)));
  paintBar();
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.replay !== undefined) { flipVisible(true); return; }
    S[b.dataset.k] = b.dataset.v; put(b.dataset.k, b.dataset.v); paintBar();
    document.body.classList.toggle('mp-pill', true);
    if (b.dataset.k === 'flip') { unflipAll(); flipVisible(true); }
    else animatePanel(current, 1, $('.tabbar button[aria-selected="true"]'));
  });

  // ---------- gliding gold highlight in the tab bar ----------
  const tabbar = $('.tabbar');
  const pill = document.createElement('span');
  pill.className = 'tab-pill';
  tabbar.prepend(pill);
  document.body.classList.add('mp-pill');
  function movePill() {
    const b = $('button[aria-selected="true"]', tabbar);
    if (!b) return;
    pill.style.width = b.offsetWidth + 'px';
    pill.style.transform = `translateX(${b.offsetLeft}px)`;
    pill.classList.toggle('bouncy', S.tab === 'cascade');
  }
  window.addEventListener('resize', movePill);

  // ---------- tab change animations ----------
  let current = ORDER.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'standings';
  new MutationObserver(() => {
    const sel = $('button[aria-selected="true"]', tabbar);
    if (!sel) return;
    movePill();
    const name = sel.dataset.tab;
    if (name === current) return;
    const dir = ORDER.indexOf(name) > ORDER.indexOf(current) ? 1 : -1;
    current = name;
    animatePanel(name, dir, sel);
    setTimeout(() => flipVisible(false), S.tab === 'cascade' ? 150 : 60);
  }).observe(tabbar, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });

  function animatePanel(name, dir, btn) {
    if (reduce) return;
    const panel = $('#tab-' + name);
    if (!panel) return;
    panel.classList.remove('mp-slide', 'mp-cascade', 'mp-zoom');
    $$('.mp-sweep', panel).forEach((x) => x.classList.remove('mp-sweep'));
    void panel.offsetWidth;
    if (S.tab === 'slide') {
      panel.style.setProperty('--dir', dir);
      panel.classList.add('mp-slide');
    } else if (S.tab === 'cascade') {
      $$(':scope > section, :scope > div > section', panel).forEach((s, i) => s.style.setProperty('--i', i));
      panel.classList.add('mp-cascade');
    } else {
      panel.classList.add('mp-zoom');
      const first = $(':scope > section:not([hidden]), :scope > div:not([hidden]) > section', panel);
      if (first) first.classList.add('mp-sweep');
      if (btn) { btn.classList.remove('mp-bounce'); void btn.offsetWidth; btn.classList.add('mp-bounce'); }
    }
  }

  // swipe left/right to change tabs (Slide option only)
  let t0 = null;
  document.addEventListener('touchstart', (e) => {
    t0 = S.tab === 'slide' && !e.target.closest('.scroll, .race, .mp-bar, select') ? e.touches[0] : null;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!t0) return;
    const t = e.changedTouches[0], dx = t.clientX - t0.clientX, dy = t.clientY - t0.clientY;
    t0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
    const i = ORDER.indexOf(current) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < ORDER.length) $(`button[data-tab="${ORDER[i]}"]`, tabbar).click();
  }, { passive: true });

  // ---------- split-flap ("airport sign") characters ----------
  const CH = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const rnd = () => CH[1 + Math.floor(Math.random() * (CH.length - 1))];
  function cell(ch) {
    const el = document.createElement('span');
    el.className = 'sf';
    el.innerHTML = '<span class="sf-h sf-t"><i></i></span><span class="sf-h sf-b"><i></i></span><span class="sf-h sf-ft"><i></i></span><span class="sf-h sf-fb"><i></i></span>';
    const [t, b, ft, fb] = $$('i', el);
    t.textContent = b.textContent = ch;
    return { el, t, b, ft, fb, cur: ch };
  }
  function step(c, next, ms) {
    if (c.cur === next) return;
    c.t.textContent = next; c.ft.textContent = c.cur; c.fb.textContent = next;
    c.el.style.setProperty('--ms', ms + 'ms');
    c.el.classList.remove('go'); void c.el.offsetWidth; c.el.classList.add('go');
    c.cur = next;
    clearTimeout(c.tm);
    c.tm = setTimeout(() => { c.b.textContent = next; c.el.classList.remove('go'); }, ms);
  }
  const STYLE = {
    classic: { ms: 80, steps: [3, 7], gap: 28, stagger: 20 },
    gold: { ms: 260, steps: [0, 0], gap: 45, stagger: 25 },
    board: { ms: 80, steps: [4, 9], gap: 35, stagger: 90 },
  };
  // Flip el from `from` text to its final text.
  function flip(el, finalText, from, delay) {
    const cfg = STYLE[S.flip];
    const text = String(finalText).toUpperCase();
    el.dataset.sfText = finalText;
    el.setAttribute('aria-label', finalText);
    el.classList.add('sf-wrap');
    el.innerHTML = '';
    const start = String(from || '').toUpperCase();
    [...text].forEach((target, i) => {
      if (target === ' ') { const sp = document.createElement('span'); sp.className = 'sf-space'; el.appendChild(sp); return; }
      const c = cell(start[i] && start[i] !== ' ' ? start[i] : ' ');
      el.appendChild(c.el);
      const n = cfg.steps[0] + Math.floor(Math.random() * (cfg.steps[1] - cfg.steps[0] + 1));
      const seq = [];
      for (let k = 0; k < n; k++) seq.push(rnd());
      seq.push(target);
      setTimeout(() => seq.forEach((ch, k) => setTimeout(() => step(c, ch, cfg.ms), k * cfg.ms)), delay + i * cfg.gap);
    });
  }
  function unflipAll() {
    $$('.sf-wrap').forEach((el) => { el.textContent = el.dataset.sfText || el.textContent; el.classList.remove('sf-wrap'); delete el.dataset.sfText; });
    document.body.classList.remove('sf-classic', 'sf-gold', 'sf-board');
  }

  // Which text flips: scoreboard, This week board, chart points (from the previous
  // game day's points), Tonight scores (from the last score seen on this phone).
  let prevPts = {};
  fetch('data/standings.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json()).then((D) => {
    const n = D.history ? D.history.days.length : 0;
    if (n > 1) D.entries.forEach((e) => { prevPts[e.name] = String(D.history.pts[e.name][n - 2]); });
  }).catch(() => {});

  function textOf(el) { return el.dataset.sfText || el.textContent.trim(); }
  function flipVisible(fromBlank) {
    if (reduce || S.flip === 'off') { unflipAll(); return; }
    document.body.classList.remove('sf-classic', 'sf-gold', 'sf-board');
    document.body.classList.add('sf-' + S.flip);
    let d = 0;
    const stagger = STYLE[S.flip].stagger;
    ['#t-reg', '#t-tour', '#t-entries', '#t-pot'].forEach((s) => { const el = $(s); if (el && textOf(el) && textOf(el) !== '…') flip(el, textOf(el), '', (d++) * stagger); });
    const panel = $('#tab-' + current);
    if (!panel) return;
    $$('.wb-who, .wb-val', panel).forEach((el) => flip(el, textOf(el), '', (d++) * stagger));
    $$('.bar-row', panel).forEach((row, i) => {
      const val = $('.bar-val', row);
      if (val) flip(val, textOf(val), fromBlank ? '' : prevPts[row.dataset.name] || '', 200 + i * stagger);
      if (S.flip === 'board') {
        const nm = $('.bar-name', row);
        let span = $('.nm-txt', nm);
        if (!span && nm.firstChild && nm.firstChild.nodeType === 3) {
          span = document.createElement('span'); span.className = 'nm-txt';
          span.textContent = nm.firstChild.textContent.trim();
          nm.replaceChild(span, nm.firstChild);
        }
        if (span) flip(span, textOf(span), '', 200 + i * stagger);
      }
    });
    if (current === 'tonight') flipScores(true);
  }

  // Tonight: flip scores when they change (live refresh redraws the cards).
  const lastScore = {};
  function flipScores(all) {
    if (reduce || S.flip === 'off') return;
    $$('#night-games .game').forEach((g, gi) => {
      $$('.g-score', g).forEach((el, si) => {
        const key = g.dataset.game + ':' + si;
        const now = el.textContent.trim();
        if (!now) return;
        if (all || lastScore[key] !== now) flip(el, now, all ? '' : lastScore[key] || '', gi * 60 + si * 30);
        lastScore[key] = now;
      });
    });
  }
  const games = $('#night-games');
  if (games) new MutationObserver(() => { if (!games.querySelector('.sf-wrap')) flipScores(false); }).observe(games, { childList: true });

  // first flip once the standings have loaded
  const wait = setInterval(() => {
    const el = $('#t-reg');
    if (el && el.textContent.trim() !== '…' && $('.bar-row')) { clearInterval(wait); movePill(); flipVisible(false); }
  }, 100);
})();
