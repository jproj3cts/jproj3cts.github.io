#!/usr/bin/env node
/* The accounts API (jek-api) on this machine for the simulated users: its own code in wrangler's local runtime, a database
   made fresh here, and people already signed up, free and with JEKrayPro. No key of ours is in it and none is needed: it
   sends no email and never reaches Stripe, Google or the live database.
     node api.mjs --dir <a copy of jek-api with npm ci done>      leaves people.json there; stays up until stopped */
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SITE_PORTS } from './screen.mjs';
const dir = resolve(process.argv[process.argv.indexOf('--dir') + 1]), hex = n => randomBytes(n).toString('hex');
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, w = (...a) => execFileSync(join(dir, 'node_modules/.bin/wrangler'), a, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
rmSync(join(dir, '.wrangler'), { recursive: true, force: true });
const sites = SITE_PORTS.map(p => 'http://localhost:' + p);
writeFileSync(join(dir, '.dev.vars'), `APP_ORIGINS="${sites.join(',')}"\nAPI_URL="http://localhost:8787"\nAPP_URL="${sites[0]}/jek/tools/jekcad.html"\nPASSWORD_PEPPER="${hex(24)}"\n`);
w('d1', 'migrations', 'apply', 'jek', '--local');
const people = [], sql = [], t = Date.now(), later = t + 300 * 864e5;
for (let i = 0; i < 160; i++) {
  const plan = i % 2 ? 'pro' : 'free', id = hex(16), ws = hex(16), token = hex(32), email = `visitor${i}@example.com`, made = t - 9 * 864e5;
  people.push({ plan, token, email });
  sql.push(`INSERT INTO users (id,name,email,created_at) VALUES ('${id}','Sam Visitor','${email}',${made});`,
    `INSERT INTO workspaces (id,kind,name,owner_id,created_at) VALUES ('${ws}','personal','Sam Visitor','${id}',${made});`,
    `INSERT INTO members (workspace_id,user_id,role,seat,created_at) VALUES ('${ws}','${id}','owner',1,${made});`,
    `INSERT INTO identities (provider,subject,user_id,created_at) VALUES ('email','${email}','${id}',${made});`,
    `INSERT INTO sessions (token_hash,user_id,created_at,expires_at,user_agent) VALUES ('${createHash('sha256').update(token).digest('hex')}','${id}',${t},${later},'usersim');`);
  if (plan === 'pro') sql.push(`INSERT INTO subscriptions (workspace_id,stripe_customer,stripe_subscription,plan,seats,status,period_end,updated_at) VALUES ('${ws}','cus_${i}','sub_${i}','individual',1,'active',${later},0);`);
}
writeFileSync(join(dir, 'seed.sql'), sql.join('\n')); w('d1', 'execute', 'jek', '--local', '--file', 'seed.sql');
writeFileSync(join(dir, 'people.json'), JSON.stringify(people));
const p = spawn(join(dir, 'node_modules/.bin/wrangler'), ['dev', '--local', '--port', '8787', '--ip', '127.0.0.1'], { cwd: dir, env, stdio: ['ignore', 'inherit', 'inherit'] });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => p.kill(s)); p.on('exit', c => process.exit(c ?? 0));
