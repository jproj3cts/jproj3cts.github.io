#!/usr/bin/env node
/* The screen as tools for a Claude that has nothing else (run.mjs starts it): JSON-RPC on stdin and stdout, a message a
   line (the Model Context Protocol). Only what is on the screen goes back; errors in the page stay in sealed/. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { openScreen } from './screen.mjs';

const { OUT, SIZE, PAGE_PATH, TOKEN, FILES, KEYS, WIFI, SECOND, FAULTS, PHONE } = process.env;
let screen = null, first = null, second = null, queue = Promise.resolve();
const opened = openScreen({ out: OUT, size: SIZE, path: PAGE_PATH || undefined, token: TOKEN || null, files: FILES ? FILES.split('\n') : [], faults: FAULTS ? JSON.parse(FAULTS) : [], phone: !!PHONE }).then(s => (screen = first = s));
opened.catch(() => {});

const num = d => ({ type: 'number', description: d }), str = d => ({ type: 'string', description: d });
const film = num('Optional: also watch the screen for this many seconds (1 to 20) from just before the action, given back as nine frames, left to right then down. For anything that moves.');
const hold = str('Optional: keys held down meanwhile, such as shift or ctrl');
const button = { type: 'string', enum: ['left', 'middle', 'right'] };
const tool = (name, description, props = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties: props, required } });
const TOOLS = [
  tool('look', 'See the screen now.', { film }),
  tool('zoom', 'Look closely at part of the screen: small text, a detail.', { x: num('left edge'), y: num('top edge'), width: num('width'), height: num('height') }, ['x', 'y', 'width', 'height']),
  tool('move', 'Move the mouse to a point and rest it there (hovering can bring up a tip).', { x: num('x'), y: num('y'), film }, ['x', 'y']),
  tool('click', 'Move the mouse to a point and click.', { x: num('x'), y: num('y'), button, times: num('2 for a double click, 3 for a triple'), hold, film }, ['x', 'y']),
  tool('drag', 'Press at one point, move to another, let go.', { x: num('from x'), y: num('from y'), to_x: num('to x'), to_y: num('to y'), button, hold, seconds: num('how long the move takes, 0.8 unless said'), film }, ['x', 'y', 'to_x', 'to_y']),
  tool('scroll', 'Turn the mouse wheel over a point.', { x: num('x'), y: num('y'), notches: num('positive is down (towards you), negative is up'), hold, film }, ['x', 'y', 'notches']),
  tool('type', 'Type text into whatever has the keyboard.', { text: str('the text'), film }, ['text']),
  KEYS ? tool('key', 'Press a key or a combination, or several with spaces between.', { keys: str('such as Return, Escape, Tab, BackSpace, Delete, Left, ctrl+z, ctrl+a'), film }, ['keys'])
    : tool('key', 'Press a key while writing in a box, or several with spaces between. (To replace what a box holds, click it three times and type.)', { keys: str('Return, Tab, Escape, BackSpace, Left, Right, Up, Down, Home, End'), film }, ['keys']),
  ...(WIFI ? [tool('wifi', 'Turn this computer’s Wi-Fi off or on, as with the switch on its side.', { on: { type: 'boolean' } }, ['on'])] : []),
  ...(SECOND ? [tool('computer', SECOND.split('|')[1], { which: { type: 'integer', enum: [1, 2] } }, ['which'])] : []),
  tool('wait', 'Wait, then see the screen.', { seconds: num('up to 60'), film }, ['seconds']),
  tool('note', 'Write down something that went wrong, surprised you or slowed you down, when it happens. The screen as it is now is kept with it.', {
    kind: { type: 'string', enum: ['broken', 'wrong result', 'confusing', 'looks wrong', 'slow'] }, tried: str('what you were doing'), expected: str('what you expected'), happened: str('what you saw instead'), sure: { type: 'string', enum: ['certain', 'likely', 'maybe my mistake'] } }, ['kind', 'tried', 'expected', 'happened', 'sure']),
  tool('tick', 'For a visit that goes through options one by one: write down one option, once tried.', { option: str('its name as shown, with its menu'), expected: str('what you thought it would do, before choosing it'), happened: str('what it did'), verdict: { type: 'string', enum: ['as expected', 'worked, not what the name said', 'broken', 'greyed with a reason', 'greyed without a reason', 'not tried'] } }, ['option', 'expected', 'happened', 'verdict']),
  tool('finish', 'End the visit, with your account of it.', {
    ...Object.fromEntries([['start', 'easy to start'], ['find', 'easy to find things'], ['clear', 'clear what the program was doing'], ['trust', 'you trust it with your work'], ['again', 'you would use it again']].map(([k, d]) => ['score_' + k, { type: 'integer', minimum: 1, maximum: 7, description: `1 to 7: ${d}, as the person you are` }])),
    why: str('the reasons for the scores that are not 6 or 7'), change: str('the one thing you would change'), keep: str('the one thing you would keep'), done: { type: 'string', enum: ['yes', 'partly', 'no'], description: 'whether you did what you came to do' }, result: str('what came of it: what you ended up with, what it is called, where it is kept as far as you know, and where on the screen you read that'), account: str('how it went, in the order it happened') }, ['done', 'result', 'account', 'score_start', 'score_find', 'score_clear', 'score_trust', 'score_again', 'why', 'change', 'keep']),
];
const text = t => ({ type: 'text', text: t }), image = f => ({ type: 'image', data: readFileSync(f).toString('base64'), mimeType: 'image/png' });

/* most people work with the mouse: unless the task is about the keyboard (KEYS), only the keys that writing in a box takes */
const PLAIN = /^(Return|KP_Enter|Tab|Escape|BackSpace|Left|Right|Up|Down|Home|End|F5|space)$/;
/* how the screen answered, as an eye would have it: the user sees one picture an action and would not know a wait or a jerk */
const s1 = t => (t < 0.1 ? 'at once' : t.toFixed(1) + ' s'), felt = (name, l) => l.first === null ? 'Watching the screen: nothing on it changed in the second or so after that.'
  : name === 'move' ? `Watching the screen: something changed ${l.first < 0.1 ? 'as you moved' : s1(l.first) + ' after you set off'}.`
  : `Watching the screen: it first changed ${l.first < 0.1 ? 'at once' : s1(l.first) + ' after you ' + ({ drag: 'pressed', click: 'clicked', scroll: 'turned the wheel', type: 'began typing', key: 'pressed the key' }[name] || 'acted')}, ` + (l.going ? 'and was still changing 5 s later' : l.last - l.first < 0.15 ? 'and was then still' : `and went on changing until ${s1(l.last)}`) + (l.still >= 0.25 ? `; in between it stood still for up to ${l.still.toFixed(1)} s at a time.` : '.');
async function call(name, a) {
  if (!KEYS && ((name === 'key' && !a.keys.trim().split(/\s+/).every(k => PLAIN.test(k))) || a.hold)) throw new Error('You work with the mouse: no shortcuts and no keys held down. Find it on the screen instead.');
  await opened;
  if (name === 'wifi') { await screen.wifi(a.on); const r = await screen.act('look'); return [text('The Wi-Fi is ' + (a.on ? 'on' : 'off') + '.'), image(r.image)]; }
  if (name === 'computer') {
    if (a.which === 2) second ||= await openScreen({ out: join(OUT, 'second'), size: SIZE, path: PAGE_PATH || undefined, token: SECOND.split('|')[0], files: [] });
    screen = a.which === 2 ? second : first; const r = await screen.act('look'); return [text('You are at computer ' + a.which + '.'), image(r.image)];
  }
  if (name === 'zoom') return [image(await screen.zoom(a))];
  if (name === 'note') { const r = await screen.act('look'); first.say({ ...a, screen: r.step, ...(screen === second ? { computer: 2 } : {}) }); return [text('Noted.')]; }
  if (name === 'tick') { first.say({ tick: true, ...a }); return [text('Written down.')]; }
  if (name === 'finish') { await screen.act('look'); writeFileSync(join(OUT, 'account.json'), JSON.stringify(a, null, 1)); await first.close(); if (second) await second.close(); return [text('The visit is over. Thank you.')]; }
  const r = await screen.act(name, a), c = [];
  if (r.film) c.push(text(`Nine frames over ${r.film.sec} s, left to right then down:`), image(r.film.f), text('The screen now:'));
  if (r.lag) c.push(text(felt(name, r.lag)));
  return [...c, image(r.image)];
}
const send = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
createInterface({ input: process.stdin }).on('line', l => {
  let m; try { m = JSON.parse(l); } catch { return; }
  if (m.id === undefined) return;
  if (m.method === 'initialize') send({ id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'screen', version: '1' } } });
  else if (m.method === 'tools/list') send({ id: m.id, result: { tools: TOOLS } });
  else if (m.method === 'ping') send({ id: m.id, result: {} });
  else if (m.method === 'tools/call') queue = queue.then(() => call(m.params.name, m.params.arguments || {})).then(content => send({ id: m.id, result: { content } }), e => send({ id: m.id, result: { isError: true, content: [text(e.message)] } }));
  else send({ id: m.id, error: { code: -32601, message: 'not here' } });
}).on('close', bye);
async function bye() { try { await opened; await first.close(); if (second) await second.close(); } catch { /* it never opened */ } process.exit(0); }
process.on('SIGTERM', bye); process.on('SIGINT', bye);
