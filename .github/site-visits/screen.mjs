/* A visitor's screen, as an MCP server: the built site in a real browser, seen only as pictures and worked with a pointer and
   typing. No page source, no addresses beyond what the bar shows. Nothing leaves this machine: only localhost is reached.
   Every picture and action is kept in OUT. */
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire('/')('playwright');
const { OUT, START, BASE, PHONE, KIND } = process.env, phone = !!PHONE, size = phone ? { width: 390, height: 844 } : { width: 1366, height: 768 };
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: size, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
await ctx.route(u => u.hostname !== 'localhost' || u.port !== new URL(BASE).port, r => r.abort());
let mail = null, step = 0, page, extra = '';
await ctx.exposeFunction('visitMail', h => { mail = h; });
await ctx.addInitScript(() => addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a) { e.preventDefault(); window.visitMail(a.getAttribute('href')); } }, true));
ctx.on('page', p => { page = p; p.on('close', () => { page = ctx.pages().at(-1); }); });
page = await ctx.newPage(); await page.goto(BASE + START); await page.waitForTimeout(600);
const text = t => ({ type: 'text', text: t });
const see = async () => {
  await page.waitForLoadState('load', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(450);
  const f = await page.screenshot({ timeout: 20000 }), n = String(++step).padStart(3, '0'); writeFileSync(join(OUT, n + '.png'), f);
  const at = await page.evaluate(() => [Math.round(scrollY), innerHeight, document.documentElement.scrollHeight]).catch(() => [0, 0, 0]), u = new URL(page.url());
  appendFileSync(join(OUT, 'actions.jsonl'), JSON.stringify({ step, url: u.pathname + u.search + u.hash, scroll: at[0], tall: at[2], did: extra, mail }) + '\n');
  const say = `Tab ${ctx.pages().indexOf(page) + 1} of ${ctx.pages().length}. Address bar: jeksys.net${u.pathname}${u.hash}` + (mail ? `\nYour email program opened a new message to ${mail.replace('mailto:', '')}. You closed it without sending.` : ''); mail = null;
  return [text(say), { type: 'image', data: f.toString('base64'), mimeType: 'image/png' }];
};
const n = d => ({ type: 'number', description: d }), s = d => ({ type: 'string', description: d }), T = (name, description, properties = {}) => ({ name, description, inputSchema: { type: 'object', properties, required: Object.keys(properties) } });
const FIRST = { makes: s('In your own words: what does this company or product do?'), who: s('Who is it for? Is it for you?'), press: s('What would you press or do next, and why?'), unknown: s('What do you still not know that you wanted to?'), skipped: s('What did you skip?'), toomuch: s('What was more than you needed?'), twice: s('What was said twice?'), confidence: { type: 'integer', minimum: 1, maximum: 7, description: '1 to 7: how sure you are you understood it' } };
const ERRAND = { done: { type: 'string', enum: ['yes', 'partly', 'no'] }, answer: s('What you found, in the words you read, and where'), wrong: s('Each wrong turn or guess, in order, and what led you there'), missing: s('What you looked for and could not find'), toomuch: s('What got in the way: more than you needed, said twice, or skipped'), ease: { type: 'integer', minimum: 1, maximum: 7, description: '1 to 7: how easy it was' }, change: s('The one thing you would change') };
const TOOLS = [T('look', 'See the screen as it is now.'), T('click', phone ? 'Tap at a point.' : 'Click at a point.', { x: n('pixels from the left'), y: n('pixels from the top') }), ...(phone ? [] : [T('hover', 'Rest the pointer on a point.', { x: n('from the left'), y: n('from the top') })]),
  T('scroll', 'Scroll the page.', { screens: n('in screenfuls: 0.8 down, -0.8 up') }), T('type', 'Type into the box last clicked.', { text: s('the text'), enter: { type: 'boolean', description: 'then press Return' } }), T('back', 'The browser’s Back button.'), T('close_tab', 'Close this tab and go to the one before.'), T('finish', 'End the visit with your answers.', KIND === 'first' ? FIRST : ERRAND)];
async function call(name, a) {
  extra = name + ' ' + JSON.stringify(a);
  if (name === 'click') await (phone ? page.touchscreen.tap(a.x, a.y) : page.mouse.click(a.x, a.y));
  if (name === 'hover') await page.mouse.move(a.x, a.y);
  if (name === 'scroll') await page.evaluate(d => scrollBy({ top: d * innerHeight, behavior: 'instant' }), a.screens);
  if (name === 'type') { await page.keyboard.type(a.text); if (a.enter) await page.keyboard.press('Enter'); }
  if (name === 'back') await page.goBack({ timeout: 8000 }).catch(() => {});
  if (name === 'close_tab' && ctx.pages().length > 1) await page.close();
  if (name === 'finish') { writeFileSync(join(OUT, 'answers.json'), JSON.stringify(a, null, 1)); return [text('The visit is over. Thank you.')]; }
  return see();
}
const send = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n'); let queue = Promise.resolve();
createInterface({ input: process.stdin }).on('line', l => {
  let m; try { m = JSON.parse(l); } catch { return; } if (m.id === undefined) return;
  if (m.method === 'initialize') send({ id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'screen', version: '1' } } });
  else if (m.method === 'tools/list') send({ id: m.id, result: { tools: TOOLS } });
  else if (m.method === 'tools/call') queue = queue.then(() => call(m.params.name, m.params.arguments || {})).then(content => send({ id: m.id, result: { content } }), e => send({ id: m.id, result: { isError: true, content: [text(e.message)] } }));
  else send({ id: m.id, result: {} });
}).on('close', async () => { await browser.close(); process.exit(0); });
