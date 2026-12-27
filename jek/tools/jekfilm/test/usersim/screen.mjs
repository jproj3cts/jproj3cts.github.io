/* A browser on a screen of its own, worked by a mouse and a keyboard: an X display (Xvfb) with a window manager, Chromium
   in a window as a person has it, xdotool for the hands and ffmpeg for the eyes. Lists that drop down, tooltips, the
   browser's own dialogs and the pointer are all on the screen, as they are not in a headless page's screenshots.
   What the hands and eyes may use is act(); everything else kept here is evidence for afterwards (sealed/).
   USERSIM_WINDOW=1 (a laptop with a desktop of its own): the display is a window on that desktop (Xwayland), drawn by its own
   graphics chip. USERSIM_SLOW=<n>: the page's process, its kernel worker with it, held to 1/n of a core (Chrome's own slowing reaches
   the page and not its workers, where JEKcad's kernel is).
   (With no graphics chip the 2D bench is drawn by the processor, --disable-gpu, at about 55 frames a second; through SwiftShader it was 5.
   Only 3D goes through SwiftShader, and is far slower than on any real machine.) */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../../../../..');
export const PAGE = '/jek/tools/jekfilm.html';
const API_PORT = 8787;                 // where a page on localhost looks for the API (API_BASE, src/io/account.js)
export const SITE_PORTS = Array.from({ length: 29 }, (_, i) => 8771 + i).filter(p => p !== API_PORT);      // one a visit, each allowed by the local API
const SITE = resolve(process.env.USERSIM_SITE || REPO);        // the copy of the repository that is served: frozen while a batch runs
const WINDOW = !!process.env.USERSIM_WINDOW, SLOW = +process.env.USERSIM_SLOW || 1;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.jekcad': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (cmd, args, env) => new Promise((res, rej) => execFile(cmd, args, { env: { ...process.env, ...env }, maxBuffer: 1 << 26, encoding: 'buffer' }, (e, out, err) => (e ? rej(new Error(`${cmd}: ${String(err).slice(-300) || e.message}`)) : res(out))));

export function missingTools() {
  return [WINDOW ? 'Xwayland' : 'Xvfb', 'xdotool', 'openbox', 'ffmpeg'].filter(t => { try { execFileSync('which', [t]); return false; } catch { return true; } });
}
/* (a change is a dozen of its dots or more: a text cursor blinking is fewer)
   what an eye makes of how the screen answered: pictures of it (small, grey, without the pointer) from just before an action until
   it has been still for a while. first: seconds from the action to the first change; last: to the last; still: the longest
   the picture stood still between the two */
const EYE = { w: 456, fps: 25 };
function watch(display, W, H) {
  const w = EYE.w, h = Math.round(w * H / W / 2) * 2, N = w * h, seen = [];
  const p = spawn('ffmpeg', ['-loglevel', 'error', '-f', 'x11grab', '-draw_mouse', '0', '-framerate', String(EYE.fps), '-video_size', `${W}x${H}`, '-i', display, '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
  let rest = Buffer.alloc(0), was = null, on; const ready = new Promise(r => { on = r; });
  p.stdout.on('data', d => {
    rest = Buffer.concat([rest, d]);
    while (rest.length >= N) {
      const f = rest.subarray(0, N); rest = rest.subarray(N); let n = 0;
      if (was) for (let i = 0; i < N && n < 12; i++) if (Math.abs(f[i] - was[i]) > 10) n++;
      if (!was) on(); was = Buffer.from(f); seen.push([Date.now(), n >= 12]);
    }
  });
  p.on('exit', () => on());
  return {
    ready: Promise.race([ready, sleep(1500)]),
    async end(t0, most = 5000) {
      const until = Date.now() + most, quiet = () => { const c = seen.filter(s => s[1] && s[0] >= t0).pop(); return Date.now() - Math.max(t0, c ? c[0] : t0) > (c ? 700 : 1200); };
      while (Date.now() < until && !quiet()) await sleep(60);
      p.kill('SIGKILL');
      const ch = seen.filter(s => s[1] && s[0] >= t0).map(s => (s[0] - t0) / 1000); if (!ch.length) return { first: null };
      return { first: +ch[0].toFixed(2), last: +ch.at(-1).toFixed(2), still: +Math.max(0, ...ch.slice(1).map((t, i) => t - ch[i])).toFixed(2), going: Date.now() >= until };
    },
  };
}
const findChrome = () => process.env.CHROME || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);

const listen = (server, port) => new Promise((res, rej) => { server.once('error', rej); server.listen(port, '127.0.0.1', () => res(server.address().port)); });
/* the repository as a site; the pages Jekyll would build are not there, and say so rather than looking broken */
async function serveSite(cable) {
  const s = createServer((req, rs) => {
    if (cable.out) { req.socket.destroy(); return; }
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)), f = join(SITE, p), link = /^\/([scf])\/([A-Za-z2-7]{10})\/?$/.exec(p);
    if (link) { rs.writeHead(302, { Location: '/jek/tools/' + ({ c: 'jekcad', f: 'jekfilm' }[link[1]] || 'jekray') + '.html#s=' + link[2].toUpperCase() }); rs.end(); return; }      // (as the site's 404.html forwards a short link)
    if (f.startsWith(SITE + sep) && !p.includes('/.git') && existsSync(f) && statSync(f).isFile() && !(extname(f) === '.html' && readFileSync(f, 'utf8').startsWith('---'))) {
      rs.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(rs); return;
    }
    rs.writeHead(404, { 'Content-Type': 'text/html' }); rs.end('<p style="font:16px sans-serif;margin:3em">This page is not part of the test copy. Close this tab or go back.');
  });
  for (const port of SITE_PORTS.slice().sort(() => Math.random() - 0.5)) { try { return { server: s, port: await listen(s, port) }; } catch { /* another visit has it */ } }
  throw new Error('no port free for the site');
}
/* the API as someone signed out, when the real one (api.mjs) is not up on this machine meets it: 401 to who they are, nothing counted, nothing sent anywhere */
async function serveApi() {
  try { await fetch(`http://localhost:${API_PORT}/v1/me`); return null; } catch { /* nothing there: this one */ }
  const s = createServer((req, rs) => {
    const cors = { 'Access-Control-Allow-Origin': req.headers.origin || '*', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, If-Match', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' };
    req.resume();
    if (req.method === 'OPTIONS') { rs.writeHead(204, cors); rs.end(); return; }
    const ev = req.url.startsWith('/v1/events');
    rs.writeHead(ev ? 200 : 401, { ...cors, 'Content-Type': 'application/json' });
    rs.end(JSON.stringify(ev ? { ok: true } : { error: { code: 'signed_out', message: 'Sign in' } }));
  });
  await listen(s, API_PORT);
  return s;
}

/* the browser's page processes held to 1/slow of a core each visit, workers and all (cgroup v1, root): looked for every half second, as tabs open */
function holdBack(profile, slow, name) {
  const dir = '/sys/fs/cgroup/cpu/' + name, had = new Set();
  mkdirSync(dir, { recursive: true }); writeFileSync(dir + '/cpu.cfs_period_us', '10000'); writeFileSync(dir + '/cpu.cfs_quota_us', String(Math.round(10000 / slow)));
  const find = () => { for (const p of readdirSync('/proc')) if (/^\d+$/.test(p) && !had.has(p)) { try { const c = readFileSync(`/proc/${p}/cmdline`, 'utf8'); if (c.includes('--type=renderer') && c.includes(profile)) { writeFileSync(dir + '/cgroup.procs', p); had.add(p); } } catch { /* gone */ } } };
  find(); const t = setInterval(find, 500);
  return () => { clearInterval(t); setTimeout(() => { try { rmdirSync(dir); } catch { /* still emptying */ } }, 1500).unref(); };
}

/* what the page says of itself, over the browser's debugging port: only listened to, never shown to whoever is at the
   screen. The Page domain is left alone, so the browser's own dialogs stay on the screen to be answered. */
async function listenIn(profile, note, slow = 1, phone = null) {
  const f = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(f); i++) await sleep(100);
  await sleep(100);
  const [port, path] = readFileSync(f, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`), wait = new Map(), pages = new Map(); let id = 0;
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('no debugging port')); });
  const send = (method, params = {}, sessionId) => new Promise(r => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  ws.onclose = () => { for (const r of wait.values()) r({}); wait.clear(); };
  // a page's workers with it; tabs one by one as they open (attached to through the page that opened them, a new tab hangs)
  const attach = s => send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: 'worker' }, { type: 'shared_worker' }, { exclude: true }] }, s), had = new Set();
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { const r = wait.get(d.id); wait.delete(d.id); if (r) r(d); return; }
    const p = d.params, u = pages.get(d.sessionId)?.url;
    if (d.method === 'Target.targetCreated') { const t = p.targetInfo; if (t.type === 'page' && !had.has(t.targetId)) { had.add(t.targetId); send('Target.attachToTarget', { targetId: t.targetId, flatten: true }); } }
    else if (d.method === 'Target.targetInfoChanged') { for (const v of pages.values()) if (v.id === p.targetInfo.targetId) v.url = p.targetInfo.url; }
    else if (d.method === 'Target.attachedToTarget') {
      const { type, url, targetId } = p.targetInfo; pages.set(p.sessionId, { type, url, id: targetId });
      send('Runtime.enable', {}, p.sessionId); send('Log.enable', {}, p.sessionId); attach(p.sessionId);
      if (type === 'page' && gone) wire(p.sessionId);
      // (a browser window is never narrower than 500 px: the page in it is made as wide as the phone, and a click is a tap)
      if (type === 'page' && phone) { send('Emulation.setDeviceMetricsOverride', { width: phone[0], height: phone[1], deviceScaleFactor: 1, mobile: true }, p.sessionId); send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, p.sessionId); send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' }, p.sessionId); }
    } else if (d.method === 'Target.detachedFromTarget') pages.delete(p.sessionId);
    else if (d.method === 'Runtime.exceptionThrown') note({ kind: 'exception', page: u, text: p.exceptionDetails.exception?.description || p.exceptionDetails.text });
    else if (d.method === 'Runtime.consoleAPICalled' && /error|warning|assert/.test(p.type)) note({ kind: 'console.' + p.type, page: u, text: p.args.map(a => a.value ?? a.description ?? a.type).join(' ').slice(0, 2000) });
    else if (d.method === 'Log.entryAdded' && /error|warning/.test(p.entry.level)) note({ kind: 'log.' + p.entry.level, page: u, text: p.entry.text, url: p.entry.url });
    else if (d.method === 'Inspector.targetCrashed') note({ kind: 'crash', page: u });
  };
  await send('Target.setDiscoverTargets', { discover: true, filter: [{ type: 'page' }, { exclude: true }] });
  // is the page answering? how long it was held up, when it was
  let busy = false, gone = false;
  const wire = s => send('Network.emulateNetworkConditions', { offline: gone, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, s);
  const beat = setInterval(async () => {
    const s = [...pages].find(([, t]) => t.type === 'page'); if (busy || !s) return;
    busy = true; const t = Date.now(); await send('Runtime.evaluate', { expression: '1' }, s[0]); busy = false;
    if (Date.now() - t > 1000) note({ kind: 'held up', ms: Date.now() - t });
  }, 1000);
  return {
    /* the connection taken away from every tab, or given back: the pages are told, as by a real one */
    async offline(on) { gone = on; for (const [s, t] of pages) if (t.type === 'page') { await send('Network.enable', {}, s); await wire(s); } },
    /* a page opened with someone signed in: their session's cookie first, as the browser keeps it */
    async openAs(token, url) {
      await send('Storage.setCookies', { cookies: [{ name: 'jek_session', value: token, url: `http://localhost:${API_PORT}/`, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' }] });
      const { result } = await send('Target.getTargets'); await send('Target.createTarget', { url });
      for (const t of result.targetInfos) if (t.type === 'page') await send('Target.closeTarget', { targetId: t.targetId });
    },
    /* asked of the page itself: for speed.mjs, never for a visit */
    async ask(expression) {
      const s = [...pages].find(([, t]) => t.type === 'page' && /jek/.test(t.url || '')), r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s[0]);
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'the page threw');
      return r.result?.result?.value;
    },
    async storage() {
      const out = {};
      for (const [s, t] of pages) if (t.type === 'page') {
        const r = await Promise.race([send('Runtime.evaluate', { expression: 'JSON.stringify({ url: location.href, local: { ...localStorage } })', returnByValue: true }, s), sleep(5000)]);
        const v = r?.result?.result?.value; if (v) { const o = JSON.parse(v); out[o.url] = o.local; }
      }
      return out;
    },
    close() { clearInterval(beat); ws.close(); },
  };
}

const KEYS_NO = /(^|\+)(f12)$|ctrl\+shift\+[ijc]$|ctrl\+u$/i;      // the developer tools: not part of using the app
const BUTTON = { left: 1, middle: 2, right: 3 };

export async function openScreen({ out, size = '1400x900', path = PAGE, token = null, files = [], faults = [], phone = false, filmed = true, slow = SLOW }) {
  const missing = missingTools(); if (missing.length) throw new Error('missing: ' + missing.join(', ') + ' (apt-get install -y xvfb xdotool openbox ffmpeg)');
  const [W, H] = size.split('x').map(Number), sealed = join(out, 'sealed'), screens = join(out, 'screens'), home = join(sealed, 'home');
  for (const d of [screens, join(home, 'Downloads'), join(sealed, 'profile')]) mkdirSync(d, { recursive: true });
  for (const f of files) copyFileSync(f, join(home, 'Downloads', basename(f)));
  const kids = [], t0 = Date.now(), at = () => +((Date.now() - t0) / 1000).toFixed(2);
  let step = 0, closed = false;
  const line = (f, o) => appendFileSync(join(sealed, f), JSON.stringify(o) + '\n');
  const note = o => line('page.jsonl', { t: at(), step, ...o });
  const cable = { out: false }, api = await serveApi(), site = await serveSite(cable);
  const door = o => fetch(`http://localhost:${API_PORT}/__sim/${site.port}`, { method: 'POST', body: JSON.stringify(o) }).then(() => {}, () => {});
  await door({ log: join(sealed, 'api.jsonl'), faults, down: false });
  // the display, on the next free number
  const X = spawn(WINDOW ? 'Xwayland' : 'Xvfb', [...(WINDOW ? ['-geometry', `${W}x${H}`, '-decorate'] : ['-screen', '0', `${W}x${H}x24`]), '-displayfd', '3', '-noreset', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] }); kids.push(X);
  const n = await new Promise((r, j) => { X.stdio[3].once('data', d => r(String(d).trim())); X.once('exit', () => j(new Error('Xvfb did not start'))); });
  /* CHROMIUM_KEEP_HOME: the cloud machine's launcher gives every browser one shared home, whose Downloads is whichever browser's started last;
     this one is new and holds the visit's own files alone */
  const env = { DISPLAY: ':' + n, HOME: home, CHROMIUM_KEEP_HOME: '1', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, full = { ...process.env, ...env };
  // (on a desktop: the file window is the browser's own, on this display, not one the desktop is asked to put up on its own)
  if (WINDOW) { for (const k of ['WAYLAND_DISPLAY', 'XDG_CURRENT_DESKTOP', 'DESKTOP_SESSION']) delete full[k]; Object.assign(full, { DBUS_SESSION_BUS_ADDRESS: 'unix:path=/nonexistent', GTK_USE_PORTAL: '0', GDK_BACKEND: 'x11', XDG_SESSION_TYPE: 'x11' }); }
  const start = (cmd, args) => { const p = spawn(cmd, args, { env: full, stdio: 'ignore' }); kids.push(p); return p; };
  start('openbox', []); await sleep(400);
  const profile = join(sealed, 'profile'), url = `http://localhost:${site.port}${path}`;
  start(findChrome(), ['--no-sandbox', '--test-type', '--disable-infobars', '--no-first-run', '--no-default-browser-check', '--disable-sync', '--password-store=basic', '--disable-features=Translate,MediaRouter',
    ...(WINDOW ? ['--ozone-platform=x11'] : ['--disable-gpu', '--enable-unsafe-swiftshader']), '--proxy-server=direct://', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1',
    ...(phone ? ['--touch-events=enabled', '--blink-settings=primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1', '--user-agent=Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'] : []),
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', `--window-size=${W},${H}`, '--window-position=0,0', '--start-maximized', token ? 'about:blank' : url]);
  const ear = await listenIn(profile, note, 1, phone ? [W, H - 88] : null), brake = slow > 1 ? holdBack(profile, slow, 'usersim-' + site.port) : null;
  if (token) await ear.openAs(token, url);
  // the whole visit as a film, for whoever goes through it afterwards (Matroska: it survives being cut short)
  const film = filmed && spawn('ffmpeg', ['-loglevel', 'error', '-f', 'x11grab', '-framerate', '10', '-video_size', size, '-i', env.DISPLAY, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-pix_fmt', 'yuv420p', join(sealed, 'visit.mkv')], { stdio: ['pipe', 'ignore', 'ignore'], env: full });
  note({ kind: 'film starts' });
  await sleep(4000);

  const xdo = (...a) => run('xdotool', a.map(String), env);
  const grab = ['-loglevel', 'error', '-f', 'x11grab', '-draw_mouse', '1', '-video_size', size];
  const shot = async name => { const f = join(screens, name); await run('ffmpeg', ['-y', ...grab, '-i', env.DISPLAY, '-frames:v', '1', f], env); return f; };
  const inside = (x, y) => { if (!(x >= 0 && y >= 0 && x < W && y < H)) throw new Error(`(${x}, ${y}) is off the screen, which is ${W} × ${H}`); return [Math.round(x), Math.round(y)]; };
  const glide = async (x, y, ms = 180) => {           // a hand passes over what is in between
    const m = /x:(\d+) y:(\d+)/.exec(String(await xdo('getmouselocation'))), x0 = +m[1], y0 = +m[2], k = Math.max(3, Math.round(ms / 20));
    for (let i = 1; i <= k; i++) { const s = i / k, e = s * s * (3 - 2 * s); await xdo('mousemove', Math.round(x0 + (x - x0) * e), Math.round(y0 + (y - y0) * e)); }
  };
  const held = async (keys, fn) => { const ks = keys ? keys.split('+') : []; for (const k of ks) await xdo('keydown', k); try { return await fn(); } finally { for (const k of ks.reverse()) await xdo('keyup', k); } };

  let hit = () => {};
  const HANDS = {
    async look() {},
    async move({ x, y }) { await glide(...inside(x, y)); await sleep(500); },
    async click({ x, y, button = 'left', times = 1, hold }) { const p = inside(x, y); await glide(...p); hit(); await held(hold, () => xdo('click', '--repeat', times, '--delay', 90, BUTTON[button] || 1)); },
    async drag({ x, y, to_x, to_y, button = 'left', hold, seconds = 0.8 }) {
      const a = inside(x, y), b = inside(to_x, to_y), n = BUTTON[button] || 1;
      await glide(...a); hit(); await held(hold, async () => { await xdo('mousedown', n); await sleep(80); await glide(...b, Math.min(5, seconds) * 1000); await sleep(80); await xdo('mouseup', n); });
    },
    async scroll({ x, y, notches, hold }) { await glide(...inside(x, y)); hit(); await held(hold, () => xdo('click', '--repeat', Math.min(40, Math.abs(Math.round(notches)) || 1), '--delay', 40, notches < 0 ? 4 : 5)); },
    async type({ text }) { hit(); await xdo('type', '--delay', 45, '--', text); },
    async key({ keys }) { hit(); for (const k of keys.trim().split(/\s+/)) { if (KEYS_NO.test(k)) throw new Error(k + ' is not available'); await xdo('key', k); await sleep(60); } },
    async wait({ seconds }) { await sleep(Math.min(60, Math.max(0, seconds)) * 1000); },
  };
  const DO = Object.keys(HANDS);

  return {
    async wifi(on) { line('actions.jsonl', { step, t: at(), name: 'wifi', args: { on } }); cable.out = !on; if (!on) site.server.closeAllConnections(); await door({ down: !on }); await ear.offline(!on); note({ kind: on ? 'wifi on' : 'wifi off' }); await sleep(500); },
    size: { W, H }, url, names: DO, note, sealed, ask: ear.ask, xdo,
    /* one thing done and what the screen shows then. film: seconds watched from just before it is done, as nine frames */
    async act(name, args = {}) {
      if (!HANDS[name]) throw new Error('no such action: ' + name);
      const s = ++step, id = String(s).padStart(3, '0'); line('actions.jsonl', { step: s, t: at(), name, args });
      let sheet = null;
      if (args.film > 0) {
        const sec = Math.min(20, Math.max(1, args.film)), f = join(screens, id + '-film.png'), fps = 9 / sec;
        sheet = run('ffmpeg', ['-y', ...grab, '-framerate', '15', '-t', String(sec + 0.4), '-i', env.DISPLAY, '-vf', `fps=${fps},scale=${Math.round(W * 0.42)}:-2,tile=3x3:padding=6:color=white`, '-frames:v', '1', f], env).then(() => ({ f, sec }));
        await sleep(250);
      }
      const eye = name === 'look' || name === 'wait' ? null : watch(env.DISPLAY, W, H); if (eye) await eye.ready;
      let began = 0; const act = Date.now();
      hit = () => { began ||= Date.now(); };
      let err = null; try { await HANDS[name](args); } catch (e) { err = e; }
      const film = sheet && await sheet.catch(() => null);
      if (err) { note({ kind: 'refused', text: err.message }); throw err; }
      // (from the moment the button went down or the key was struck, not from when the hand set off towards it)
      const lag = eye && await eye.end(began || act); if (lag) line('lag.jsonl', { step: s, name, ...lag });
      if (name === 'wait') await sleep(600);
      return { step: s, image: await shot(id + '.png'), film, lag };
    },
    /* a closer look at part of the screen as it is */
    async zoom({ x, y, width, height }) {
      const [a, b] = inside(x, y), w = Math.max(20, Math.min(W - a, Math.round(width))), h = Math.max(20, Math.min(H - b, Math.round(height)));
      const f = join(screens, `${String(step).padStart(3, '0')}-zoom-${Date.now() % 1e6}.png`), k = Math.min(4, W / w, H / h);
      await run('ffmpeg', ['-y', ...grab, '-i', env.DISPLAY, '-frames:v', '1', '-vf', `crop=${w}:${h}:${a}:${b},scale=${Math.round(w * k)}:${Math.round(h * k)}:flags=lanczos`, f], env);
      return f;
    },
    say(o) { line('notes.jsonl', { step, t: at(), ...o }); },
    async close() {
      if (closed) return; closed = true;
      try { writeFileSync(join(sealed, 'storage.json'), JSON.stringify(await ear.storage(), null, 1)); } catch (e) { note({ kind: 'storage not read', text: e.message }); }
      note({ kind: 'end' }); ear.close(); if (brake) brake();
      if (film && film.exitCode === null) { const gone = new Promise(r => film.once('exit', r)); film.stdin.write('q'); await Promise.race([gone, sleep(5000)]); film.kill(); }
      for (const p of kids.reverse()) p.kill();
      site.server.close(); site.server.closeAllConnections(); if (api) { api.close(); api.closeAllConnections(); }
    },
  };
}
