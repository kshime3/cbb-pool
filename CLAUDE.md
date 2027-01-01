# CBB Pool dashboard

College basketball salary-cap pool (2026-27, 18 entries × $25). The owner is not very technical; same working style as their Sleeper dashboard and Chained Dice projects: plain HTML/CSS/JS, no build tools, Node 20 scripts with no installs, plain-language explanations, ask before big decisions.

## Facts
- Data: ESPN unofficial API `site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/teams/<id>/schedule?season=<YYYY>&seasontype=2|3`. Season 2027 = 2026-27. Conference tournaments are seasontype 2; the NCAA Tournament, NIT and Crown are seasontype 3. NCAA games have headline "NCAA Men's Basketball Championship - ..." (scoreboard also has tournamentId 22). Seed = `curatedRank.current` on NCAA games. Scoreboard date ranges return 400; single dates work.
- Rounds are worked out from the bracket (first game vs seed summing to 17 = R64; before = play-ins), not from ESPN round names, because the field grows to 76 teams.
- Verified against 2025-26: tournament win points match last year's spreadsheet for every team (the sheet had Miami (FL) at 0 by mistake; ESPN shows its R64 win over Missouri).
- Names on the public page are first name + last initial (owner's choice). Never commit full names.
- Payouts: top 2 per pot. Regular $200/$100, tournament $100/$50; ties split.
- Running locally here needs `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.
- Cache-busting: bump `?v=` in index.html when css/js change.
- Hosted at kshime3.github.io/cbb-pool (Pages source = GitHub Actions). The workflow commits `data/standings.json` daily (this also keeps the scheduled run from being auto-disabled after 60 quiet days).
- Page layout: bottom tab bar (Standings, Tonight, Roster, Teams, Tourney, Rules), one panel shown at a time, tab kept in the URL hash (#roster). Tourney data lives only on the Tourney tab (shows a "starts in March" card until seeds exist). Tonight tab: each phone reads ESPN's scoreboard directly (CORS open) via `js/tonight.js` (logic, tested in tools/test.js); refreshes every 60 s only while a game is live and the tab is visible; falls back to `next` games from standings.json. Style: "Bracket night" (Illini Grades family: hardwood, arena header, LED scoreboard; midnight + gold).
- **The page is shared with the whole pool (owner's standing rule).** Keep it neutral: no highlighting or defaulting to the owner's entry (the owner is just another entry), no owner-only wording, nothing private on the page. Roster/Bracket open on the viewer's last pick (saved on their own phone), else the regular-season leader. Before any change, check it reads right for every friend in the pool.
- Projections: ESPN Matchup Predictor (BPI) from `site.api.espn.com/.../summary?event=<id>` → `predictor.homeTeam/awayTeam.gameProjection` (percent). Saved in `data/odds.json`; games within 14 days re-checked twice a day max, others weekly. Non-D1 opponents (not in ESPN's D-I team list) count at 95%; other missing odds 50/50; >25% missing hides projections. Projected pts = current + Σ(3p−1); entry = best 5 projected. Conference tourneys excluded until scheduled. Barttorvik was tried first (owner's choice) but its CloudFront blocks GitHub's servers (HTTP 403), so the owner chose ESPN instead.

- Movement: `S.buildHistory` rebuilds each entry's points/rank after every game day (Eastern dates) from ESPN results on every run (no saved snapshots); `history` lives in standings.json; movement = last game day vs the one before. Hand overrides in overrides.json don't affect history.

- Weekly badges: `S.weeklyBadges` over the last 7 days of history (👑 leader = current 1st, 🔥 hot = most points gained, 📈 mover = most places climbed; ties share; hot/mover need > 0). Shown as gold LED chips + "This week" board.
- Link preview: `tools/preview.js` draws `img/preview.png` (1200×630, top 3) each morning in the workflow using GitHub's preinstalled Chrome via playwright-core installed to $RUNNER_TEMP (not into the site). If it fails, the committed preview.png stays. og: tags in index.html.

- Workflow reliability (Nov 25): GitHub's deploy-pages sometimes can't find the just-uploaded artifact ("No artifacts named github-pages", seen Nov 22 and 25), so the deploy is tried twice with a 30 s wait. GitHub also delays scheduled runs (Nov 24/25 ran ~9 h late), so there is a backup run at 14:47 UTC. "Save the new numbers" pulls with rebase before pushing. A re-run of an old run can't push (it starts from an old commit): use Run workflow instead.

- Motion (owner's picks Nov 29): `js/motion.js` + "Motion" section of style.css. Cascade cards (0.7 s, 90 ms stagger), gold pill glides under the selected tab (small settle only: a big overshoot once landed on the wrong tab), gold split-flap text on #t-reg/#t-tour/#t-entries/#t-pot, .wb-who/.wb-val, .g-score (on change); the points chart stays plain (owner, Nov 30) and shows "pts · N gm left" ("games left" does not fit on phones; hidden under 340px wide). Flip text shrinks to fit its box (`data-fit`). Nothing moves sideways (sideways motion made phone browsers shift the fixed tab bar). Reduced-motion phones get none of it. Flipped elements keep their text in `data-sf-text` + a screen-reader span.

- 6 am wake-up call (Dec 23): GitHub's free schedules ran 5-17 h late from Nov 24 on, so a Cloudflare Worker `cbb-pool-wakeup` (owner's Cloudflare account, crons `0 11 * * *` + `0 12 * * *`, acts only when it is 6 am in America/Chicago, so DST is handled) POSTs GitHub's workflow_dispatch for update.yml. Secret `GH_TOKEN` = owner's fine-grained GitHub key (cbb-pool only, Actions read+write), **expires May 1, 2027**; the owner made it and saved it in Cloudflare (never in chat or the repo). Retries 3x, 60 s apart. Tested Dec 23 (two runs, both published). Cloudflare cron changes take up to ~15 min to start firing. The GitHub crons stay as backup.

- Games to watch (Jan 1): `Tonight.gamesToWatch` in js/tonight.js (tested), drawn by `drawWatch` in app.js above the Tonight filter. Uses the whole scoreboard (`parseGames(..., {all:true})`) + standings. Weights: money 50, upset 40, top-10 30, ranked 20, swing 10, pool-vs-pool 10, owners 2/entry (5+ owners). Max 5, up to 2 reserved for non-pool games (ranked vs ranked or a ranked upset). Section ignores the entry filter.

## Working rules (owner's standing rules)
- **Before building anything, give the owner the plan and wait for a go-ahead.**
- **Whenever images or styles are added or changed, offer three different options to choose from** (with a quick preview/description of each) before building.
- Ideas and the build order live in `docs/IDEAS.md`; keep it current.
