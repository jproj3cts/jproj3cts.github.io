// jek-api: accounts, workspaces and cloud benches for JEKray.
// The app (https://jeksys.net) is the only browser caller; see README.md.

import { checkOrigin, corsHeaders, preflight } from './http.js';
import { overLimit, readCapped } from './limits.js';
import { purgeOrcid } from './orcid.js';
import { Router } from './router.js';
import { deleteAccount } from './account.js';
import { callback, emailCode, emailLink, emailStart, start, unlink } from './auth.js';
import { passwordSignIn, removePassword, setPassword } from './passwords.js';
import * as B from './benches.js';
import { exportAll } from './export.js';
import * as I from './institutions.js';
import * as F from './files.js';
import * as P from './parts.js';
import * as R from './partners.js';
import * as L from './links.js';
import * as Labs from './labs.js';
import * as K from './packs.js';
import * as T from './teams.js';
import * as U from './usage.js';
import { opsUsers } from './opsusers.js';
import { purgeTasters, tasters, useTaster } from './tasters.js';
import { exercises, solveExercise } from './exercises.js';
import { remind } from './remind.js';
import { checkCode, sendCode, verify as verifyAcademic } from './academic.js';
import { cancelAtPeriodEnd, checkout, checkoutReturn, portal, priceList, quickCheckout, switchInterval, webhook } from './billing.js';
import { clearCookie, currentUser, endSession, listSessions, requireUser } from './sessions.js';
import { requestQuote } from './quotes.js';
import { me, patchMe } from './users.js';
import { deleteAvatar, getAvatar, putAvatar } from './avatars.js';
import { ApiError, errorResponse, json } from './util.js';

const VERSION = '0.1.0';
// any request but a bench's (B.BENCH_BODY) or a pack's to sign
const MAX_BODY = 2 * 1024 * 1024 + 256 * 1024;

async function purgeExpired(env) {
  const t = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(t),
    env.DB.prepare('DELETE FROM email_codes WHERE expires_at <= ?').bind(t),
    env.DB.prepare('DELETE FROM signin_codes WHERE expires_at <= ?').bind(t),
    env.DB.prepare('DELETE FROM password_fails WHERE until <= ?').bind(t),
    env.DB.prepare('DELETE FROM email_sends WHERE at <= ?').bind(t - 24 * 60 * 60 * 1000),
    env.DB.prepare('DELETE FROM oauth_states WHERE expires_at <= ?').bind(t),
    env.DB.prepare('DELETE FROM pack_domain_checks WHERE expires_at <= ?').bind(t),   // a team's domain not verified in 7 days
  ]);
}

const router = new Router()
  .on('GET', '/v1/health', async (req, env) => {
    await env.DB.prepare('SELECT 1').first();
    return json({ ok: true, version: VERSION });
  })
  .on('GET', '/v1/me', async (req, env, ctx) => json(await me(env, await requireUser(req, env, ctx))))
  .on('PATCH', '/v1/me', async (req, env, ctx) => json(await patchMe(req, env, await requireUser(req, env, ctx))))
  .on('PUT', '/v1/me/avatar', async (req, env, ctx) => json(await putAvatar(req, env, await requireUser(req, env, ctx))))
  .on('DELETE', '/v1/me/avatar', async (req, env, ctx) => json(await deleteAvatar(env, await requireUser(req, env, ctx))))
  .on('GET', '/v1/users/:u/avatar', async (req, env, ctx, { u }) => getAvatar(env, await requireUser(req, env, ctx), u))
  .on('DELETE', '/v1/me', async (req, env, ctx) => {
    const out = await deleteAccount(req, env, await requireUser(req, env, ctx));
    ctx.setCookie = clearCookie();
    return json(out);
  })
  .on('DELETE', '/v1/me/identities/:provider', async (req, env, ctx, params) => {
    await unlink(req, env, ctx, params, await requireUser(req, env, ctx));
    return json({ ok: true });
  })
  .on('GET', '/v1/me/sessions', async (req, env, ctx) =>
    json({ sessions: await listSessions(env, await requireUser(req, env, ctx), ctx) }),
  )
  .on('DELETE', '/v1/me/sessions/:id', async (req, env, ctx, { id }) => {
    const user = await requireUser(req, env, ctx);
    await endSession(env, user, id);
    if (ctx.sessionHash.startsWith(id)) ctx.setCookie = clearCookie();
    return json({ ok: true });
  })
  .on('GET', '/v1/me/export', async (req, env, ctx) => {
    const user = await requireUser(req, env, ctx);
    return new Response(await exportAll(env, user), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="jek-files-${new Date().toISOString().slice(0, 10)}.zip"`,
      },
    });
  })
  // benches
  .on('GET', '/v1/workspaces/:w/benches', async (req, env, ctx, { w }) => json(await B.list(req, env, await requireUser(req, env, ctx), w)))
  .on('POST', '/v1/workspaces/:w/benches', async (req, env, ctx, { w }) =>
    json(await B.create(req, env, await requireUser(req, env, ctx), w), 201), { maxBody: B.BENCH_BODY },
  )
  .on('GET', '/v1/benches/:b', async (req, env, ctx, { b }) => {
    const out = await B.get(env, await requireUser(req, env, ctx), b);
    return json(out, 200, { ETag: `"${out.version}"` });
  })
  .on('PUT', '/v1/benches/:b', async (req, env, ctx, { b }) => {
    const out = await B.save(req, env, await requireUser(req, env, ctx), b);
    return json(out, 200, { ETag: `"${out.version}"` });
  }, { maxBody: B.BENCH_BODY })
  .on('POST', '/v1/benches/:b/lease', async (req, env, ctx, { b }) => json(await B.lease(req, env, await requireUser(req, env, ctx), b)))
  .on('DELETE', '/v1/benches/:b/lease', async (req, env, ctx, { b }) => json(await B.release(req, env, await requireUser(req, env, ctx), b)))
  .on('PATCH', '/v1/benches/:b', async (req, env, ctx, { b }) => json(await B.patch(req, env, await requireUser(req, env, ctx), b)))
  .on('DELETE', '/v1/benches/:b', async (req, env, ctx, { b }) => {
    await B.remove(env, await requireUser(req, env, ctx), b);
    return json({ ok: true });
  })
  .on('POST', '/v1/benches/:b/fork', async (req, env, ctx, { b }) => json(await B.fork(req, env, await requireUser(req, env, ctx), b), 201))
  .on('POST', '/v1/benches/:b/undelete', async (req, env, ctx, { b }) => json(await B.undelete(env, await requireUser(req, env, ctx), b)))
  .on('DELETE', '/v1/workspaces/:w/bin/:b', async (req, env, ctx, { w, b }) => {
    await B.purgeOne(env, await requireUser(req, env, ctx), w, b);
    return json({ ok: true });
  })
  .on('DELETE', '/v1/workspaces/:w/bin', async (req, env, ctx, { w }) => json(await B.emptyBin(req, env, await requireUser(req, env, ctx), w)))
  .on('PUT', '/v1/benches/:b/thumb', async (req, env, ctx, { b }) => json(await B.putThumb(req, env, await requireUser(req, env, ctx), b)))
  .on('GET', '/v1/benches/:b/thumb', async (req, env, ctx, { b }) => B.getThumb(env, await requireUser(req, env, ctx), b))
  .on('GET', '/v1/benches/:b/versions', async (req, env, ctx, { b }) => json(await B.versions(env, await requireUser(req, env, ctx), b)))
  .on('GET', '/v1/benches/:b/versions/:v', async (req, env, ctx, { b, v }) =>
    json(await B.version(env, await requireUser(req, env, ctx), b, v)),
  )
  .on('POST', '/v1/benches/:b/versions/:v/restore', async (req, env, ctx, { b, v }) =>
    json(await B.restore(env, await requireUser(req, env, ctx), b, v)),
  )
  // files in the folders (src/files.js): uploaded, uploaded again over, read
  .on('POST', '/v1/workspaces/:w/files', async (req, env, ctx, { w }) => json(await F.upload(req, env, await requireUser(req, env, ctx), w), 201))
  .on('PUT', '/v1/files/:f', async (req, env, ctx, { f }) => json(await F.replace(req, env, await requireUser(req, env, ctx), f)))
  .on('GET', '/v1/files/:f', async (req, env, ctx, { f }) => F.download(env, await requireUser(req, env, ctx), f))
  // My parts, read only for a release: each part is a project in a "My parts" folder now (migration 0023)
  .on('GET', '/v1/workspaces/:w/parts', async (req, env, ctx, { w }) => json(await P.list(env, await requireUser(req, env, ctx), w)))
  .on('POST', '/v1/workspaces/:w/parts', async () => { throw P.moved(); })
  .on('GET', '/v1/parts/:p', async (req, env, ctx, { p }) => json(await P.get(env, await requireUser(req, env, ctx), p)))
  .on('PATCH', '/v1/parts/:p', async () => { throw P.moved(); })
  .on('DELETE', '/v1/parts/:p', async (req, env, ctx, { p }) => {
    await P.remove(env, await requireUser(req, env, ctx), p);
    return json({ ok: true });
  })
  // share links: made with a plan, opened by anyone (src/links.js)
  .on('POST', '/v1/links', async (req, env, ctx) => json(await L.create(req, env, await requireUser(req, env, ctx)), 201))
  .on('GET', '/v1/links/:id', async (req, env, ctx, { id }) => json(await L.open(env, id)))
  .on('DELETE', '/v1/links/:id', async (req, env, ctx, { id }) => {
    await L.remove(env, await requireUser(req, env, ctx), id);
    return json({ ok: true });
  })
  .on('GET', '/v1/me/links', async (req, env, ctx) => json(await L.list(env, await requireUser(req, env, ctx))))
  // guided labs: kept in a teacher's account, opened by anyone once shared (src/labs.js)
  .on('POST', '/v1/labs', async (req, env, ctx) => json(await Labs.create(req, env, await requireUser(req, env, ctx)), 201), { maxBody: Labs.LAB_BODY })
  .on('GET', '/v1/labs/:id', async (req, env, ctx, { id }) => Labs.open(env, id, await currentUser(req, env, ctx)))
  .on('PUT', '/v1/labs/:id', async (req, env, ctx, { id }) => json(await Labs.replace(req, env, await requireUser(req, env, ctx), id)), { maxBody: Labs.LAB_BODY })
  .on('PATCH', '/v1/labs/:id', async (req, env, ctx, { id }) => json(await Labs.patch(req, env, await requireUser(req, env, ctx), id)))
  .on('DELETE', '/v1/labs/:id', async (req, env, ctx, { id }) => {
    await Labs.remove(env, await requireUser(req, env, ctx), id);
    return json({ ok: true });
  })
  .on('GET', '/v1/me/labs', async (req, env, ctx) => json(await Labs.list(env, await requireUser(req, env, ctx))))
  // signed part packs (src/packs.js): signed with an account, checked by anyone
  .on('POST', '/v1/packs/sign', async (req, env, ctx) => json(await K.sign(req, env, await requireUser(req, env, ctx))), { maxBody: K.SIGN_BODY_MAX })
  .on('GET', '/v1/packs/signers', async (req, env, ctx) => json(await K.signers(env, await requireUser(req, env, ctx))))
  .on('GET', '/v1/packs/status', async (req, env) => json(await K.status(req, env), 200, { 'Cache-Control': 'public, max-age=300' }))
  .on('GET', '/v1/packs/key', async (req, env) => json(await K.publicKey(env), 200, { 'Cache-Control': 'public, max-age=3600' }))
  .on('POST', '/v1/packs/verify', async (req, env) => json(await K.verify(req, env)))
  // folders
  .on('GET', '/v1/workspaces/:w/folders', async (req, env, ctx, { w }) => json(await B.folders(env, await requireUser(req, env, ctx), w)))
  .on('POST', '/v1/workspaces/:w/folders', async (req, env, ctx, { w }) =>
    json(await B.createFolder(req, env, await requireUser(req, env, ctx), w), 201),
  )
  .on('PATCH', '/v1/workspaces/:w/folders/:f', async (req, env, ctx, { w, f }) =>
    json(await B.patchFolder(req, env, await requireUser(req, env, ctx), w, f)),
  )
  .on('DELETE', '/v1/workspaces/:w/folders/:f', async (req, env, ctx, { w, f }) => {
    await B.deleteFolder(env, await requireUser(req, env, ctx), w, f);
    return json({ ok: true });
  })
  // teams
  .on('POST', '/v1/teams', async (req, env, ctx) => json(await T.create(req, env, await requireUser(req, env, ctx)), 201))
  .on('GET', '/v1/teams/:id', async (req, env, ctx, { id }) => json(await T.get(env, await requireUser(req, env, ctx), id)))
  .on('PATCH', '/v1/teams/:id', async (req, env, ctx, { id }) => json(await T.patch(req, env, await requireUser(req, env, ctx), id)))
  .on('DELETE', '/v1/teams/:id', async (req, env, ctx, { id }) => json(await T.remove(env, await requireUser(req, env, ctx), id)))
  .on('POST', '/v1/teams/:id/invites', async (req, env, ctx, { id }) => json(await T.invite(req, env, await requireUser(req, env, ctx), id), 201))
  .on('DELETE', '/v1/teams/:id/invites/:inv', async (req, env, ctx, { id, inv }) =>
    json(await T.uninvite(env, await requireUser(req, env, ctx), id, inv)),
  )
  .on('PATCH', '/v1/teams/:id/members/:u', async (req, env, ctx, { id, u }) => json(await T.setRole(req, env, await requireUser(req, env, ctx), id, u)))
  .on('DELETE', '/v1/teams/:id/members/:u', async (req, env, ctx, { id, u }) =>
    json(await T.removeMember(env, await requireUser(req, env, ctx), id, u)),
  )
  .on('POST', '/v1/teams/:id/leave', async (req, env, ctx, { id }) => json(await T.leave(env, await requireUser(req, env, ctx), id)))
  .on('POST', '/v1/teams/:id/transfer', async (req, env, ctx, { id }) => json(await T.transfer(req, env, await requireUser(req, env, ctx), id)))
  // a team's domain for signing packs as itself (src/packs.js): a TXT record to add, then looked up
  .on('POST', '/v1/teams/:id/domain', async (req, env, ctx, { id }) => json(await K.domainStart(req, env, await requireUser(req, env, ctx), id)))
  .on('POST', '/v1/teams/:id/domain/verify', async (req, env, ctx, { id }) => json(await K.domainVerify(env, await requireUser(req, env, ctx), id)))
  .on('DELETE', '/v1/teams/:id/domain', async (req, env, ctx, { id }) => json(await K.domainRemove(env, await requireUser(req, env, ctx), id)))
  .on('GET', '/v1/invitations/:token', async (req, env, ctx, { token }) => json(await T.peek(env, token)))
  .on('POST', '/v1/invitations/accept', async (req, env, ctx) => json(await T.accept(req, env, await requireUser(req, env, ctx))))
  // usage counts from the app, signed in or not, saying nothing of who (src/usage.js)
  .on('POST', '/v1/events', async (req, env) => json(await U.record(req, env)))
  // a link to the app emailed from a phone, for a computer: no sign-in (src/remind.js)
  .on('POST', '/v1/remind', async (req, env) => json(await remind(req, env)))
  // a quote request from the site's quote cart: no sign-in (src/quotes.js)
  .on('POST', '/v1/quotes', async (req, env) => json(await requestQuote(req, env)))
  // billing
  .on('GET', '/v1/billing/prices', async (req, env) => json(await priceList(env)))
  .on('POST', '/v1/billing/checkout', async (req, env, ctx) => json(await quickCheckout(req, env, ctx)))
  .on('GET', '/auth/checkout', async (req, env) => checkoutReturn(req, env))
  .on('POST', '/v1/me/institution', async (req, env, ctx) => json(await I.checkInstitution(env, await requireUser(req, env, ctx))))
  // a university's licence, for its own administrators
  .on('GET', '/v1/institutions/:id', async (req, env, ctx, { id }) => json(await I.adminGet(env, await requireUser(req, env, ctx), id)))
  .on('POST', '/v1/institutions/:id/invites', async (req, env, ctx, { id }) =>
    json(await I.adminInvite(req, env, await requireUser(req, env, ctx), id)),
  )
  .on('DELETE', '/v1/institutions/:id/invites/:email', async (req, env, ctx, { id, email }) =>
    json(await I.adminUninvite(env, await requireUser(req, env, ctx), id, email)),
  )
  .on('POST', '/v1/institutions/:id/remove', async (req, env, ctx, { id }) => json(await I.adminRemove(req, env, await requireUser(req, env, ctx), id)))
  .on('POST', '/v1/institutions/:id/restore', async (req, env, ctx, { id }) => json(await I.adminRestore(req, env, await requireUser(req, env, ctx), id)))
  .on('GET', '/v1/tasters', async (req, env, ctx) => json(await tasters(env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/tasters/:feature', async (req, env, ctx, { feature }) => json(await useTaster(env, await requireUser(req, env, ctx), feature)))
  .on('GET', '/v1/exercises', async (req, env, ctx) => json(await exercises(env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/exercises/:id', async (req, env, ctx, { id }) => json(await solveExercise(req, env, await requireUser(req, env, ctx), id)))
  .on('POST', '/v1/me/academic', async (req, env, ctx) => json(await verifyAcademic(env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/me/academic/email', async (req, env, ctx) => json(await sendCode(req, env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/me/academic/code', async (req, env, ctx) => json(await checkCode(req, env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/workspaces/:w/billing/checkout', async (req, env, ctx, { w }) =>
    json(await checkout(req, env, await requireUser(req, env, ctx), w)),
  )
  .on('POST', '/v1/workspaces/:w/billing/portal', async (req, env, ctx, { w }) =>
    json(await portal(req, env, await requireUser(req, env, ctx), w)),
  )
  .on('POST', '/v1/workspaces/:w/billing/cancel', async (req, env, ctx, { w }) =>
    json(await cancelAtPeriodEnd(req, env, await requireUser(req, env, ctx), w)),
  )
  .on('POST', '/v1/workspaces/:w/billing/interval', async (req, env, ctx, { w }) =>
    json(await switchInterval(req, env, await requireUser(req, env, ctx), w)),
  )
  // JEK Systems' own operations: a bearer token, never a browser (scripts/institutions.mjs)
  // partners: their links, their page, and the owner's say
  .on('GET', '/r/:handle', async (req, env, ctx, { handle }) => R.follow(req, env, handle, ''))
  .on('GET', '/r/:handle/:post', async (req, env, ctx, { handle, post }) => R.follow(req, env, handle, post))
  .on('GET', '/v1/partners/programme', async (req, env) => json(await R.programmeInfo(env)))
  .on('GET', '/v1/referral/:handle', async (req, env, ctx, { handle }) => json(await R.referralInfo(env, handle)))
  .on('POST', '/v1/me/referral', async (req, env, ctx) => json(await R.setReferral(req, env, await requireUser(req, env, ctx))))
  .on('GET', '/v1/partner', async (req, env, ctx) => json(await R.mine(env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/partner', async (req, env, ctx) => json(await R.apply(req, env, await requireUser(req, env, ctx)), 201))
  .on('DELETE', '/v1/partner', async (req, env, ctx) => json(await R.leave(env, await requireUser(req, env, ctx))))
  .on('GET', '/v1/partner/stats', async (req, env, ctx) => json(await R.stats(req, env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/partner/bank', async (req, env, ctx) => json(await R.bank(req, env, await requireUser(req, env, ctx))))
  .on('POST', '/v1/partner/stripe', async (req, env, ctx) => json(await R.stripePage(env, await requireUser(req, env, ctx))))
  .on('GET', '/partners/decide/:id/:token', async (req, env, ctx, { id, token }) => R.decide(req, env, id, token))
  .on('POST', '/partners/decide/:id/:token', async (req, env, ctx, { id, token }) => R.decide(req, env, id, token), { anyOrigin: true })
  .on('GET', '/partners/paid/:id/:token', async (req, env, ctx, { id, token }) => R.paid(req, env, id, token))
  .on('POST', '/partners/paid/:id/:token', async (req, env, ctx, { id, token }) => R.paid(req, env, id, token), { anyOrigin: true })
  .on('GET', '/ops/partners', async (req, env) => json(await R.opsList(req, env)), { anyOrigin: true })
  .on('POST', '/ops/partners', async (req, env) => json(await R.opsDo(req, env)), { anyOrigin: true })
  .on('GET', '/ops/institutions', async (req, env) => json(await I.opsList(req, env)), { anyOrigin: true })
  .on('POST', '/ops/institutions', async (req, env) => json(await I.opsCreate(req, env), 201), { anyOrigin: true })
  .on('GET', '/ops/institutions/:id', async (req, env, ctx, { id }) => json(await I.opsGet(req, env, id)), { anyOrigin: true })
  .on('PATCH', '/ops/institutions/:id', async (req, env, ctx, { id }) => json(await I.opsPatch(req, env, id)), { anyOrigin: true })
  .on('POST', '/ops/institutions/:id/manual', async (req, env, ctx, { id }) => json(await I.opsManual(req, env, id)), { anyOrigin: true })
  .on('POST', '/ops/institutions/:id/admins', async (req, env, ctx, { id }) => json(await I.opsAdmin(req, env, id)), { anyOrigin: true })
  .on('POST', '/ops/institutions/:id/remove', async (req, env, ctx, { id }) => json(await I.opsRemove(req, env, id)), { anyOrigin: true })
  .on('POST', '/ops/institutions/:id/tier', async (req, env, ctx, { id }) => json(await I.opsTier(req, env, id)), { anyOrigin: true })
  .on('POST', '/ops/institutions/:id/invoice', async (req, env, ctx, { id }) => json(await I.opsInvoice(req, env, id)), { anyOrigin: true })
  .on('GET', '/ops/packs', async (req, env) => json(await K.opsList(req, env)), { anyOrigin: true })
  .on('POST', '/ops/packs/revoke', async (req, env) => json(await K.opsRevoke(req, env)), { anyOrigin: true })
  .on('POST', '/ops/packs/unrevoke', async (req, env) => json(await K.opsRevoke(req, env, true)), { anyOrigin: true })
  .on('POST', '/ops/packs/reserve', async (req, env) => json(await K.opsReserve(req, env)), { anyOrigin: true })
  .on('POST', '/ops/packs/org', async (req, env) => json(await K.opsOrg(req, env)), { anyOrigin: true })
  .on('POST', '/ops/packs/release', async (req, env) => json(await K.opsRelease(req, env)), { anyOrigin: true })
  .on('POST', '/ops/packs/sign', async (req, env) => json(await K.opsSign(req, env)), { anyOrigin: true, maxBody: K.SIGN_BODY_MAX })
  .on('GET', '/ops/teachers', async (req, env) => json(await Labs.opsList(req, env)), { anyOrigin: true })
  .on('POST', '/ops/teachers', async (req, env) => json(await Labs.opsDo(req, env)), { anyOrigin: true })
  .on('GET', '/ops/usage', async (req, env) => json(await U.report(req, env)), { anyOrigin: true })
  .on('GET', '/ops/users', async (req, env) => json(await opsUsers(req, env)), { anyOrigin: true })
  // Stripe proves itself by signature, not by Origin.
  .on('POST', '/stripe/webhook', async (req, env) => json(await webhook(req, env)), { anyOrigin: true })
  .on('POST', '/auth/password', async (req, env, ctx) => json(await passwordSignIn(req, env, ctx)))
  .on('PUT', '/v1/me/password', async (req, env, ctx) => json(await setPassword(req, env, ctx, await requireUser(req, env, ctx))))
  .on('DELETE', '/v1/me/password', async (req, env, ctx) => json(await removePassword(env, await requireUser(req, env, ctx))))
  .on('POST', '/auth/email/start', async (req, env, ctx) => json(await emailStart(req, env, ctx)))
  .on('POST', '/auth/email/code', async (req, env, ctx) => json(await emailCode(req, env, ctx)))
  .on('GET', '/auth/email/link', async (req, env, ctx) => emailLink(req, env, ctx))
  .on('GET', '/auth/:provider/start', start)
  .on('GET', '/auth/:provider/callback', callback)
  .on('POST', '/auth/signout', async (req, env, ctx) => {
    await requireUser(req, env, ctx);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(ctx.sessionHash).run();
    ctx.setCookie = clearCookie();
    return json({ ok: true });
  });

export default {
  // daily: empty the bin of benches deleted more than 30 days ago
  // and clear out expired sessions and abandoned sign-ins, and old usage counts
  async scheduled(event, env, ctx) {
    ctx.waitUntil(U.purgeUsage(env));
    ctx.waitUntil(purgeTasters(env));
    ctx.waitUntil(B.purgeBin(env));
    ctx.waitUntil(B.purgeLeases(env));
    ctx.waitUntil(purgeExpired(env));
    ctx.waitUntil(purgeOrcid(env));
    ctx.waitUntil(R.partnersDaily(env));
  },
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return preflight(req, env);
    const ctx = {};
    let res;
    try {
      const url = new URL(req.url);
      const hit = router.match(req.method, url.pathname);
      if (!hit) throw new ApiError(404, 'not_found', 'No such endpoint.');
      if (hit.allow) throw new ApiError(405, 'method_not_allowed', `Use ${hit.allow.join(' or ')}.`);
      checkOrigin(req, env, hit.route.opts.anyOrigin);
      if (await overLimit(req, env, url.pathname)) {
        throw new ApiError(429, 'slow_down', 'Too many requests just now. Please wait a minute and try again.', { retry_after: 60 });
      }
      // every body is read here, at most MAX_BODY bytes (a pack to sign: 8 MB), whatever the request says its length is
      if (req.body && req.method !== 'GET' && req.method !== 'HEAD') {
        const bytes = await readCapped(req, hit.route.opts.maxBody || MAX_BODY);
        if (!bytes) throw new ApiError(413, 'too_large', 'That request is too large.');
        req = new Request(req, { body: bytes });
      }
      res = await hit.route.handler(req, env, ctx, hit.params);
    } catch (err) {
      if (!(err instanceof ApiError)) {
        console.error(err);
        err = new ApiError(500, 'internal', 'Something went wrong on our side.');
      }
      res = errorResponse(err);
    }
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(corsHeaders(req, env))) headers.set(k, v);
    if (ctx.setCookie) headers.append('Set-Cookie', ctx.setCookie);
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');   // a thumbnail says otherwise
    // nothing here is a page: never sniffed as one, framed, or sent anywhere but by HTTPS
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Strict-Transport-Security', 'max-age=31536000');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Frame-Options', 'DENY');
    if (res.status === 429) headers.set('Retry-After', '60');
    return new Response(res.body, { status: res.status, headers });
  },
};
