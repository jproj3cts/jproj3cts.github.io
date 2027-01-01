# jek-api

Accounts, workspaces and cloud benches for JEKray, as a Cloudflare Worker
at `api.jeksys.net`. The design is in the "JEKray accounts, cloud benches
and subscriptions" doc; this folder follows its build order.

It is separate from the URPG fulfilment Worker in `../worker`: its own
Worker, D1 database, R2 bucket, KV namespace and (later) Stripe account.
Nothing here reads or changes URPG's resources.

## Status

Steps 1, 2, 4, 5 and 6 of the build order (benches and billing before teams), and university licences.

- `migrations/0001_init.sql`: every table in the design's data model,
  including the ones for later phases (institution domains, jobs, audit).
- Sign-in with Google (with PKCE) or ORCID: `/auth/{google,orcid}/start` and
  `/callback`. State is kept in KV for 10 minutes and tied to the browser by
  a cookie. A second provider is only ever linked by a signed-in person.
- Sessions: hashed tokens in D1, a host-only HttpOnly cookie, 30 days,
  renewed on use; listed and ended from `/v1/me/sessions`.
- Cloud benches: create, read, save with If-Match (409 with the newer
  version on a clash), rename, move, delete to the bin and back; history in
  R2 (on create, on Save, every 10 minutes of editing, before a restore;
  the last 50 kept, then one a day for 90 days); folders; `GET /v1/me/export`
  as a zip. Saving needs an active plan; reading and export never do.
- Share links (`src/links.js`, migration 0013): `POST /v1/links` {name, data}
  keeps a compressed bench in R2 and returns a ten-character id for
  `jeksys.net/s/<id>`; only someone with an active plan (their own, a team
  seat or a university's licence) can make one. `GET /v1/links/:id` opens it
  for anyone, signed in or not, limited per address. `GET /v1/me/links` and
  `DELETE /v1/links/:id` list and delete the caller's own. Links go with the
  account and come with its export.
- Stripe: Checkout for the individual, academic and team plans, the
  customer portal, switching monthly/yearly, and the webhook at
  `/stripe/webhook` that mirrors each subscription (7 days' grace after a
  failed payment). Prices are found by lookup key: `pro_monthly`,
  `pro_yearly`, `academic_monthly`, `academic_yearly`, `team_monthly`,
  `team_yearly` (the team prices are for one seat; the subscription's
  quantity is the seats). Each must exist in Stripe as an active recurring
  price with that lookup key. The academic price needs a university email
  or a current university role on ORCID (`/v1/me/academic`). A university email is one ending .ac/.edu (with a
  country code or not), at a university in Hipo's public register (`src/academic-domains.js`, rebuilt with
  `node scripts/academic-domains.mjs`, MIT licence) or on the short list of institutes in `src/academic.js`.
- Teams (`src/teams.js`): `POST /v1/teams` makes a workspace of kind
  'team' owned by the caller; `GET/PATCH/DELETE /v1/teams/:id`; invitations
  by email (`POST /v1/teams/:id/invites` {email, role}, a link
  `APP_URL?jekinvite=<token>` emailed through Resend, or handed back to the
  inviter when no email goes; `GET /v1/invitations/:token` to see what it
  is for; `POST /v1/invitations/accept` {token}); members
  (`PATCH/DELETE /v1/teams/:id/members/:u`, `POST /v1/teams/:id/leave`,
  `POST /v1/teams/:id/transfer`). Owners, admins and editors take a seat,
  viewers none; the Stripe quantity is kept at max(3, paid members): up
  with `always_invoice`, down with no proration. A paid seat on an active
  team plan makes the member's personal workspace active too. Everything
  that changes a team is written to `audit`, shown to owner and admins.
- Deleting an account (`DELETE /v1/me` with `{"confirm": "delete my account"}`):
  any live Stripe subscription is cancelled first (nothing is deleted if
  Stripe cannot be reached), then every workspace the person owns alone goes
  with its benches, R2 history and folders, and their memberships, sign-ins
  and sessions. A team with other members needs a new owner first. The user
  row stays, emptied to "Deleted user", for benches they saved in others'
  workspaces.
- Thumbnails: `PUT /v1/benches/:b/thumb` with a WebP, PNG or JPEG of at
  most 128 KB (checked by its first bytes, not its Content-Type), kept in R2
  under a fresh name each time; the bench's `thumb` is its URL, served with
  a year's private caching, nosniff and a sandboxing CSP. They go with the
  bench when the bin is emptied, and with the account.
- University licences (`src/institutions.js`, migration 0003): an
  institution is a workspace of kind `institution` owned by the `system`
  user; its subscription is the licence, invoiced by Stripe
  (`collection_method: send_invoice`, yearly, 60 days' grace when late) or a
  licence set by hand (paid outside Stripe) with an end date. A licence is
  for a tier: at most `seats` people (0: no limit) using it in any 12
  months, never charged beyond; when full, someone new waits for a place,
  which frees after 12 months without use or on removal (`remove-person`). Anyone whose verified email is at one
  of its domains, or (on `POST /v1/me/institution`) whose ORCID record shows
  a current affiliation with one of its ROR/Ringgold/GRID ids, gets Pro on
  their personal workspace; each month they use it is counted. Set up with
  `scripts/institutions.mjs` through `/ops`, which needs the `OPS_TOKEN`
  secret and does not exist without it.
- Sign in with Microsoft (migration 0004): university and work accounts only
  (the `organizations` endpoint), PKCE; the subject is `<tenant>:<object id>`
  and the email is the UPN when it is on the tenant's own domain (never the
  `email` claim). A university may list its Entra tenants, whose people are
  covered. Needs `MICROSOFT_CLIENT_ID` (wrangler.toml) and the
  `MICROSOFT_CLIENT_SECRET` secret; without them the app is told it is
  unavailable.
- University administrators (members of the institution's workspace with
  role `admin`, appointed with `add-admin`): `GET /v1/institutions/:id`
  (licence, tier, monthly counts, what it covers, invitations), invitations by
  email, and taking people off or back by email, answering the same whether
  or not the address has an account. They never see who uses it.
- Security (October 2026 pass): rate limits with Cloudflare's rate limiting
  bindings (`src/limits.js`: sign-in and /ops per address, changes and slow
  actions per person); every body capped at 2.25 MB however it is sent;
  OAuth state in D1 (`oauth_states`, used once) rather than KV; nosniff,
  HSTS, no-referrer and DENY framing on every answer; export paths kept inside
  their folder. `test/isolation.test.js` calls every route that names another
  account's data as someone else, signed out and from another origin.
- Signed part packs (`src/packs.js`, `src/packsig.js`, migration 0015): any
  signed-in account can have a pack signed (`POST /v1/packs/sign` {pack, as?},
  up to 8 MB, in the slow-actions limit) with the Ed25519 key in the
  `PACK_SIGNING_KEY` secret; the app checks signatures against the public key
  it carries (`jek/tools/jekray/src/core/packsig.js`, `PACK_PUBLIC_KEY`). The
  first signature of an id claims it for that account (or team); later ones
  must be the same owner; `jek`, `jekray`, `jeksys` and ids under them
  (`jek.*`, `jekray.*`, `jeksys.*`) need the ops flag. A team on an active
  plan with a verified domain (`pack_orgs`) signs as itself (`as`: the team's
  id), through its owner and admins: `GET /v1/packs/signers`. The team
  verifies its domain itself (owner or admin, active plan; in the slow-actions
  limit and one lookup per team every 10 s): `POST /v1/teams/:id/domain`
  {domain} answers the TXT record to add (`_jekray-verify.<domain>`, value
  `jekray-verify=<token>`, good for 7 days; asking again for the same domain
  gives the same token), `POST /v1/teams/:id/domain/verify` looks it up over
  DNS-over-HTTPS (`DOH_URL` in `wrangler.toml`, Cloudflare's JSON resolver)
  and on a match makes the domain the team's, `DELETE /v1/teams/:id/domain`
  takes it off; `GET /v1/teams/:id` shows its owner and admins the state
  (`signing`: `{domain, pending}`). Domains are lower-cased, international
  ones taken in their punycode form, addresses and bare suffixes refused; one
  per team, and one team per domain (`domain_taken`; ops frees one with
  `scripts/packs.mjs org <team> --remove`). A record-verified domain is looked
  up again when the team signs once its last check is 30 days old: gone, the
  team signs as itself no more (`domain_lapsed`) until verified again; the
  lookup failing holds nothing up. `scripts/packs.mjs org --domain` sets one
  by hand, an override never looked up again.
  `GET /v1/packs/status?hashes=&ids=` (public, cached 5 minutes) says whether
  each hash is revoked and who owns each id; `POST /v1/packs/verify` {sig}
  checks a signature for a browser without Ed25519; `GET /v1/packs/key` gives
  the public key. Only the record is kept (id, hash, version, kind, signer,
  time); revoking (by hash, by id, or all of an account's, with a reason) is
  done with `scripts/packs.mjs`, as are the `jek.` flag, setting a team's
  domain by hand, releasing a claim and signing JEK Systems' own packs. Without the
  secret, signing answers 503 `signing_off` and the app offers an unsigned
  parts pack. `scripts/pack-key.mjs` makes the key pair.
- A daily cron (03:17 UTC) empties the bin of benches deleted 30 days ago and
  clears expired sessions and abandoned sign-ins.
- CORS and the Origin check for writes.
- `GET /v1/health`, `GET /v1/me`, `DELETE /v1/me/identities/:provider`,
  `GET /v1/me/sessions`, `DELETE /v1/me/sessions/:id`, `POST /auth/signout`.

In the app, the Sign in button appears with the experimental feature
"JEKrayPro accounts" switched on; signed in, the File menu gains My
benches and Save to cloud.

Teams: see `src/teams.js` above. Before the team plan sells, create the two
team prices in Stripe with lookup keys `team_monthly` and `team_yearly`.

## Giving an account a plan by hand

Until Stripe is connected, a plan can be granted directly (for yourself or
a beta tester). Find the person's personal workspace, then add the plan:

```sh
npx wrangler d1 execute jek --remote --command "SELECT w.id, u.name, u.email FROM workspaces w JOIN users u ON u.id = w.owner_id WHERE w.kind = 'personal'"
npx wrangler d1 execute jek --remote --command "INSERT INTO subscriptions (workspace_id, stripe_customer, plan, seats, status, updated_at) VALUES ('<workspace id>', 'manual', 'individual', 1, 'active', 0)"
```

## Changing prices (founding members)

Anyone who subscribes during the open beta keeps their price for as long as that subscription runs (terms section 2,
`#founding`). Stripe keeps a subscription on the price it started on, so to change prices: create **new** Stripe
prices, move the lookup keys (`pro_monthly` and the rest, `src/billing.js` `PRICE_KEYS`) to them, and leave every
existing subscription where it is. Never migrate subscriptions to a new price, and never archive a price a
subscription is on. The app reads prices through the lookup keys (cached an hour), so new subscribers see the new ones.
A price that has been paid on cannot be given more currencies either: a new price is made the same way, with each
currency's amount on it. A subscription is known for its plan by its price's key (`pro_…`, `academic_…`, `team_…`);
when the key moves off its price it keeps the plan it was recorded with (`mirror` in `src/billing.js`), and an old
price renamed keeping its start (`academic_monthly_gbp_only`) still says its plan.

## Tasters (free uses of JEKrayPro work)

A free account gets a few uses a month of the Pro work that runs in the browser: `src/tasters.js` `TASTERS`
(optimise 5, tolerance 3, script 10, report 3, drawing 3, design 3, data 5), counted in `taster_uses`
(migration 0016) and reset each calendar month (UTC). Change the numbers there; the app reads them from
`GET /v1/tasters`. Turning them on: `npm run migrate:remote`, then `npm run deploy`.

## Files in the folders, and My parts moved (migration 0023)

A folder holds files the apps read in (.stl, .step, .zmx, .zar, .dxf, pictures) beside the benches: rows of
`benches` with tool `file`, their bytes in R2 (`file_key`, the latest upload only), up to 50 MB each, checked by
name and first bytes (`src/files.js`: `POST /v1/workspaces/:w/files?name=&folder=`, `PUT /v1/files/:f`,
`GET /v1/files/:f`). The same migration makes each My parts row a bench of its own in a "My parts" folder ("Team
parts" in a team); the parts routes only read for a release (keeping or renaming one answers 410). Turning it on:
`npm run migrate:remote` (0023), then `npm run deploy`, then the pages. No new secret.

## Projects up to 10 MB (migration 0024)

A project (a bench, a Part Studio, any app's document) can be up to 10 MB (`MAX_BENCH` in `src/benches.js`; its
request up to `BENCH_BODY`). D1 keeps a string of at most 2,000,000 bytes, so a head over 1 MB (`HEAD_INLINE`) is kept
in R2 under `head_key`, a key of its own for each save, with `head_json` left empty (`stowHead`, read by `headOf`); a
smaller one stays in `head_json`. A save drops the head it replaced; the bin's purge, deleting a team and deleting an
account drop what is left. Turning it on: `npm run migrate:remote` (0024), then `npm run deploy`, then the pages. No new
secret. The migration must come first: the API writes `head_key`.

## Saving over, a lease a tab, names and pictures (migration 0025)

- `PUT /v1/benches/:b` takes `over: true`: the save goes over a version newer than the one in `If-Match`, and that
  version is put into the history first, whoever saved it, in the same request (`kept` in the answer is its number).
  `keep: true` keeps the version replaced though it was seen. Without either, a newer version refuses the save (409),
  as before.
- A lease is renewed and let go of by each tab (`tab` in `POST …/lease`, `?tab=` in `DELETE …/lease`; table
  `bench_tabs`), and ends with the person's last one. A page that names no tab is one tab, `''`. The answer has the
  bench's `name` with its `version`, and `keeps: true`, which tells a page that it may send `over` and `keep`.
- Renaming, forking and restoring write the bench's name into its content (`named`). Renaming does not make a version.
- Restoring drops the picture, which was of what it replaced: the app sends one with its next save.

Turning it on: `npm run migrate:remote` (0025_bench_tabs.sql), then `npm run deploy`. No new secret. The migration must
come first: a lease is refused without the table. The pages can go out before or after: with an API from before, a page
keeps the version it goes over in two saves of its own (`saveOver` in `jek/tools/jekray/src/io/cloud-save.js`), and a
page from before asks this API for none of it (`test/saving-over.test.js`; the pages against either API in
`jek/tools/jekray/test/cloud-conflict.mjs`, with `--new-api` for this one).

## Emptying the bin, and names in a team's activity (no migration)

What is in the bin counts towards the storage for its 30 days. `DELETE /v1/workspaces/:w/bin/:b` deletes one thing there
for good, `DELETE /v1/workspaces/:w/bin?before=<time>` everything deleted no later than that, 50 at a time (`left` in the
answer: how many are still to go; call it again). For a workspace's owner and a team's admins (not its editors: it cannot be undone), with or without a plan;
neither touches what is not in the bin. `purges: true` in the list's answer tells the page that it may offer them.

A team's activity (`GET /v1/teams/:id`) says what each record is about in names (`name`: what the file is called now, or
was as it left the team; none once it is gone), and a folder deleted is in it. The zip of everything is named
`jek-files-<date>.zip`.

Turning these on: `npm run deploy`. No migration and no new secret. The pages can go out before or after.

## Turning on the partner programme

`src/partners.js`, migration 0026, `jek/partners.html`. Off until `PARTNERS_ON` is `"1"`; all but the last step is done with it off, and the
site may be published before the API: the page then says the programme has not opened.
Payouts are by hand: at the start of a month `SUPPORT_EMAIL` gets an email for each partner owed £20 or more, with a button to press
once it has been paid from the bank; the partner is emailed to ask for their bank details, and again when it is marked as paid.

1. Give the restricted key (`STRIPE_SECRET_KEY`) read on Charges, PaymentIntents, Balance transactions, Disputes, Invoices and Coupons.
2. Add these to the webhook's events: `invoice.paid`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`.
3. Optional: for a followers' discount (none for now), make a coupon (a percentage, duration once) and put its id in `PARTNER_COUPON`. It is taken off monthly
   plans only, in place of the box for a promotion code.
4. The 30 days' wait and the £20 are also in `jek/partner-terms.html`: change both together. The rate is `PARTNER_RATE`, `PARTNER_MONTHS`.
5. `npm run migrate:remote`, then `npm run deploy`, then publish the site (`_redirects` sends `jeksys.net/r/…` to the API).
6. Try it against Stripe's test mode before opening: it was tested against a stand-in only. On your own computer, put in `.dev.vars`
   `PARTNERS_ON="1"`, the test mode's `STRIPE_SECRET_KEY`, and the `STRIPE_WEBHOOK_SECRET` that `stripe listen --forward-to
   localhost:8787/stripe/webhook` prints; the test mode needs prices with the same lookup keys. Approve a partner, buy a plan as someone else
   through `localhost:8787/r/<name>`, see it on the partner's page, then refund it and see it taken back.
7. Set `PARTNERS_ON = "1"` and deploy again.

**Payouts by Stripe instead** (`PARTNER_PAYOUTS = "stripe"`), when there are too many to do by hand. Mark every payout already paid
first, or Stripe sends it again. Stripe charges for each partner paid each month, and a little for each payout: read its Connect
prices. Turn on Connect (Express accounts, individuals, the `transfers` capability); give the key write on Connect accounts, account
links, login links and Transfers; check which countries a UK platform can pay and which agreement each needs against `COUNTRIES` in
`src/partners.js` (the recipient agreement's go in `PARTNER_RECIPIENT_COUNTRIES`; Stripe's pages disagreed about it); and try it in
test mode. A payout is a transfer from the Stripe balance, so leave enough in it; one refused is tried again daily, and the daily run
emails what was sent and what was not.

`scripts/partners.mjs` lists everyone, and
approves, removes, changes a rate, releases a payout over `PARTNER_MAX_PAYOUT` and records one paid by hand.

## Turning on guided labs (migration 0028)

A teacher's guided labs are kept in their account, and one they share has a link, `/l/<id>`, that students open without
an account (`src/labs.js`). No new secret. In this order (a later change to `src/labs.js` also goes API first, then page):

1. `npm run migrate:remote` (the tables `labs` and `teachers`), then `npm run deploy`.
2. Merge the page. Until the API is deployed no account is a teacher's, so nobody signed in can make or share a lab.
3. Say which accounts are teachers', with `JEK_OPS_TOKEN` set: `node scripts/teachers.mjs add <email> [YYYY-MM-DD]`. They
   sign in to JEKray once first. `list` shows them with their labs and how often each was opened; `remove <email>` stops
   them sharing more, and the labs they have shared go on opening.

## Working on it

```sh
npm install
npm test                  # runs every test in the Workers runtime against a local D1
npm run migrate:local     # apply migrations to the local dev database
npm run dev               # http://localhost:8787
```

For local work against the app, create `.dev.vars` (git-ignored) with:

```
APP_ORIGINS="http://localhost:8765"
APP_URL="http://localhost:8765/jek/tools/jekray.html"
API_URL="http://localhost:8787"
GOOGLE_CLIENT_SECRET="…"
ORCID_CLIENT_SECRET="…"
```

Sign-in locally needs `http://localhost:8787/auth/google/callback` among the
Google client's redirect addresses (it is). The tests set their own values and
never read `.dev.vars`.

## First deploy (when sign-in is ready)

```sh
npx wrangler d1 create jek                  # put the database_id in wrangler.toml
npx wrangler kv namespace create jek-auth   # put the id in wrangler.toml
npx wrangler r2 bucket create jek-benches
npm run migrate:remote
npm run deploy
```

Secrets are added with `npx wrangler secret put NAME` and never committed:
`GOOGLE_CLIENT_SECRET`, `ORCID_CLIENT_SECRET`, `STRIPE_SECRET_KEY` (a
restricted key: write on Checkout Sessions, Customers, Customer portal and
Subscriptions; read on Prices, Products and Invoices), `STRIPE_WEBHOOK_SECRET`,
`MICROSOFT_CLIENT_SECRET`, `RESEND_API_KEY`, `OPS_TOKEN`, `PACK_SIGNING_KEY`
(the part packs' Ed25519 private key, PKCS8 in base64, from
`node scripts/pack-key.mjs`, which prints the public key for the app) and `PASSWORD_PEPPER`
(32 or more random characters, e.g. `openssl rand -hex 32`, mixed into every
password hash; without it passwords are off and codes still sign in. Changing
it invalidates every stored password).

## Turning on signed part packs

In this order (the page checks signatures with the key it carries, so it goes last):

```sh
npm run migrate:remote                       # 0015_packs.sql
node scripts/pack-key.mjs                    # prints the public key and the private key, once
npx wrangler secret put PACK_SIGNING_KEY     # paste the private key when asked
npm run deploy
curl https://api.jeksys.net/v1/packs/key     # its "key" must be the public key printed above
```

Then put the public key in `jek/tools/jekray/src/core/packsig.js` as
`PACK_PUBLIC_KEY` (in place of `PACK_TEST_KEY`), sign JEK Systems' own module
and the example bench that carries it, rebuild and publish the page:

```sh
JEK_OPS_TOKEN=... node scripts/packs.mjs sign ../jek/tools/modules/example.jekpack
node scripts/packs.mjs sign-bench ../jek/tools/demos/mod-vortex.jekray ../jek/tools/modules/example.jekpack
cd ../jek/tools/jekray && node build.mjs && node test/run.mjs --full
```

Teams then verify their own domains from the app (no secret needed: the
lookups go to `DOH_URL`, set in `wrangler.toml`). To check one by hand:
`curl -H 'accept: application/dns-json' 'https://cloudflare-dns.com/dns-query?name=_jekray-verify.acme.com&type=TXT'`.
