// Compares the Blood numbers (WebAssembly) with the old dashboard's own code on the same snapshot.
// Usage: node prep/compare.mjs <folder with the old config.js and data.js>
import fs from 'fs'; import vm from 'vm';
const old = process.argv[2], text = fs.readFileSync('data/snapshot.json'), snap = JSON.parse(text);
const { instance } = await WebAssembly.instantiate(fs.readFileSync('../web/dashboard/crunch.wasm'));
const w = instance.exports; w.__wasm_call_ctors?.();
const N = 1 + 6 * 9 * 90, p = w.blood_alloc(text.length, 16) >>> 0, o = w.blood_alloc(N * 8, 16) >>> 0;
new Uint8Array(w.memory.buffer, p, text.length).set(text);
const t = performance.now(), n = w.crunch(p, text.length, o, N * 8);
console.log('numbers', n, 'ms', (performance.now() - t).toFixed(1));
const v = new Float64Array(w.memory.buffer.slice(o, o + N * 8));
// The old code counts days from "today"; hold it to the snapshot's day.
const RealDate = Date, now = Date.parse(snap.generatedAt);
class FixedDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
const ctx = { window: {}, console, Date: FixedDate, Map, Set, Math }; vm.createContext(ctx);
for (const f of ['config.js', 'data.js']) vm.runInContext(fs.readFileSync(`${old}/${f}`, 'utf8'), ctx);
const daily = ctx.window.CyberneticsData.buildDaily(snap.chains, snap.events, snap.history);
const kinds = ['staked', 'tokens', 'flows', 'flowsTokens', 'stakerRewards', 'stakerRewardsTokens', 'operatorRewards', 'operatorRewardsTokens'];
let same = 0, bad = 0, worst = 0;
['cosmos', 'osmosis', 'juno', 'nolus', 'dymension', 'chihuahua'].forEach((id, a) => kinds.forEach((k, b) => daily.forEach((d, i) => {
  const x = v[1 + (a * 9 + b) * 90 + i], y = d[k][id] ?? NaN;
  const off = Number.isNaN(x) && Number.isNaN(y) ? 0 : Math.abs(x - y) / Math.max(1e-9, Math.abs(y));
  if (off < 1e-9) same++; else { bad++; if (bad < 6) console.log('differs', id, k, d.date, x, y); }
  worst = Math.max(worst, off || 0);
})));
console.log({ same, bad, worst, lastDay: new Date(v[0] * 864e5).toISOString() });
