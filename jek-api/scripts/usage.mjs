#!/usr/bin/env node
// How JEKray is used: the usage counts (src/usage.js), from your own computer.
//
//   export JEK_OPS_TOKEN=...            (the same value as the OPS_TOKEN secret)
//   node scripts/usage.mjs                          the last 30 days, in the terminal
//   node scripts/usage.mjs --days 90                any number of days up to 760
//   node scripts/usage.mjs --html report.html       the same as a page, with a chart of visits a day
//   node scripts/usage.mjs --json                   the counts as they come, and the sign-in prompts' table
//   scripts\usage-report.cmd                         on Windows: double-click, or a desktop shortcut to it, and the page opens
//
// Counts, not people: a visit is one opening of the app, so one person opening it
// on three days is three visits. JEK_API overrides https://api.jeksys.net.

import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const API = process.env.JEK_API || 'https://api.jeksys.net';
const TOKEN = process.env.JEK_OPS_TOKEN;

// what each event counts, and what its token is
export const LABELS = {
  open: ['Visits', 'how it began'], leave: ['Visits ended', 'time spent'], screen: ['Screens', 'size'], browser: ['Browsers', 'family'],
  part: ['Parts added', 'type'], example: ['Examples opened', 'example'], import: ['Files opened', 'kind'], export: ['Exports', 'format'], video: ['Videos and GIFs recorded', 'format.what-view'],
  save: ['Saves', 'where'], share: ['Shares', 'how'], view: ['View switched', 'view'], beam: ['Beam display', 'mode'],
  sweep: ['Sweeps played', ''], field: ['Diffracted field shown', 'where'], designer: ['Designers opened', 'designer'],
  optimise: ['Optimiser runs', 'designer'], analysis: ['Analyses viewed', 'analysis'], tolerance: ['Tolerance runs', 'designer'],
  report: ['Reports made', 'designer'], search: ['Parts searched', ''], tour: ['Tours started', 'tour'], help: ['Help opened', 'page'],
  news: ['What’s new opened', ''], signin: ['Sign-ins started', 'way'], subscribe: ['Subscribe opened', ''], quote: ['Quotes requested', 'from'],
  mod: ['Mods', 'action'], experimental: ['Experimental features', 'switched'], cloud: ['Cloud', 'action'],
  from: ['Where visits came from', 'post tag or site'], goal: ['What visits led to', 'source.step'],
  prompt: ['Sign-in prompts', 'where.answer'], remind: ['Links emailed from a phone', ''],
  visitor: ['People (browsers)', 'first visit of the day, week, month, or ever'],
  taster: ['A free account’s share links all in use', 'share.out (the card shown) or share.plans (went to the plans); older rows: a month’s free uses of JEKrayPro work'],
  funnel: ['People, step by step', 'source.step or dev-device.step'], cohort: ['First visits', 'source.week'],
  back: ['Back again', 'source.week.d1, d7 or d30'], exercise: ['Exercises', 'exercise.step (start, hint1, hint2, solve, next, share, optimise, leave), list.where'], load: ['Bench drawn', 'drawn or early (left before), and how long'],
};
// the events with tables of their own, left out of the list of every event
const OWN_TABLES = new Set(['visitor', 'funnel', 'cohort', 'back', 'load']);
// what a visit can lead to, in the order it usually goes (the app's goal() calls): the Instagram note shown and a
// bench opened from it, the first edit, the note on a bench worked on shown and a way in chosen from it, then the rest
export const STEPS = ['landing', 'landing-open', 'edit', 'ask', 'ask-yes', 'save', 'share', 'remind', 'signin', 'account', 'subscribe', 'pro'];
const TIERS = ['anon', 'free', 'pro'], TIER_NAMES = { anon: 'signed out', free: 'free', pro: 'JEKrayPro' };

async function get(days) {
  if (!TOKEN) throw new Error('Set JEK_OPS_TOKEN first (the value you gave `npx wrangler secret put OPS_TOKEN`).');
  const res = await fetch(`${API}/ops/usage?days=${Number(days) || 30}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const out = await res.json().catch(() => ({}));
  // the API answers 404 to a wrong token, as it does to anyone guessing at /ops
  if (res.status === 404) throw new Error(`${API} did not accept JEK_OPS_TOKEN: it is not the value of the OPS_TOKEN secret, or the API with usage counts is not deployed yet.`);
  if (!res.ok) throw new Error((out.error && out.error.message) || `HTTP ${res.status}`);
  return out;
}

// the report's figures: totals by event and tier, each event's tokens, visits a day
export function summarise(r) {
  const ev = {};
  for (const e of r.events) {
    const x = (ev[e.event] ||= { total: 0, tiers: {}, props: {} });
    x.total += e.n;
    x.tiers[e.tier] = (x.tiers[e.tier] || 0) + e.n;
    if (e.prop) x.props[e.prop] = (x.props[e.prop] || 0) + e.n;
  }
  const days = [];
  for (let t = Date.parse(r.from); t <= Date.parse(r.to); t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  const visits = Object.fromEntries(days.map((d) => [d, Object.fromEntries(TIERS.map((t) => [t, 0]))]));
  for (const d of r.daily) if (d.event === 'open' && visits[d.day]) visits[d.day][d.tier] += d.n;
  return { ev, days, visits };
}

/* Each app's share of what is counted: every app sends the same events, its own tokens told apart by a prefix
   (JEKion's 'ion-', JEKfilm's 'film-'; JEKsuite's visits open as 'space'); the rest is JEKray's. byApp gives, for
   each app, its visits (the 'open' tokens) and every other event's count. */
export const APPS = [['jekfilm', 'JEKfilm', (p) => /^film[-.]/.test(p)], ['jekion', 'JEKion', (p) => /^ion-/.test(p)], ['jeksuite', 'JEKsuite', (p) => p === 'space'], ['jekray', 'JEKray', () => true]];
export const appOfProp = (p) => APPS.find((a) => a[2](String(p || '')))[0];
export function byApp(r) {
  const out = Object.fromEntries(APPS.map(([k, name]) => [k, { name, visits: 0, events: {} }]));
  for (const e of r.events) {
    if (!e.prop) continue;
    const a = out[appOfProp(e.prop)];
    if (e.event === 'open') a.visits += e.n;
    else a.events[e.event] = (a.events[e.event] || 0) + e.n;
  }
  return APPS.map(([k]) => Object.assign({ app: k }, out[k])).filter((a) => a.visits || Object.keys(a.events).length);
}
/* People, not visits: the app counts a browser once on its first visit of a day, of an ISO week and of a month
   (and 'new' on its first visit ever), with no id. So a day's 'day' count is the people who came that day, a week's
   'week' counts those who came that week, a month's 'month' counts those who came that month; a week or month the
   report only partly covers is marked as part. */
export function isoWeek(day) {
  const t = new Date(day + 'T00:00:00Z'), dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0');
}
export function people(r) {
  const V = r.visitors || [], days = {}, fresh = {}, weeks = {}, months = {}, byTier = { anon: {}, free: {}, pro: {} }, freshAnon = {};
  let newcomers = 0;
  for (const x of V) {
    const tier = byTier[x.tier] ? x.tier : 'anon';           // an older API: no tier, taken as signed out
    if (x.prop === 'day') { days[x.day] = (days[x.day] || 0) + x.n; byTier[tier][x.day] = (byTier[tier][x.day] || 0) + x.n; }
    if (x.prop === 'new' && tier === 'anon') freshAnon[x.day] = (freshAnon[x.day] || 0) + x.n;
    if (x.prop === 'day') continue;
    else if (x.prop === 'week') weeks[isoWeek(x.day)] = (weeks[isoWeek(x.day)] || 0) + x.n;
    else if (x.prop === 'month') months[x.day.slice(0, 7)] = (months[x.day.slice(0, 7)] || 0) + x.n;
    else if (x.prop === 'new') { newcomers += x.n; fresh[x.day] = (fresh[x.day] || 0) + x.n; }
  }
  // whole periods only are whole counts: the first and last of the range may be cut
  const all = [];
  for (let t = Date.parse(r.from); t <= Date.parse(r.to); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
  const part = (key, of) => { const ds = all.filter((d) => of(d) === key); const want = of === isoWeek ? 7 : new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7), 0)).getUTCDate(); return ds.length < want; };
  const avg = (m) => (all.length ? Object.values(m).reduce((a, b) => a + b, 0) / all.length : 0);
  const perDay = avg(days);
  // a day's people in four: signed out, new to JEKray or back again; signed in, on the free plan or JEKrayPro
  const newOf = (d) => Math.min(freshAnon[d] || 0, byTier.anon[d] || 0);
  const kinds = { new: newOf, back: (d) => (byTier.anon[d] || 0) - newOf(d), free: (d) => byTier.free[d] || 0, pro: (d) => byTier.pro[d] || 0 };
  // in all: every browser seen since counting began (the API's sum of 'new' over all time; an older API: those new in this report)
  const total = typeof r.peopleEver === 'number' ? r.peopleEver : newcomers, ever = typeof r.peopleEver === 'number';
  return { days, fresh, perDay, newcomers, total, ever, kinds, freeDay: avg(byTier.free), proDay: avg(byTier.pro), any: V.length > 0,
    weeks: Object.entries(weeks).sort().map(([k, n]) => ({ k, n, part: part(k, isoWeek) })),
    months: Object.entries(months).sort().map(([k, n]) => ({ k, n, part: part(k, (d) => d.slice(0, 7)) })) };
}

// a row for each source: visits that came by its link (first), those back within 30 days, and each step
export function funnel(r) {
  const rows = {};
  const row = (src) => (rows[src] ||= { src, visits: 0, again: 0, steps: Object.fromEntries(STEPS.map((k) => [k, 0])) });
  for (const e of r.events) {
    if (e.event === 'from' && e.prop) { const again = e.prop.endsWith('.again'); const x = row(again ? e.prop.slice(0, -6) : e.prop); x[again ? 'again' : 'visits'] += e.n; }
    if (e.event === 'goal' && e.prop) { const i = e.prop.lastIndexOf('.'), x = row(e.prop.slice(0, i)), k = e.prop.slice(i + 1); if (k in x.steps) x.steps[k] += e.n; }
  }
  return Object.values(rows).sort((a, b) => (a.src === 'none') - (b.src === 'none') || b.visits + b.again - a.visits - a.again);
}

/* People step by step (the app's funnel(): each step once for a browser and a source, and once for its kind of device):
   left before the bench was drawn, saw it, changed it, solved its challenge, signed in, made an account, took
   JEKrayPro. Arrived is early + land; each later step is also given as a share of those who arrived. */
export const FUNNEL = ['early', 'land', 'change', 'solve', 'signin', 'account', 'pro'];
export const FUNNEL_NAMES = { early: 'left early', land: 'saw the bench', change: 'changed it', solve: 'solved it', signin: 'signed in', account: 'made an account', pro: 'JEKrayPro' };
export function peopleFunnel(r) {
  const src = {}, dev = {};
  for (const e of r.events) {
    if (e.event !== 'funnel' || !e.prop) continue;
    const i = e.prop.lastIndexOf('.'), key = e.prop.slice(0, i), step = e.prop.slice(i + 1);
    if (!FUNNEL.includes(step) || !key) continue;
    const isDev = key.startsWith('dev-'), T = isDev ? dev : src, k = isDev ? key.slice(4) : key;
    const x = (T[k] ||= { key: k, steps: Object.fromEntries(FUNNEL.map((q) => [q, 0])) });
    x.steps[step] += e.n;
  }
  const done = (T) => Object.values(T).map((x) => Object.assign(x, { arrived: x.steps.early + x.steps.land })).sort((a, b) => b.arrived - a.arrived || (a.key < b.key ? -1 : 1));
  return { sources: done(src), devices: done(dev) };
}
/* Coming back: a browser's first visit counted by its source and ISO week ('cohort'), and again if it came back within
   1, 7 and 30 days of it ('back' ….d1, .d7, .d30). A window not yet over for the whole week is marked open (its count can
   still grow). today: the report's last day. */
export function weekStart(w) {
  const m = /^(\d{4})-w(\d{2})$/i.exec(w || '');
  if (!m) return null;
  const jan4 = new Date(Date.UTC(+m[1], 0, 4)), dow = jan4.getUTCDay() || 7;
  return new Date(jan4.getTime() + ((+m[2] - 1) * 7 - (dow - 1)) * 864e5);
}
export function cohorts(r) {
  const rows = {}, today = Date.parse(r.to + 'T23:59:59Z');
  const row = (src, week) => (rows[src + '|' + week] ||= { src, week: week.toUpperCase(), n: 0, d1: 0, d7: 0, d30: 0, open: {} });
  for (const e of r.events) {
    if ((e.event !== 'cohort' && e.event !== 'back') || !e.prop) continue;
    const parts = e.prop.split('.');
    if (e.event === 'cohort' && parts.length === 2) row(parts[0], parts[1]).n += e.n;
    if (e.event === 'back' && parts.length === 3 && ['d1', 'd7', 'd30'].includes(parts[2])) row(parts[0], parts[1])[parts[2]] += e.n;
  }
  for (const x of Object.values(rows)) {
    const t0 = weekStart(x.week);
    for (const [k, d] of [['d1', 1], ['d7', 7], ['d30', 30]]) x.open[k] = !t0 || t0.getTime() + (7 + d) * 864e5 > today;
  }
  return Object.values(rows).sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : b.n - a.n));
}
/* how long the bench took to draw, and the visits that ended before it was ('load' drawn.<band>, early.<band>) */
export const LOAD_BANDS = ['under-1s', '1-3s', '3-6s', '6-10s', '10-20s', 'over-20s'];
export function loading(r) {
  const drawn = Object.fromEntries(LOAD_BANDS.map((b) => [b, 0])), early = Object.fromEntries(LOAD_BANDS.map((b) => [b, 0]));
  for (const e of r.events) {
    if (e.event !== 'load' || !e.prop) continue;
    const [k, band] = e.prop.split('.');
    if (band in drawn) (k === 'early' ? early : k === 'drawn' ? drawn : {})[band] += e.n;
  }
  const nd = Object.values(drawn).reduce((a, b) => a + b, 0), ne = Object.values(early).reduce((a, b) => a + b, 0);
  return { drawn, early, nDrawn: nd, nEarly: ne, any: nd + ne > 0 };
}

// the sign-in prompts (the app's track('prompt', '<where>.<answer>')): a row for each, with how often it was shown,
// each answer, the sign-in clicks among them (a way in chosen: Google, Microsoft or email) and those as a share of shown
export const WAYS_IN = ['google', 'microsoft', 'email'];
export const PROMPT_NAMES = { cloud: 'The cloud, signed out', share: 'Share, signed out', save: 'After a file save', return: 'Restored on a later visit', shared: 'A shared bench, Save a copy', tour: 'The tour\u2019s end', menu: 'Account menu, signed out', export: 'An export, signed out', work: 'A bench worked on, signed out', landing: 'From Instagram note, signed out', welcome: 'First-visit welcome note', pro: 'A JEKrayPro feature, signed out', acct: 'An account feature (My benches), signed out', exp: 'Experimental features, signed out', exercise: 'An exercise solved, signed out', getpro: 'Get Pro in the bar' };
export function prompts(r) {
  const rows = {};
  for (const e of r.events) {
    if (e.event !== 'prompt' || !e.prop) continue;
    const i = e.prop.indexOf('.');
    if (i < 1) continue;
    const where = e.prop.slice(0, i), answer = e.prop.slice(i + 1) || '?';
    const x = (rows[where] ||= { where, shown: 0, signins: 0, answers: {} });
    if (answer === 'shown') x.shown += e.n;
    else { x.answers[answer] = (x.answers[answer] || 0) + e.n; if (WAYS_IN.includes(answer)) x.signins += e.n; }
  }
  const order = Object.keys(PROMPT_NAMES);
  return Object.values(rows).map((x) => Object.assign(x, { rate: x.shown ? x.signins / x.shown : null }))
    .sort((a, b) => ((order.indexOf(a.where) + 1 || 99) - (order.indexOf(b.where) + 1 || 99)) || b.shown - a.shown);
}
// the answers as columns: the ways in first, then the rest by how often they came
export function promptAnswers(rows) {
  const n = {};
  for (const x of rows) for (const [k, v] of Object.entries(x.answers)) n[k] = (n[k] || 0) + v;
  return [...WAYS_IN, ...Object.keys(n).filter((k) => !WAYS_IN.includes(k)).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1))];
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-');
const top = (props, n = 8) => Object.entries(props).sort((a, b) => b[1] - a[1]).slice(0, n);

export function text(r) {
  const { ev, days, visits } = summarise(r);
  const v = ev.open || { total: 0, tiers: {} };
  console.log(`JEKray usage, ${r.from} to ${r.to} (${r.days} ${r.days === 1 ? "day" : "days"})\n`);
  console.log(`Visits  ${v.total}   ${TIERS.map((t) => `${TIER_NAMES[t]} ${v.tiers[t] || 0} (${pct(v.tiers[t] || 0, v.total)})`).join(', ')}`);
  const max = Math.max(1, ...days.map((d) => TIERS.reduce((a, t) => a + visits[d][t], 0)));
  for (const d of days.slice(-14)) {
    const n = TIERS.reduce((a, t) => a + visits[d][t], 0);
    console.log(`  ${d}  ${String(n).padStart(6)}  ${'#'.repeat(Math.round((40 * n) / max))}`);
  }
  const pp = people(r);
  if (pp.any) {
    console.log(`\nPeople (browsers, counted without an id)  ${pp.total} in all${pp.ever ? ' since counting began' : ' (new in this report)'}, ${pp.perDay.toFixed(1)} a day on average (free ${pp.freeDay.toFixed(1)}, JEKrayPro ${pp.proDay.toFixed(1)}), ${pp.newcomers} new in this report`);
    for (const x of pp.weeks) console.log(`  week  ${x.k}${x.part ? ' (part)' : ''}  ${String(x.n).padStart(6)}`);
    for (const x of pp.months) console.log(`  month ${x.k}${x.part ? ' (part)' : ''}    ${String(x.n).padStart(6)}`);
  }
  console.log('');
  for (const [k, [label, what]] of Object.entries(LABELS)) {
    if (k === 'open' || OWN_TABLES.has(k) || !ev[k]) continue;
    const x = ev[k];
    console.log(`${label.padEnd(26)} ${String(x.total).padStart(7)}${v.total ? `   ${(x.total / v.total).toFixed(2)} a visit` : ''}`);
    if (what) for (const [p, n] of top(x.props)) console.log(`    ${p.padEnd(30)} ${String(n).padStart(7)}  ${pct(n, x.total)}`);
  }
  const apps = byApp(r);
  if (apps.length) {
    console.log('\nVisits by app (and what was counted in each, its tokens told apart by their prefix)');
    for (const a of apps) console.log(`    ${a.name.padEnd(12)} ${String(a.visits).padStart(7)}  ${Object.entries(a.events).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, n]) => k + ' ' + n).join(', ')}`);
  }
  if (ev.open && Object.keys(ev.open.props).length) {
    console.log('\nHow visits began');
    for (const [p, n] of top(ev.open.props)) console.log(`    ${p.padEnd(30)} ${String(n).padStart(7)}  ${pct(n, v.total)}`);
  }
  const f = funnel(r);
  if (f.length) {
    console.log('\nBy source (none: no tag and no social site)');
    console.log(`    ${'source'.padEnd(24)} ${'visits'.padStart(7)} ${'back'.padStart(6)} ${STEPS.map((k) => k.padStart(12)).join(' ')}`);
    for (const x of f) console.log(`    ${x.src.padEnd(24)} ${String(x.visits).padStart(7)} ${String(x.again).padStart(6)} ${STEPS.map((k) => String(x.steps[k]).padStart(12)).join(' ')}`);
  }
  const pf = peopleFunnel(r);
  for (const [title, rows] of [['People step by step, by source (each counted once)', pf.sources], ['People step by step, by device', pf.devices]]) {
    if (!rows.length) continue;
    console.log(`\n${title}`);
    console.log(`    ${''.padEnd(24)} ${'arrived'.padStart(8)} ${FUNNEL.map((k) => FUNNEL_NAMES[k].padStart(16)).join(' ')}`);
    for (const x of rows) console.log(`    ${x.key.padEnd(24)} ${String(x.arrived).padStart(8)} ${FUNNEL.map((k) => `${x.steps[k]} ${pct(x.steps[k], x.arrived)}`.padStart(16)).join(' ')}`);
  }
  const co = cohorts(r);
  if (co.length) {
    console.log('\nBack again (first visits by week and source; * still counting)');
    console.log(`    ${'week'.padEnd(9)} ${'source'.padEnd(24)} ${'first'.padStart(6)} ${'1 day'.padStart(10)} ${'7 days'.padStart(10)} ${'30 days'.padStart(10)}`);
    for (const x of co) console.log(`    ${x.week.padEnd(9)} ${x.src.padEnd(24)} ${String(x.n).padStart(6)} ${['d1', 'd7', 'd30'].map((k) => `${pct(x[k], x.n)}${x.open[k] ? '*' : ' '}`.padStart(10)).join(' ')}`);
  }
  const ld = loading(r);
  if (ld.any) {
    console.log(`\nBench drawn  ${ld.nDrawn}; left before it was drawn ${ld.nEarly} (${pct(ld.nEarly, ld.nDrawn + ld.nEarly)})`);
    for (const b of LOAD_BANDS) console.log(`    ${b.padEnd(10)} drawn ${String(ld.drawn[b]).padStart(6)}   left ${String(ld.early[b]).padStart(6)}`);
  }
  const p = prompts(r);
  if (p.length) {
    const cols = promptAnswers(p);
    console.log('\nSign-in prompts (shown, each answer, sign-in clicks and their share of shown)');
    console.log(`    ${'where'.padEnd(10)} ${'shown'.padStart(7)} ${cols.map((k) => k.padStart(9)).join(' ')} ${'sign-ins'.padStart(9)} ${'click-thru'.padStart(10)}`);
    for (const x of p) console.log(`    ${x.where.padEnd(10)} ${String(x.shown).padStart(7)} ${cols.map((k) => String(x.answers[k] || 0).padStart(9)).join(' ')} ${String(x.signins).padStart(9)} ${pct(x.signins, x.shown).padStart(10)}`);
  }
  console.log(`\nErrors (${r.errors.length} ${r.errors.length === 1 ? 'kind' : 'kinds'})`);
  for (const e of r.errors.slice(0, 20)) console.log(`  ${String(e.n).padStart(6)}  ${e.msg}\n          ${e.src}, ${e.first} to ${e.last}`);
}

function funnelTable(r) {
  const f = funnel(r);
  if (!f.length) return '';
  const cell = (n, of) => `<td>${n}${of && n ? ` <small>${pct(n, of)}</small>` : ''}</td>`;
  return `<h3 style="margin-top:24px">By source <span>a post's tag (?src=) or the site a visit came through; none: neither</span></h3><div style="overflow-x:auto"><table><tr><th>source</th><th>visits</th><th>back</th>${STEPS.map((k) => `<th>${k}</th>`).join('')}</tr>${f.map((x) => `<tr><td>${esc(x.src)}</td><td>${x.visits}</td><td>${x.again}</td>${STEPS.map((k) => cell(x.steps[k], x.visits + x.again)).join('')}</tr>`).join('')}</table></div>`;
}
function peopleFunnelTables(r) {
  const pf = peopleFunnel(r);
  const one = (title, note, rows) => (rows.length ? `<h3 style="margin-top:24px">${title} <span>${note}</span></h3><div style="overflow-x:auto"><table><tr><th></th><th>arrived</th>${FUNNEL.map((k) => `<th>${esc(FUNNEL_NAMES[k])}</th>`).join('')}</tr>${rows.map((x) => `<tr><td>${esc(x.key)}</td><td>${x.arrived}</td>${FUNNEL.map((k) => `<td>${x.steps[k]}${x.steps[k] ? ` <small>${pct(x.steps[k], x.arrived)}</small>` : ''}</td>`).join('')}</tr>`).join('')}</table></div>` : '');
  return one('People step by step, by source', 'each browser counted once a step; arrived: left early + saw the bench; shares of arrived', pf.sources)
    + one('People step by step, by device', 'an app’s own browser (instagram, facebook, tiktok, linkedin), else the screen’s size', pf.devices);
}
function backTable(r) {
  const co = cohorts(r);
  if (!co.length) return '';
  const cell = (x, k) => `<td>${x[k]} <small>${pct(x[k], x.n)}</small>${x.open[k] ? ' <small title="not over yet for the whole week">*</small>' : ''}</td>`;
  return `<h3 style="margin-top:24px">Back again <span>browsers new that week, by source, and the share back within 1, 7 and 30 days of their first visit; * still counting</span></h3><div style="overflow-x:auto"><table><tr><th>week</th><th>source</th><th>first visits</th><th>within 1 day</th><th>within 7 days</th><th>within 30 days</th></tr>${co.map((x) => `<tr><td>${esc(x.week)}</td><td>${esc(x.src)}</td><td>${x.n}</td>${cell(x, 'd1')}${cell(x, 'd7')}${cell(x, 'd30')}</tr>`).join('')}</table></div>`;
}
function loadTable(r) {
  const ld = loading(r);
  if (!ld.any) return '';
  return `<h3 style="margin-top:24px">Bench drawn <span>${ld.nDrawn} drawn; ${ld.nEarly} visits (${pct(ld.nEarly, ld.nDrawn + ld.nEarly)}) ended before it was</span></h3><table><tr><th>time from opening</th><th>drawn by then</th><th>left by then, not drawn</th></tr>${LOAD_BANDS.map((b) => `<tr><td>${b}</td><td>${ld.drawn[b]}</td><td>${ld.early[b]}</td></tr>`).join('')}</table>`;
}
function promptTable(r) {
  const p = prompts(r);
  if (!p.length) return '';
  const cols = promptAnswers(p);
  return `<h3 style="margin-top:24px">Sign-in prompts <span>where an account is offered: shown, each answer, and the sign-in clicks (${WAYS_IN.join(', ')}) as a share of shown</span></h3><div style="overflow-x:auto"><table><tr><th>where</th><th>shown</th>${cols.map((k) => `<th>${esc(k)}</th>`).join('')}<th>sign-ins</th><th>click-through</th></tr>${p.map((x) => `<tr><td title="${esc(PROMPT_NAMES[x.where] || '')}">${esc(x.where)}</td><td>${x.shown}</td>${cols.map((k) => `<td>${x.answers[k] || 0}</td>`).join('')}<td>${x.signins}</td><td>${pct(x.signins, x.shown)}</td></tr>`).join('')}</table></div>`;
}
function peopleHero(r) {
  const pp = people(r);
  return pp.any ? `<div><b>${pp.total}</b>people in all${pp.ever ? '' : ' (new here)'}</div><div><b>${pp.perDay.toFixed(1)}</b>people a day</div><div><b>${pp.newcomers}</b>new people</div><div><b>${pp.freeDay.toFixed(1)}</b>free accounts a day</div><div><b>${pp.proDay.toFixed(1)}</b>JEKrayPro a day</div>` : '';
}
// people a day, stacked: signed out and new to JEKray, signed out and back again, signed in on the free plan, JEKrayPro
function peopleBars(r, days) {
  const pp = people(r);
  if (!pp.any) return '';
  const K = pp.kinds;
  return `<div class="hero" style="margin-top:28px">${peopleHero(r)}</div><h3>People a day <span>browsers, each counted once a day with no id; signed in, by plan</span></h3>${dayBars(days, [
    { key: 'new', name: 'new', of: K.new }, { key: 'back', name: 'returning', of: K.back }, { key: 'free', name: 'free', of: K.free }, { key: 'pro', name: 'JEKrayPro', of: K.pro }], 'People a day')}`;
}
function peopleTable(r) {
  const pp = people(r);
  if (!pp.any) return '';
  const rows = [...pp.weeks.map((x) => ['week', x]), ...pp.months.map((x) => ['month', x])];
  if (!rows.length) return '';
  return `<h3 style="margin-top:24px">People <span>browsers, each counted once a week or a month with no id; a period the report only partly covers is marked part</span></h3><table><tr><th>period</th><th></th><th>people</th></tr>${rows.map(([w, x]) => `<tr><td>${w}</td><td>${esc(x.k)}${x.part ? ' <small>part</small>' : ''}</td><td>${x.n}</td></tr>`).join('')}</table>`;
}
/* a bar a day, stacked by series ({ key, name, of(day) }), each series filled by its CSS class t-<key>; a tip on each */
function dayBars(days, series, label) {
  const W = 900, H = 220, P = 36, bw = (W - P - 8) / days.length, total = (d) => series.reduce((a, q) => a + q.of(d), 0);
  const max = Math.max(1, ...days.map(total));
  const nice = Math.pow(10, Math.floor(Math.log10(max))), step = Math.max(1, max / nice > 5 ? nice * 2 : max / nice > 2 ? nice : nice / 2);
  const topY = Math.ceil(max / step) * step, ticks = [];
  for (let y = 0; y <= topY; y += step) ticks.push(y);
  const yOf = (n) => H - 24 - ((H - 40) * n) / topY;
  let bars = '';
  days.forEach((d, i) => {
    let y0 = H - 24, sum = 0;
    const tip = `${d}: ${series.map((q) => `${q.name} ${q.of(d)}`).join(', ')}`;
    for (const q of series) {
      const n = q.of(d);
      if (!n) continue;
      sum += n;
      const y1 = yOf(sum);
      bars += `<rect class="t-${q.key}" x="${(P + i * bw + 1).toFixed(1)}" y="${y1.toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(0, y0 - y1 - 2).toFixed(1)}" rx="2"><title>${esc(tip)}</title></rect>`;
      y0 = y1;
    }
  });
  const grid = ticks.map((t) => `<line x1="${P}" x2="${W - 8}" y1="${yOf(t)}" y2="${yOf(t)}" class="grid"/><text x="${P - 6}" y="${yOf(t) + 4}" text-anchor="end">${t}</text>`).join('');
  const labels = days.map((d, i) => (i % Math.ceil(days.length / 8) === 0 ? `<text x="${P + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${d.slice(5)}</text>` : '')).join('');
  return `<div class="key">${series.map((q) => `<span><i class="t-${q.key}" style="background:var(--${q.key})"></i>${esc(q.name)}</span>`).join('')}</div>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${bars}${labels}</svg>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function appsTable(r) {
  const apps = byApp(r);
  if (!apps.length) return '';
  return `<h3 style="margin-top:20px">Visits by app</h3><table><tr><th>app</th><th>visits</th><th>what was counted in it</th></tr>${apps.map((a) => `<tr><td>${esc(a.name)}</td><td>${a.visits}</td><td>${esc(Object.entries(a.events).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, n]) => k + ' ' + n).join(', '))}</td></tr>`).join('')}</table>`;
}
export function html(r) {
  const { ev, days, visits } = summarise(r);
  const v = ev.open || { total: 0, tiers: {} };
  // visits a day, stacked by tier: one bar a day, a gap of 2 px between bars and between segments
  const section = (k) => {
    const x = ev[k], [label, what] = LABELS[k];
    const rows = what ? top(x.props, 12).map(([p, n]) => `<tr><td>${esc(p)}</td><td>${n}</td><td><span class="bar" style="width:${Math.max(2, Math.round((60 * n) / x.total))}px"></span> ${pct(n, x.total)}</td></tr>`).join('') : '';
    return `<section><h3>${esc(label)} <span>${x.total}${v.total && k !== 'open' ? ` · ${(x.total / v.total).toFixed(2)} a visit` : ''}</span></h3><p class="tiers">${TIERS.map((t) => `${TIER_NAMES[t]} ${x.tiers[t] || 0}`).join(' · ')}</p>${rows ? `<table><tr><th>${esc(what)}</th><th>count</th><th>share</th></tr>${rows}</table>` : ''}</section>`;
  };
  const errs = r.errors.map((e) => `<tr><td>${e.n}</td><td><code>${esc(e.msg)}</code><br><small>${esc(e.src)} · ${e.first} to ${e.last}</small></td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JEKray usage</title><style>
:root{--bg:#fff;--fg:#1d1d1f;--muted:#6b6b70;--line:#e4e4e8;--anon:#9aa7b8;--free:#2f7fd1;--pro:#e07b1a;--back:#2f9e8f;--new:#8a5cc7}
@media (prefers-color-scheme:dark){:root{--bg:#141416;--fg:#ececf0;--muted:#9a9aa2;--line:#2c2c31;--anon:#5d6878;--free:#4d9be6;--pro:#f0913a;--back:#3bb3a2;--new:#a07ce0}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.45 system-ui,sans-serif}main{max-width:960px;margin:0 auto;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}h3{font-size:15px;margin:0 0 2px}h3 span{color:var(--muted);font-weight:400}.sub,.tiers,small{color:var(--muted)}
.hero{display:flex;gap:32px;flex-wrap:wrap;margin:20px 0}.hero b{display:block;font-size:30px}svg{width:100%;height:auto}svg text{fill:var(--muted);font-size:11px}
.grid{stroke:var(--line)}.t-anon{fill:var(--anon)}.t-free{fill:var(--free)}.t-pro{fill:var(--pro)}.t-back{fill:var(--back)}.t-new{fill:var(--new)}.key{display:flex;gap:16px;color:var(--muted);font-size:13px}
.key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}.cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:24px;margin-top:24px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{white-space:nowrap;text-align:left;padding:3px 6px 3px 0;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:500}
.bar{display:inline-block;height:8px;background:var(--free);border-radius:2px;vertical-align:middle}code{font-size:12px;word-break:break-word;white-space:normal}td:last-child{white-space:normal}td:nth-child(3){white-space:nowrap}</style></head><body><main>
<h1>JEKray usage</h1><p class="sub">${r.from} to ${r.to}, ${r.days} ${r.days === 1 ? "day" : "days"}. A visit is one opening of the app; people are browsers, each counted once a day, week or month with no id.</p>
<div class="hero"><div><b>${v.total}</b>visits</div>${TIERS.map((t) => `<div><b>${v.tiers[t] || 0}</b>${TIER_NAMES[t]} (${pct(v.tiers[t] || 0, v.total)})</div>`).join('')}</div>
<h3>Visits a day</h3>${dayBars(days, TIERS.map((t) => ({ key: t, name: TIER_NAMES[t], of: (d) => visits[d][t] })), 'Visits a day')}
${appsTable(r)}
${peopleBars(r, days)}
${peopleTable(r)}
${funnelTable(r)}
${peopleFunnelTables(r)}
${backTable(r)}
${loadTable(r)}
${promptTable(r)}
<div class="cols">${Object.keys(LABELS).filter((k) => ev[k] && !OWN_TABLES.has(k)).map(section).join('')}</div>
<h3 style="margin-top:28px">Errors <span>${r.errors.length} ${r.errors.length === 1 ? 'kind' : 'kinds'}</span></h3>${errs ? `<table><tr><th>count</th><th>message</th></tr>${errs}</table>` : '<p class="sub">None.</p>'}
</main></body></html>`;
}

// run, not imported (as a URL, so Windows paths compare too)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: o } = parseArgs({ strict: false, options: { days: { type: 'string' }, html: { type: 'string' }, json: { type: 'boolean' } } });
  try {
    const r = await get(o.days);
    if (o.json) console.log(JSON.stringify(Object.assign({}, r, { prompts: prompts(r), apps: byApp(r) }), null, 2));
    else text(r);
    if (o.html) { writeFileSync(o.html, html(r)); console.log(`\nWrote ${o.html}: open it in your browser.`); }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
