// The soundtrack: dark synthwave, played live by the browser. No recordings, so nothing to download.
// It starts as a low drone and a pulse, and adds driven bass, drums and heavy stabs as the film moves on.
const BPM = 104, STEP = 60 / BPM / 4;
const CHORDS = [[40, [52, 55, 59, 64]], [40, [52, 55, 59, 62]], [36, [48, 55, 60, 64]], [41, [53, 57, 60, 65]]]; // Em, Em7, C, F: bass note, then chord. The F over E minor is the menace.
const PULSE = [0, 0, 2, 0, 0, 1, 0, 2, 0, 0, 2, 0, 1, 0, 2, 1]; // stays low and inside one octave
const GALLOP = [1, 0, .7, .8, 1, 0, .7, .8, 1, 0, .7, .8, 1, .7, .8, .9]; // bass hits and how hard
const STABS = { 0: 5, 6: 2, 10: 3 }; // sixteenth: length
const hz = n => 440 * 2 ** ((n - 69) / 12);

export function synth(ctx) {
  const node = (type, set = {}, to) => { const n = ctx['create' + type](); for (const k in set) n[k] instanceof AudioParam ? n[k].value = set[k] : n[k] = set[k]; if (to) n.connect(to); return n; };
  const squash = node('DynamicsCompressor', { threshold: -18, ratio: 7, attack: .002, release: .2 }, ctx.destination);
  const out = node('Gain', { gain: 0 }, squash);
  // A large hall, and an echo in time with the music.
  const tail = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate);
  for (const c of [0, 1]) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.6; }
  const hall = node('Convolver', { buffer: tail }, node('Gain', { gain: .5 }, out));
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const pump = node('Gain', { gain: 1 }, out); pump.connect(node('Gain', { gain: .45 }, hall)); // everything but the drums ducks on the kick
  const echo = ctx.createDelay(1); echo.delayTime.value = STEP * 3;
  const dull = node('BiquadFilter', { type: 'lowpass', frequency: 1500 }, echo);
  echo.connect(node('Gain', { gain: .42 }, dull)); echo.connect(node('Gain', { gain: .5 }, pump));
  const pad = node('BiquadFilter', { type: 'lowpass', frequency: 620, Q: .8 }, pump);
  // Overdrive for the bass and the stabs, with the fizz taken off afterwards.
  const curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 4.5));
  const amp = node('WaveShaper', { curve }, node('BiquadFilter', { type: 'lowpass', frequency: 2600, Q: .5 }, node('Gain', { gain: .4 }, pump)));
  const arp = node('BiquadFilter', { type: 'lowpass', frequency: 850, Q: 7 }, pump); arp.connect(node('Gain', { gain: .35 }, dull));
  const growl = node('BiquadFilter', { type: 'lowpass', frequency: 300, Q: 5 }, amp);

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
  function kick(t, loud = .8) {
    const g = node('Gain', { gain: 0 }, out), o = node('Oscillator', {}, g);
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(43, t + .09);
    g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.001, t + .36); o.start(t); o.stop(t + .37);
    noise(out, t, .02, loud * .3, 'bandpass', 2600);
    pump.gain.setValueAtTime(.3, t); pump.gain.linearRampToValueAtTime(1, t + .24);
  }
  function snare(t, loud = .42) { // the 80s snare: a wide burst of hall, cut off short
    noise(out, t, .16, loud, 'bandpass', 1500);
    const g = node('Gain', { gain: 0 }, out), s = node('BufferSource', { buffer: tail }, node('BiquadFilter', { type: 'lowpass', frequency: 4200 }, g));
    g.gain.setValueAtTime(loud * .75, t); g.gain.setValueAtTime(loud * .6, t + .25); g.gain.linearRampToValueAtTime(0, t + .29); s.start(t); s.stop(t + .3);
    tone(out, 50, t, .15, loud * .8, { type: 'triangle' });
  }
  function boom(t, loud) { // a deep fall under each landing
    const g = node('Gain', { gain: 0 }, out), o = node('Oscillator', {}, g);
    o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(29, t + 1.1);
    g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.001, t + 1.5); o.start(t); o.stop(t + 1.52);
  }
  // Root and fifth, each doubled out of tune, through the overdrive.
  const power = (root, t, long, loud) => { for (const m of [0, 7]) for (const d of [-11, 11]) tone(amp, root + m, t, long, loud, { detune: d, fall: long * .4 }); };
  const chord = t => CHORDS[Math.max(0, Math.floor((t - begin) / STEP / 16)) % 4];
  let begin = 0;
  return {
    STEP, out,
    start(t) { begin = t; },
    // One sixteenth note. level: how far into the film we are, 0 to 4.
    step(n, t, level) {
      const [root, notes] = CHORDS[(n >> 4) % 4], k = n % 16;
      if (k === 0) {
        for (const [i, m] of notes.entries()) for (const d of [-12, 11]) tone(pad, m, t, STEP * 17, .085, { detune: d, rise: .3, fall: .35, pan: (i - 1.5) * .3 * Math.sign(d) });
        tone(pump, root - 12, t, STEP * 16.5, level > 0 ? .04 : .09, { type: 'sine', rise: .1, fall: .3 });
      }
      tone(arp, notes[PULSE[k]], t, STEP * .7, .13, { detune: n % 2 ? 6 : -6, pan: k % 2 ? .3 : -.3 });
      const hit = GALLOP[k];
      if (level > 0 && hit) {
        growl.frequency.setValueAtTime(300 + 900 * hit, t); growl.frequency.exponentialRampToValueAtTime(140, t + STEP * .95);
        tone(growl, root - 12, t, STEP * .92, .34 * hit, { fall: .03 });
        if (k % 2 === 0) tone(pump, root - 12, t, STEP * 1.8, .16 * hit, { type: 'sine', fall: .03 });
      }
      if (level > 1 && k % 4 === 0) kick(t);
      if (level > 2 && k % 8 === 4) snare(t);
      if (level > 2 && k % 4 !== 0) noise(out, t, k % 4 === 2 ? .07 : .03, k % 4 === 2 ? .06 : .025, 'highpass', 7000);
      if (level > 3 && STABS[k]) power(root, t, STEP * STABS[k] * .8, .1);
    },
    // A scene change: the filters open while the shards fly, and it lands on a wide chord.
    go(t, time) {
      const land = t + time, [root, notes] = chord(land);
      noise(pump, t, time, .14, 'bandpass', 160, 3200, true);
      for (const [f, low, high] of [[arp, 850, 2800], [pad, 620, 1700]]) {
        const p = f.frequency; p.cancelScheduledValues(t); p.setValueAtTime(low, t); p.exponentialRampToValueAtTime(high, land); p.exponentialRampToValueAtTime(low, land + 2.5);
      }
      kick(land, .5); snare(land, .24); boom(land, .34); power(root, land, 1.5, .11);
      for (const m of notes) for (const d of [-9, 9]) tone(pump, m, land, 1.6, .03, { detune: d, fall: 1.5, pan: d / 14 });
    },
    // A click: one low, dull pluck on the root that is playing.
    touch(t) { tone(dull, chord(t)[0] + 12, t, .3, .16, { fall: .29 }); },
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
