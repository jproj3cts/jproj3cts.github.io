-- The partner programme (src/partners.js): people who link to JEKray and are paid a share of the subscriptions that
-- come through their link. Money is in pence of the currency the Stripe account settles in (GBP).

CREATE TABLE partners (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL UNIQUE REFERENCES users(id),
  handle         TEXT NOT NULL,                 -- their Instagram name, lower case: also the end of their link
  audience       TEXT NOT NULL DEFAULT '',      -- what they post about, from their application
  status         TEXT NOT NULL CHECK (status IN ('applied', 'active', 'declined', 'removed', 'closed')),
  check_code     TEXT NOT NULL,                 -- sent to @jeksystems from that Instagram account, to show it is theirs
  decide_hash    TEXT,                          -- SHA-256 of the token in the owner's Approve link, until it is used
  terms_version  TEXT NOT NULL,                 -- the Partner Terms they accepted
  rate           REAL NOT NULL,                 -- per cent, as it was when they were approved
  months         INTEGER NOT NULL,              -- of each subscription that earn; 0: as long as it is paid
  stripe_account TEXT,
  stripe_ready   INTEGER NOT NULL DEFAULT 0,    -- Stripe has what it needs to pay them (last seen)
  country        TEXT,
  reminded       TEXT,                          -- the month (YYYY-MM) they were last told to add their bank details
  created_at     INTEGER NOT NULL,
  approved_at    INTEGER
);
-- a name leads to one partner; someone else may apply for it, and the owner decides
CREATE UNIQUE INDEX partners_handle ON partners(handle) WHERE status IN ('active', 'removed', 'closed');

-- Totals a day and a post (the tag on the link, '' for none): counts only, nothing about who.
CREATE TABLE partner_days (
  partner_id TEXT NOT NULL REFERENCES partners(id),
  day        TEXT NOT NULL,
  tag        TEXT NOT NULL,
  clicks     INTEGER NOT NULL DEFAULT 0,
  signups    INTEGER NOT NULL DEFAULT 0,
  subs       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (partner_id, day, tag)
);

-- So a visitor counts once a day: a hash with that day's random salt, both deleted the next day.
CREATE TABLE partner_salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
CREATE TABLE partner_seen (hash TEXT PRIMARY KEY, day TEXT NOT NULL);

-- The partner whose link a new account came by. Goes with the account.
CREATE TABLE partner_referrals (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  partner_id TEXT NOT NULL REFERENCES partners(id),
  tag        TEXT NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX partner_referrals_partner ON partner_referrals(partner_id);

-- A subscription a partner is credited with. workspace_id is emptied when the account is deleted.
CREATE TABLE partner_subs (
  subscription  TEXT PRIMARY KEY,
  partner_id    TEXT NOT NULL REFERENCES partners(id),
  workspace_id  TEXT,
  tag           TEXT NOT NULL,
  rate          REAL NOT NULL,                  -- the partner's when it began: a later change is for new ones
  months        INTEGER NOT NULL,
  started_at    INTEGER NOT NULL,
  first_paid_at INTEGER,
  void          TEXT                            -- why it earns nothing (their own subscription)
);
CREATE INDEX partner_subs_partner ON partner_subs(partner_id);
CREATE INDEX partner_subs_workspace ON partner_subs(workspace_id);

-- What each payment earned. kept is amount less what refunds and disputes took back.
CREATE TABLE partner_earnings (
  invoice        TEXT PRIMARY KEY,
  subscription   TEXT NOT NULL REFERENCES partner_subs(subscription),
  partner_id     TEXT NOT NULL REFERENCES partners(id),
  payment_intent TEXT,
  base           INTEGER NOT NULL,              -- received, less tax and the card fee
  rate           REAL NOT NULL,
  amount         INTEGER NOT NULL,
  kept           INTEGER NOT NULL,
  disputed       INTEGER NOT NULL DEFAULT 0,
  paid_at        INTEGER NOT NULL,
  payable_at     INTEGER NOT NULL               -- paid_at and the time allowed for refunds
);
CREATE INDEX partner_earnings_partner ON partner_earnings(partner_id, paid_at);
CREATE INDEX partner_earnings_payment ON partner_earnings(payment_intent);

-- One payout a partner a month. due: to be sent; held: over the limit, waiting for the owner; paid; returned: the money came back.
CREATE TABLE partner_payouts (
  id         TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partners(id),
  period     TEXT NOT NULL,                     -- YYYY-MM
  amount     INTEGER NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('due', 'held', 'paid', 'returned')),
  attempt    INTEGER NOT NULL DEFAULT 0,        -- part of Stripe's idempotency key: a new one after a refusal
  tried      INTEGER NOT NULL DEFAULT 0,
  transfer   TEXT,
  error      TEXT,
  created_at INTEGER NOT NULL,
  paid_at    INTEGER,
  UNIQUE (partner_id, period)
);

-- Stripe events about a partner's money that could not be worked out at the time: done again daily.
CREATE TABLE partner_todo (
  kind  TEXT NOT NULL,                          -- invoice, charge or dispute
  ref   TEXT NOT NULL,                          -- its Stripe id
  error TEXT NOT NULL,
  at    INTEGER NOT NULL,
  PRIMARY KEY (kind, ref)
);
