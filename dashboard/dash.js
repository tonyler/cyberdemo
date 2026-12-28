// The dashboard's controls and numbers. The daily series are worked out by crunch.wasm, which is
// written in Blood; this file asks for live data, puts numbers on the page and steers the pixel screen.
import { createScreen, COLOURS } from './screen.js?v=1';

const LIVE = 'https://tonyler.github.io/cybernetics-dashboard/data/snapshot.json';
const NETS = ['cosmos', 'osmosis', 'juno', 'nolus', 'dymension', 'chihuahua'];
const DAYS = 90, KINDS = 9, DAY = 864e5, PAGE = 12, MORE = 20, BLOCKS = 50;
const KIND = { staked: 0, flows: 2, stakerRewards: 4, operatorRewards: 6 }, RECORDED = 8;   // +1 = the same in tokens
const $ = id => document.getElementById(id), body = document.body;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 899px)');
window.CYBERNETICS = { memo: 'Staked with The Cybernetics' };                              // read by wallet.js
const wallet = window.CyberneticsWallet;
const screen = createScreen($('screen'), { still });

/* Words and numbers */
const plain = (v, max = 2, min = 0) => v.toLocaleString('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
const usd = (v, d = 0) => '$' + plain(v, d, d);
const compact = v => { const a = Math.abs(v); return '$' + (a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(a < 10 ? 2 : 0)); };
const amount = v => { const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : plain(v, a >= 1000 ? 0 : 2); };
const sign = v => v < 0 ? '-' : '+';
const dayName = n => new Date(n * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayOf = date => Math.floor(Date.parse(date) / DAY);
const ago = d => { const m = Math.max(0, (Date.now() - d) / 6e4); return m < 1 ? 'now' : m < 60 ? (m | 0) + 'm' : m < 1440 ? (m / 60 | 0) + 'h' : m < 10080 ? (m / 1440 | 0) + 'd' : dayName(d / DAY); };
const known = v => v === v;
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };

/* The address keeps the state, with the same names as the first dashboard, so old links still work. */
const START = { view: 'charts', chain: 'all', metric: 'staked', days: 30, type: 'all', flowType: 'all', day: '', lines: 'value' };
const VALID = {
  view: ['charts', 'explorer', 'inflows', 'uptime', 'stake'], chain: ['all', ...NETS], metric: ['staked', 'stakerRewards', 'operatorRewards'], days: [7, 30, 90],
  type: ['all', 'delegation', 'redelegation', 'undelegation', 'vote', 'unbonded'], flowType: ['all', 'delegation', 'redelegation', 'undelegation', 'unbonded'], lines: ['value', 'both', 'tokens']
};
const state = { ...START };
if (!location.hash && Object.keys(START).some(k => new URLSearchParams(location.search).has(k))) history.replaceState(null, '', location.pathname + '#' + location.search.slice(1));   // links written with ? work too
let limit = PAGE;
function readHash() {
  const q = new URLSearchParams(location.hash.slice(1)); Object.assign(state, START);
  for (const k in START) if (q.has(k)) {
    const v = k === 'days' ? +q.get(k) : q.get(k);
    if (k === 'day' ? /^\d{4}-\d\d-\d\d$/.test(v) : VALID[k].includes(v)) state[k] = v;
  }
}
const hashOf = s => { const q = new URLSearchParams(); for (const k in START) if (s[k] !== START[k]) q.set(k, s[k]); return '#' + q; };
function set(change) {
  const before = { ...state };
  if ('chain' in change || 'days' in change || 'view' in change) change = { day: '', ...change };
  Object.assign(state, change); limit = PAGE;
  if (hashOf(before) === hashOf(state)) return;
  history[before.view === state.view ? 'replaceState' : 'pushState'](null, '', hashOf(state));
  render(before);
}

/* Data */
let data = null, daily = null, lastDay = 0, stale = false, loading = true;
const at = (net, kind, day) => daily[(net * KINDS + kind) * DAYS + day];
const blood = WebAssembly.instantiateStreaming ? WebAssembly.instantiateStreaming(fetch('crunch.wasm?v=1')).catch(slow) : slow();
async function slow() { return WebAssembly.instantiate(await (await fetch('crunch.wasm?v=1')).arrayBuffer()); }
let started = false;
async function crunch(bytes) {
  const w = (await blood).instance.exports, count = 1 + NETS.length * KINDS * DAYS;
  if (!started) { w.__wasm_call_ctors?.(); started = true; }
  const input = w.blood_alloc(bytes.length, 16) >>> 0, output = w.blood_alloc(count * 8, 16) >>> 0;
  new Uint8Array(w.memory.buffer, input, bytes.length).set(bytes);
  const got = w.crunch(input, bytes.length, output, count * 8);
  const out = got === count ? new Float64Array(w.memory.buffer.slice(output, output + count * 8)) : null;
  w.blood_free(input, bytes.length); w.blood_free(output, count * 8);
  if (!out) throw new Error('The data is not in the expected shape');
  return out;
}
async function read(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout?.(20000) }); if (!res.ok) throw new Error(res.status + ' ' + url);
  const bytes = new Uint8Array(await res.arrayBuffer()), next = JSON.parse(new TextDecoder().decode(bytes));
  if (data && next.generatedAt === data.generatedAt) return;
  const out = await crunch(bytes);
  lastDay = out[0]; daily = out.subarray(1);
  next.events.sort((a, b) => a.date < b.date ? 1 : -1);
  data = next;
}
let timer = 0;
async function refresh() {
  clearTimeout(timer); loading = true; if (stale) status();
  const first = !data; let live = true;
  try { await read(LIVE); stale = false; }
  catch (e) { live = false; stale = true; if (!data) await read('last.json?v=1').catch(() => {}); }
  loading = false; timer = setTimeout(() => document.hidden ? 0 : refresh(), live ? 3e5 : 3e4);
  if (data) { putBlocks(); render(first ? null : { ...state }, first); }
  status();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !loading && Date.now() - Date.parse(data?.generatedAt || 0) > 3e5) refresh(); });
function status() {
  const box = $('status'); box.replaceChildren();
  if (!data) { box.append(stale ? 'Live data did not load. Numbers from ' + body.dataset.built : ''); return; }
  const t = Date.parse(data.generatedAt);
  if (stale) {
    const retry = el('button', { type: 'button', textContent: loading ? 'Trying…' : 'Try again', onclick: refresh });
    box.append(`Live data did not load. Numbers from ${dayName(lastDay)} `, retry);
  } else { const a = ago(t); box.append(a === 'now' ? 'Updated just now' : /[mhd]$/.test(a) ? `Updated ${a} ago` : `Updated ${a}`); }
}
setInterval(() => { if (data && !loading) status(); }, 6e4);

const mine = () => state.chain === 'all' ? NETS.filter(id => data.chains[id]) : [state.chain];
const one = () => state.chain === 'all' ? null : data.chains[state.chain];
/// The chosen networks added up for each day. Unknown is left out, and is unknown only when nothing is known.
function series(kind, days, ids = mine()) {
  return Array.from({ length: days }, (_, i) => {
    let sum = 0, any = false;
    for (const id of ids) { const v = at(NETS.indexOf(id), kind, DAYS - days + i); if (known(v)) { sum += v; any = true; } }
    return any ? sum : NaN;
  });
}

/* The big number rolls to its new value and can be interrupted at any moment. */
let shown = 0, rolling = 0;
function big(value, write, unit = '') {
  cancelAnimationFrame(rolling); $('unit').textContent = unit;
  if (!known(value)) { $('big').textContent = 'unavailable'; return; }
  const from = shown, t0 = performance.now();
  const tick = t => {
    const p = Math.min(1, Math.max(0, (t - t0) / 520)), e = 1 - (1 - p) ** 4;
    shown = p === 1 ? value : from + (value - from) * e; $('big').textContent = write(shown);
    if (p < 1) rolling = requestAnimationFrame(tick);
  };
  still || document.hidden || !from ? (shown = value, $('big').textContent = write(value)) : tick(t0);
}

/* What the plot shows: points with their words, and a shape for the pixel screen. */
let points = [], cursor = null, block = null, reads = '', plotIs = 'line';
const span = (list, low = .25, high = .06) => {
  const v = list.filter(known); if (!v.length) return null;
  const min = Math.min(...v), max = Math.max(...v), s = max - min || Math.abs(max) * .01 || 1;
  return { lo: min >= 0 ? Math.max(0, min - s * low) : min - s * low, hi: max + s * high };
};
const fit = (list, r) => list.map(v => known(v) && r ? (v - r.lo) / (r.hi - r.lo) : NaN);
function niceTicks(lo, hi, want = 3) {
  const raw = (hi - lo) / want, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw) || raw, out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out.slice(0, 5);
}
function axis(ticks, write) {                       // ticks: [height 0..1, value]
  $('ticks').replaceChildren(...ticks.map(([h, v]) => { const s = el('span', { textContent: write(v) }); s.style.top = (1 - h) * 100 + '%'; return s; }));
  return ticks.map(t => t[0]).filter(h => h > .02).slice(0, 4);
}
const short = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; const f = (x, u) => s + +x.toFixed(x < 10 ? 2 : 1) + u; return a >= 1e9 ? f(a / 1e9, 'B') : a >= 1e6 ? f(a / 1e6, 'M') : a >= 1e3 ? f(a / 1e3, 'K') : s + +a.toPrecision(3); };
const money = v => (v < 0 ? '-$' : '$') + short(Math.abs(v));

function place(road) {
  const c = $('screen').getBoundingClientRect(), p = $('plot').getBoundingClientRect(), k = $('keys').getBoundingClientRect();
  const x = p.left - c.left, top = p.top - c.top, base = Math.round(p.bottom - c.top), pad = parseFloat(getComputedStyle($('keys')).paddingLeft);
  const wall = state.view === 'uptime';
  return {
    left: x, right: x + p.width, base, roof: top,
    top: wall ? top : base + 1, bottom: wall ? base : (phone.matches ? k.top : innerHeight - k.height) - (phone.matches && c.top < 0 ? c.top : 0),
    far: wall ? 1 : .42, road: road ? 1 : 0, half: (k.width - pad * 2 + 6) / 2, mid: k.left + k.width / 2
  };
}
const EMPTY = { y: [], ticks: [] };

function charts() {
  const kind = KIND[state.metric], stake = state.metric === 'staked', c = one(), days = state.days;
  const value = !c || state.lines !== 'tokens', tokens = !!c && state.lines !== 'value';
  const v = series(kind, days), t = c ? series(kind + 1, days) : null, main = value ? v : t;
  const words = value ? x => stake ? compact(x) : usd(x, x < 100 ? 2 : 0) : x => amount(x);
  const good = main.filter(known), first = good[0], last = good.at(-1) ?? NaN;
  big(last, words, [value ? '' : c.token, stake ? '' : 'per day'].filter(Boolean).join(' '));
  let note = 'Estimate from stake and yearly rate';
  if (stake) {
    note = first > 0 && good.length > 1 ? `${last >= first ? '+' : ''}${((last - first) / first * 100).toFixed(2)}% in ${days} days` : 'Change unknown';
    if (c && value) { const d = t.at(-1) - t[0]; note += Math.abs(d) < 1e-9 ? `, no change in ${c.token}` : `, ${sign(d)}${amount(Math.abs(d))} ${c.token}`; }
  }
  $('note').textContent = note;
  const ids = mine().map(id => NETS.indexOf(id));
  points = v.map((x, i) => {
    const day = DAYS - days + i, guess = stake && ids.some(n => !at(n, RECORDED, day)), y = known(main[i]) ? main[i] : null;
    return { x: days > 1 ? i / (days - 1) : 0, date: dayName(lastDay - days + 1 + i) + (guess ? ', estimate' : ''),
      lines: [value && (known(x) ? usd(x, stake ? 0 : 2) + (stake ? '' : ' a day') : 'Rate unavailable'), c && known(t[i]) && `${amount(t[i])} ${c.token}${stake ? '' : ' a day'}`].filter(Boolean), y };
  });
  const r = span(main), y = fit(main, r), both = value && tokens; points.forEach((p, i) => p.y = known(y[i]) ? y[i] : null);
  const ticks = r && good.some(Boolean) ? axis(niceTicks(r.lo, r.hi).map(x => [(x - r.lo) / (r.hi - r.lo), x]).filter(([h]) => h > .06 && h < .98), value ? money : short) : axis([], money);
  $('plot').setAttribute('aria-label', `${known(last) ? words(last) : 'Unavailable'}${stake ? '' : ' a day'}, ${note}. Use the arrow keys to read each day.`);
  return { y, alt: both ? fit(t, span(t)) : null, ticks, dot: known(y.at(-1)) ? { x: 1, y: y.at(-1) } : null };
}

// Bars around a zero line. Outflow is drawn hollow, so it does not depend on colour.
function bars(list, alt) {
  const up = Math.max(1e-9, ...list), down = Math.max(up * .15, ...list.map(v => -v)), all = up + down, zero = down / all;
  let line = null;
  if (alt) { const a = Math.max(1e-9, ...alt), b = Math.max(a * .15, ...alt.map(v => -v)), k = Math.min(up / a, down / b); line = alt.map(v => v * k / all); }
  return { shape: { bars: true, y: list.map(v => v / all), alt: line, zero }, spot: v => zero + v / all, up, down };
}
function inflows() {
  const c = one(), days = state.days, value = !c || state.lines !== 'tokens', tokens = !!c && state.lines !== 'value';
  const v = series(KIND.flows, days), t = c ? series(KIND.flows + 1, days) : null, main = value ? v : t, net = main.reduce((a, b) => a + b, 0);
  big(net, x => sign(x) + (value ? compact(Math.abs(x)) : amount(Math.abs(x))), value ? '' : c.token);
  const sum = c && value ? t.reduce((a, b) => a + b, 0) : 0;
  $('note').textContent = `Net ${net < 0 ? 'outflow' : 'inflow'} in ${days} days` + (c && value ? `, ${sign(sum)}${amount(Math.abs(sum))} ${c.token}` : '');
  const b = bars(main, value && tokens ? t : null);
  points = v.map((x, i) => ({ x: (i + .5) / days, y: null, day: lastDay - days + 1 + i, date: dayName(lastDay - days + 1 + i),
    lines: [value && sign(x) + usd(Math.abs(x)), c && `${sign(t[i])}${amount(Math.abs(t[i]))} ${c.token}`].filter(Boolean) }));
  const step = niceTicks(-b.down, b.up, 3).map(x => [b.spot(x), x]).filter(([h, x]) => h > .04 && h < .99 || x === 0);
  b.shape.ticks = axis(step, x => x === 0 ? '0' : value ? money(x) : short(x));
  $('plot').setAttribute('aria-label', `Net ${net < 0 ? 'outflow' : 'inflow'} ${value ? usd(Math.abs(net)) : amount(Math.abs(net)) + ' ' + c.token} in ${days} days. Use the arrow keys to choose a day.`);
  return b.shape;
}

const FAMILY = { delegation: ['delegation'], redelegation: ['redelegation'], undelegation: ['undelegation', 'unbonded'], vote: ['vote'], unbonded: ['unbonded'] };
const FLOWS = ['delegation', 'undelegation', 'redelegation', 'unbonded'];
const NAMES = { all: 'All', delegation: 'Delegations', redelegation: 'Redelegations', undelegation: 'Undelegations', vote: 'Votes', unbonded: 'Completed' };
const here = e => state.chain === 'all' || e.chain === state.chain;
const wanted = {
  explorer: (e, type = state.type) => type === 'all' || FAMILY[type].includes(e.type),
  inflows: (e, type = state.flowType) => type === 'all' || e.type === type
};
function explorer() {
  const list = data.events.filter(e => here(e) && wanted.explorer(e)), per = new Array(DAYS).fill(0);
  for (const e of list) { const i = DAYS - 1 - (lastDay - dayOf(e.date)); if (i >= 0 && i < DAYS) per[i]++; }
  big(list.length, x => plain(Math.round(x), 0));
  const oldest = list.at(-1);
  $('note').textContent = (state.type === 'all' ? 'Events' : NAMES[state.type]) + (oldest ? ` since ${dayName(Date.parse(oldest.date) / DAY)}` : '');
  points = per.map((n, i) => ({ x: (i + .5) / DAYS, y: null, date: dayName(lastDay - DAYS + 1 + i), lines: [`${n} ${n === 1 ? 'event' : 'events'}`] }));
  const max = Math.max(1, ...per);
  const ticks = axis(niceTicks(0, max, 2).filter(v => v > 0 && v % 1 === 0).map(v => [v / max * .96, v]), v => plain(v));
  $('plot').setAttribute('aria-label', `Events for each of the last ${DAYS} days, ${max} at most. Use the arrow keys to read each day.`);
  return { bars: true, zero: 0, y: per.map(n => n / max * .96), ticks };
}

// Line drawings for the kinds of transaction: in, out, across, done and vote.
const ART = {
  delegation: 'M12 3v12M7 10l5 5 5-5M4 20h16', undelegation: 'M12 15V3M7 8l5-5 5 5M4 20h16', redelegation: 'M3 8h17M15 3l5 5-5 5M21 17H4M9 12l-5 5 5 5',
  unbonded: 'M4 12l6 6L21 6', vote: 'M4 4h16v16H4zM8 12l3 3 5-6'
};
function row(e) {
  const c = data.chains[e.chain], when = Date.parse(e.date), box = el(e.hash ? 'a' : 'div');
  if (e.hash) { box.href = c.txBase + e.hash; box.target = '_blank'; box.rel = 'noopener'; }
  box.dataset.net = e.chain;
  box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ART[e.type] || ART.vote}"/></svg>`;
  const peer = e.type === 'redelegation' && e.peerName ? (e.dir === 'in' ? 'from ' : 'to ') + e.peerName : '';
  const back = e.type === 'undelegation' ? Date.parse(e.unbondsAt || '') || when + c.unbonding * DAY : 0;
  const time = el('time', { textContent: ago(when), title: new Date(when).toUTCString(), dateTime: e.date });
  box.append(
    el('span', {}, el('b', { textContent: e.text }), el('small', {}, el('em', { textContent: c.name }), (phone.matches ? ' · ' + ago(when) : '') + (peer ? ' · ' + peer : ''))),
    el('span', { className: 'sum' }, e.detail.replace('−', '-'), back > Date.now() ? el('small', { textContent: 'unbonds ' + dayName(back / DAY) }) : null), time);
  return el('li', {}, box);
}
function list() {
  const view = state.view, key = view === 'explorer' ? 'type' : 'flowType', from = lastDay - state.days + 1;
  const pool = data.events.filter(e => here(e) && (view === 'explorer' || FLOWS.includes(e.type) && dayOf(e.date) >= from && (!state.day || e.date.slice(0, 10) === state.day)));
  const found = pool.filter(e => wanted[view](e)), held = document.activeElement?.dataset?.type;
  $('filters').replaceChildren(
    ...(state.day && view === 'inflows' ? [el('button', { type: 'button', id: 'day', textContent: dayName(dayOf(state.day)) + ' ×', ariaLabel: `Show all days, not only ${dayName(dayOf(state.day))}`, onclick: () => { set({ day: '' }); $('plot').focus({ preventScroll: true }); } })] : []),
    ...VALID[key].map(t => { const b = el('button', { type: 'button', textContent: NAMES[t], ariaPressed: String(state[key] === t), onclick: () => set({ [key]: t }) }); b.dataset.type = t; return b; }));
  if (held) $('filters').querySelector(`[data-type=${held}]`)?.focus({ preventScroll: true });
  $('rows').replaceChildren(...found.slice(0, limit).map(row));
  $('empty').hidden = found.length > 0; $('empty').textContent = 'No transactions here';
  $('more').hidden = found.length <= limit;
  $('more').textContent = `Show more (${plain(found.length - limit)} left)`;
}
$('more').onclick = () => { const n = limit; limit += MORE; list(); $('rows').children[n]?.firstChild.focus({ preventScroll: true }); };

/* Uptime */
function putBlocks() {                              // row 0 is the oldest and nearest; 50 blocks for each network
  const out = new Uint8Array(300);
  NETS.forEach((id, n) => { const b = data.uptimeBlocks?.[id]; if (b) for (let i = 0; i < BLOCKS; i++) { const s = b.blocks[b.latest - BLOCKS + 1 + i]; out[n * BLOCKS + i] = s === undefined ? 0 : s ? 255 : 128; } });
  screen.blocks(out);
}
function uptime() {
  let window_ = 0, missed = 0;
  for (const id of mine()) { const u = data.uptime?.[id]; if (u) { window_ += u.window; missed += u.missed; } }
  big(window_ ? (1 - missed / window_) * 100 : NaN, x => x.toFixed(2) + '%');
  $('note').textContent = window_ ? `${plain(window_ - missed)} of ${plain(window_)} blocks signed` : 'Not known right now';
  $('lanes').replaceChildren(...NETS.filter(id => data.chains[id]).map(id => {
    const u = data.uptime?.[id], c = data.chains[id], b = data.uptimeBlocks?.[id], seen = b ? Object.values(b.blocks) : [], lost = seen.filter(s => !s).length;
    const li = el('li', {}, el('span', { className: 'l-name', textContent: c.name }), el('b', { textContent: u ? (u.uptime * 100).toFixed(2) + '%' : 'unknown' }),
      el('small', { textContent: u ? `${plain(u.missed)} missed in ${plain(u.window)}` : '' }), el('span', { className: 'sr', textContent: b ? `${lost} missed of the last ${seen.length} blocks` : '' }),
      c.jailed || !c.active ? el('strong', { textContent: c.jailed ? 'Jailed' : 'Inactive' }) : null);
    li.dataset.net = id; return li;
  }));
  $('ticks').replaceChildren(); points = [];
  $('plot').setAttribute('aria-label', 'The last 50 blocks of each network. Use the arrow keys to read each block.');
  return EMPTY;
}

/* Stake */
const purse = { chainId: '', address: '', balance: null, busy: false, sending: false };
const remember = on => { try { on ? localStorage.setItem('cyb.wallet', '1') : localStorage.removeItem('cyb.wallet'); } catch {} };
const remembered = () => { try { return localStorage.getItem('cyb.wallet') === '1'; } catch { return false; } };
const typed = () => Math.max(0, parseFloat($('amount').value.replace(/,/g, '')) || 0);
function stake() {
  const c = one(), many = typed(), facts = $('facts'); points = [];
  $('amount').disabled = !c; $('token').textContent = c?.token || ''; $('wallet').hidden = true;
  if (!c) {
    cancelAnimationFrame(rolling); shown = 0; $('big').textContent = 'Stake'; $('unit').textContent = ''; $('note').textContent = 'Choose a network below'; $('ticks').replaceChildren();
    facts.replaceChildren(); go('', 'Choose a network', true); $('plot').setAttribute('aria-label', 'Choose a network to see what staking earns');
    return EMPTY;
  }
  const rate = c.apr == null ? NaN : c.apr / 100, tok = v => plain(v, v < 1 ? 4 : 2) + ' ' + c.token;
  big(many * rate, x => plain(x, x >= 1e4 ? 0 : x < 1 ? 4 : 2), known(rate) ? c.token + ' a year' : '');
  $('note').textContent = known(rate) ? `Worth ${usd(many * rate * c.price, many * rate * c.price < 1000 ? 2 : 0)} at today's price` : 'Yearly rate unavailable';
  const months = known(rate) ? Array.from({ length: 13 }, (_, m) => many * (1 + rate / 12) ** m) : [];
  const flat = !(months[12] > months[0]), y = months.map(v => flat ? .3 : .22 + (v - months[0]) / (months[12] - months[0]) * .62);
  points = months.map((v, m) => ({ x: m / 12, y: y[m], date: m ? `After ${m} month${m > 1 ? 's' : ''}` : 'Today', lines: [tok(v)] }));
  facts.replaceChildren(...[['Yearly rate, after commission', known(rate) ? c.apr.toFixed(1) + '%' : 'unavailable'], known(rate) && ['After 1 year, rewards restaked monthly', tok(months[12])],
    ['Validator commission', plain(c.commission * 100) + '%'], ['Time to unstake', c.unbonding + ' days']].filter(Boolean).map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
  $('plot').setAttribute('aria-label', known(rate) ? `${tok(many)} becomes ${tok(months[12])} after one year at today's rate. Use the arrow keys to read each month.` : 'Yearly rate unavailable');
  button(c, many);
  return { y, dot: y.length ? { x: 1, y: y[12] } : null, ticks: months.length ? axis(flat ? [[.3, months[0]]] : [[.22, months[0]], [.84, months[12]]], short) : [] };
}
function go(mode, text, off = false, href = '#') {
  const b = $('go'); b.dataset.mode = mode; b.textContent = text; b.href = href; b.setAttribute('aria-disabled', String(off));
  if (mode === 'link') { b.target = '_blank'; b.rel = 'noopener'; b.removeAttribute('role'); } else { b.removeAttribute('target'); b.setAttribute('role', 'button'); }
}
function button(c, many) {
  const on = purse.chainId === c.chainId && purse.address;
  $('wallet').hidden = !on;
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
const restake = () => { if (data && state.view === 'stake') draw({}); };
async function connect(c, quiet) {
  if (purse.busy) return; purse.busy = true; button(c, typed());
  try {
    const k = await wallet.connect(c); Object.assign(purse, { chainId: c.chainId, address: k.address, balance: null, failed: '' }); remember(true); balance(c);
  } catch (e) { purse.failed = c.chainId; if (!quiet) $('result').textContent = e.message; }
  finally { purse.busy = false; restake(); }
}
const balance = c => wallet.balance(c, purse.address).then(b => { if (purse.chainId === c.chainId) { purse.balance = b.amount; restake(); } }).catch(() => {});
addEventListener('keplr_keystorechange', () => { purse.chainId = purse.failed = ''; restake(); });
$('amount').addEventListener('input', () => { $('result').textContent = ''; restake(); });
$('max').onclick = () => { const c = one(); if (!c || purse.balance == null) return; const fee = 4e5 * (parseFloat(c.gasPrice) || .025) / 10 ** c.decimals; $('amount').value = String(+Math.max(0, purse.balance - fee).toFixed(Math.min(6, c.decimals))); restake(); };
$('form').addEventListener('submit', e => { e.preventDefault(); $('go').click(); });
$('go').addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); $('go').click(); } });
$('go').addEventListener('click', async e => {
  const c = one(), mode = $('go').dataset.mode; if (mode === 'link') return;
  e.preventDefault(); if (!c || $('go').getAttribute('aria-disabled') === 'true') return;
  if (mode === 'app') return wallet.openInApp();
  $('result').textContent = ''; if (mode === 'connect') return connect(c);
  purse.sending = true; button(c, typed());
  try {
    const { hash } = await wallet.delegate(c, $('amount').value);
    $('result').replaceChildren('Delegated. ', el('a', { href: c.txBase + hash, target: '_blank', rel: 'noopener', textContent: 'View transaction' })); setTimeout(() => balance(c), 7000);
  } catch (err) { $('result').textContent = err.message; }
  finally { purse.sending = false; restake(); }
});

/* Drawing it all */
const VIEW = { charts, inflows, explorer, uptime, stake };
function keyValue(id) {
  const n = NETS.indexOf(id), c = data.chains[id];
  if (state.view === 'charts') { const v = at(n, KIND[state.metric], DAYS - 1); return known(v) ? compact(v) : 'unknown'; }
  if (state.view === 'inflows') { const v = series(KIND.flows, state.days, [id]).reduce((a, b) => a + b, 0); return sign(v) + compact(Math.abs(v)); }
  if (state.view === 'explorer') return plain(data.events.filter(e => e.chain === id && wanted.explorer(e)).length);
  if (state.view === 'uptime') { const u = data.uptime?.[id]; return u ? (u.uptime * 100).toFixed(2) + '%' : 'unknown'; }
  return c.apr == null ? 'unknown' : c.apr.toFixed(1) + '%';
}
function draw({ sweep = false, lane = null }) {
  const c = one(), view = state.view, shape = VIEW[view]();
  shape.colour = c ? COLOURS[NETS.indexOf(c.id)] : undefined;
  const road = ['charts', 'uptime'].includes(view);                                  // the floor stays off the busy views
  screen.set(place(road), shape, { sweep, lane }); screen.choose(c ? NETS.indexOf(c.id) : -1);
  const reading = view === reads && !sweep, i = cursor, b = block; reads = view; block = null; inspect(null); screen.pick(null); mark();
  if (reading && b) look(...b); else if (reading && i != null) inspect(i);         // new data or a new size keeps the reading open
}
function render(before = null, first = false) {
  const view = state.view, moved = !before || before.view !== view;
  body.dataset.view = view;
  document.querySelectorAll('nav a').forEach(a => a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  for (const id of ['metric', 'days']) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === String(state[id]))));
  $('list').hidden = !['explorer', 'inflows'].includes(view); $('stake').hidden = view !== 'stake';
  if (moved && before) scrollTo(0, 0);
  if (!data) return;
  const c = one(); if (state.chain !== 'all' && !c) { state.chain = 'all'; return render(before, first); }
  body.toggleAttribute('data-any', !!c); c ? document.querySelector('.scene').dataset.net = c.id : delete document.querySelector('.scene').dataset.net; $('stake').dataset.net = c?.id || '';
  $('chip').hidden = !c; $('chip').textContent = c?.name || '';
  const two = c && (view === 'charts' || view === 'inflows'); $('legend').hidden = !two;
  $('legend').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(state.lines !== (b.dataset.line === 'value' ? 'tokens' : 'value'))));
  $('keys').querySelectorAll('button').forEach(b => { const id = b.dataset.net; b.hidden = !data.chains[id]; if (b.hidden) return; b.setAttribute('aria-pressed', String(id === state.chain)); b.querySelector('b').textContent = keyValue(id); });
  const days = view === 'explorer' ? DAYS : state.days, plan = view === 'stake', wall = view === 'uptime';
  $('from').textContent = plan ? c ? 'Today' : '' : wall ? 'Last 50 blocks, newest on top' + (NETS.some(id => Object.values(data.uptimeBlocks?.[id]?.blocks || {}).includes(false)) ? ', outlined = missed' : '') : dayName(lastDay - days + 1); $('to').textContent = plan ? c ? '1 year' : '' : wall ? '' : dayName(lastDay);
  if (moved || !before || before.chain !== state.chain) $('result').textContent = '';
  if (!$('list').hidden) list();
  const changed = before && before.chain !== state.chain, lane = changed && c && !moved ? NETS.indexOf(c.id) : null;
  draw({ sweep: moved || changed, lane });
  if (before && hashOf(before) !== hashOf(state)) $('say').textContent = `${c ? c.name : 'All networks'}. ${$('plot').getAttribute('aria-label')}`;
}

/* Reading the plot by pointer, touch or keys */
function tip(x, y, title, lines) {
  const t = $('tip'), w = $('plot').clientWidth, h = $('plot').clientHeight; t.hidden = false;
  t.replaceChildren(el('small', { textContent: title }), ...lines.flatMap((l, i) => i ? [el('br'), l] : [l]));
  const half = t.offsetWidth / 2, box = $('plot').getBoundingClientRect();
  t.style.left = Math.max(half + 8 - box.left, Math.min(document.body.clientWidth - box.left - half - 8, x * w)) + 'px'; t.style.top = Math.max(t.offsetHeight - 14, (1 - y) * h) + 'px';
}
function inspect(i) {
  if (i == null || !points.length) { cursor = null; $('tip').hidden = true; if (state.view !== 'uptime' || !points.length) { screen.cursor(null); screen.pick(null); } return; }
  cursor = i = Math.max(0, Math.min(points.length - 1, i));
  const p = points[i]; screen.cursor({ x: p.x, y: p.y }); tip(p.x, p.y ?? .92, p.date, p.lines);
}
function mark() { if (state.view === 'inflows' && state.day) { const p = points.find(p => p.day === dayOf(state.day)); if (p) screen.cursor({ x: p.x, y: null }); } }
function look(lane, i) {                            // one lamp on the uptime panel
  const id = NETS[lane], b = data.uptimeBlocks?.[id]; if (!b) return;
  block = [lane, i]; const h = b.latest - BLOCKS + 1 + i, s = b.blocks[h], r = i / 5 | 0;
  const k = $('keys').getBoundingClientRect(), pad = parseFloat(getComputedStyle($('keys')).paddingLeft), full = k.width - pad * 2 + 6;
  screen.pick([lane, i]); tip((pad - 3 + full * (lane + .05 + (i % 5 + .5) * .18) / 6) / $('plot').clientWidth, (r + 1) / 10, `${data.chains[id].name}, block ${plain(h)}`, [s === undefined ? 'Not known' : s ? 'Signed' : 'Missed']);
}
const plot = $('plot');
const spot = e => {
  const b = plot.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
  if (state.view === 'uptime') {
    const pad = parseFloat(getComputedStyle($('keys')).paddingLeft), u = (e.clientX - pad + 3) / ($('keys').offsetWidth - pad * 2 + 6) * 6, lane = Math.floor(u);
    if (lane >= 0 && lane < 6) look(lane, Math.max(0, Math.min(9, 9 - Math.floor(y * 10))) * 5 + Math.max(0, Math.min(4, Math.floor((u - lane - .05) / .18))));
    return null;
  }
  return Math.round(state.view === 'charts' || state.view === 'stake' ? x * (points.length - 1) : x * points.length - .5);
};
const leave = () => { inspect(null); screen.pick(null); block = null; mark(); };
plot.addEventListener('pointermove', e => { if (data) { const i = spot(e); if (i != null) inspect(i); } });
plot.addEventListener('pointerdown', e => { if (data) { const i = spot(e); if (i != null) inspect(i); } });
plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') leave(); });
document.addEventListener('pointerdown', e => { if (!plot.contains(e.target)) leave(); });
plot.addEventListener('blur', leave);
plot.addEventListener('click', e => { if (data && state.view === 'inflows') { const p = points[Math.max(0, Math.min(points.length - 1, spot(e)))]; pickDay(p.day); } });
function pickDay(d, keep) { const s = new Date(d * DAY).toISOString().slice(0, 10); set({ day: state.day === s && !keep ? '' : s }); inspect(points.findIndex(p => p.day === d)); }
plot.addEventListener('keydown', e => {
  const move = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9, ArrowUp: 5, ArrowDown: -5 }[e.key]; if (!data) return;
  if (e.key === 'Escape') { leave(); if (state.day) set({ day: '' }); return; }
  if (!move) return;
  if (state.view === 'uptime') {
    e.preventDefault(); const [l, i] = block || [0, 44], n = l * 50 + i;
    if (!block) return look(0, 45);
    if (Math.abs(move) === 5) return look(l, i + move < 0 || i + move > 49 ? i : i + move);
    if (Math.abs(move) > 5) return look(move < 0 ? 0 : 5, i);
    const col = l * 5 + i % 5 + move; if (col >= 0 && col < 30) look(col / 5 | 0, (i / 5 | 0) * 5 + col % 5); return;
  }
  if (Math.abs(move) === 5 || !points.length) return;
  e.preventDefault();
  const from = cursor ?? (state.day ? points.findIndex(p => p.day === dayOf(state.day)) : move < 0 ? points.length : points.length - 2), i = Math.max(0, Math.min(points.length - 1, from + move));
  if (state.view === 'inflows') pickDay(points[i].day, true); else inspect(i);
});

/* Controls */
document.querySelector('nav').addEventListener('click', e => { const a = e.target.closest('a'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); set({ view: a.dataset.view }); } });
$('metric').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ metric: b.dataset.value }); });
$('days').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ days: +b.dataset.value }); });
$('keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ chain: state.chain === b.dataset.net ? 'all' : b.dataset.net }); });
$('keys').addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], all = [...$('keys').children]; if (d) { e.preventDefault(); all[(all.indexOf(document.activeElement) + d + all.length) % all.length].focus(); } if (e.key === 'Escape') set({ chain: 'all' }); });
$('chip').onclick = () => { const id = state.chain; set({ chain: 'all' }); $('keys').querySelector(`[data-net=${id}]`).focus({ preventScroll: true }); };
$('legend').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const on = { value: state.lines !== 'tokens', tokens: state.lines !== 'value' }, k = b.dataset.line; on[k] = !on[k];
  if (!on.value && !on.tokens) on[k === 'value' ? 'tokens' : 'value'] = true;         // one line always stays
  set({ lines: on.value && on.tokens ? 'both' : on.value ? 'value' : 'tokens' });
});
const travel = () => { const before = { ...state }; readHash(); limit = PAGE; if (hashOf(before) !== hashOf(state)) render(before); };
addEventListener('popstate', travel); addEventListener('hashchange', travel);
let wait = 0;
addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => data && draw({}), 80); });
document.fonts?.ready.then(() => data && draw({}));

readHash(); render(); refresh();
