// The stake page: an amount, a network, one button. The emblems come from stake.wasm, written in Blood.
import { createEmblem, BYTES, SHARDS } from './emblem.js?v=8';

const LIVE = 'https://tonyler.github.io/cybernetics-dashboard/data/snapshot.json';
const NETS = ['cosmos', 'osmosis', 'juno', 'nolus', 'dymension', 'chihuahua'];
const $ = id => document.getElementById(id), plain = (v, max = 2, min = 0) => v.toLocaleString('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
window.CYBERNETICS = { memo: 'Staked with The Cybernetics' };                              // read by wallet.js
const wallet = window.CyberneticsWallet, still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* The chosen network is kept in the address, so a link can open the page on it. */
const asked = () => { const id = new URLSearchParams(location.hash.slice(1) || location.search).get('chain'); return NETS.includes(id) ? id : NETS[0]; };
let chain = asked(), data = null, emblem = null, timer = 0, reading = false;
const one = () => data?.chains[chain], typed = () => Math.max(0, parseFloat($('amount').value.replace(/,/g, '')) || 0);
const say = (...what) => $('result').replaceChildren(...what);
const mark = () => { document.body.dataset.net = chain; for (const i of $('nets').querySelectorAll('input')) i.checked = i.value === chain; };
mark();

async function start() {
  const w = (await WebAssembly.instantiate(await (await fetch('stake.wasm?v=6')).arrayBuffer())).instance.exports;
  w.__wasm_call_ctors?.(); const out = w.blood_alloc(BYTES, 16) >>> 0;
  const make = i => { if (w.emblem(i, out, BYTES) !== SHARDS) throw new Error('emblem ' + i); return new Float32Array(w.memory.buffer.slice(out, out + BYTES)); };
  const probe = document.body.appendChild(el('i', { hidden: true }));
  const hues = NETS.map(id => { probe.dataset.net = id; const c = parseInt(getComputedStyle(probe).getPropertyValue('--net').trim().slice(1), 16); return [c >> 16 & 255, c >> 8 & 255, c & 255].map(x => x / 255); }); probe.remove();
  emblem = createEmblem($('screen'), $('stage'), [...$('nets').children], make, hues, NETS.indexOf(chain), still);
  if (!emblem) throw new Error('This browser cannot draw the emblems');
}

// The rates come first in the file, before a long list of events that only the dashboard needs, so the download stops there.
async function rates(res) {
  const from = res.body.getReader(), decode = new TextDecoder(); let text = '';
  for (;;) {
    const { done, value } = await from.read(); text += done ? decode.decode() : decode.decode(value, { stream: true });
    const end = text.indexOf(',"events":['); if (end > 0 && text.lastIndexOf('"chains":', end) > 0) { from.cancel().catch(() => {}); return JSON.parse(text.slice(0, end) + '}'); }
    if (done) return JSON.parse(text);
  }
}
async function read(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout?.(20000) }); if (!res.ok) throw new Error(res.status + ' ' + url);
  const next = await rates(res); if (!next.chains?.[NETS[0]]) throw new Error('The data is not in the expected shape'); data = next;
}
async function refresh() {
  if (reading) return; reading = true; clearTimeout(timer); let late = false;
  try { await read(LIVE); } catch { late = true; if (!data) await read('../dashboard/last.json?v=4').catch(() => say('The rates did not load. Please reload the page.')); }
  reading = false; timer = setTimeout(() => document.hidden || refresh(), late ? 3e4 : 3e5); draw();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

/* The words. The first line is as large as its room allows. */
// The amount has one size for all six networks: the size at which the longest token name fits. A long amount makes
// the words smaller, and the line keeps its height, so nothing around it moves.
function fit() {
  const line = document.querySelector('.stake'), room = line.clientWidth, token = $('token'), own = token.textContent;
  $('copy').textContent = $('amount').value || '0'; line.style.fontSize = line.style.paddingTop = '';
  const tall = line.offsetHeight; let wide = 0;
  for (const name of [own, ...NETS.map(id => data?.chains[id]?.token).filter(Boolean)]) { token.textContent = name; wide = Math.max(wide, line.scrollWidth); }
  token.textContent = own; if (wide <= room) return;
  line.style.fontSize = parseFloat(getComputedStyle(line).fontSize) * room / wide * .995 + 'px'; line.style.paddingTop = tall - line.offsetHeight + 'px';
}
function draw() {
  const c = one(); if (!c) return fit();
  for (const i of $('nets').querySelectorAll('input')) i.disabled = !data.chains[i.value];
  $('token').textContent = c.token; const many = typed();
  $('yearly').textContent = c.apr == null ? '?' : plain(c.apr, 2, 2) + '%'; $('fine').textContent = `${c.unbonding} days to unstake.`;
  button(c, many); fit();
}
function choose(id, push = true) {
  if (id === chain) return; chain = id; mark(); say();
  if (push) history.replaceState(null, '', id === NETS[0] ? location.pathname : '#chain=' + id); emblem?.show(NETS.indexOf(id)); draw();
  if (!still) for (const word of ['token', 'yearly']) $(word).animate({ opacity: [0, 1] }, { duration: 450, easing: 'ease-out' });   // the new words come up softly
}
$('nets').addEventListener('change', e => choose(e.target.value));
addEventListener('hashchange', () => choose(asked(), false));
$('amount').addEventListener('input', () => { say(); draw(); emblem?.touch(); });
$('amount').addEventListener('focus', e => e.target.select());
// A swipe across the emblem also moves to the next network.
let down = null; $('stage').addEventListener('pointerdown', e => { down = e.clientX; });
addEventListener('pointerup', e => { const d = down == null ? 0 : e.clientX - down; down = null; if (Math.abs(d) > 40) choose(NETS[(NETS.indexOf(chain) + (d < 0 ? 1 : 5)) % 6]); });
addEventListener('resize', fit); document.fonts?.ready.then(fit);

/* The wallet */
const purse = { chainId: '', address: '', balance: null, busy: false, sending: false, failed: '' };
const remember = () => { try { localStorage.setItem('cyb.wallet', '1'); } catch {} }, remembered = () => { try { return localStorage.getItem('cyb.wallet') === '1'; } catch { return false; } };
function go(mode, text, off = false, href = '#') {
  const b = $('go'); b.dataset.mode = mode; b.textContent = text; b.href = href; b.setAttribute('aria-disabled', String(off));
  if (mode === 'link') { b.target = '_blank'; b.rel = 'noopener'; b.removeAttribute('role'); } else { b.removeAttribute('target'); b.setAttribute('role', 'button'); }
}
function button(c, many) {
  const on = purse.chainId === c.chainId && purse.address;
  if (on && purse.balance != null && !$('result').textContent) say(el('button', { type: 'button', id: 'max', title: purse.address, textContent: `Use all ${plain(purse.balance, purse.balance < 1 ? 6 : 2)} ${c.token}`, onclick: all }));
  if (purse.sending) return go('busy', 'Confirm in wallet', true);
  if (c.wallet === false) return go('link', 'Stake on Keplr', false, c.keplrUrl);
  if (!wallet.available()) return wallet.isMobile() ? go('app', 'Open in Keplr') : go('link', 'Get Keplr wallet', false, 'https://www.keplr.app/get');
  if (!on) { go('connect', purse.busy ? 'Connecting' : 'Connect wallet', purse.busy); if (remembered() && !purse.busy && purse.failed !== c.chainId) connect(c, true); return; }
  const over = purse.balance != null && many > purse.balance; go('wallet', over ? `Not enough ${c.token}` : many > 0 ? 'Stake now' : 'Enter an amount', over || !(many > 0));
}
function all() { const c = one(), fee = 4e5 * (parseFloat(c.gasPrice) || .025) / 10 ** c.decimals; $('amount').value = String(+Math.max(0, purse.balance - fee).toFixed(Math.min(6, c.decimals))); draw(); emblem?.touch(); }
async function connect(c, quiet) {
  if (purse.busy) return; purse.busy = true; button(c, typed());
  try { const k = await wallet.connect(c); Object.assign(purse, { chainId: c.chainId, address: k.address, balance: null, failed: '' }); remember(); balance(c); }
  catch (e) { purse.failed = c.chainId; if (!quiet) say(e.message); }
  finally { purse.busy = false; draw(); }
}
const balance = c => wallet.balance(c, purse.address).then(b => { if (purse.chainId === c.chainId) { purse.balance = b.amount; if ($('max')) say(); draw(); } }).catch(() => {});
addEventListener('keplr_keystorechange', () => { purse.chainId = purse.failed = ''; say(); draw(); });
$('form').addEventListener('submit', e => { e.preventDefault(); $('go').click(); });
$('go').addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); $('go').click(); } });
$('go').addEventListener('click', async e => {
  const mode = $('go').dataset.mode; if (mode === 'link') return;
  e.preventDefault(); if (!one() || $('go').getAttribute('aria-disabled') === 'true') return;
  const c = one(); if (mode === 'app') return wallet.openInApp();
  say(); if (mode === 'connect') return connect(c);
  purse.sending = true; button(c, typed());
  try { const { hash } = await wallet.delegate(c, $('amount').value); say('Staked. ', el('a', { href: c.txBase + hash, target: '_blank', rel: 'noopener', textContent: 'View transaction' })); emblem?.cheer(); setTimeout(() => balance(c), 7000); }
  catch (err) { say(err.message); }
  finally { purse.sending = false; draw(); }
});

fit(); start().catch(e => { console.error(e); document.body.dataset.flat = ''; }); refresh();   // without the picture the page still stakes
