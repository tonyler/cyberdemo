// The stake page: choose a network and an amount, see what it earns, delegate from the wallet.
// What a stake earns is worked out by growth.wasm, which is written in Blood; the pixel screen is the dashboard's.
import { createScreen, COLOURS } from '../dashboard/screen.js?v=4';

const LIVE = 'https://tonyler.github.io/cybernetics-dashboard/data/snapshot.json';
const NETS = ['cosmos', 'osmosis', 'juno', 'nolus', 'dymension', 'chihuahua'], POINTS = 13, SIZE = 2 + 2 * POINTS;
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const upright = matchMedia('(max-width: 640px) and (min-height: 501px), (max-width: 559px), (max-width: 767px) and (min-height: 721px)');   // the same limits as in dash.css
window.CYBERNETICS = { memo: 'Staked with The Cybernetics' };                              // read by wallet.js
const wallet = window.CyberneticsWallet, screen = createScreen($('screen'), { still });

/* Words and numbers */
const plain = (v, max = 2, min = 0) => v.toLocaleString('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
const usd = (v, d = 0) => '$' + plain(v, d, d);
const short = v => { const f = (x, u) => +x.toFixed(x < 10 ? 2 : 1) + u; return v >= 1e9 ? f(v / 1e9, 'B') : v >= 1e6 ? f(v / 1e6, 'M') : v >= 1e3 ? f(v / 1e3, 'K') : String(+v.toPrecision(3)); };
const known = v => v === v;
const dayName = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/* The chosen network is kept in the address, so a link can open the page on it. */
const asked = () => { const id = new URLSearchParams(location.hash.slice(1) || location.search).get('chain'); return NETS.includes(id) ? id : NETS[0]; };
let chain = asked(), data = null, stale = false, loading = true, timer = 0;
const one = () => data.chains[chain];
const typed = () => Math.max(0, parseFloat($('amount').value.replace(/,/g, '')) || 0);

/* Blood */
let grow = null;
const ready = (async () => {
  const w = (await WebAssembly.instantiate(await (await fetch('growth.wasm?v=1')).arrayBuffer())).instance.exports;
  w.__wasm_call_ctors?.(); const out = w.blood_alloc(SIZE * 8, 16) >>> 0;
  grow = (amount, rate, price) => {
    if (w.growth(amount, rate, price, out, SIZE * 8) !== SIZE) return null;
    const v = [...new Float64Array(w.memory.buffer, out, SIZE)];
    return { yearly: v[0], worth: v[1], tokens: v.slice(2, 2 + POINTS), heights: v.slice(2 + POINTS) };
  };
})().catch(() => {});                                 // without it the page still stakes, it only shows no forecast

async function read(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout?.(20000) }); if (!res.ok) throw new Error(res.status + ' ' + url);
  const next = await res.json(); if (!next.chains?.[NETS[0]]) throw new Error('The data is not in the expected shape');
  data = next;
}
async function refresh() {
  clearTimeout(timer); loading = true; if (stale) status();
  const first = !data;
  try { await read(LIVE); stale = false; } catch { stale = true; if (!data) await read('../dashboard/last.json?v=4').catch(() => {}); }
  await ready; loading = false; timer = setTimeout(() => document.hidden ? 0 : refresh(), stale ? 3e4 : 3e5);
  status(); if (data) render(first);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !loading) refresh(); });
function status() {
  const retry = () => el('button', { type: 'button', textContent: loading ? 'Trying…' : 'Try again', onclick: refresh });
  $('status').replaceChildren(...stale ? [data ? `Not live, ${dayName(data.generatedAt)} ` : 'The numbers did not load. ', retry()] : []);
}

/* The big number rolls to its new value and can be interrupted at any moment. */
let shown = 0, rolling = 0;
function fitBig(text) {                                // a long number gets smaller, never cut off
  const line = $('big').parentElement, lead = line.parentElement, css = getComputedStyle(lead); line.style.fontSize = ''; $('big').textContent = text;
  const beside = upright.matches ? parseFloat(getComputedStyle($('note').parentElement).fontSize) * 9 : 0, unit = $('unit').offsetWidth;
  const room = lead.parentElement.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - beside - (unit && unit + 12), wide = $('big').offsetWidth;
  if (wide > room) line.style.fontSize = parseFloat(getComputedStyle(line).fontSize) * room / wide + 'px';
}
function big(value, unit) {
  const write = x => plain(x, x >= 1e4 ? 0 : x < 1 ? 4 : 2);
  cancelAnimationFrame(rolling); $('unit').textContent = known(value) ? unit : ''; fitBig(known(value) ? write(value) : 'unavailable'); if (!known(value)) return;
  const from = shown, t0 = performance.now();
  const tick = t => {
    const p = Math.min(1, Math.max(0, (t - t0) / 520)), e = 1 - (1 - p) ** 4;
    shown = p === 1 ? value : from + (value - from) * e; $('big').textContent = write(shown); if (p < 1) rolling = requestAnimationFrame(tick);
  };
  still || document.hidden || !from ? (shown = value, $('big').textContent = write(value)) : tick(t0);
}

/* Drawing it all */
let points = [], cursor = null;
function place() {                                     // where the ridge and the road stand, in page pixels
  const at = id => $(id).getBoundingClientRect(), c = at('screen'), p = at('plot'), r = at('road'), k = at('keys'), pad = parseFloat(getComputedStyle($('keys')).paddingLeft);
  return { left: p.left - c.left, right: p.right - c.left, base: Math.round(p.bottom - c.top), roof: p.top - c.top, top: r.top - c.top, bottom: r.bottom - c.top,
    far: .42, road: r.height > 24 ? 1 : 0, half: (k.width - pad * 2 + 6) / 2, mid: k.left - c.left + k.width / 2 };
}
function draw({ sweep = false, lane = null } = {}) {
  if (!data) return;
  const c = one(), many = typed(), n = NETS.indexOf(chain), g = c.apr == null || !grow ? null : grow(many, c.apr, c.price), tok = v => plain(v, v < 1 ? 4 : 2) + ' ' + c.token;
  big(g ? g.yearly : NaN, c.token + ' a year');
  $('note').textContent = g ? `Worth ${usd(g.worth, g.worth < 1000 ? 2 : 0)}` : 'Yearly rate unavailable';
  points = g ? g.tokens.map((v, m) => ({ x: m / 12, y: g.heights[m], date: m ? `After ${m} month${m > 1 ? 's' : ''}` : 'Today', line: tok(v) })) : [];
  const ticks = !g ? [] : g.tokens[12] > g.tokens[0] ? [0, 12] : [0];
  $('ticks').replaceChildren(...ticks.map(i => { const s = el('span', { textContent: short(g.tokens[i]) }); s.style.top = (1 - g.heights[i]) * 100 + '%'; return s; }));
  $('plot').setAttribute('aria-label', g ? `${tok(many)} becomes ${tok(g.tokens[12])} after one year at today's rate, when rewards are staked again each month. Use the arrow keys to read each month.` : 'Yearly rate unavailable');
  screen.set(place(), { y: g ? g.heights : [], ticks: ticks.map(i => g.heights[i]), dot: g && { x: 1, y: g.heights[12] }, colour: COLOURS[n] }, { sweep, lane }); screen.choose(n);
  const i = cursor; inspect(sweep ? null : i); button(c, many);
}
function fitKeys() {                                   // a long value, or enlarged text, gets smaller instead of running into the next key
  for (const s of $('keys').querySelectorAll('b, span')) {
    s.style.fontSize = ''; const r = s.getBoundingClientRect(), k = s.parentElement.getBoundingClientRect(), over = Math.max(r.right - k.right, k.left - r.left);
    if (r.width && over > .5) s.style.fontSize = Math.floor(parseFloat(getComputedStyle(s).fontSize) * (r.width - over * 2 - 2) / r.width * 10) / 10 + 'px';
  }
}
function render(sweep = false, lane = null) {
  if (!one()) chain = NETS[0];
  const c = one();
  document.querySelector('.scene').dataset.net = $('stake').dataset.net = c.id;
  for (const b of $('keys').children) { const k = data.chains[b.dataset.net]; b.hidden = !k; b.setAttribute('aria-pressed', String(b.dataset.net === chain)); if (k) b.querySelector('b').textContent = k.apr == null ? 'unknown' : k.apr.toFixed(1) + '%'; }
  $('token').textContent = c.token; $('rate').textContent = c.apr == null ? 'unavailable' : c.apr.toFixed(1) + '%';
  $('commission').textContent = plain(c.commission * 100) + '%'; $('unbonding').textContent = c.unbonding + ' days';
  fitKeys(); draw({ sweep, lane });
}
function choose(id, push = true) {
  if (id === chain) return; chain = id; if (push) history.replaceState(null, '', id === NETS[0] ? location.pathname : '#chain=' + id);
  if (!data) { for (const b of $('keys').children) b.setAttribute('aria-pressed', String(b.dataset.net === id)); return; }
  $('result').textContent = ''; render(true, NETS.indexOf(id)); $('say').textContent = `${one().name}. ${$('plot').getAttribute('aria-label')}`;
}

/* The wallet */
const purse = { chainId: '', address: '', balance: null, busy: false, sending: false, failed: '' };
const remember = () => { try { localStorage.setItem('cyb.wallet', '1'); } catch {} };
const remembered = () => { try { return localStorage.getItem('cyb.wallet') === '1'; } catch { return false; } };
function go(mode, text, off = false, href = '#') {
  const b = $('go'); b.dataset.mode = mode; b.textContent = text; b.href = href; b.setAttribute('aria-disabled', String(off));
  if (mode === 'link') { b.target = '_blank'; b.rel = 'noopener'; b.removeAttribute('role'); } else { b.removeAttribute('target'); b.setAttribute('role', 'button'); }
}
function button(c, many) {
  const on = purse.chainId === c.chainId && purse.address; $('wallet').hidden = !on;
  if (on) {
    $('address').textContent = purse.address.slice(0, 8) + '…' + purse.address.slice(-4); $('address').title = purse.address;
    $('balance').textContent = purse.balance == null ? 'Balance …' : `Balance ${plain(purse.balance, purse.balance < 1 ? 6 : 2)} ${c.token}`; $('max').disabled = purse.balance == null;
  }
  if (purse.sending) return go('busy', 'Confirm in your wallet…', true);
  if (c.wallet === false) return go('link', 'Delegate on Keplr', false, c.keplrUrl);
  if (!wallet.available()) return wallet.isMobile() ? go('app', 'Open in Keplr to stake') : go('link', 'Install Keplr to stake', false, 'https://www.keplr.app/get');
  if (!on) { go('connect', purse.busy ? 'Connecting…' : 'Connect wallet', purse.busy); if (remembered() && !purse.busy && purse.failed !== c.chainId) connect(c, true); return; }
  const over = purse.balance != null && many > purse.balance;
  go('wallet', over ? `Not enough ${c.token}` : many > 0 ? `Delegate ${plain(many, 6)} ${c.token}` : 'Enter an amount', over || !(many > 0));
}
async function connect(c, quiet) {
  if (purse.busy) return; purse.busy = true; button(c, typed());
  try { const k = await wallet.connect(c); Object.assign(purse, { chainId: c.chainId, address: k.address, balance: null, failed: '' }); remember(); balance(c); }
  catch (e) { purse.failed = c.chainId; if (!quiet) $('result').textContent = e.message; }
  finally { purse.busy = false; draw(); }
}
const balance = c => wallet.balance(c, purse.address).then(b => { if (purse.chainId === c.chainId) { purse.balance = b.amount; draw(); } }).catch(() => {});
addEventListener('keplr_keystorechange', () => { purse.chainId = purse.failed = ''; draw(); });
$('amount').addEventListener('input', () => { $('result').textContent = ''; draw(); });
$('max').onclick = () => { const c = one(); if (purse.balance == null) return; const fee = 4e5 * (parseFloat(c.gasPrice) || .025) / 10 ** c.decimals; $('amount').value = String(+Math.max(0, purse.balance - fee).toFixed(Math.min(6, c.decimals))); draw(); };
$('form').addEventListener('submit', e => { e.preventDefault(); $('go').click(); });
$('go').addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); $('go').click(); } });
$('go').addEventListener('click', async e => {
  const mode = $('go').dataset.mode; if (mode === 'link') return;
  e.preventDefault(); if (!data || $('go').getAttribute('aria-disabled') === 'true') return;
  const c = one(); if (mode === 'app') return wallet.openInApp();
  $('result').textContent = ''; if (mode === 'connect') return connect(c);
  purse.sending = true; button(c, typed());
  try {
    const { hash } = await wallet.delegate(c, $('amount').value);
    $('result').replaceChildren('Delegated. ', el('a', { href: c.txBase + hash, target: '_blank', rel: 'noopener', textContent: 'View transaction' })); setTimeout(() => balance(c), 7000);
  } catch (err) { $('result').textContent = err.message; }
  finally { purse.sending = false; draw(); }
});

/* Reading the ridge by pointer, touch or keys */
const plot = $('plot');
function inspect(i) {
  const t = $('tip'); if (i == null || !points.length) { cursor = null; t.hidden = true; screen.cursor(null); return; }
  cursor = i = Math.max(0, Math.min(points.length - 1, i)); const p = points[i], box = plot.getBoundingClientRect();
  screen.cursor({ x: p.x, y: p.y }); t.hidden = false; t.replaceChildren(el('small', { textContent: p.date }), p.line);
  const half = t.offsetWidth / 2; t.style.left = Math.max(half + 8 - box.left, Math.min(document.body.clientWidth - box.left - half - 8, p.x * box.width)) + 'px'; t.style.top = Math.max(t.offsetHeight - 14, (1 - p.y) * box.height) + 'px';
}
const spot = e => { const b = plot.getBoundingClientRect(); inspect(Math.round((e.clientX - b.left) / b.width * (points.length - 1))); };
plot.addEventListener('pointermove', spot); plot.addEventListener('pointerdown', spot);
plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') inspect(null); }); plot.addEventListener('blur', () => inspect(null));
document.addEventListener('pointerdown', e => { if (!plot.contains(e.target)) inspect(null); });
plot.addEventListener('keydown', e => {
  if (e.key === 'Escape') return inspect(null);
  const move = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key]; if (!move) return;
  e.preventDefault(); inspect((cursor ?? (move < 0 ? points.length : -1)) + move);
});

/* Controls */
$('keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(b.dataset.net); });
$('keys').addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], all = [...$('keys').children]; if (d) { e.preventDefault(); all[(all.indexOf(document.activeElement) + d + all.length) % all.length].focus(); } });
addEventListener('hashchange', () => choose(asked(), false));

// Any new size, of the window or of one part (the wallet line, larger text), is fitted again.
let wait = 0, sized = '';
const sizes = () => [innerWidth, innerHeight, ...['plot', 'keys'].flatMap(id => { const b = $(id).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); })].join();
const refit = force => { if (!data || force !== true && sizes() === sized) return; fitKeys(); draw(); sized = sizes(); };
const later = () => { clearTimeout(wait); wait = setTimeout(refit, 60); };
addEventListener('resize', later);
if (window.ResizeObserver) { const o = new ResizeObserver(later); for (const id of ['plot', 'keys']) o.observe($(id)); }
document.fonts?.ready.then(() => refit(true));
if (chain !== NETS[0]) for (const b of $('keys').children) b.setAttribute('aria-pressed', String(b.dataset.net === chain));
screen.set(place(), { y: [], ticks: [] }, { lit: true }); screen.choose(NETS.indexOf(chain));   // the road is there before the numbers are
refresh();
