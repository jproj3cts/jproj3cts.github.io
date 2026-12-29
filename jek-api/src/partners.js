// The partner programme: people who link to JEKray (in an Instagram bio, say) and are paid a share of the
// subscriptions that come through their link.
//
//   apply -> the owner approves (a link in an email, or scripts/partners.mjs) -> jeksys.net/r/<handle>[/<post>]
//   a click is counted and sent on to JEKray with ?ref=<handle>; the page hands that back when an account is made
//   (POST /v1/me/referral) and at checkout, where it goes into the Stripe subscription's metadata
//   each paid invoice of that subscription earns; refunds and disputes take it back; payouts are drawn up monthly and
//   paid by the owner's own bank transfer, or sent by Stripe Connect, which costs a fee a partner a month (PARTNER_PAYOUTS)
//
// A partner sees totals only, never who. No cookie: a click is counted once a visitor a day with a hash whose salt
// is thrown away the next day. The programme is off until PARTNERS_ON is "1"; money already earned is still
// recorded and paid if it is switched off again.

import { stripe } from './billing.js';
import { hexEq, requireOps } from './institutions.js';
import { mailOn, sendEmail } from './mail.js';
import { ApiError, newId, newToken, now, sha256 } from './util.js';

const DAY = 24 * 60 * 60 * 1000;
export const TERMS_VERSION = '1.1';
const HANDLE = /^[a-z0-9_](?:[a-z0-9_.]{0,28}[a-z0-9_])?$/;       // as Instagram's: letters, digits, _ and .
const TAG = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const MAX_TAGS = 200;                                             // posts counted apart for one partner; the rest count as no post
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp|telegram|curl|wget|python|headless|monitor/i;
// Where Stripe lets a UK platform pay people through Connect: to be checked against Stripe's list before opening
// (README, Turning on the partner programme).
export const COUNTRIES = ('GB AT AU BE BG CA CH CY CZ DE DK EE ES FI FR GR HR HU IE IT LI LT LU LV MT NL NO PL PT RO SE SG SI SK US').split(' ');

export const partnersOn = (env) => env.PARTNERS_ON === '1';
const num = (v, d) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
// the programme's numbers (wrangler.toml)
export const programme = (env) => ({
  rate: Math.min(100, Math.max(0, num(env.PARTNER_RATE, 30))),
  months: Math.max(0, Math.round(num(env.PARTNER_MONTHS, 12))),
  hold_days: Math.max(0, Math.round(num(env.PARTNER_HOLD_DAYS, 30))),
  min_payout: Math.max(1, Math.round(num(env.PARTNER_MIN_PAYOUT, 2000))),
});
// 'stripe', or by hand: the owner pays from their own bank
const byStripe = (env) => env.PARTNER_PAYOUTS === 'stripe';
const maxPayout = (env) => Math.max(1, Math.round(num(env.PARTNER_MAX_PAYOUT, 50000)));
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const monthOf = (t) => new Date(t).toISOString().slice(0, 7);
const pounds = (p) => `£${(p / 100).toFixed(2)}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cleanTag = (v) => { const t = String(v || '').trim().toLowerCase(); return TAG.test(t) ? t : ''; };
const cleanHandle = (v) => String(v || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?].*$/, '').replace(/^@/, '');
const site = (env) => new URL(env.APP_URL).origin;
const linkOf = (env, p) => `${site(env)}/r/${p.handle}`;
const pageOf = (env) => `${site(env)}/jek/partners.html`;
function closed() { return new ApiError(503, 'partners_off', 'The partner programme is not open yet.'); }

const byHandle = (env, handle) => {
  const h = cleanHandle(handle);
  return HANDLE.test(h) ? env.DB.prepare("SELECT * FROM partners WHERE handle = ? AND status = 'active'").bind(h).first() : null;
};
const byUser = (env, id) => env.DB.prepare('SELECT * FROM partners WHERE user_id = ?').bind(id).first();
const emailOf = async (env, userId) => (await env.DB.prepare('SELECT email FROM users WHERE id = ? AND deleted_at IS NULL').bind(userId).first() || {}).email || null;

// An email about the programme; one that cannot be sent never undoes what it is about.
async function tell(env, to, subject, lines, button) {
  if (!to || !mailOn(env)) return false;
  const text = [...lines, ...(button ? [`${button[0]}: ${button[1]}`] : []), 'JEK Systems'].join('\n\n');
  const html = lines.map((l) => `<p>${esc(l)}</p>`).join('') +
    (button ? `<p><a href="${esc(button[1])}" style="display:inline-block;padding:10px 18px;background:#e8730c;color:#fff;text-decoration:none;border-radius:6px;font-weight:600">${esc(button[0])}</a></p>` : '') +
    '<p style="color:#666;font-size:13px">JEK Systems</p>';
  try { await sendEmail(env, { to, subject, text, html }); return true; } catch (err) { console.error('partner email', err.message); return false; }
}

// ---------- the followers' discount ----------

// The Stripe coupon in PARTNER_COUPON as it is now ({ id, percent, months }), or null for none. Read from Stripe, so
// what the page says is what checkout takes off.
export async function followerDiscount(env) {
  const id = env.PARTNER_COUPON;
  if (!id) return null;
  const cached = await env.AUTH.get('partner:coupon', 'json');
  if (cached) return cached.percent ? cached : null;
  let out = { id };
  try {
    const c = await stripe(env, 'GET', `/coupons/${encodeURIComponent(id)}`);
    if (c.valid && c.percent_off) out = { id, percent: c.percent_off, months: c.duration === 'once' ? 1 : c.duration === 'repeating' ? c.duration_in_months : 0 };
  } catch (err) { console.error('partner coupon', err.message); return null; }
  await env.AUTH.put('partner:coupon', JSON.stringify(out), { expirationTtl: 600 });
  return out.percent ? out : null;
}
const publicDiscount = (d) => (d ? { percent: d.percent, months: d.months } : null);

// GET /v1/partners/programme — what the partners page says, to anyone
export async function programmeInfo(env) {
  if (!partnersOn(env)) return { open: false };
  return { open: true, ...programme(env), discount: publicDiscount(await followerDiscount(env)), countries: COUNTRIES, terms: TERMS_VERSION };
}

// GET /v1/referral/:handle — whose link it is and what it gives, for the plans page
export async function referralInfo(env, handle) {
  const p = partnersOn(env) && await byHandle(env, handle);
  if (!p) throw new ApiError(404, 'not_found', 'No such partner.');
  return { handle: p.handle, discount: publicDiscount(await followerDiscount(env)) };
}

// ---------- clicks ----------

async function count(env, partnerId, tag, what, t = now()) {
  if (tag) {
    const r = await env.DB.prepare('SELECT COUNT(DISTINCT tag) AS n, MAX(tag = ?2) AS had FROM partner_days WHERE partner_id = ?1').bind(partnerId, tag).first();
    if (!r.had && r.n >= MAX_TAGS) tag = '';
  }
  // (what is one of the three column names, never from a request)
  await env.DB.prepare(`INSERT INTO partner_days (partner_id, day, tag, ${what}) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET ${what} = ${what} + 1`)
    .bind(partnerId, dayOf(t), tag).run();
}

async function firstToday(env, req, partnerId, t = now()) {
  const day = dayOf(t);
  await env.DB.prepare('INSERT OR IGNORE INTO partner_salts (day, salt) VALUES (?, ?)').bind(day, newToken()).run();
  const { salt } = await env.DB.prepare('SELECT salt FROM partner_salts WHERE day = ?').bind(day).first();
  const hash = await sha256([salt, partnerId, req.headers.get('CF-Connecting-IP') || '', req.headers.get('User-Agent') || ''].join('|'));
  return !!(await env.DB.prepare('INSERT OR IGNORE INTO partner_seen (hash, day) VALUES (?, ?)').bind(hash, day).run()).meta.changes;
}

// GET /r/:handle[/:tag] — a partner's link (jeksys.net/r/… is sent here): counted, and on to
// JEKray with its plans open (#pro). A link that is
// no one's still opens JEKray, and nothing that goes wrong here keeps a visitor from it.
export async function follow(req, env, handle, tag) {
  const to = new URL(env.APP_URL);
  try {
    const p = partnersOn(env) && await byHandle(env, handle);
    if (p) {
      const t = cleanTag(tag);
      to.hash = 'pro';
      to.searchParams.set('ref', p.handle);
      if (t) to.searchParams.set('refpost', t);
      to.searchParams.set('src', 'p-' + p.handle.replace(/\./g, '-'));
      const ua = req.headers.get('User-Agent') || '';
      const ok = !env.RL_WRITE || (await env.RL_WRITE.limit({ key: `ref:${req.headers.get('CF-Connecting-IP') || ''}` })).success;
      if (ua && !BOT.test(ua) && ok && await firstToday(env, req, p.id)) await count(env, p.id, t, 'clicks');
    }
  } catch (err) { console.error('partner link', err); }
  return new Response(null, { status: 302, headers: { Location: to.toString() } });
}

// ---------- credit ----------

// POST /v1/me/referral  {ref, post?} — the page a new account came by says whose link it was. Only an account made in
// the last day, and only once: the first partner keeps it.
export async function setReferral(req, env, user) {
  const body = await req.json().catch(() => ({}));
  return { ok: true, credited: await refer(env, user, body.ref, body.post) };
}
async function refer(env, user, ref, post) {
  if (!partnersOn(env) || now() - user.created_at > DAY) return false;
  const p = await byHandle(env, ref);
  if (!p || p.user_id === user.id) return false;
  const tag = cleanTag(post);
  const r = await env.DB.prepare('INSERT OR IGNORE INTO partner_referrals (user_id, partner_id, tag, at) VALUES (?, ?, ?, ?)').bind(user.id, p.id, tag, now()).run();
  if (r.meta.changes) await count(env, p.id, tag, 'signups');
  return !!r.meta.changes;
}

// The partner a checkout is credited to, with what goes into it: the one whose link the account came by, or else this
// visit's. None for someone's own link, or a workspace that has paid before. { partner, tag, coupon } or null.
export async function creditFor(env, { ref, post, user = null, ws = null, interval }) {
  if (!partnersOn(env)) return null;
  let p = null, tag = cleanTag(post);
  if (user) {
    const r = await env.DB.prepare("SELECT r.tag, p.* FROM partner_referrals r JOIN partners p ON p.id = r.partner_id WHERE r.user_id = ? AND p.status = 'active'").bind(user.id).first();
    if (r) { p = r; tag = r.tag; }
  }
  if (!p && ref) p = await byHandle(env, ref);
  if (!p || (user && p.user_id === user.id)) return null;
  if (ws) {
    if (await insider(env, p, ws)) return null;
    const before = await env.DB.prepare("SELECT 1 FROM subscriptions WHERE workspace_id = ? AND stripe_customer != 'manual' UNION SELECT 1 FROM partner_subs WHERE workspace_id = ?").bind(ws, ws).first();
    if (before) return null;
  }
  // a discount for the first month alone would be a whole year's on a yearly plan: monthly plans only
  const d = interval === 'month' ? await followerDiscount(env) : null;
  return { partner: p.id, tag, coupon: d && d.id };
}
const insider = async (env, p, ws) => !!(await env.DB.prepare('SELECT 1 FROM members WHERE workspace_id = ? AND user_id = ?').bind(ws, p.user_id).first());

// A subscription as Stripe has it, noted as a partner's if its metadata says so (put there by our checkout alone).
// Called on every event about it, so it finds out here once a guest's account is known.
export async function noteSubscription(env, s) {
  const m = s.metadata || {};
  if (!m.partner) return null;
  const p = await env.DB.prepare('SELECT * FROM partners WHERE id = ?').bind(m.partner).first();
  if (!p) return null;
  const tag = cleanTag(m.partner_post), ws = m.workspace_id || null;
  const had = await env.DB.prepare('SELECT * FROM partner_subs WHERE subscription = ?').bind(s.id).first();
  if (!had) {
    // not one that never got paid: those come to nothing in a day
    if (s.status === 'incomplete' || s.status === 'incomplete_expired') return null;
    const r = await env.DB.prepare('INSERT OR IGNORE INTO partner_subs (subscription, partner_id, workspace_id, tag, rate, months, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(s.id, p.id, ws, tag, p.rate, p.months, now()).run();
    if (r.meta.changes) await count(env, p.id, tag, 'subs');
  }
  if (ws && !(had && had.workspace_id)) {
    await env.DB.prepare('UPDATE partner_subs SET workspace_id = ? WHERE subscription = ?').bind(ws, s.id).run();
    // a guest's account is known only now: their own link earns nothing, nor does someone who has paid before
    const again = await env.DB.prepare('SELECT 1 FROM partner_subs WHERE workspace_id = ? AND subscription != ?').bind(ws, s.id).first();
    const why = await insider(env, p, ws) ? 'their own subscription' : again ? 'had subscribed before' : null;
    if (why) {
      await env.DB.batch([
        env.DB.prepare('UPDATE partner_subs SET void = ? WHERE subscription = ?').bind(why, s.id),
        env.DB.prepare('UPDATE partner_earnings SET kept = 0 WHERE subscription = ?').bind(s.id),
        env.DB.prepare('UPDATE partner_days SET subs = MAX(0, subs - 1) WHERE rowid = (SELECT rowid FROM partner_days WHERE partner_id = ? AND subs > 0 ORDER BY tag = ? DESC, day DESC LIMIT 1)').bind(p.id, tag),
      ]);
    } else if (m.guest === '1' && m.user_id) {
      // the account their payment made is a sign-up too
      const u = await env.DB.prepare('SELECT id, created_at FROM users WHERE id = ?').bind(m.user_id).first();
      if (u) await refer(env, u, p.handle, tag);
    }
  }
  return env.DB.prepare('SELECT * FROM partner_subs WHERE subscription = ?').bind(s.id).first();
}

// ---------- earnings ----------

const idOf = (v) => (typeof v === 'string' ? v : (v && v.id) || null);

// Added months, as a subscription's: the 31st becomes the last day of a shorter month.
export function addMonths(t, n) {
  const d = new Date(t), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}

// What a paid invoice earns its partner: their rate of what was received, less tax and the card fee.
async function earn(env, invoiceId, subId) {
  const row = await env.DB.prepare('SELECT s.*, p.status FROM partner_subs s JOIN partners p ON p.id = s.partner_id WHERE s.subscription = ?').bind(subId).first();
  if (!row || row.void || row.status === 'removed') return;
  if (await env.DB.prepare('SELECT 1 FROM partner_earnings WHERE invoice = ?').bind(invoiceId).first()) return;
  const inv = await stripe(env, 'GET', `/invoices/${invoiceId}`, { expand: ['payments'] });
  if (inv.status !== 'paid' || !(inv.amount_paid > 0)) return;
  const paidAt = inv.status_transitions && inv.status_transitions.paid_at ? inv.status_transitions.paid_at * 1000 : now();
  // two days short, so a payment a little early still ends the last month it belongs to and not one more
  if (row.months && row.first_paid_at && paidAt >= addMonths(row.first_paid_at, row.months) - 2 * DAY) return;
  const paid = ((inv.payments && inv.payments.data) || []).filter((x) => x.status === 'paid' && x.payment);
  const pi = paid.map((x) => idOf(x.payment.payment_intent)).find(Boolean);
  if (!pi) return;                                                // credited or marked paid by hand: no card payment to share
  const intent = await stripe(env, 'GET', `/payment_intents/${pi}`, { expand: ['latest_charge.balance_transaction'] });
  const charge = intent.latest_charge, bt = charge && charge.balance_transaction;
  if (!bt || typeof bt !== 'object') throw new Error(`no balance transaction yet for ${pi}`);
  if (bt.currency !== 'gbp') throw new Error(`${pi} settled in ${bt.currency}, not GBP`);
  const untaxed = inv.total > 0 && inv.total_excluding_tax != null ? inv.total_excluding_tax / inv.total : 1;
  const base = Math.max(0, Math.round(bt.amount * untaxed) - bt.fee);
  const amount = Math.floor((base * row.rate) / 100);
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO partner_earnings (invoice, subscription, partner_id, payment_intent, base, rate, amount, kept, disputed, paid_at, payable_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(invoiceId, subId, row.partner_id, pi, base, row.rate, amount, keptOf(amount, charge, charge.disputed), charge.disputed ? 1 : 0, paidAt, paidAt + programme(env).hold_days * DAY),
    env.DB.prepare('UPDATE partner_subs SET first_paid_at = ? WHERE subscription = ? AND (first_paid_at IS NULL OR first_paid_at > ?)').bind(paidAt, subId, paidAt),
  ]);
}
const keptOf = (amount, charge, disputed) => (disputed ? 0 : amount - Math.ceil((amount * (charge.amount_refunded || 0)) / (charge.amount || 1)));

// A payment as it stands now, refunds and disputes with it.
async function settle(env, chargeId, dispute = null) {
  const charge = await stripe(env, 'GET', `/charges/${chargeId}`);
  const pi = idOf(charge.payment_intent);
  const row = pi && await env.DB.prepare('SELECT e.*, s.void FROM partner_earnings e JOIN partner_subs s ON s.subscription = e.subscription WHERE e.payment_intent = ?').bind(pi).first();
  if (!row) return;
  const disputed = dispute ? !['won', 'warning_closed', 'prevented'].includes(dispute.status) : !!row.disputed;
  await env.DB.prepare('UPDATE partner_earnings SET kept = ?, disputed = ? WHERE invoice = ?')
    .bind(row.void ? 0 : keptOf(row.amount, charge, disputed), disputed ? 1 : 0, row.invoice).run();
}

async function work(env, kind, ref) {
  if (kind === 'invoice') {
    const inv = await stripe(env, 'GET', `/invoices/${ref}`);
    const sub = subscriptionOfInvoice(inv);
    if (sub) await earn(env, ref, sub);
  } else if (kind === 'charge') await settle(env, ref);
  else { const d = await stripe(env, 'GET', `/disputes/${ref}`); await settle(env, idOf(d.charge), d); }
}
const subscriptionOfInvoice = (o) => idOf((o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription) || o.subscription);

// A Stripe event, once the plan itself is up to date (billing.js webhook). s: its subscription, if it has one.
// A partner's money never holds up anyone's plan: what fails is put by and done again daily.
export async function partnerEvent(env, event, s) {
  const o = event.data.object;
  let job = null;
  try {
    if (s && s.metadata && s.metadata.partner) {
      const row = await noteSubscription(env, s);
      if (row && (event.type === 'invoice.paid' || event.type === 'invoice.payment_succeeded')) { job = ['invoice', o.id]; await earn(env, o.id, s.id); }
    } else if (o.object === 'charge' && /^charge\.refund/.test(event.type) && await known(env, o.payment_intent)) { job = ['charge', o.id]; await settle(env, o.id); }
    else if (o.object === 'dispute' && await known(env, o.payment_intent)) { job = ['dispute', o.id]; await settle(env, idOf(o.charge), o); }
  } catch (err) {
    console.error('partner event', event.type, err.message);
    if (!job) throw err;
    await env.DB.prepare('INSERT INTO partner_todo (kind, ref, error, at) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET error = excluded.error').bind(...job, String(err.message).slice(0, 300), now()).run();
  }
}
const known = async (env, pi) => !!(idOf(pi) && await env.DB.prepare('SELECT 1 FROM partner_earnings WHERE payment_intent = ?').bind(idOf(pi)).first());

// ---------- payouts ----------

// Pence: all that was kept, all of it past the wait for refunds, and what has been sent (or is on its way).
async function balance(env, partnerId, t = now()) {
  const r = await env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(kept), 0) FROM partner_earnings WHERE partner_id = ?1) AS earned,
            (SELECT COALESCE(SUM(kept), 0) FROM partner_earnings WHERE partner_id = ?1 AND payable_at <= ?2) AS payable,
            (SELECT COALESCE(SUM(amount), 0) FROM partner_payouts WHERE partner_id = ?1 AND status != 'returned') AS sent,
            (SELECT COALESCE(SUM(amount), 0) FROM partner_payouts WHERE partner_id = ?1 AND status = 'paid') AS paid`,
  ).bind(partnerId, t).first();
  return { ...r, ready: r.payable - r.sent };
}

// The link in the owner's email that says a payout has been paid. Good for that payout alone.
const paidToken = (env, id) => sha256(`${env.OPS_TOKEN}|partner payout|${id}`);
async function askOwner(env, po) {
  const p = await env.DB.prepare('SELECT p.handle, u.name, u.email FROM partners p JOIN users u ON u.id = p.user_id WHERE p.id = ?').bind(po.partner_id).first();
  await tell(env, env.SUPPORT_EMAIL, `Pay @${p.handle} ${pounds(po.amount)}`, [
    `@${p.handle} (${p.name}, ${p.email || 'account deleted'}) is owed ${pounds(po.amount)} for ${po.period}. Pay it from your bank with the reference JEKray ${po.period}.`,
    'If you do not have their bank details, they have been asked to reply to an email with them. Once you have paid, press the button: it tells them, and takes it off what they are owed.',
  ], env.OPS_TOKEN ? ['I have paid it', `${env.API_URL}/partners/paid/${po.id}/${await paidToken(env, po.id)}`] : null);
}
async function paidByHand(env, po) {
  const r = await env.DB.prepare("UPDATE partner_payouts SET status = 'paid', transfer = 'by hand', paid_at = ?, error = NULL WHERE id = ? AND status IN ('due', 'held')").bind(now(), po.id).run();
  if (!r.meta.changes) return false;
  const p = await env.DB.prepare('SELECT user_id FROM partners WHERE id = ?').bind(po.partner_id).first();
  await tell(env, await emailOf(env, p.user_id), `Your JEKray commission: ${pounds(po.amount)}`, [`We have sent ${pounds(po.amount)} to your bank account.`], ['See your partner page', pageOf(env)]);
  return true;
}

// GET, POST /partners/paid/:id/:token — from that email. As with an application, a button does it, not the opening.
export async function paid(req, env, id, token) {
  const po = env.OPS_TOKEN && hexEq(await paidToken(env, id), token) && await env.DB.prepare('SELECT o.*, p.handle FROM partner_payouts o JOIN partners p ON p.id = o.partner_id WHERE o.id = ?').bind(id).first();
  if (!po) return page('No such payout', '<p>Check the link in the email.</p>', 404);
  const what = `${pounds(po.amount)} to @${esc(po.handle)} for ${po.period}`;
  if (po.status === 'returned') return page('No longer owed', `<p>${what} was taken off the list.</p>`, 410);
  if (po.status === 'paid') return page('Marked as paid', `<p>${what}.</p>`);
  if (req.method === 'GET') return page('Have you paid it?', `<p>${what}.</p><form method="post"><button class="go">I have paid it</button></form>`);
  await paidByHand(env, po);
  return page('Marked as paid', `<p>${what}. We have told them.</p>`);
}

// Whether Stripe can pay them now, asked of Stripe and remembered.
async function stripeReady(env, p) {
  if (!p.stripe_account) return false;
  const a = await stripe(env, 'GET', `/accounts/${p.stripe_account}`);
  const ready = !!(a.capabilities && a.capabilities.transfers === 'active' && a.payouts_enabled);
  if (ready !== !!p.stripe_ready) await env.DB.prepare('UPDATE partners SET stripe_ready = ? WHERE id = ?').bind(ready ? 1 : 0, p.id).run();
  return ready;
}

// Sends one payout. Sent at most once: the same idempotency key until Stripe has refused it, and before any second
// try Stripe is asked whether the first went through after all.
async function send(env, po, t) {
  const p = await env.DB.prepare('SELECT * FROM partners WHERE id = ?').bind(po.partner_id).first();
  if (p.status === 'removed') {
    if (!po.tried) await env.DB.prepare("UPDATE partner_payouts SET status = 'returned', error = 'removed from the programme' WHERE id = ?").bind(po.id).run();
    return 'removed';
  }
  let tr = null;
  const group = `partner_payout_${po.id}`;
  if (po.tried) tr = ((await stripe(env, 'GET', '/transfers', { transfer_group: group, limit: 1 })).data || [])[0] || null;
  if (!tr) {
    if (!(await stripeReady(env, p))) { await env.DB.prepare("UPDATE partner_payouts SET error = 'Stripe needs more details from the partner' WHERE id = ?").bind(po.id).run(); return 'details'; }
    // refunds since it was drawn up may have taken some of it back
    const b = await balance(env, p.id, t);
    if (b.ready < 0) { await env.DB.prepare("UPDATE partner_payouts SET status = 'returned', error = 'taken back by refunds before it was sent' WHERE id = ? AND status = 'due'").bind(po.id).run(); return 'refunded'; }
    await env.DB.prepare('UPDATE partner_payouts SET tried = 1 WHERE id = ?').bind(po.id).run();
    try {
      tr = await stripe(env, 'POST', '/transfers', { amount: po.amount, currency: 'gbp', destination: p.stripe_account, transfer_group: group, description: `JEKray partner commission ${po.period}`, metadata: { payout: po.id } },
        { idempotencyKey: `${group}_${po.attempt}` });
    } catch (err) {
      const refused = err.stripe && err.stripe.status >= 400 && err.stripe.status < 500 && ![409, 429].includes(err.stripe.status);
      await env.DB.prepare('UPDATE partner_payouts SET error = ?, attempt = attempt + ? WHERE id = ?').bind(String((err.stripe && err.stripe.message) || err.message).slice(0, 300), refused ? 1 : 0, po.id).run();
      return 'failed';
    }
  }
  await env.DB.prepare("UPDATE partner_payouts SET status = 'paid', transfer = ?, paid_at = ?, error = NULL WHERE id = ?").bind(tr.id, t, po.id).run();
  await tell(env, await emailOf(env, p.user_id), `Your JEKray commission: ${pounds(po.amount)}`, [`We have sent ${pounds(po.amount)} to your Stripe account. Stripe pays it into your bank, usually within a few days.`], ['See your partner page', pageOf(env)]);
  return 'paid';
}

// Daily: what was put by, done again; on the first days of a month each partner's payout drawn up; those due, sent.
export async function partnersDaily(env, t = now()) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM partner_seen WHERE day < ?').bind(dayOf(t)),
    env.DB.prepare('DELETE FROM partner_salts WHERE day < ?').bind(dayOf(t)),
  ]);
  const { results: todo } = await env.DB.prepare('SELECT * FROM partner_todo ORDER BY at LIMIT 50').all();
  for (const j of todo) {
    try { await work(env, j.kind, j.ref); await env.DB.prepare('DELETE FROM partner_todo WHERE kind = ? AND ref = ?').bind(j.kind, j.ref).run(); }
    catch (err) { await env.DB.prepare('UPDATE partner_todo SET error = ? WHERE kind = ? AND ref = ?').bind(String(err.message).slice(0, 300), j.kind, j.ref).run(); }
  }
  await endDue(env, t);
  await keepPro(env, t);
  const period = monthOf(t), said = [], stripeToo = byStripe(env);
  if (new Date(t).getUTCDate() <= 5) {
    const { results } = await env.DB.prepare("SELECT * FROM partners WHERE status IN ('active', 'closed')").all();
    for (const p of results) {
      const { ready } = await balance(env, p.id, t);
      if (ready < programme(env).min_payout) continue;
      if (stripeToo && !p.stripe_ready && !(await stripeReady(env, p).catch(() => false))) {
        if (p.reminded === period) continue;
        await env.DB.prepare('UPDATE partners SET reminded = ? WHERE id = ?').bind(period, p.id).run();
        await tell(env, await emailOf(env, p.user_id), `You have ${pounds(ready)} of commission waiting`, [`You have earned ${pounds(ready)} from your JEKray link. Add your bank details on your partner page and it is paid at the start of next month.`], ['Add your bank details', pageOf(env)]);
        continue;
      }
      const held = stripeToo && ready > maxPayout(env), id = newId();
      const r = await env.DB.prepare('INSERT OR IGNORE INTO partner_payouts (id, partner_id, period, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, p.id, period, ready, held ? 'held' : 'due', t).run();
      if (r.meta.changes && !stripeToo) {
        await askOwner(env, { id, partner_id: p.id, period, amount: ready });
        const first = !(await env.DB.prepare("SELECT 1 FROM partner_payouts WHERE partner_id = ? AND status = 'paid'").bind(p.id).first());
        await tell(env, await emailOf(env, p.user_id), `${pounds(ready)} of commission is on its way`, first
          ? [`You have earned ${pounds(ready)} from your JEKray link. Reply to this email with the bank account to pay it to: the name on it, and its sort code and account number (or IBAN, outside the UK).`]
          : [`You have earned ${pounds(ready)} from your JEKray link. We are paying it to the same bank account as before; reply to this email if that has changed.`]);
      }
      if (r.meta.changes && held) said.push(`@${p.handle}: ${pounds(ready)} is over the limit and waits for you (scripts/partners.mjs release).`);
    }
  }
  // by hand, one still not marked as paid is asked about again each week
  if (!stripeToo && [8, 15, 22].includes(new Date(t).getUTCDate())) {
    for (const po of (await env.DB.prepare("SELECT * FROM partner_payouts WHERE status IN ('due', 'held') ORDER BY created_at LIMIT 100").all()).results) await askOwner(env, po);
  }
  const { results: due } = !stripeToo ? { results: [] } : await env.DB.prepare("SELECT o.*, p.handle FROM partner_payouts o JOIN partners p ON p.id = o.partner_id WHERE o.status = 'due' ORDER BY o.created_at LIMIT 200").all();
  for (const po of due) {
    let how;
    try { how = await send(env, po, t); } catch (err) { console.error('partner payout', po.id, err.message); how = 'failed'; }
    said.push(`@${po.handle}: ${pounds(po.amount)} ${how === 'paid' ? 'paid' : how === 'refunded' ? 'not sent, since refunds took it back' : how === 'details' ? 'waits for details Stripe needs from them' : how === 'removed' ? 'not sent, since they were removed' : 'could not be sent; it is tried again tomorrow'}.`);
  }
  if (todo.length) {
    const left = (await env.DB.prepare('SELECT COUNT(*) AS n FROM partner_todo').first()).n;
    if (left) said.push(`${left} payment${left === 1 ? '' : 's'} could not be worked out yet (scripts/partners.mjs list shows why).`);
  }
  if (said.length) await tell(env, env.SUPPORT_EMAIL, 'JEKray partners: today', said);
  return said;
}

// ---------- free JEKrayPro for partners ----------

// A subscription set by hand on their own workspace, a year at a time, unless they pay for their own.
async function givePro(env, p, t = now()) {
  await env.DB.prepare(
    `INSERT INTO subscriptions (workspace_id, stripe_customer, stripe_subscription, plan, seats, status, period_end, updated_at)
     SELECT id, 'manual', ?1, 'individual', 1, 'active', ?2, ?3 FROM workspaces WHERE owner_id = ?4 AND kind = 'personal'
     ON CONFLICT (workspace_id) DO UPDATE SET stripe_customer = 'manual', stripe_subscription = excluded.stripe_subscription, plan = 'individual', seats = 1,
       status = 'active', period_end = excluded.period_end, interval = NULL, cancel_at = NULL, past_due_since = NULL, updated_at = excluded.updated_at
     WHERE subscriptions.stripe_subscription = excluded.stripe_subscription OR subscriptions.status IN ('canceled', 'incomplete_expired')
        OR (subscriptions.stripe_customer = 'manual' AND subscriptions.period_end IS NOT NULL AND subscriptions.period_end < excluded.period_end)`,
  ).bind(`partner:${p.id}`, t + 365 * DAY, t, p.user_id).run();
}
const endPro = (env, p) => env.DB.prepare('UPDATE subscriptions SET period_end = ?, status = ? WHERE stripe_subscription = ?').bind(now(), 'canceled', `partner:${p.id}`).run();
async function keepPro(env, t) {
  const { results } = await env.DB.prepare("SELECT id, user_id FROM partners WHERE status = 'active'").all();
  for (const p of results) await givePro(env, p, t);
}

// ---------- applying and being approved ----------

const forPartner = (env, p) => ({
  status: p.status, handle: p.handle, check_code: p.status === 'applied' ? p.check_code : undefined, link: p.status === 'active' ? linkOf(env, p) : null,
  rate: p.rate, months: p.months, bank: p.stripe_ready ? 'ready' : p.stripe_account ? 'unfinished' : 'none', country: p.country,
});

// GET /v1/partner
export async function mine(env, user) {
  let p = await byUser(env, user.id);
  if (!p) return { partner: null };
  if (p.stripe_account && !p.stripe_ready) {
    try { if (await stripeReady(env, p)) p = { ...p, stripe_ready: 1 }; } catch { /* as last seen */ }
  }
  return { partner: forPartner(env, p) };
}

// POST /v1/partner  {handle, audience, terms: true}
export async function apply(req, env, user) {
  if (!partnersOn(env)) throw closed();
  const body = await req.json().catch(() => ({}));
  const handle = cleanHandle(body.handle), audience = String(body.audience || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!HANDLE.test(handle)) throw new ApiError(400, 'bad_handle', 'Give your Instagram name, such as @jeksystems.');
  if (body.terms !== true) throw new ApiError(400, 'terms', 'Please read and accept the Partner Terms.');
  if (!user.email) throw new ApiError(400, 'no_email', 'Your account has no email address, which we need to answer you. Sign in with one first.');
  const had = await byUser(env, user.id);
  if (had && had.status === 'active') throw new ApiError(409, 'partner', 'You are a partner already.');
  if (had && had.status === 'removed') throw new ApiError(403, 'removed', 'This account has left the programme. Email support@jeksys.net.');
  if (await env.DB.prepare("SELECT 1 FROM partners WHERE handle = ? AND status IN ('active', 'removed', 'closed') AND user_id != ?").bind(handle, user.id).first()) {
    throw new ApiError(409, 'taken', 'That Instagram name belongs to a partner already. If it is yours, email support@jeksys.net.');
  }
  const token = newToken(), code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)), P = programme(env), t = now();
  // (someone who left and comes back keeps their row, and with it what they had earned)
  await env.DB.prepare(
    `INSERT INTO partners (id, user_id, handle, audience, status, check_code, decide_hash, terms_version, rate, months, created_at) VALUES (?, ?, ?, ?, 'applied', ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET handle = excluded.handle, audience = excluded.audience, status = 'applied', check_code = excluded.check_code,
       decide_hash = excluded.decide_hash, terms_version = excluded.terms_version, created_at = excluded.created_at`,
  ).bind(newId(), user.id, handle, audience, code, await sha256(token), TERMS_VERSION, P.rate, P.months, t).run();
  const p = await byUser(env, user.id);
  await tell(env, env.SUPPORT_EMAIL, `Partner application: @${handle}`, [
    `@${handle} has applied to be a JEKray partner (https://www.instagram.com/${handle}/).`,
    `Account: ${user.name}, ${user.email}.`, `What they post about: ${audience || 'not said'}`,
    `To check the account is theirs: @${handle} should have sent @jeksystems the message ${code}.`,
  ], ['Approve or decline', `${env.API_URL}/partners/decide/${p.id}/${token}`]);
  return { partner: forPartner(env, p) };
}

async function approve(env, p) {
  const P = programme(env);
  try {
    await env.DB.prepare("UPDATE partners SET status = 'active', decide_hash = NULL, rate = ?, months = ?, approved_at = ? WHERE id = ?").bind(P.rate, P.months, now(), p.id).run();
  } catch (err) {
    if (/UNIQUE/.test(err.message)) throw new ApiError(409, 'taken', `@${p.handle} belongs to another partner already.`);
    throw err;
  }
  await givePro(env, p);
  await tell(env, await emailOf(env, p.user_id), 'You are a JEKray partner', [
    `Welcome. Your link is ${linkOf(env, p)}. Put it in your bio, or add a name to the end for one post, such as ${linkOf(env, p)}/lasers, and your partner page counts it apart.`,
    `You earn ${P.rate}% of what we receive from people who subscribe through it${P.months ? `, for each one's first ${P.months} months` : ', for as long as they pay'}. JEKrayPro is free on your account while you are a partner.`,
    'Post about JEKray at least once a month, starting next month, and tag @jeksystems in it.',
    'Say in each post about JEKray that it is an ad: UK law asks for it, and so do our Partner Terms.',
  ], ['Open your partner page', pageOf(env)]);
}
async function decline(env, p) {
  await env.DB.prepare("UPDATE partners SET status = CASE WHEN approved_at IS NULL THEN 'declined' ELSE 'closed' END, decide_hash = NULL WHERE id = ?").bind(p.id).run();
  await tell(env, await emailOf(env, p.user_id), 'Your JEKray partner application', ['Thank you for applying. We are not able to take you on as a partner at the moment. You are welcome to apply again later, and to reply to this email with any questions.']);
}

const page = (title, body, status = 200) => new Response(
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem;color:#222;background:#fffdf9}button{font:inherit;font-weight:600;padding:.6rem 1.1rem;margin:0 .5rem .5rem 0;border:1px solid #bbb;border-radius:6px;background:#fff;cursor:pointer}button.go{background:#e8730c;border-color:#e8730c;color:#fff}</style><h1>${esc(title)}</h1>${body}`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });

// GET, POST /partners/decide/:id/:token — the link in the owner's email. Opening it only asks (mail scanners open
// links); a button decides.
export async function decide(req, env, id, token) {
  const p = await env.DB.prepare('SELECT p.*, u.name, u.email FROM partners p JOIN users u ON u.id = p.user_id WHERE p.id = ?').bind(id).first();
  if (!p || !p.decide_hash || p.status !== 'applied' || !hexEq(await sha256(token), p.decide_hash)) return page('This link has been used', '<p>The application has been decided, or replaced by a newer one.</p>', 410);
  if (req.method === 'GET') {
    return page(`@${p.handle}`, `<p><a href="https://www.instagram.com/${esc(p.handle)}/">Look at the account on Instagram</a></p><p>${esc(p.name)}, ${esc(p.email || '')}</p><p>${esc(p.audience || 'Nothing said about what they post.')}</p><p>To check it is theirs: @${esc(p.handle)} should have sent @jeksystems the message <b>${esc(p.check_code)}</b>.</p><form method="post"><button class="go" name="do" value="approve">Approve</button><button name="do" value="decline">Decline</button></form>`);
  }
  const what = (await req.formData().catch(() => new FormData())).get('do');
  if (what === 'approve') {
    try { await approve(env, p); } catch (err) { if (!(err instanceof ApiError)) throw err; return page('Not approved', `<p>${esc(err.message)}</p>`, err.status); }
    return page('Approved', `<p>@${esc(p.handle)} is a partner. We have emailed them their link.</p>`);
  }
  if (what === 'decline') { await decline(env, p); return page('Declined', `<p>We have let @${esc(p.handle)} know.</p>`); }
  return page('Choose one', '<p>Go back and press Approve or Decline.</p>', 400);
}

// ---------- bank details, held by Stripe ----------

async function payable(env, user) {
  const p = await byUser(env, user.id);
  if (!p || !['active', 'closed'].includes(p.status)) throw new ApiError(403, 'not_partner', 'This is for approved partners.');
  return p;
}

// POST /v1/partner/bank  {country?} — to Stripe's own pages, which take the bank details; we never see them
export async function bank(req, env, user) {
  const p = await payable(env, user);
  if (!byStripe(env)) throw new ApiError(409, 'by_hand', 'We pay by bank transfer, and ask for your bank details by email.');
  const body = await req.json().catch(() => ({}));
  let account = p.stripe_account;
  if (!account) {
    const country = String(body.country || '').toUpperCase();
    if (!COUNTRIES.includes(country)) throw new ApiError(400, 'bad_country', 'Choose the country your bank account is in.');
    const recipient = (env.PARTNER_RECIPIENT_COUNTRIES || '').split(/[\s,]+/).includes(country);
    const a = await stripe(env, 'POST', '/accounts', {
      type: 'express', country, email: user.email || undefined, business_type: 'individual',
      capabilities: { transfers: { requested: 'true' } },
      tos_acceptance: recipient ? { service_agreement: 'recipient' } : undefined,
      business_profile: { product_description: 'Commission for recommending JEKray', url: `https://www.instagram.com/${p.handle}/` },
      metadata: { partner: p.id },
    }, { idempotencyKey: `partner_account_${p.id}_${country}` });
    account = a.id;
    await env.DB.prepare('UPDATE partners SET stripe_account = ?, country = ? WHERE id = ?').bind(account, country, p.id).run();
  }
  const link = await stripe(env, 'POST', '/account_links', { account, type: 'account_onboarding', refresh_url: `${pageOf(env)}?bank=again`, return_url: `${pageOf(env)}?bank=done` });
  return { url: link.url };
}

// POST /v1/partner/stripe — their own Stripe page: what has been paid into their bank, and the details they gave
export async function stripePage(env, user) {
  const p = await payable(env, user);
  if (!p.stripe_ready) throw new ApiError(409, 'no_bank', 'Add your bank details first.');
  return { url: (await stripe(env, 'POST', `/accounts/${p.stripe_account}/login_links`)).url };
}

// ---------- the partner's numbers ----------

// GET /v1/partner/stats?days=90
export async function stats(req, env, user) {
  const p = await payable(env, user);
  const t = now(), days = Math.min(365, Math.max(7, parseInt(new URL(req.url).searchParams.get('days'), 10) || 90));
  const from = Date.parse(dayOf(t)) - (days - 1) * DAY;
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const next = new Date(t); next.setUTCDate(1); next.setUTCHours(0, 0, 0, 0); next.setUTCMonth(next.getUTCMonth() + 1);
  const [all, byDay, posts, money, postMoney, subs, payouts, then] = (await env.DB.batch([
    q('SELECT COALESCE(SUM(clicks), 0) AS clicks, COALESCE(SUM(signups), 0) AS signups FROM partner_days WHERE partner_id = ?', p.id),
    q('SELECT day, SUM(clicks) AS clicks, SUM(signups) AS signups, SUM(subs) AS subs FROM partner_days WHERE partner_id = ? AND day >= ? GROUP BY day', p.id, dayOf(from)),
    q('SELECT tag AS post, SUM(clicks) AS clicks, SUM(signups) AS signups, SUM(subs) AS subs FROM partner_days WHERE partner_id = ? GROUP BY tag ORDER BY clicks DESC LIMIT 50', p.id),
    q("SELECT strftime('%Y-%m-%d', paid_at / 1000, 'unixepoch') AS day, SUM(kept) AS earned FROM partner_earnings WHERE partner_id = ? AND paid_at >= ? GROUP BY day", p.id, from),
    q(`SELECT s.tag AS post, SUM(e.kept) AS earned, SUM(CASE WHEN s.void IS NULL THEN e.amount - e.kept ELSE 0 END) AS back, SUM(s.void IS NULL AND e.kept < e.amount) AS n
         FROM partner_earnings e JOIN partner_subs s ON s.subscription = e.subscription WHERE e.partner_id = ? GROUP BY s.tag`, p.id),
    q(`SELECT COUNT(*) AS total, COALESCE(SUM(b.status IN ('active', 'trialing', 'past_due')), 0) AS active
         FROM partner_subs s LEFT JOIN subscriptions b ON b.stripe_subscription = s.subscription WHERE s.partner_id = ? AND s.void IS NULL`, p.id),
    q("SELECT period, amount, status, paid_at FROM partner_payouts WHERE partner_id = ? AND status != 'returned' ORDER BY period DESC LIMIT 36", p.id),
    q('SELECT COALESCE(SUM(kept), 0) AS n FROM partner_earnings WHERE partner_id = ? AND payable_at <= ?', p.id, next.getTime()),
  ])).map((r) => r.results);
  const b = await balance(env, p.id, t);
  const D = new Map(byDay.map((r) => [r.day, r])), M = new Map(money.map((r) => [r.day, r.earned])), PM = new Map(postMoney.map((r) => [r.post, r]));
  const sum = (k) => postMoney.reduce((n, r) => n + r[k], 0);
  const min = programme(env).min_payout, nextAmount = Math.max(0, then[0].n - b.sent);
  return {
    totals: { clicks: all[0].clicks, signups: all[0].signups, subscribers: subs[0].total, active: subs[0].active, earned: b.earned, taken_back: sum('back'), refunds: sum('n'), paid: b.paid, waiting: Math.max(0, b.earned - b.sent) },
    next: { on: next.getTime(), amount: nextAmount, min, enough: nextAmount >= min, bank: !!p.stripe_ready, by: byStripe(env) ? 'stripe' : 'hand' },
    days: Array.from({ length: days }, (_, i) => { const day = dayOf(from + i * DAY), r = D.get(day) || {}; return { day, clicks: r.clicks || 0, signups: r.signups || 0, subs: r.subs || 0, earned: M.get(day) || 0 }; }),
    posts: posts.map((r) => ({ ...r, earned: (PM.get(r.post) || {}).earned || 0, taken_back: (PM.get(r.post) || {}).back || 0 })),
    payouts: payouts.map((r) => ({ ...r, status: r.status === 'paid' ? 'paid' : 'on its way' })),
  };
}

// The owner ends an approved partner's part in the programme with the 30 days' notice of Partner Terms 7: they are emailed
// the date (endNotice) and stay a partner until it, and on it the daily run closes them (endPartner): as when they leave, the
// link stops crediting new people, subscriptions they brought go on earning and are paid, and their free JEKrayPro ends.
// Unlike remove, nothing owed is taken back. The owner can take the notice back before the day (keep).
const NOTICE_DAYS = 30;
async function endNotice(env, p, t = now()) {
  const ends = t + NOTICE_DAYS * DAY, on = new Date(ends).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  await env.DB.prepare("UPDATE partners SET ends_at = ? WHERE id = ? AND status = 'active'").bind(ends, p.id).run();
  await tell(env, await emailOf(env, p.user_id), 'Your JEKray partnership is coming to an end', [
    `We are ending the JEKray partner programme for your account, with the ${NOTICE_DAYS} days' notice our Partner Terms give. Your partnership ends on ${on}.`,
    `Until then nothing changes: your link (${linkOf(env, p)}) earns as usual and JEKrayPro stays free on your account.`,
    `From ${on} your link no longer earns from new people, and JEKrayPro is no longer free on your account; your files stay. Subscriptions you have brought go on earning for as long as they would have, and are paid in the usual way.`,
    'Thank you for your work with us. Reply to this email with any questions.',
  ], ['Open your partner page', pageOf(env)]);
  return ends;
}
async function endPartner(env, p) {
  await env.DB.prepare("UPDATE partners SET status = 'closed', ends_at = NULL, decide_hash = NULL WHERE id = ? AND status = 'active'").bind(p.id).run();
  await endPro(env, p);
}
async function endDue(env, t) {
  const { results } = await env.DB.prepare("SELECT * FROM partners WHERE status = 'active' AND ends_at IS NOT NULL AND ends_at <= ?").bind(t).all();
  for (const p of results) await endPartner(env, p);
}

// DELETE /v1/partner — leaves: the link stops earning from new people; what is earned already is still paid
export async function leave(env, user) {
  const p = await byUser(env, user.id);
  if (!p || !['active', 'applied'].includes(p.status)) throw new ApiError(404, 'not_partner', 'You are not a partner.');
  await env.DB.prepare("UPDATE partners SET status = CASE WHEN approved_at IS NULL THEN 'declined' ELSE 'closed' END, decide_hash = NULL WHERE id = ?").bind(p.id).run();
  await endPro(env, p);
  return { ok: true };
}

// An account being deleted (account.js): out of the programme, with what tax law keeps of the payments left without a name.
export const forgetStatements = (env, userId, workspaces) => [
  env.DB.prepare('DELETE FROM partner_referrals WHERE user_id = ?').bind(userId),
  ...workspaces.map((ws) => env.DB.prepare('UPDATE partner_subs SET workspace_id = NULL WHERE workspace_id = ?').bind(ws)),
  // (the name in the link is freed; the Stripe account stays, so what they were owed can still be paid)
  env.DB.prepare("UPDATE partners SET handle = 'deleted-' || id, audience = '', check_code = '', decide_hash = NULL, status = CASE status WHEN 'removed' THEN 'removed' ELSE 'closed' END WHERE user_id = ?").bind(userId),
];

// ---------- the owner's side: /ops, scripts/partners.mjs ----------

// GET /ops/partners
export async function opsList(req, env) {
  requireOps(req, env);
  const t = now();
  const { results } = await env.DB.prepare(
    `SELECT p.*, u.name, u.email, (SELECT COALESCE(SUM(clicks), 0) FROM partner_days d WHERE d.partner_id = p.id) AS clicks,
            (SELECT COALESCE(SUM(signups), 0) FROM partner_days d WHERE d.partner_id = p.id) AS signups,
            (SELECT COUNT(*) FROM partner_subs s WHERE s.partner_id = p.id AND s.void IS NULL) AS subscribers
       FROM partners p JOIN users u ON u.id = p.user_id ORDER BY p.status = 'applied' DESC, p.created_at DESC`).all();
  const { results: payouts } = await env.DB.prepare('SELECT o.*, p.handle FROM partner_payouts o JOIN partners p ON p.id = o.partner_id ORDER BY o.created_at DESC LIMIT 200').all();
  const { results: todo } = await env.DB.prepare('SELECT * FROM partner_todo ORDER BY at').all();
  const partners = [];
  for (const { decide_hash: _, ...p } of results) partners.push({ ...p, ...(await balance(env, p.id, t)) });
  return { on: partnersOn(env), programme: programme(env), by: byStripe(env) ? 'stripe' : 'hand', partners, payouts, todo };
}

// POST /ops/partners  {do, handle | payout, rate?, months?}
export async function opsDo(req, env) {
  requireOps(req, env);
  const body = await req.json().catch(() => ({}));
  if (['release', 'by-hand', 'returned'].includes(body.do)) {
    const po = await env.DB.prepare('SELECT * FROM partner_payouts WHERE id = ?').bind(String(body.payout || '')).first();
    if (!po) throw new ApiError(404, 'not_found', 'No such payout.');
    const need = { release: ['held'], 'by-hand': ['held', 'due'], returned: ['paid', 'held', 'due'] }[body.do];
    if (!need.includes(po.status)) throw new ApiError(409, 'state', `That payout is ${po.status}.`);
    // one Stripe may have sent already is not paid again or written off
    if (body.do !== 'release' && po.status === 'due' && po.tried) {
      const tr = ((await stripe(env, 'GET', '/transfers', { transfer_group: `partner_payout_${po.id}`, limit: 1 })).data || [])[0];
      if (tr) throw new ApiError(409, 'sent', `Stripe has sent it already (${tr.id}).`);
    }
    if (body.do === 'release') await env.DB.prepare("UPDATE partner_payouts SET status = 'due' WHERE id = ?").bind(po.id).run();
    else if (body.do === 'by-hand') await paidByHand(env, po);
    else await env.DB.prepare("UPDATE partner_payouts SET status = 'returned' WHERE id = ?").bind(po.id).run();
    return { ok: true };
  }
  const h = cleanHandle(body.handle);
  const { results } = await env.DB.prepare('SELECT * FROM partners WHERE handle = ? OR id = ?').bind(h, String(body.handle || '')).all();
  const p = body.do === 'approve' || body.do === 'decline' ? results.find((x) => x.status === 'applied') : results.find((x) => x.status !== 'applied') || results[0];
  if (!p) throw new ApiError(404, 'not_found', `No ${body.do === 'approve' || body.do === 'decline' ? 'application' : 'partner'} by that name.`);
  if (results.filter((x) => x.status === 'applied').length > 1 && body.handle !== p.id && ['approve', 'decline'].includes(body.do)) throw new ApiError(409, 'several', 'Several people have applied for that name: give the id shown by list.');
  if (body.do === 'approve') await approve(env, p);
  else if (body.do === 'decline') await decline(env, p);
  else if (body.do === 'remove') {
    await env.DB.prepare("UPDATE partners SET status = 'removed' WHERE id = ?").bind(p.id).run();
    await env.DB.prepare("UPDATE partner_payouts SET status = 'returned', error = 'removed from the programme' WHERE partner_id = ? AND status IN ('due', 'held') AND tried = 0").bind(p.id).run();
    await endPro(env, p);
  }
  else if (body.do === 'end') {
    if (p.status !== 'active') throw new ApiError(409, 'not_active', `@${p.handle} is not an active partner (${p.status}).`);
    if (p.ends_at) throw new ApiError(409, 'ending', `@${p.handle} has been given notice already.`);
    return { ok: true, ends_at: await endNotice(env, p) };
  }
  else if (body.do === 'keep') {
    if (!p.ends_at) throw new ApiError(409, 'not_ending', `@${p.handle} has not been given notice.`);
    await env.DB.prepare('UPDATE partners SET ends_at = NULL WHERE id = ?').bind(p.id).run();
  }
  else if (body.do === 'restore') { await env.DB.prepare("UPDATE partners SET status = 'active', ends_at = NULL WHERE id = ?").bind(p.id).run(); await givePro(env, p); }
  else if (body.do === 'rate') {
    const rate = Number(body.rate), months = body.months === undefined ? p.months : Number(body.months);
    if (!(rate >= 0 && rate <= 100) || !(Number.isInteger(months) && months >= 0)) throw new ApiError(400, 'bad_request', 'A rate is 0 to 100, and months a whole number (0: no end).');
    await env.DB.prepare('UPDATE partners SET rate = ?, months = ? WHERE id = ?').bind(rate, months, p.id).run();
  } else throw new ApiError(400, 'bad_request', 'approve, decline, remove, restore, rate, release, by-hand or returned.');
  return { ok: true };
}
