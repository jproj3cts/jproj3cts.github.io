#!/usr/bin/env node
// The accounts that may share guided labs by link, from your own computer: /ops/teachers.
//
//   export JEK_OPS_TOKEN=...            (the same value as the OPS_TOKEN secret)
//   node scripts/teachers.mjs list [--json]
//   node scripts/teachers.mjs add <email> [YYYY-MM-DD]     (they must have signed in to JEKray once; the day is the last one it holds)
//   node scripts/teachers.mjs remove <email>               (the labs they have shared go on opening)
//
// JEK_API overrides https://api.jeksys.net.

const API = process.env.JEK_API || 'https://api.jeksys.net', TOKEN = process.env.JEK_OPS_TOKEN;
const [cmd, email, last] = process.argv.slice(2).filter((x) => x !== '--json'), json = process.argv.includes('--json');
const day = (t) => (t ? new Date(t).toISOString().slice(0, 10) : 'no end');

async function api(body) {
  if (!TOKEN) throw new Error('Set JEK_OPS_TOKEN first (the value you gave `npx wrangler secret put OPS_TOKEN`).');
  const res = await fetch(API + '/ops/teachers', { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((out.error && out.error.message) || `HTTP ${res.status}`);
  return out;
}

try {
  if (cmd === 'list') {
    const { teachers } = await api();
    if (json) console.log(JSON.stringify(teachers, null, 2));
    else console.log(teachers.map((t) => `${t.name}, ${t.email}  until ${day(t.until)}  ${t.labs} labs, opened ${t.opens} times`).join('\n') || 'No teachers yet.');
  } else if (cmd === 'add' && email) {
    const until = last ? Date.parse(last + 'T23:59:59Z') : null;
    if (last && !Number.isFinite(until)) throw new Error('Write the day as YYYY-MM-DD.');
    const r = await api({ do: 'add', email, until });
    console.log(`${r.name} can share labs, until: ${day(until)}.`);
  } else if (cmd === 'remove' && email) { const r = await api({ do: 'remove', email }); console.log(`${r.name} can no longer share new labs.`); }
  else { console.error('list, add <email> [YYYY-MM-DD] or remove <email>. See the top of this file.'); process.exitCode = 1; }
} catch (err) { console.error(err.message); process.exitCode = 1; }
