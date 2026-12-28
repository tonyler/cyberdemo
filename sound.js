// The soundtrack: synthwave, played live by the browser. No recordings, so nothing to download.
// It starts as pads and an arpeggio, and adds bass and drums as the film moves on.
const BPM = 96, STEP = 60 / BPM / 4;
const CHORDS = [[45, [57, 60, 64, 67]], [41, [53, 57, 60, 64]], [48, [55, 60, 64, 67]], [43, [55, 59, 62, 67]]]; // Am7, Fmaj7, C, G: bass note, then chord
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2];
const hz = n => 440 * 2 ** ((n - 69) / 12);

export function synth(ctx) {
  const node = (type, set = {}, to) => { const n = ctx['create' + type](); for (const k in set) n[k] instanceof AudioParam ? n[k].value = set[k] : n[k] = set[k]; if (to) n.connect(to); return n; };
  const squash = node('DynamicsCompressor', { threshold: -16, ratio: 4, attack: .005, release: .2 }, ctx.destination);
  const out = node('Gain', { gain: 0 }, squash);
  // A large hall, and an echo in time with the music.
  const tail = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate);
  for (const c of [0, 1]) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.6; }
  const hall = node('Convolver', { buffer: tail }, node('Gain', { gain: .5 }, out));
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const pump = node('Gain', { gain: 1 }, out); pump.connect(node('Gain', { gain: .45 }, hall)); // everything but the drums ducks on the kick
  const echo = ctx.createDelay(1); echo.delayTime.value = STEP * 3;
  const dull = node('BiquadFilter', { type: 'lowpass', frequency: 2400 }, echo);
  echo.connect(node('Gain', { gain: .42 }, dull)); echo.connect(node('Gain', { gain: .5 }, pump));
  const pad = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: .6 }, pump);
  const arp = node('BiquadFilter', { type: 'lowpass', frequency: 1300, Q: 5 }, pump); arp.connect(node('Gain', { gain: .5 }, dull));

  function tone(to, note, t, long, loud, { type = 'sawtooth', detune = 0, rise = .005, fall = long * .5, pan = 0 } = {}) {
    const g = node('Gain', { gain: 0 }, pan ? node('StereoPanner', { pan }, to) : to), o = node('Oscillator', { type, detune }, g);
    o.frequency.value = hz(note);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.setValueAtTime(loud, t + Math.max(rise, long - fall)); g.gain.linearRampToValueAtTime(0, t + long);
    o.start(t); o.stop(t + long + .02); return o;
  }
  function noise(to, t, long, loud, type, from, end = from, swell = false) {
    const g = node('Gain', { gain: 0 }, to), f = node('BiquadFilter', { type, Q: .8 }, g), s = node('BufferSource', { buffer: hiss, loop: true }, f);
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(end, t + long);
    if (swell) { g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(loud, t + long); }
    else { g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(loud * .02, t + long); }
    s.start(t, Math.random() * .5); s.stop(t + long); return g;
  }
  function kick(t, loud = .7) {
    const g = node('Gain', { gain: 0 }, out), o = node('Oscillator', {}, g);
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + .1);
    g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.001, t + .32); o.start(t); o.stop(t + .33);
    pump.gain.setValueAtTime(.4, t); pump.gain.linearRampToValueAtTime(1, t + .26);
  }
  function snare(t, loud = .34) { // the 80s snare: a wide burst of hall, cut off short
    noise(out, t, .13, loud, 'bandpass', 1900);
    const g = node('Gain', { gain: 0 }, out), s = node('BufferSource', { buffer: tail }, g);
    g.gain.setValueAtTime(loud * .6, t); g.gain.setValueAtTime(loud * .5, t + .2); g.gain.linearRampToValueAtTime(0, t + .24); s.start(t); s.stop(t + .25);
    tone(out, 54, t, .12, loud * .7, { type: 'triangle' });
  }
  const chord = t => CHORDS[Math.max(0, Math.floor((t - begin) / STEP / 16)) % 4];
  let begin = 0;
  return {
    STEP, out,
    start(t) { begin = t; },
    // One sixteenth note. level: how far into the film we are, 0 to 5.
    step(n, t, level) {
      const [root, notes] = CHORDS[(n >> 4) % 4], k = n % 16;
      if (k === 0) for (const [i, m] of notes.entries()) for (const d of [-9, 8]) tone(pad, m, t, STEP * 17, .085, { detune: d, rise: .25, fall: .35, pan: (i - 1.5) * .3 * Math.sign(d) });
      tone(arp, notes[ARP[k]] + (k % 8 > 3 ? 24 : 12), t, STEP * .85, .12, { detune: n % 2 ? 5 : -5, pan: k % 2 ? .35 : -.35 });
      if (level > 0 && k % 2 === 0) {
        const f = node('BiquadFilter', { type: 'lowpass', Q: 4 }, pump);
        f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + STEP * 1.7);
        tone(f, root - 12 + (k === 14 ? 12 : 0), t, STEP * 1.8, .19, { fall: .05 }); tone(pump, root - 12, t, STEP * 1.8, .13, { type: 'sine', fall: .05 });
      }
      if (level > 1 && k % 4 === 0) kick(t);
      if (level > 2 && k % 8 === 4) snare(t);
      if (level > 2 && k % 4 === 2) noise(out, t, .06, .07, 'highpass', 8000);
    },
    // A scene change: the filters open while the shards fly, and it lands on a wide chord.
    go(t, time) {
      const land = t + time, [root, notes] = chord(land);
      noise(pump, t, time, .13, 'bandpass', 300, 5200, true);
      for (const [f, low, high] of [[arp, 1300, 5200], [pad, 900, 2600]]) {
        const p = f.frequency; p.cancelScheduledValues(t); p.setValueAtTime(low, t); p.exponentialRampToValueAtTime(high, land); p.exponentialRampToValueAtTime(low, land + 2.5);
      }
      kick(land, .65); snare(land, .26);
      for (const m of [root, ...notes.map(m => m + 12)]) for (const d of [-7, 7]) tone(pump, m, land, 1.5, .035, { detune: d, fall: 1.4, pan: d / 14 });
    },
    // A click: one soft bell from the chord that is playing.
    touch(t) { const n = chord(t)[1]; tone(dull, n[Math.floor(Math.random() * 4)] + 24, t, .5, .14, { type: 'triangle', fall: .49 }); },
  };
}

export function play(ctx, level) {
  const s = synth(ctx); let n = 0, next = ctx.currentTime + .08;
  s.start(next);
  setInterval(() => {
    if (ctx.state !== 'running') return;
    if (next < ctx.currentTime) { const late = Math.ceil((ctx.currentTime - next) / s.STEP); n += late; next += late * s.STEP; }
    while (next < ctx.currentTime + .25) { s.step(n++, next, level()); next += s.STEP; }
  }, 60);
  return s;
}
