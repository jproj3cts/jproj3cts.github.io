import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addMonths, partnersDaily, programme } from '../src/partners.js';
import { API, call, send, signedIn, withPlan } from './helpers.js';

// The partner programme from end to end against a stand-in for Stripe and Resend.

const DAY = 86400000, OPS = { Authorization: `Bearer ${env.OPS_TOKEN}` };
const PRICES = { pro_monthly: ['price_pm', 999, 'month'], pro_yearly: ['price_py', 9900, 'year'], team_monthly: ['price_tm', 999, 'month'] };
const priceObj = (key) => ({ id: PRICES[key][0], lookup_key: key, unit_amount: PRICES[key][1], currency: 'gbp', recurring: { interval: PRICES[key][2] } });
let S, mails, calls, fail;
function fake() {
  S = { subs: {}, invoices: {}, intents: {}, charges: {}, disputes: {}, sessions: {}, accounts: {}, transfers: [], keys: new Map() };
  mails = []; calls = []; fail = null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const url = new URL(String(input)), method = init.method || 'GET';
    const ok = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.host === 'api.resend.com') { mails.push(JSON.parse(init.body)); return ok({ id: 'm' }); }
    const body = init.body ? new URLSearchParams(String(init.body)) : null, p = url.pathname.replace('/v1', '');
    calls.push({ method, path: p, body, key: (init.headers || {})['Idempotency-Key'] });
    if (fail) { const f = fail(method, p); if (f === 'network') throw new TypeError('network'); if (f) return ok({ error: { message: f[1] } }, f[0]); }
    if (p === '/prices') return ok({ data: Object.keys(PRICES).map(priceObj) });
    if (p === '/coupons/FOLLOW20') return ok({ id: 'FOLLOW20', valid: true, percent_off: 20, duration: 'once' });
    if (p === '/checkout/sessions' && method === 'POST') return ok({ id: 'cs_new', url: 'https://checkout.stripe.com/c/pay/cs_new' });
    if (p === '/accounts') { const id = 'acct_' + (Object.keys(S.accounts).length + 1); S.accounts[id] = { id, capabilities: { transfers: 'inactive' }, payouts_enabled: false }; return ok(S.accounts[id]); }
    if (p === '/account_links') return ok({ url: 'https://connect.stripe.com/setup/e/' + body.get('account') });
    if (/^\/accounts\/\w+\/login_links$/.test(p)) return ok({ url: 'https://connect.stripe.com/express/x' });
    if (p === '/transfers' && method === 'GET') return ok({ data: S.transfers.filter((t) => t.transfer_group === url.searchParams.get('transfer_group')) });
    if (p === '/transfers') {
      const key = (init.headers || {})['Idempotency-Key'];
      if (S.keys.has(key)) return ok(S.keys.get(key));
      const t = { id: 'tr_' + (S.transfers.length + 1), amount: Number(body.get('amount')), destination: body.get('destination'), transfer_group: body.get('transfer_group') };
      S.transfers.push(t); S.keys.set(key, t);
      if (fail && fail('AFTER', p) === 'network') throw new TypeError('network');
      return ok(t);
    }
    const m = p.match(/^\/(subscriptions|invoices|payment_intents|charges|disputes|accounts|checkout\/sessions)\/(\w+)$/);
    const o = m && S[{ subscriptions: 'subs', payment_intents: 'intents', 'checkout/sessions': 'sessions' }[m[1]] || m[1]][m[2]];
    if (!o) return ok({ error: { message: 'no such thing' } }, 404);
    if (method === 'POST' && body) for (const [k, v] of body) { const mk = k.match(/^metadata\[(\w+)\]$/); if (mk) o.metadata[mk[1]] = v; }
    return ok(o);
  });
}
const was = {};
beforeEach(async () => {
  for (const k of ['PARTNERS_ON', 'PARTNER_COUPON', 'PARTNER_RATE', 'PARTNER_MONTHS', 'PARTNER_MAX_PAYOUT', 'PARTNER_PAYOUTS']) was[k] = env[k];
  Object.assign(env, { PARTNERS_ON: '1', PARTNER_RATE: '10', PARTNER_MONTHS: '0', PARTNER_PAYOUTS: 'stripe' });
  await env.AUTH.delete('partner:coupon'); await env.AUTH.delete('stripe:prices');
  // each test's partners are its own: the daily run looks at them all
  await env.DB.batch(['partner_payouts', 'partner_earnings', 'partner_subs', 'partner_referrals', 'partner_days', 'partner_todo', 'partners'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  fake();
});
afterEach(() => { Object.assign(env, was); vi.restoreAllMocks(); });

let evn = 0;
async function deliver(type, object) {
  const payload = JSON.stringify({ id: 'evt_p' + ++evn, type, data: { object } }), t = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('whsec_test'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return call('/stripe/webhook', { method: 'POST', origin: null, body: payload, headers: { 'Stripe-Signature': `t=${t},v1=${mac}` } });
}
const ops = (body) => call('/ops/partners', { method: 'POST', origin: null, headers: { ...OPS, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function partner(handle) {
  const s = await signedIn(handle);
  expect((await send('/v1/partner', 'POST', s.token, { handle, audience: 'Lasers', terms: true })).status).toBe(201);
  expect((await ops({ do: 'approve', handle })).status).toBe(200);
  const row = await env.DB.prepare('SELECT * FROM partners WHERE handle = ?').bind(handle).first();
  return { ...s, id: row.id, row };
}
const stats = async (s) => (await call('/v1/partner/stats', { token: s.token })).json();
const UA = { 'User-Agent': 'Mozilla/5.0 (iPhone) Instagram' };
const click = (path, ip = '1.2.3.4', ua = UA) => call(path, { origin: null, headers: { 'CF-Connecting-IP': ip, ...ua } });
const lastCheckout = () => calls.filter((c) => c.path === '/checkout/sessions' && c.method === 'POST').pop().body;

// a subscription through a partner's link, on a workspace (or a guest's, with none)
let subn = 0;
function makeSub(p, { ws, tag, guest, status = 'active', key = 'pro_monthly' } = {}) {
  const id = 'sub_p' + ++subn;
  return (S.subs[id] = { id, object: 'subscription', customer: 'cus_' + id, status, cancel_at_period_end: false, cancel_at: null,
    metadata: { partner: p.id, ...(tag ? { partner_post: tag } : {}), ...(ws ? { workspace_id: ws } : {}), ...(guest ? { guest: '1', plan: 'pro' } : {}) },
    items: { data: [{ id: 'si', quantity: 1, current_period_end: Math.floor((Date.now() + 30 * DAY) / 1000), price: priceObj(key) }] } });
}
let invn = 0;
function invoice(sub, { total = 1200, tax = 200, fee = 38, at = Date.now() } = {}) {
  const n = ++invn;
  S.charges['ch_' + n] = { id: 'ch_' + n, object: 'charge', amount: total, amount_refunded: 0, disputed: false, payment_intent: 'pi_' + n };
  S.intents['pi_' + n] = { id: 'pi_' + n, latest_charge: { ...S.charges['ch_' + n], balance_transaction: { id: 'txn', amount: total, fee, currency: 'gbp' } } };
  return (S.invoices['in_' + n] = { id: 'in_' + n, object: 'invoice', status: 'paid', amount_paid: total, total, total_excluding_tax: total - tax, status_transitions: { paid_at: Math.floor(at / 1000) },
    parent: { subscription_details: { subscription: sub.id } }, payments: { data: [{ status: 'paid', payment: { type: 'payment_intent', payment_intent: 'pi_' + n } }] } });
}
const pay = async (sub, o) => { const i = invoice(sub, o); expect((await deliver('invoice.paid', i)).status).toBe(200); return i; };
const chargeOf = (i) => S.charges[i.id.replace('in_', 'ch_')];

describe('joining', () => {
  it('apply, checked by the owner, approved with a button in the email, with free JEKrayPro', async () => {
    const s = await signedIn('Ada');
    const r = await send('/v1/partner', 'POST', s.token, { handle: 'https://www.instagram.com/Ada.Optics/?hl=en', audience: '<b>Lasers</b>', terms: true });
    expect(r.status).toBe(201);
    const { partner: p } = await r.json();
    expect(p).toMatchObject({ status: 'applied', handle: 'ada.optics', link: null, rate: 10, months: 0 });
    expect(p.check_code).toMatch(/^\d{6}$/);
    expect(mails[0].to).toEqual(['support@jeksys.net']);
    expect(mails[0].text).toContain(p.check_code);
    expect(mails[0].html).not.toContain('<b>Lasers');
    const path = mails[0].text.match(/https:\/\/api\.jeksys\.net(\/partners\/decide\/\S+)/)[1];
    // opening it (a mail scanner does) decides nothing
    const look = await call(path, { origin: null });
    expect(look.status).toBe(200);
    expect(await look.text()).toContain('&#60;b&#62;Lasers');
    expect((await (await call('/v1/partner', { token: s.token })).json()).partner.status).toBe('applied');
    // a wrong token shows nothing of theirs
    const wrong = await call(path.slice(0, -4) + '0000', { origin: null });
    expect(wrong.status).toBe(410);
    expect(await wrong.text()).not.toContain('Ada');
    const yes = await call(path, { method: 'POST', origin: 'null', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'do=approve' });
    expect(yes.status).toBe(200);
    expect((await (await call('/v1/partner', { token: s.token })).json()).partner).toMatchObject({ status: 'active', link: 'https://jeksys.net/r/ada.optics' });
    expect(mails[1].to).toEqual([s.user.email]);
    const me = await (await call('/v1/me', { token: s.token })).json();
    expect(me.workspaces[0]).toMatchObject({ active: true, plan: { billing: false } });
    // used once
    expect((await call(path, { method: 'POST', origin: 'null', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'do=decline' })).status).toBe(410);
  });

  it('needs a name, the terms, an account and an open programme; one partner a name', async () => {
    const s = await signedIn();
    expect((await send('/v1/partner', 'POST', null, { handle: 'x1', terms: true })).status).toBe(401);
    expect((await send('/v1/partner', 'POST', s.token, { handle: 'bad name!', terms: true })).status).toBe(400);
    expect((await send('/v1/partner', 'POST', s.token, { handle: 'fine' })).status).toBe(400);
    await partner('taken_one');
    expect((await send('/v1/partner', 'POST', s.token, { handle: '@Taken_One', terms: true })).status).toBe(409);
    env.PARTNERS_ON = '';
    expect((await send('/v1/partner', 'POST', s.token, { handle: 'fine', terms: true })).status).toBe(503);
    expect(await (await call('/v1/partners/programme')).json()).toEqual({ open: false });
  });

  it('two people applying for one name: only one can be approved', async () => {
    const a = await signedIn(), b = await signedIn();
    for (const s of [a, b]) await send('/v1/partner', 'POST', s.token, { handle: 'same', terms: true });
    expect((await ops({ do: 'approve', handle: 'same' })).status).toBe(409);
    const id = (await env.DB.prepare('SELECT id FROM partners WHERE user_id = ?').bind(b.user.id).first()).id;
    expect((await ops({ do: 'approve', handle: id })).status).toBe(200);
    expect((await ops({ do: 'approve', handle: 'same' })).status).toBe(409);
    expect((await (await call('/v1/partner', { token: b.token })).json()).partner.status).toBe('active');
  });

  it('a paid subscription is left alone by the free one', async () => {
    const s = await signedIn();
    await withPlan(s.workspaceId);
    await send('/v1/partner', 'POST', s.token, { handle: 'payer', terms: true });
    await ops({ do: 'approve', handle: 'payer' });
    expect((await env.DB.prepare('SELECT stripe_customer FROM subscriptions WHERE workspace_id = ?').bind(s.workspaceId).first()).stripe_customer).toBe('cus_test');
  });

  it('/ops needs its token', async () => {
    expect((await call('/ops/partners', { origin: null })).status).toBe(404);
    const pre = await call('/ops/partners', { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    const other = await call('/v1/me', { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'GET' } });
    expect(other.headers.get('Access-Control-Allow-Headers')).not.toContain('Authorization');
    const list = await call('/ops/partners', { origin: null, headers: OPS });
    expect((await list.json()).by).toMatch(/^(hand|stripe)$/);
    expect((await call('/ops/partners', { method: 'POST', origin: null, body: '{}' })).status).toBe(404);
  });
});

describe('the link', () => {
  it('counts a visitor once a day, by post, and opens JEKray’s plans with the partner’s name', async () => {
    const p = await partner('clicky');
    const r = await click('/r/Clicky/Laser-Reel');
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe('https://jeksys.net/jek/tools/jekray.html?ref=clicky&refpost=laser-reel&src=p-clicky#pro');
    await click('/r/clicky/laser-reel');
    await click('/r/clicky', '5.6.7.8');
    await click('/r/clicky', '9.9.9.9', { 'User-Agent': 'facebookexternalhit/1.1' });
    const st = await stats(p);
    expect(st.totals.clicks).toBe(2);
    expect(st.posts.map((x) => [x.post, x.clicks]).sort()).toEqual([['', 1], ['laser-reel', 1]]);
    expect(st.days).toHaveLength(90);
    expect(st.days.at(-1).clicks).toBe(2);
    // no address is kept, and the hashes and salt go the next day
    const seen = await env.DB.prepare('SELECT * FROM partner_seen').all();
    expect(JSON.stringify(seen.results)).not.toContain('1.2.3.4');
    await partnersDaily(env, Date.now() + DAY);
    expect((await env.DB.prepare('SELECT (SELECT COUNT(*) FROM partner_seen) + (SELECT COUNT(*) FROM partner_salts) AS n').first()).n).toBe(0);
  });

  it('no one’s name, a partner who left, or a closed programme still opens JEKray, with no credit', async () => {
    await partner('gone');
    await ops({ do: 'remove', handle: 'gone' });
    for (const path of ['/r/nobody', '/r/gone', '/r/%3Cscript%3E']) expect((await click(path)).headers.get('Location')).toBe('https://jeksys.net/jek/tools/jekray.html');
    await partner('open');
    env.PARTNERS_ON = '';
    expect((await click('/r/open')).headers.get('Location')).toBe('https://jeksys.net/jek/tools/jekray.html');
  });

  it('made-up post names cannot fill the table', async () => {
    const p = await partner('tagged');
    await env.DB.batch(Array.from({ length: 200 }, (_, i) => env.DB.prepare('INSERT INTO partner_days (partner_id, day, tag, clicks) VALUES (?, ?, ?, 1)').bind(p.id, '2026-01-01', 't' + i)));
    await click('/r/tagged/one-more');
    await click('/r/tagged/t5', '2.2.2.2');
    const { results } = await env.DB.prepare("SELECT tag FROM partner_days WHERE partner_id = ? AND day != '2026-01-01'").bind(p.id).all();
    expect(results.map((r) => r.tag).sort()).toEqual(['', 't5']);
  });
});

describe('credit', () => {
  it('a new account is the partner’s who sent it, once; not an old one, nor their own', async () => {
    const p = await partner('first'), q = await partner('second'), s = await signedIn();
    const refer = async (token, ref) => (await (await send('/v1/me/referral', 'POST', token, { ref, post: 'reel' })).json()).credited;
    expect(await refer(s.token, 'first')).toBe(true);
    expect(await refer(s.token, 'second')).toBe(false);
    expect(await refer(p.token, 'first')).toBe(false);
    const old = await signedIn();
    await env.DB.prepare('UPDATE users SET created_at = ? WHERE id = ?').bind(Date.now() - 2 * DAY, old.user.id).run();
    expect(await refer(old.token, 'first')).toBe(false);
    expect((await stats(p)).totals.signups).toBe(1);
    expect((await stats(q)).totals.signups).toBe(0);
    // and a later checkout is theirs, whoever's link was followed that day
    await send('/v1/billing/checkout', 'POST', s.token, { plan: 'pro', interval: 'month', ref: 'second' });
    expect(lastCheckout().get('subscription_data[metadata][partner]')).toBe(p.id);
    expect(lastCheckout().get('subscription_data[metadata][partner_post]')).toBe('reel');
  });

  it('checkout takes the followers’ discount off a monthly plan, in place of the code box', async () => {
    env.PARTNER_COUPON = 'FOLLOW20';
    const p = await partner('deal');
    expect(await (await call('/v1/referral/deal')).json()).toEqual({ handle: 'deal', discount: { percent: 20, months: 1 } });
    await send('/v1/billing/checkout', 'POST', null, { plan: 'pro', interval: 'month', ref: 'deal', refpost: 'x' });
    let b = lastCheckout();
    expect(b.get('discounts[0][coupon]')).toBe('FOLLOW20');
    expect(b.get('allow_promotion_codes')).toBe(null);
    expect(b.get('subscription_data[metadata][partner]')).toBe(p.id);
    await send('/v1/billing/checkout', 'POST', null, { plan: 'pro', interval: 'year', ref: 'deal' });
    b = lastCheckout();
    expect(b.get('discounts[0][coupon]')).toBe(null);
    expect(b.get('allow_promotion_codes')).toBe('true');
    expect(b.get('subscription_data[metadata][partner]')).toBe(p.id);
  });

  it('no credit for a partner’s own checkout, or someone who has paid before; and a checkout that names no partner is as it was', async () => {
    env.PARTNER_COUPON = 'FOLLOW20';
    const p = await partner('selfie'), s = await signedIn();
    await send('/v1/billing/checkout', 'POST', p.token, { plan: 'pro', interval: 'month', ref: 'selfie' });
    expect(lastCheckout().get('subscription_data[metadata][partner]')).toBe(null);
    expect(lastCheckout().get('allow_promotion_codes')).toBe('true');
    await withPlan(s.workspaceId, 'canceled');
    await send('/v1/billing/checkout', 'POST', s.token, { plan: 'pro', interval: 'month', ref: 'selfie' });
    expect(lastCheckout().get('subscription_data[metadata][partner]')).toBe(null);
    await send('/v1/billing/checkout', 'POST', null, { plan: 'pro', interval: 'month', ref: 'nobody' });
    expect(lastCheckout().get('allow_promotion_codes')).toBe('true');
  });

  it('Stripe not answering about the coupon does not stop a sale', async () => {
    env.PARTNER_COUPON = 'FOLLOW20';
    await partner('sturdy');
    fail = (m, p) => p.startsWith('/coupons') && [500, 'down'];
    expect((await send('/v1/billing/checkout', 'POST', null, { plan: 'pro', interval: 'month', ref: 'sturdy' })).status).toBe(200);
    expect(lastCheckout().get('allow_promotion_codes')).toBe('true');
  });
});

describe('earning', () => {
  it('10% of what is received, less tax and the card fee, each payment once', async () => {
    const p = await partner('earner'), s = await signedIn(), sub = makeSub(p, { ws: s.workspaceId, tag: 'reel' });
    const i = await pay(sub);                                      // £12.00, £2.00 of it tax, 38p fee: 10% of £9.62
    await deliver('invoice.payment_succeeded', i);
    let st = await stats(p);
    expect(st.totals).toMatchObject({ subscribers: 1, active: 1, earned: 96, waiting: 96, paid: 0 });
    expect(st.posts.find((x) => x.post === 'reel')).toMatchObject({ subs: 1, earned: 96 });
    expect(st.days.at(-1)).toMatchObject({ subs: 1, earned: 96 });
    await pay(sub);
    st = await stats(p);
    expect(st.totals.earned).toBe(192);
    // the page is told nothing of who
    expect(JSON.stringify(st)).not.toMatch(/sub_|cus_|in_\d|example\.com/);
  });

  it('refunds and lost disputes take it back; a dispute won gives it again', async () => {
    const p = await partner('refunds'), s = await signedIn(), sub = makeSub(p, { ws: s.workspaceId });
    const c = chargeOf(await pay(sub, { total: 1000, tax: 0, fee: 0 }));   // 100p
    c.amount_refunded = 250;
    await deliver('charge.refunded', c);
    expect((await stats(p)).totals).toMatchObject({ earned: 75, taken_back: 25, refunds: 1 });
    const d = (S.disputes.dp_1 = { id: 'dp_1', object: 'dispute', charge: c.id, payment_intent: c.payment_intent, status: 'needs_response' });
    await deliver('charge.dispute.created', d);
    expect((await stats(p)).totals).toMatchObject({ earned: 0, taken_back: 100, refunds: 1 });
    expect((await stats(p)).posts.reduce((n, r) => n + r.taken_back, 0)).toBe(100);
    d.status = 'won';
    await deliver('charge.dispute.closed', d);
    expect((await stats(p)).totals.earned).toBe(75);
  });

  it('stops after the months agreed, each payment of them counted', async () => {
    env.PARTNER_MONTHS = '12'; env.PARTNER_RATE = '30';
    const p = await partner('yearlong'), s = await signedIn(), sub = makeSub(p, { ws: s.workspaceId }), t0 = Date.UTC(2026, 0, 31, 12);
    env.PARTNER_RATE = '5';                                        // a later change is not theirs
    for (let i = 0; i < 14; i++) await pay(sub, { total: 1000, tax: 0, fee: 0, at: addMonths(t0, i) });
    expect((await stats(p)).totals.earned).toBe(12 * 300);
    expect(new Date(addMonths(t0, 1)).toISOString()).toBe('2026-02-28T12:00:00.000Z');
  });

  it('a new rate is for new subscriptions; those already brought keep theirs', async () => {
    const p = await partner('rated'), a = await signedIn(), b = await signedIn(), old = makeSub(p, { ws: a.workspaceId });
    await pay(old, { total: 1000, tax: 0, fee: 0 });
    expect((await ops({ do: 'rate', handle: 'rated', rate: 30, months: 12 })).status).toBe(200);
    await pay(old, { total: 1000, tax: 0, fee: 0 });
    expect((await stats(p)).totals.earned).toBe(200);
    await pay(makeSub(p, { ws: b.workspaceId }), { total: 1000, tax: 0, fee: 0 });
    expect((await stats(p)).totals.earned).toBe(500);
    expect((await ops({ do: 'rate', handle: 'rated', rate: 130 })).status).toBe(400);
  });

  it('a guest who pays: credited, and counted as a sign-up; the partner themselves earns nothing', async () => {
    const p = await partner('guests');
    const guest = async (email) => {
      const sub = makeSub(p, { guest: true, tag: 'g' });
      await pay(sub, { total: 1000, tax: 0, fee: 0 });
      const cs = (S.sessions['cs_' + sub.id] = { id: 'cs_' + sub.id, object: 'checkout.session', status: 'complete', metadata: { guest: '1', plan: 'pro' }, customer_details: { email }, subscription: sub.id });
      expect((await deliver('checkout.session.completed', cs)).status).toBe(200);
      expect(sub.metadata.workspace_id).toBeTruthy();
      expect(sub.metadata.partner).toBe(p.id);
      return sub;
    };
    await guest('brand.new@example.com');
    expect((await stats(p)).totals).toMatchObject({ signups: 1, subscribers: 1, earned: 100 });
    await env.DB.prepare("UPDATE users SET email = 'the.partner@example.com' WHERE id = ?").bind(p.user.id).run();
    const own = await guest('the.partner@example.com');
    expect((await stats(p)).totals).toMatchObject({ signups: 1, subscribers: 1, earned: 100 });
    await pay(own, { total: 1000, tax: 0, fee: 0 });
    expect((await stats(p)).totals.earned).toBe(100);
  });

  it('what Stripe would not say is worked out the next day, and never holds up the plan', async () => {
    const p = await partner('later'), s = await signedIn(), sub = makeSub(p, { ws: s.workspaceId });
    fail = (m, path) => path.startsWith('/payment_intents') && [403, 'the key may not read this'];
    await pay(sub, { total: 1000, tax: 0, fee: 0 });
    expect((await (await call('/v1/me', { token: s.token })).json()).workspaces[0].active).toBe(true);
    expect((await stats(p)).totals.earned).toBe(0);
    expect((await (await call('/ops/partners', { origin: null, headers: OPS })).json()).todo).toHaveLength(1);
    fail = null;
    await partnersDaily(env);
    expect((await stats(p)).totals.earned).toBe(100);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM partner_todo').first()).n).toBe(0);
  });

  it('a subscription with no partner is none of this module’s business', async () => {
    const s = await signedIn(), sub = makeSub({ id: 'x' }, { ws: s.workspaceId });
    delete sub.metadata.partner;
    calls.length = 0;
    await pay(sub);
    expect(calls.map((c) => c.path)).toEqual([`/subscriptions/${sub.id}`]);
  });
});

describe('payouts', () => {
  const FIRST = Date.UTC(2027, 2, 1, 3, 17), PAST = Date.UTC(2027, 0, 5);
  async function owed(handle, total = 30000, at = PAST) {
    const p = await partner(handle), s = await signedIn(), sub = makeSub(p, { ws: s.workspaceId });
    const i = await pay(sub, { total, tax: 0, fee: 0, at });
    return { ...p, invoice: i, sub };
  }
  async function banked(p) {
    const r = await send('/v1/partner/bank', 'POST', p.token, { country: 'GB' });
    expect((await r.json()).url).toMatch(/^https:\/\/connect\.stripe\.com\/setup/);
    const a = S.accounts[(await env.DB.prepare('SELECT stripe_account FROM partners WHERE id = ?').bind(p.id).first()).stripe_account];
    a.capabilities.transfers = 'active'; a.payouts_enabled = true;
    return a;
  }

  it('bank details go to Stripe; then the month’s commission is paid, once, with an email', async () => {
    const p = await owed('paid');
    expect((await (await call('/v1/partner', { token: p.token })).json()).partner.bank).toBe('none');
    const a = await banked(p);
    expect((await (await call('/v1/partner', { token: p.token })).json()).partner.bank).toBe('ready');
    expect((await (await send('/v1/partner/stripe', 'POST', p.token)).json()).url).toContain('express');
    mails.length = 0;
    await partnersDaily(env, FIRST);
    await partnersDaily(env, FIRST + DAY);
    expect(S.transfers).toMatchObject([{ amount: 3000, destination: a.id }]);
    expect(mails.map((m) => m.to[0]).sort()).toEqual([p.user.email, 'support@jeksys.net'].sort());
    expect((await stats(p)).totals).toMatchObject({ earned: 3000, paid: 3000, waiting: 0 });
  });

  it('not before the wait for refunds, nor under the least, nor without bank details (which they are told once)', async () => {
    const young = await owed('young', 30000, FIRST - 10 * DAY), small = await owed('small', 10000), none = await owed('nobank');
    await banked(young); await banked(small);
    mails.length = 0;
    await partnersDaily(env, FIRST); await partnersDaily(env, FIRST + DAY);
    expect(S.transfers).toEqual([]);
    expect(mails.map((m) => m.to[0])).toEqual([none.user.email]);
    // past the first days of a month nothing new is drawn up
    await banked(none);
    await partnersDaily(env, FIRST + 10 * DAY);
    expect(S.transfers).toEqual([]);
  });

  it('a transfer whose answer was lost is found, not sent twice', async () => {
    const p = await owed('lost');
    await banked(p);
    fail = (m) => (m === 'AFTER' ? 'network' : null);
    await partnersDaily(env, FIRST);
    expect(S.transfers).toHaveLength(1);
    fail = null; S.keys.clear();                                   // Stripe has forgotten the key by then
    await partnersDaily(env, FIRST + DAY);
    expect(S.transfers).toHaveLength(1);
    expect((await stats(p)).totals.paid).toBe(3000);
  });

  it('refused (too little in the Stripe balance): tried again the next day under a new key', async () => {
    const p = await owed('poor');
    await banked(p);
    fail = (m, path) => m === 'POST' && path === '/transfers' && [400, 'insufficient funds'];
    await partnersDaily(env, FIRST);
    expect((await env.DB.prepare('SELECT status, error FROM partner_payouts').first())).toEqual({ status: 'due', error: 'insufficient funds' });
    fail = null;
    await partnersDaily(env, FIRST + 20 * DAY);
    expect(S.transfers).toHaveLength(1);
    const keys = calls.filter((c) => c.method === 'POST' && c.path === '/transfers').map((c) => c.key);
    expect(new Set(keys).size).toBe(2);
  });

  it('over the limit waits for the owner; and one can be paid by hand', async () => {
    env.PARTNER_MAX_PAYOUT = '2500';
    const p = await owed('big'), q = await owed('hand');
    await banked(p); await banked(q);
    await partnersDaily(env, FIRST);
    expect(S.transfers).toEqual([]);
    const { payouts } = await (await call('/ops/partners', { origin: null, headers: OPS })).json();
    expect((await ops({ do: 'release', payout: payouts.find((x) => x.handle === 'big').id })).status).toBe(200);
    expect((await ops({ do: 'by-hand', payout: payouts.find((x) => x.handle === 'hand').id })).status).toBe(200);
    await partnersDaily(env, FIRST + DAY);
    expect(S.transfers).toHaveLength(1);
    expect((await stats(q)).totals.paid).toBe(3000);
    expect((await ops({ do: 'by-hand', payout: payouts[0].id })).status).toBe(409);
  });

  it('a refund after the payout comes off the next one', async () => {
    const p = await owed('clawback');
    await banked(p);
    await partnersDaily(env, FIRST);
    const c = chargeOf(p.invoice); c.amount_refunded = c.amount;
    await deliver('charge.refunded', c);
    expect((await stats(p)).totals).toMatchObject({ earned: 0, waiting: 0 });
    await pay(p.sub, { total: 50000, tax: 0, fee: 0, at: PAST + 5 * DAY });       // 5000 less the 3000 paid
    await partnersDaily(env, Date.UTC(2027, 3, 1, 3, 17));
    expect(S.transfers.map((t) => t.amount)).toEqual([3000, 2000]);
  });

  it('by hand: the owner is emailed what to pay, with a button that marks it paid; Stripe sends nothing', async () => {
    env.PARTNER_PAYOUTS = 'hand';
    const p = await owed('byhand'), small = await owed('small2', 10000);
    expect((await send('/v1/partner/bank', 'POST', p.token, { country: 'GB' })).status).toBe(409);
    expect((await stats(p)).next.by).toBe('hand');
    mails.length = 0;
    await partnersDaily(env, FIRST); await partnersDaily(env, FIRST + DAY);
    expect(mails.map((m) => m.to[0]).sort()).toEqual([p.user.email, 'support@jeksys.net'].sort());
    const ask = mails.find((m) => m.to[0] === 'support@jeksys.net');
    expect(ask.subject).toBe('Pay @byhand £30.00');
    expect(mails.find((m) => m.to[0] === p.user.email).text).toContain('sort code');
    // not marked: asked again the next week
    await partnersDaily(env, FIRST + 7 * DAY);
    expect(mails).toHaveLength(3);
    const path = ask.text.match(/https:\/\/api\.jeksys\.net(\/partners\/paid\/\S+)/)[1];
    expect((await call(path.slice(0, -4) + '0000', { method: 'POST', origin: 'null' })).status).toBe(404);
    expect((await call(path, { origin: null })).status).toBe(200);
    expect((await stats(p)).totals.paid).toBe(0);                  // opening it marks nothing
    expect((await call(path, { method: 'POST', origin: 'null' })).status).toBe(200);
    await call(path, { method: 'POST', origin: 'null' });
    expect((await stats(p)).totals).toMatchObject({ paid: 3000, waiting: 0 });
    expect(mails).toHaveLength(4);
    expect((await stats(small)).totals.waiting).toBe(1000);
    expect(calls.some((c) => /^\/(accounts|transfers)/.test(c.path))).toBe(false);
  });

  it('a partner the owner ends is given 30 days’ notice by email, then closed, and is still paid what they earned', async () => {
    const p = await owed('ended');
    await banked(p);
    mails.length = 0;
    const res = await ops({ do: 'end', handle: 'ended' });
    expect(res.status).toBe(200);
    expect((await res.json()).ends_at).toBeGreaterThan(Date.now() + 29 * DAY);
    const notice = mails.find((m) => m.to[0] === p.user.email);
    expect(notice.subject).toBe('Your JEKray partnership is coming to an end');
    expect(notice.text).toContain('30 days');
    // during the notice nothing changes
    expect((await (await call('/v1/me', { token: p.token })).json()).workspaces[0].active).toBe(true);
    expect((await click('/r/ended')).headers.get('Location')).not.toBe('https://jeksys.net/jek/tools/jekray.html');
    expect((await ops({ do: 'end', handle: 'ended' })).status).toBe(409);
    // the notice can be taken back, and given again
    expect((await ops({ do: 'keep', handle: 'ended' })).status).toBe(200);
    expect((await ops({ do: 'keep', handle: 'ended' })).status).toBe(409);
    expect((await ops({ do: 'end', handle: 'ended' })).status).toBe(200);
    const listed = (await (await call('/ops/partners', { origin: null, headers: OPS })).json()).partners.find((x) => x.handle === 'ended');
    expect(listed.ends_at).toBeGreaterThan(Date.now());
    // on the day (FIRST is after it) the daily run closes them; what they earned is still paid
    await partnersDaily(env, FIRST);
    expect((await env.DB.prepare('SELECT status, ends_at FROM partners WHERE handle = ?').bind('ended').first())).toEqual({ status: 'closed', ends_at: null });
    expect((await (await call('/v1/me', { token: p.token })).json()).workspaces[0].active).toBe(false);
    expect((await click('/r/ended')).headers.get('Location')).toBe('https://jeksys.net/jek/tools/jekray.html');
    expect(S.transfers).toHaveLength(1);
    expect((await call('/v1/partner/stats', { token: p.token })).status).toBe(200);
  });

  it('someone who leaves is still paid what they earned; someone removed is not', async () => {
    const p = await owed('leaver'), q = await owed('cheat');
    await banked(p); await banked(q);
    expect((await call('/v1/partner', { method: 'DELETE', token: p.token })).status).toBe(200);
    expect((await (await call('/v1/me', { token: p.token })).json()).workspaces[0].active).toBe(false);
    await ops({ do: 'remove', handle: 'cheat' });
    await partnersDaily(env, FIRST);
    expect(S.transfers).toHaveLength(1);
    expect((await call('/v1/partner/stats', { token: q.token })).status).toBe(403);
  });
});

describe('privacy', () => {
  it('a partner’s numbers and bank are their own', async () => {
    await partner('private');
    const s = await signedIn();
    expect((await call('/v1/partner/stats', { token: s.token })).status).toBe(403);
    expect((await call('/v1/partner/stats')).status).toBe(401);
    expect((await send('/v1/partner/bank', 'POST', s.token, { country: 'GB' })).status).toBe(403);
    expect((await send('/v1/partner/bank', 'POST', (await partner('abroad')).token, { country: 'XX' })).status).toBe(400);
  });

  it('deleting an account takes the referral and the names; the totals and money records stay', async () => {
    const p = await partner('deleted'), s = await signedIn();
    await send('/v1/me/referral', 'POST', s.token, { ref: 'deleted' });
    const sub = makeSub(p, { ws: s.workspaceId });
    await pay(sub, { total: 1000, tax: 0, fee: 0 });
    fail = (m, path) => null;
    expect((await call('/v1/me', { method: 'DELETE', token: s.token, body: JSON.stringify({ confirm: 'delete my account' }), headers: { 'Content-Type': 'application/json' } })).status).toBe(200);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM partner_referrals WHERE user_id = ?').bind(s.user.id).first()).n).toBe(0);
    expect((await env.DB.prepare('SELECT workspace_id FROM partner_subs WHERE subscription = ?').bind(sub.id).first()).workspace_id).toBe(null);
    expect((await stats(p)).totals).toMatchObject({ signups: 1, earned: 100 });
    expect((await call('/v1/me', { method: 'DELETE', token: p.token, body: JSON.stringify({ confirm: 'delete my account' }), headers: { 'Content-Type': 'application/json' } })).status).toBe(200);
    const row = await env.DB.prepare('SELECT handle, audience, status FROM partners WHERE id = ?').bind(p.id).first();
    expect(row).toEqual({ handle: 'deleted-' + p.id, audience: '', status: 'closed' });
  });

  it('the numbers in wrangler.toml', () => {
    expect(programme({})).toEqual({ rate: 30, months: 12, hold_days: 30, min_payout: 2000 });
  });
});
