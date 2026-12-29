#!/usr/bin/env node
// The partner programme, from your own computer: JEK Systems' side of /ops/partners.
// The same, with buttons, on the site: https://jeksys.net/jek/partner-dashboard.html (paste the same token).
//
//   export JEK_OPS_TOKEN=...            (the same value as the OPS_TOKEN secret)
//   node scripts/partners.mjs list [--json]                     (applications, partners, payouts, and payments not worked out yet)
//   node scripts/partners.mjs approve <instagram name or id>    (or use the button in the email)
//   node scripts/partners.mjs decline <name or id>
//   node scripts/partners.mjs end <name>                        (an ordinary ending: they are emailed 30 days' notice, stay a partner till
//                                                                then, and are closed on the day; what they earned is still paid)
//   node scripts/partners.mjs keep <name>                       (takes the notice back before the day)
//   node scripts/partners.mjs remove <name>                     (for breaking the terms: the link stops, and nothing more is paid)
//   node scripts/partners.mjs restore <name>
//   node scripts/partners.mjs rate <name> <per cent> [months]   (for subscriptions from now on; months 0: no end)
//   node scripts/partners.mjs release <payout id>               (one over PARTNER_MAX_PAYOUT: sent on the next daily run)
//   node scripts/partners.mjs by-hand <payout id>               (you have paid it yourself, by bank transfer)
//   node scripts/partners.mjs returned <payout id>              (the money came back: owed to them again)
//
// JEK_API overrides https://api.jeksys.net.

const API = process.env.JEK_API || 'https://api.jeksys.net', TOKEN = process.env.JEK_OPS_TOKEN;
const [cmd, a, b, c] = process.argv.slice(2).filter((x) => x !== '--json'), json = process.argv.includes('--json');
const pounds = (p) => `£${(p / 100).toFixed(2)}`, day = (t) => (t ? new Date(t).toISOString().slice(0, 10) : '-');

async function api(method = 'GET', body) {
  if (!TOKEN) throw new Error('Set JEK_OPS_TOKEN first (the value you gave `npx wrangler secret put OPS_TOKEN`).');
  const res = await fetch(API + '/ops/partners', { method, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((out.error && out.error.message) || `HTTP ${res.status}`);
  return out;
}

try {
  if (cmd === 'list') {
    const r = await api();
    if (json) console.log(JSON.stringify(r, null, 2));
    else {
      const P = r.programme;
      console.log(`The programme is ${r.on ? 'open' : 'closed'}: ${P.rate}%${P.months ? ` for ${P.months} months` : ' for as long as they pay'}, paid from ${pounds(P.min_payout)}, after ${P.hold_days} days.\n`);
      for (const p of r.partners) {
        console.log(`@${p.handle}  ${p.status}${p.ends_at ? ` (ends ${day(p.ends_at)})` : ''}  ${p.name}, ${p.email || 'no email'}  [${p.id}]`);
        if (p.status === 'applied') console.log(`  applied ${day(p.created_at)}; should have sent @jeksystems ${p.check_code}; posts about: ${p.audience || 'not said'}`);
        else console.log(`  ${p.rate}%${p.months ? ` for ${p.months} months` : ''}; ${p.clicks} clicks, ${p.signups} sign-ups, ${p.subscribers} subscribers; earned ${pounds(p.earned)}, paid ${pounds(p.paid)}, ready ${pounds(p.ready)}; bank ${p.stripe_ready ? 'ready' : p.stripe_account ? 'unfinished' : 'not added'}`);
      }
      if (!r.partners.length) console.log('No partners yet.');
      if (r.payouts.length) console.log('\nPayouts:\n' + r.payouts.map((o) => `  ${o.period}  @${o.handle}  ${pounds(o.amount)}  ${o.status}${o.transfer ? ' ' + o.transfer : ''}${o.error ? ` (${o.error})` : ''}  [${o.id}]`).join('\n'));
      if (r.todo.length) console.log('\nNot worked out yet:\n' + r.todo.map((t) => `  ${t.kind} ${t.ref}: ${t.error}`).join('\n'));
    }
  } else if (['approve', 'decline', 'end', 'keep', 'remove', 'restore'].includes(cmd) && a) { await api('POST', { do: cmd, handle: a }); console.log('Done.'); }
  else if (cmd === 'rate' && a && b) { await api('POST', { do: 'rate', handle: a, rate: Number(b), ...(c === undefined ? {} : { months: Number(c) }) }); console.log('Done.'); }
  else if (['release', 'by-hand', 'returned'].includes(cmd) && a) { await api('POST', { do: cmd, payout: a }); console.log('Done.'); }
  else { console.error('list, approve, decline, end, keep, remove, restore, rate, release, by-hand or returned. See the top of this file.'); process.exitCode = 1; }
} catch (err) { console.error(err.message); process.exitCode = 1; }
