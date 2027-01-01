// Logic for the Tonight tab: reads ESPN's scoreboard and picks out games that
// involve pool teams. No page drawing here (that's in app.js), so tools/test.js
// can check it without a browser.
'use strict';
(function (root) {
  const SCOREBOARD = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard';

  // YYYYMMDD for "today" in US Eastern time, shifted by offsetDays (-1 = yesterday).
  function easternDate(offsetDays, now) {
    const d = new Date((now || Date.now()) + (offsetDays || 0) * 864e5);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    const get = (t) => parts.find((p) => p.type === t).value;
    return get('year') + get('month') + get('day');
  }

  function scoreboardUrl(yyyymmdd) {
    return `${SCOREBOARD}?dates=${yyyymmdd}&groups=50&limit=500`;
  }

  // ESPN scoreboard JSON -> games with at least one pool team (or every game with opts.all).
  // poolTeams: { espnId: { name, owners: [entry names] } }
  function parseGames(json, poolTeams, opts) {
    const all = !!(opts && opts.all);
    const out = [];
    for (const e of (json && json.events) || []) {
      const c = e.competitions && e.competitions[0];
      if (!c) continue;
      const st = (c.status && c.status.type) || {};
      const sides = (c.competitors || []).map((x) => {
        const pool = poolTeams[String(x.id)] || null;
        const rank = x.curatedRank && x.curatedRank.current;
        return {
          id: String(x.id),
          name: pool ? pool.name : (x.team && (x.team.shortDisplayName || x.team.displayName)) || 'TBD',
          abbr: (x.team && x.team.abbreviation) || '',
          home: x.homeAway === 'home',
          score: x.score != null && x.score !== '' ? Number(x.score) : null,
          winner: x.winner === true,
          rank: Number.isInteger(rank) && rank >= 1 && rank <= 25 ? rank : null,
          pool,
        };
      });
      if (!all && !sides.some((s) => s.pool)) continue;
      // away team first, like a scoreboard
      sides.sort((a, b) => Number(a.home) - Number(b.home));
      const tv = ((c.broadcasts || [])[0] || {}).names;
      out.push({
        id: String(e.id),
        date: e.date,
        state: st.state || 'pre', // pre | in | post
        detail: st.shortDetail || st.detail || '',
        canceled: /POSTPONED|CANCELED|CANCELLED/i.test(st.name || ''),
        neutral: !!c.neutralSite,
        tv: tv && tv.length ? tv.join(', ') : '',
        note: ((c.notes || [])[0] || {}).headline || '',
        period: Number((c.status && c.status.period) || 0),
        clock: Number((c.status && c.status.clock) || 0), // seconds left in the period
        sides,
      });
    }
    const order = { in: 0, pre: 1, post: 2 };
    return out.sort((a, b) => (order[a.state] - order[b.state]) || String(a.date).localeCompare(String(b.date)));
  }

  // ---------- "Games to watch" (owner's plan, Jan 1) ----------
  // ctx: { entries: [{ name, teams, dropped, regPts, regRank }], teamPts: { team: regPts },
  //        paid: number of paid places (2), window: points behind the last paid place that
  //        still counts as "in the money race" (6 = three wins) }
  const W = { money: 50, upset: 40, top10: 30, ranked: 20, swing: 10, pvp: 10, owners: 2 };
  const short = (names, max) => (names.length <= max ? names.join(' & ') : `${names.slice(0, max).join(', ')} +${names.length - max}`);
  const ord = (k) => k + (k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th');

  // Entries close enough to the paid places to matter.
  function moneyRace(ctx) {
    const sorted = ctx.entries.slice().sort((a, b) => b.regPts - a.regPts);
    const cut = sorted[Math.min(ctx.paid, sorted.length) - 1];
    if (!cut) return new Set();
    return new Set(ctx.entries.filter((e) => e.regRank <= ctx.paid || e.regPts >= cut.regPts - ctx.window).map((e) => e.name));
  }

  // Would this game's result change which 5 teams count for this entry?
  function swings(entry, team, ctx) {
    const pts = (n) => ctx.teamPts[n] || 0;
    const dropped = entry.dropped || [];
    const counting = entry.teams.filter((n) => !dropped.includes(n));
    if (!counting.length || !dropped.length) return false;
    if (dropped.includes(team)) return pts(team) + 2 > Math.min(...counting.map(pts)); // a win brings it back in
    return pts(team) - 1 < Math.max(...dropped.map(pts)); // a loss knocks it out
  }

  function tagsFor(g, ctx, race) {
    const tags = [];
    const pool = g.sides.filter((s) => s.pool && s.pool.owners.length);
    for (const s of pool) {
      const n = s.pool.owners.length;
      if (n >= 5) tags.push({ k: 'owners', icon: '👥', text: `${s.name} · ${n} entries`, w: W.owners * n });
    }
    const inRace = [...new Set(pool.flatMap((s) => s.pool.owners))].filter((nm) => race.has(nm));
    if (inRace.length) {
      const rank = Object.fromEntries(ctx.entries.map((e) => [e.name, e.regRank]));
      inRace.sort((a, b) => rank[a] - rank[b]);
      const tied = (r) => ctx.entries.filter((e) => e.regRank === r).length > 1;
      tags.push({ k: 'money', icon: '💰', text: short(inRace.map((nm) => `${nm} (${tied(rank[nm]) ? 'T' : ''}${ord(rank[nm])})`), 2), w: W.money + inRace.length });
    }
    if (pool.length === 2) tags.push({ k: 'pvp', icon: '⚔️', text: `${pool[0].pool.owners.length} vs ${pool[1].pool.owners.length} entries`, w: W.pvp });
    const sw = [];
    for (const s of pool) for (const nm of s.pool.owners) {
      const e = ctx.entries.find((x) => x.name === nm);
      if (e && swings(e, s.pool.name, ctx) && !sw.includes(nm)) sw.push(nm);
    }
    if (sw.length) tags.push({ k: 'swing', icon: '🔄', text: `Best 5 could change: ${short(sw, 2)}`, w: W.swing + sw.length });
    const [a, b] = g.sides;
    if (a && b && a.rank && b.rank) {
      const top10 = a.rank <= 10 && b.rank <= 10;
      tags.push({ k: top10 ? 'top10' : 'ranked', icon: '🔥', text: top10 ? `Top-10 clash · #${a.rank} vs #${b.rank}` : `Ranked vs ranked · #${a.rank} vs #${b.rank}`, w: top10 ? W.top10 : W.ranked });
    }
    const up = upset(g);
    if (up) tags.push({ k: 'upset', icon: '🚨', text: up, w: W.upset });
    return tags;
  }

  // Live: a ranked team trailing in the second half, or a close finish. Final: a ranked team lost to a lower-ranked one.
  function upset(g) {
    const [a, b] = g.sides;
    if (!a || !b || a.score === null || b.score === null) return null;
    const lower = (x, y) => x.rank && (!y.rank || y.rank > x.rank); // x is ranked higher than y
    if (g.state === 'in' && g.period >= 2) {
      for (const [x, y] of [[a, b], [b, a]]) if (lower(x, y) && x.score < y.score) return `Upset alert · #${x.rank} ${x.name} trailing`;
      if ((g.period > 2 || g.clock <= 300) && Math.abs(a.score - b.score) <= 5) return 'Close finish';
    }
    if (g.state === 'post') {
      for (const [x, y] of [[a, b], [b, a]]) if (lower(x, y) && y.winner) return `Upset · #${x.rank} ${x.name} lost`;
    }
    return null;
  }

  // Up to `max` games worth watching, best first; at most `rest` of them without a pool team.
  function gamesToWatch(games, ctx, max, rest) {
    max = max || 5; rest = rest === undefined ? 2 : rest;
    const race = moneyRace(ctx);
    const scored = games.filter((g) => !g.canceled).map((g) => {
      const hasPool = g.sides.some((s) => s.pool && s.pool.owners.length);
      let tags = tagsFor(g, ctx, race);
      if (!hasPool) tags = tags.filter((t) => t.k === 'top10' || t.k === 'ranked' || t.k === 'upset');
      return { game: g, tags: tags.sort((x, y) => y.w - x.w), score: tags.reduce((t, x) => t + x.w, 0), pool: hasPool };
    }).filter((x) => x.tags.length && (x.pool || x.tags.some((t) => t.k !== 'upset' || x.game.sides.some((s) => s.rank))));
    const byScore = (x, y) => y.score - x.score || String(x.game.date).localeCompare(String(y.game.date));
    scored.sort(byScore);
    // Keep up to `rest` spots for the best games with no pool team; pool games fill the others.
    const others = scored.filter((x) => !x.pool).slice(0, rest);
    const pool = scored.filter((x) => x.pool).slice(0, Math.max(0, max - others.length));
    return pool.concat(others).slice(0, max).sort(byScore);
  }

  const api = { easternDate, scoreboardUrl, parseGames, gamesToWatch, moneyRace, swings };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tonight = api;
})(typeof window !== 'undefined' ? window : this);
