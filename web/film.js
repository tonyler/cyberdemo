// Plays the film. Geometry (film.bin) and the page come from the Blood build; this file only
// plays it: one scroll, swipe or key press runs the film to the next scene and stops there.
const HEAD = 0, WORDS = 1, CHAIN = 2, BLOCKS = 3, RATE = 4;
// Each scene: the moment ("beat") the film rests on, and the seconds it takes to arrive from the scene before.
const SCENES = [['open', 0, 0], ['build', 2.7, 2], ['investors', 5.55, 2.3], ['networks', 7.7, 2.6],
  ['staked', 12, 3.8], ['blocks', 13.9, 2.1], ['rewards', 15.9, 2.1], ['end', 17.9, 2.5]];
const FOV = Math.tan(17 * Math.PI / 180);
const root = document.documentElement;
const canvas = document.getElementById('stage');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const ease = t => t * t * t * (t * (6 * t - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 pA; layout(location=1) in vec2 uvA; layout(location=2) in float coreA;
layout(location=3) in vec3 pB; layout(location=4) in vec2 uvB; layout(location=5) in float coreB;
layout(location=6) in vec3 cA; layout(location=7) in vec3 cB; layout(location=8) in vec4 rnd;
uniform mat4 vp; uniform float T, scat, time, crowd, aspect, hover, front, life;
uniform int kindA, kindB; uniform vec2 mouse; uniform vec4 burst; uniform vec4 inst[15];
out vec2 vA, vB; out vec3 wp; out float t, lit; flat out float tint;
vec3 spin(vec3 p, vec3 k, float a){ float c=cos(a), s=sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.-c); }
vec2 wave(vec3 c){                    // how high a block stands, and whether it is signed yet
  vec2 cell = floor(vec2(c.x + 5., c.z + 3.75) * 2.);
  float n = fract(sin(dot(cell, vec2(12.9, 78.2))) * 43758.5);
  float d = (cell.x + cell.y*.35 + n*1.6) - front;
  return vec2(exp(-d*d*.16)*.95 + exp(-pow(cell.x+cell.y*.35+n*1.6 - mod(time*7.,58.)+12.,2.)*.12)*.5*life*step(24.,front) + (n-.5)*.12 + sin(time*1.1 + n*6.28)*.03*life, smoothstep(.8,-.8,d));
}
void main(){
  float order = mix(rnd.w, clamp(cA.x*.16+.5,0.,1.), .55);
  t = smoothstep(0.,1., clamp(T*1.9 - order*.9, 0., 1.));
  float fly = sin(t*3.14159265);
  vec3 a = cA, b = cB; vec2 w = vec2(0.,1.);
  if (kindA==3) { w = wave(cA); a.y += w.x; w.y = mix(w.y,1.,t); }
  if (kindB==3) { vec2 q = wave(cB); b.y += q.x; w.y = mix(1.,q.y,t); }
  float s = scat*(.55+rnd.w); s = clamp(s*1.3 - .1*rnd.w,0.,2.);
  a += (rnd.xyz*vec3(5.,3.2,4.) + vec3(0.,0.,1.5)) * s;
  vec3 k = normalize(rnd.xyz + vec3(.01,.02,.03));
  vec3 c = mix(a, b, t);
  // Flight path: out towards the viewer, with a slow curl through the middle.
  c += fly * (rnd.xyz*vec3(1.5,1.1,1.3) + vec3(0., .25, .9));
  c.xy = mix(c.xy, spin(vec3(c.xy,0.), vec3(0.,0.,1.), .75).xy, fly*.55);
  vec3 o = mix(pA/4096.-cA, pB/4096.-cB, t);
  o = spin(o, k, fly*(3.+5.*rnd.w) + s*7.);
  // The pointer lifts shards; a click sends a ring through them.
  vec4 q = vp*vec4(c,1.); vec2 d = (q.xy/q.w - mouse)*vec2(aspect,1.);
  float push = exp(-dot(d,d)*13.)*hover;
  vec2 bd = (q.xy/q.w - burst.xy)*vec2(aspect,1.); float r = length(bd)-burst.z;
  push += exp(-r*r*45.)*burst.w;
  c += push*(rnd.xyz*.34 + vec3(0.,0.,.42)); o = spin(o, k, push*(1.2+2.6*rnd.w));
  vec3 p = c + o;
  float core = mix(coreA, coreB, step(.5,t));
  if (gl_InstanceID > 0) {
    vec4 g = inst[gl_InstanceID];
    float near = clamp(crowd*1.7 - float(gl_InstanceID)*.045, 0., 1.); near = near*near*(3.-2.*near);
    p.x *= g.w; p += vec3(g.xyz)*near;
    if (core < .5 || crowd <= 0.) p = vec3(0.,0.,1e4);
  }
  wp = p; vA = uvA; vB = uvB; lit = w.y; tint = rnd.w;
  gl_Position = vp*vec4(p,1.);
}`;
const FS = `#version 300 es
precision highp float; precision highp int;
in vec2 vA, vB; in vec3 wp; in float t, lit; flat in float tint;
uniform sampler2D head, words, rate; uniform int kindA, kindB; uniform float dark, scat, fog; uniform vec3 eye;
uniform vec4 hole; // centre, radius, mode: 0 none, 1 keep inside, -1 keep outside
uniform vec2 res;
out vec4 col;
vec4 art(int k, vec2 uv, vec4 solid){ return k==0 ? texture(head,uv) : k==1 ? texture(words,uv) : k==4 ? vec4(min(solid.rgb*1.5+.12,.95), texture(rate,uv).a) : solid; }
void main(){
  if (hole.w != 0.) {
    float d = length((gl_FragCoord.xy/res*2.-1.-hole.xy)*vec2(res.x/res.y,1.)) - hole.z;
    if (d*hole.w > 0.) discard;
  }
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp)));
  vec3 e = normalize(eye-wp); n *= sign(dot(n,e));
  float light = clamp(dot(n, normalize(vec3(-.45,.75,.55))),0.,1.);
  float rim = pow(1.-abs(dot(n,e)),3.);
  float ink = .035 + light*light*.30 + rim*.12 + tint*.03;          // dark facet on paper
  float chalk = .07 + pow(light,1.7)*.86 + rim*.14;                           // pale facet on black
  float face = mix(ink, chalk*mix(.24,1.,lit), dark);
  vec4 solid = vec4(vec3(face),1.);
  vec4 a = art(kindA,vA,solid), b = art(kindB,vB,solid);
  float relief = (light-.62)*.16;
  float paper = mix(.929,.93,dark);
  if (kindA<2) a.rgb = vec3(mix(.055+max(relief,0.)*1.5, paper+min(relief,0.)*.6, a.r));
  if (kindB<2) b.rgb = vec3(mix(.055+max(relief,0.)*1.5, paper+min(relief,0.)*.6, b.r));
  float loose = clamp(scat*4.,0.,1.);
  a = mix(a, solid, max(loose, smoothstep(.02,.22,t))); b = mix(b, solid, smoothstep(.98,.8,t));
  vec4 c = mix(a,b,smoothstep(.45,.55,t));
  if (c.a < .06) discard;
  vec3 bg = mix(vec3(.929,.929,.922), vec3(.05), dark);
  float far = length(eye-wp);
  c.rgb = mix(c.rgb, bg, clamp((far-fog)/(fog*1.5),0.,.94));
  col = vec4(c.rgb, c.a);
}`;
const BGV = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
const BGF = `#version 300 es
precision highp float; uniform vec4 hole; uniform vec2 res; uniform float dark; out vec4 col;
void main(){ float d = length((gl_FragCoord.xy/res*2.-1.-hole.xy)*vec2(res.x/res.y,1.)) - hole.z;
  float inside = hole.w==0. ? 0. : smoothstep(1.5/res.y,-1.5/res.y,d);
  col = vec4(mix(vec3(.929,.929,.922), vec3(.05), mix(dark,1.-dark,inside)),1.); }`;

function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n);
  }
  return { p, u };
}
// The ?v= from page.html also marks the film's data, so a returning visitor never mixes two versions.
const V = new URL(import.meta.url).search;
async function texture(url, unit) {
  const img = new Image(); img.src = url + V; await img.decode();
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
}

// ---- Camera: [beat, target x y z, half width, half height, turn, tilt, changes for tall screens by position]
const DAY = [
  [0, 0, -.2, .2, 1.28, 1.42, -.1, .05, { 2: -.3, 4: .98 }], [1.3, 0, 0, .2, 2, 1.7, .5, .1, { 4: 1.6 }],
  [2.7, 0, -.2, 0, 2.4, 2, -.12, .04, { 2: -.35, 4: 2.2 }], [3.7, 0, 0, 0, 1.6, 1.6, -.4, .06, { 4: 1.4 }],
  [5.55, 0, -.85, -2, 3.9, 2.75, .12, .08, { 2: -.35, 4: 1.75 }], [6, 0, -.3, -1, 3, 2, .25, .06, { 4: 1.5 }], [7, -.021, .373, .5925, .016, .016, 0, 0],
];
const NIGHT = [
  [6.2, -5.4, 0, 0, 3.4, 2.4, .95, .3], [7.7, -2.9, -.75, 0, 2.9, 1.9, .6, .3, { 1: -3.1, 2: -.55, 4: 1.5 }],
  [8.4, -3.9, -.4, 0, 1.5, 1.25, .6, .25, { 4: 1.15 }], [11, 3.9, -.4, 0, 1.5, 1.25, -.6, .3, { 4: 1.15 }],
  [12, 0, -1.9, 0, 5, 3.4, -.3, .34, { 1: -.4, 2: -1.4, 4: 2.1, 6: -1.05, 7: .42 }],
  [13.9, 0, -2.1, 0, 3.9, 3.3, .5, .42, { 2: -1.1, 4: 2.3, 7: .5 }],
  [15.9, 0, -.35, 0, 2.7, 1.6, -.16, .06, { 2: -.4, 4: 2.25 }],
  [17.2, 0, -.2, .2, 1.28, 1.42, .3, .05, { 2: -.3, 4: 1 }], [17.9, 0, -.2, .2, 1.28, 1.42, -.1, .05, { 2: -.3, 4: .98 }],
];
function camera(keys, b, aspect, swayX, swayY, roll) {
  let i = 0; while (i < keys.length - 2 && b > keys[i + 1][0]) i++;
  const fit = k => aspect < 1 ? k.map((v, n) => k[8]?.[n] ?? v) : k;
  const A = fit(keys[i]), B = fit(keys[i + 1]), t = ease(ramp(b, A[0], B[0]));
  const m = n => lerp(A[n], B[n], t);
  const size = k => Math.max(k[5], k[4] / aspect);
  // Zoom is even to the eye when the distance changes by ratio; aim follows the zoom.
  const sa = size(A), sb = size(B), s = Math.exp(lerp(Math.log(sa), Math.log(sb), t));
  const aim = sa / sb > 20 ? (sa - s) / (sa - sb) : t, n = j => lerp(A[j], B[j], aim);
  const d = s / FOV, yaw = m(6) + swayX, pit = m(7) + swayY;
  const f = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)];
  const eye = [n(1) + f[0] * d, n(2) + f[1] * d, n(3) + f[2] * d];
  let r = [Math.cos(yaw), 0, -Math.sin(yaw)];
  let u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const c = Math.cos(roll), q = Math.sin(roll);
  [r, u] = [r.map((x, j) => x * c + u[j] * q), u.map((x, j) => x * c - r[j] * q)];
  const dot = v => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
  const near = Math.min(.05, d * .1), far = 80, sx = 1 / (FOV * aspect), sy = 1 / FOV;
  const z = (far + near) / (near - far), zw = 2 * far * near / (near - far);
  const vp = new Float32Array([
    r[0] * sx, u[0] * sy, f[0] * z, -f[0], r[1] * sx, u[1] * sy, f[1] * z, -f[1],
    r[2] * sx, u[2] * sy, f[2] * z, -f[2], dot(r) * sx, dot(u) * sy, dot(f) * z + zw, -dot(f)]);
  return { vp, eye, d, x: n(1) };
}

// ---- Captions: when each one arrives, rests and leaves
const nets = [...document.querySelectorAll('[data-net]')];
const names = nets.map(el => el.firstElementChild.textContent);
const flash = document.querySelector('.flash');
const caps = [[-2, -1, .1, .5], [1.75, 2.35, 2.85, 3.2], [4.7, 5.25, 5.65, 5.95], [7.05, 7.5, 7.8, 8.05],
  [11.35, 11.85, 12.1, 12.4], [13.1, 13.65, 14, 14.35], [15.1, 15.65, 16, 16.3], [17.05, 17.5, 98, 99]]
  .map((w, i) => ({ el: document.getElementById(SCENES[i][0]), w, fade: i === 0 || i === 7 }));
function captions(b) {
  for (const c of caps) {
    const [a, x, y, z] = c.w, on = b > a && b < z;
    c.el.toggleAttribute('data-on', on);
    if (!on) { if (c.fade) c.el.style.opacity = 0; continue; }
    const come = 1 - ramp(b, a, x), go = ramp(b, y, z);
    c.el.style.setProperty('--y', (come ** 2 - go ** 2).toFixed(4));
    if (c.fade) c.el.style.opacity = (1 - come) * (1 - go);
  }
}

const WIDE = [[0, 0, 0], [-2.05, .05, -1.7], [2.05, .05, -1.7], [-3.9, .2, -3.1], [3.9, .2, -3.1], [0, .95, -3.6], [-2, 1, -4.2], [2, 1, -4.2],
  [-5.9, .4, -4.6], [5.9, .4, -4.6], [-4.1, 1.25, -5.6], [4.1, 1.25, -5.6], [0, 1.9, -6.4], [-2.2, 2, -7], [2.2, 2, -7]];
const TALL = [[0, 0, 0], [-1.25, .75, -1.6], [1.25, .75, -1.6], [0, 1.45, -2.9], [-2.3, 1.6, -3.6], [2.3, 1.6, -3.6], [-1.2, 2.3, -4.6], [1.2, 2.3, -4.6],
  [0, 3.1, -5.8], [-2.6, 3.2, -6], [2.6, 3.2, -6], [-1.4, 4, -7], [1.4, 4, -7], [-3.4, 2.1, -5], [3.4, 2.1, -5]];
const [crowdWide, crowdTall] = [WIDE, TALL].map(list => new Float32Array(list.flatMap(([x, y, z]) => [x, y, z, x > 0 ? -1 : 1])));

async function start() {
  if (!gl) return;
  const main = program(VS, FS), back = program(BGV, BGF);
  const [bin] = await Promise.all([fetch('film.bin' + V).then(r => { if (!r.ok) throw new Error('film.bin'); return r.arrayBuffer(); }), texture('head.webp', 0), texture('words.webp', 1), texture('rate.webp', 2)]);

  // film.bin: five scenes, each a run of corners as six 16-bit numbers.
  const src = new Int16Array(bin), corners = src.length / 6 / 5, mid = new Float32Array(src.length / 2);
  for (let i = 0; i < src.length / 18; i++) for (let k = 0; k < 3; k++) {
    const v = (src[i * 18 + k] + src[i * 18 + 6 + k] + src[i * 18 + 12 + k]) / 12288;
    for (let j = 0; j < 3; j++) mid[(i * 3 + j) * 3 + k] = v;
  }
  const rnd = new Float32Array(corners * 4); let seed = 7;
  const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < corners; i += 3) {
    const r = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1, rand()];
    for (let j = 0; j < 3; j++) rnd.set(r, (i + j) * 4);
  }
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const shape = buffer(src), centre = buffer(mid), chance = buffer(rnd);
  gl.bindVertexArray(gl.createVertexArray());
  for (let i = 0; i < 9; i++) gl.enableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER, chance); gl.vertexAttribPointer(8, 4, gl.FLOAT, false, 0, 0);
  const bind = (scene, at, c) => {
    const o = scene * corners;
    gl.bindBuffer(gl.ARRAY_BUFFER, shape);
    gl.vertexAttribPointer(at, 3, gl.SHORT, false, 12, o * 12);
    gl.vertexAttribPointer(at + 1, 2, gl.SHORT, true, 12, o * 12 + 6);
    gl.vertexAttribPointer(at + 2, 1, gl.SHORT, true, 12, o * 12 + 10);
    gl.bindBuffer(gl.ARRAY_BUFFER, centre);
    gl.vertexAttribPointer(c, 3, gl.FLOAT, false, 0, o * 12);
  };

  bind(HEAD, 0, 6); bind(WORDS, 3, 7);
  root.classList.add('film');
  let W = 0, H = 0, beat = 0, scene = 0, trip = { from: 0, to: 0, at: 0, time: 0 }, seen = -1, last = 0, born = 0, intro = still ? 1 : 0, speed = 0, dirty = true, quality = 1, cost = 16, count = 0;
  const mouse = { x: 9, y: 9, tx: 9, ty: 9, sx: 0, sy: 0, on: 0, want: 0 }, ring = { x: 0, y: 0, at: -9 };
  // ---- One gesture, one scene. The film never rests between scenes.
  const reel = document.querySelector('.reel');
  const marks = SCENES.map(([id], i) => {
    const b = document.createElement('button'); b.type = 'button';
    b.setAttribute('aria-label', `Scene ${i + 1}: ${document.querySelector(`#${id} :is(h1, h2)`).textContent.trim() || 'The Cybernetics'}`);
    b.addEventListener('click', () => go(i)); reel.append(b); return b;
  });
  function go(i, now = performance.now() / 1000) {
    i = clamp(i, 0, SCENES.length - 1); if (i === scene) return;
    // Time for the scenes crossed; a long jump fast-forwards.
    const time = SCENES.slice(Math.min(i, scene) + 1, Math.max(i, scene) + 1).reduce((a, s) => a + s[2], 0);
    const whole = Math.abs(SCENES[i][1] - SCENES[scene][1]), left = Math.abs(SCENES[i][1] - beat);
    scene = i; trip = { from: beat, to: SCENES[i][1], at: now, time: clamp(time * Math.min(1.3, left / whole), .7, 4) };
    history.replaceState(null, '', i ? '#' + SCENES[i][0] : location.pathname + location.search);
    mark();
  }
  const mark = () => marks.forEach((b, i) => i === scene ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  const jump = () => { scene = Math.max(0, SCENES.findIndex(s => '#' + s[0] === location.hash)); beat = SCENES[scene][1]; trip = { from: beat, to: beat, at: 0, time: 1 }; mark(); };
  // A wheel notch or trackpad flick counts once: the glide after a flick fades, a new push does not.
  let wheelAt = 0, wheelSize = 0, stepAt = -9e9, pushed = 0;
  addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    e.preventDefault();
    const now = performance.now(), d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 30 : 1), size = Math.abs(d);
    const rested = now - wheelAt > 140, harder = size >= 40 && size >= wheelSize;
    if (rested) pushed = 0;
    wheelAt = now; wheelSize = size; pushed += d;
    if (Math.abs(pushed) < 4 || now - stepAt < 750 || !(rested || harder || stepAt < 0 || now - stepAt > 2600)) return;
    stepAt = now; go(scene + Math.sign(d)); pushed = 0;
  }, { passive: false });
  let touch = null;
  addEventListener('touchstart', e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  addEventListener('touchmove', e => {
    if (!touch || e.touches.length > 1) return;
    const x = touch[0] - e.touches[0].clientX, y = touch[1] - e.touches[0].clientY, d = Math.abs(y) >= Math.abs(x) ? y : x;
    if (Math.abs(d) > 18) { touch = null; go(scene + Math.sign(d)); }
  }, { passive: true });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.key === ' ' && e.target.closest('a, button'))) return;
    const to = { ArrowDown: scene + 1, ArrowRight: scene + 1, PageDown: scene + 1, ' ': scene + (e.shiftKey ? -1 : 1), ArrowUp: scene - 1, ArrowLeft: scene - 1, PageUp: scene - 1, Home: 0, End: SCENES.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); if (!e.repeat) go(to); }
  });
  addEventListener('hashchange', () => { const i = SCENES.findIndex(s => '#' + s[0] === location.hash); if (i >= 0) go(i); });
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2) * quality, w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w !== W || h !== H) { canvas.width = W = w; canvas.height = H = h; dirty = true; }
  };
  addEventListener('resize', size); size(); jump();
  const point = e => {
    mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2;
    if (!mouse.want) { mouse.x = mouse.tx; mouse.y = mouse.ty; } mouse.want = 1;
  };
  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', e => { point(e); ring.x = mouse.tx; ring.y = mouse.ty; ring.at = performance.now() / 1000; }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') mouse.want = 0; });
  root.addEventListener('pointerleave', () => mouse.want = 0);
  // Keyboard users tabbing to the last links are taken to the scene that holds them.
  document.querySelector('.end').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) go(SCENES.length - 1); });
  const home = document.querySelector('.home');
  home.addEventListener('click', e => { e.preventDefault(); go(0); });

  // Devices sometimes take the graphics away (sleep, low memory). Reload once they return it;
  // if they do not, or it happens again within a minute, show the plain reading version.
  let lost = false;
  const plain = () => root.classList.remove('film');
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true;
    const again = Date.now() - (sessionStorage.lostAt || 0) < 60000; sessionStorage.lostAt = Date.now();
    if (again) return plain();
    const wait = setTimeout(plain, 3000);
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(wait); location.reload(); });
  });

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);

  function draw(s, cam, now, hole, dark) {
    const u = main.u, asp = W / H, age = now - ring.at;
    gl.useProgram(main.p); bind(s.A, 0, 6); bind(s.B, 3, 7);
    gl.uniform1i(u.kindA, s.A); gl.uniform1i(u.kindB, s.B); gl.uniform1i(u.head, 0); gl.uniform1i(u.words, 1); gl.uniform1i(u.rate, 2);
    gl.uniform1f(u.T, clamp(s.T)); gl.uniform1f(u.scat, s.scat || 0); gl.uniform1f(u.crowd, s.crowd || 0); gl.uniform1f(u.front, s.front || 0);
    gl.uniform1f(u.time, now % 1000); gl.uniform1f(u.life, still ? 0 : 1); gl.uniform1f(u.aspect, asp); gl.uniform1f(u.dark, dark);
    gl.uniform1f(u.hover, still ? 0 : mouse.on); gl.uniform2f(u.mouse, mouse.x, mouse.y);
    gl.uniform4f(u.burst, ring.x, ring.y, age * 1.7, still || age > 2 ? 0 : (1 - age / 2) ** 2);
    gl.uniform4fv(u.inst, asp < 1 ? crowdTall : crowdWide); gl.uniformMatrix4fv(u.vp, false, cam.vp); gl.uniform3fv(u.eye, cam.eye);
    gl.uniform1f(u.fog, s.fog || cam.d * 1.25); gl.uniform4fv(u.hole, hole); gl.uniform2f(u.res, W, H);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, s.crowd > 0 ? 15 : 1);
  }

  function frame(ms) {
    if (lost) return;
    requestAnimationFrame(frame);
    const now = ms / 1000, dt = Math.min(.25, now - last || .016); last = now; born ||= now;
    const part = clamp((now - trip.at) / trip.time), play = lerp(trip.from, trip.to, (1 - Math.cos(Math.PI * part)) / 2);
    if (still) {
      if (trip.to === seen && !dirty) return;
      beat = trip.to;
    } else {
      intro = clamp((now - born) / 2.2);
      const was = beat; beat = part === 1 && Math.abs(play - beat) < .002 ? play : lerp(beat, play, 1 - Math.exp(-dt * 14));
      speed = lerp(speed, (beat - was) / dt, 1 - Math.exp(-dt * 5));
    }
    // Slow graphics: draw fewer pixels rather than dropping frames.
    cost = lerp(cost, dt * 1000, .08);
    if (++count > 45 && cost > 26 && quality > .45) { quality *= .8; count = 0; cost = 16; size(); }
    seen = beat; dirty = false;
    const k = 1 - Math.exp(-dt * 7), slow = 1 - Math.exp(-dt * 2.6);
    mouse.x = lerp(mouse.x, mouse.tx, k); mouse.y = lerp(mouse.y, mouse.ty, k); mouse.on = lerp(mouse.on, mouse.want, k);
    mouse.sx = lerp(mouse.sx, mouse.want ? mouse.tx : 0, slow); mouse.sy = lerp(mouse.sy, mouse.want ? mouse.ty : 0, slow);
    const b = beat, asp = W / H, calm = 1 - ramp(b, 6, 6.8) + ramp(b, 7, 7.6);
    const swayX = still ? 0 : (mouse.sx * .22 + Math.sin(now * .45) * .05) * calm, swayY = still ? 0 : (-mouse.sy * .12 + Math.sin(now * .37) * .02) * calm;
    const run = ramp(b, 8.2, 11.2);
    const roll = clamp(speed * .02, -.09, .09) * calm + Math.sin(run * Math.PI * 2) * .28;

    const diag = Math.hypot(asp, 1) * 1.02;
    const portal = ramp(b, 6.45, 7), ret = ramp(b, 16.3, 16.95);
    let hole = [0, 0, 0, 0], night = b >= 7 ? 1 : 0;
    if (b < 7 && portal > 0) hole = [0, 0, diag * portal ** 2.2, 1];
    if (ret > 0) { hole = [0, 0, diag * ease(ret), 1]; if (ret >= 1) { hole[3] = 0; night = 0; } }

    gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(back.p);
    gl.uniform4fv(back.u.hole, hole); gl.uniform2f(back.u.res, W, H); gl.uniform1f(back.u.dark, night); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);

    const outside = [hole[0], hole[1], hole[2], hole[3] ? -1 : 0];
    if (b < 7) {
      const cam = camera(DAY, b, asp, swayX, swayY, roll);
      const s = b < 2.7 ? { A: HEAD, B: WORDS, T: (b - .08) / 2, scat: (1 - intro) ** 3 }
                        : { A: WORDS, B: HEAD, T: (b - 2.72) / 1.4, crowd: ramp(b, 3.85, 5.4), fog: cam.d + 3 };
      // In the shader, hole.w = 1 drops what is outside the circle and -1 drops what is inside.
      draw(s, cam, now, outside, 0);
    }
    if (b > 6.45) {
      const cam = camera(NIGHT, b, asp, swayX, swayY, roll);
      const s = b < 13.4 ? { A: CHAIN, B: BLOCKS, T: (b - 12.05) / 1.3, scat: (1 - ramp(b, 6.3, 7.6)) ** 2 }
                         : b < 15.9 ? { A: BLOCKS, B: RATE, T: (b - 13.95) / 1.7 }
                         : { A: RATE, B: HEAD, T: (b - 15.95) / 1.4 };
      s.front = -3 + ramp(b, 12.7, 13.9) * 34;
      const near = clamp(Math.round(cam.x / 1.56 + 2.5), 0, 5), name = b > 8.1 && b < 11.25 ? names[near] : '';
      if (flash.textContent !== name) flash.textContent = name;
      if (b < 7) { gl.clear(gl.DEPTH_BUFFER_BIT); draw(s, cam, now, hole, 1); }
      else if (hole[3]) { draw(s, cam, now, outside, 1); draw(s, cam, now, hole, 0); }
      else draw(s, cam, now, hole, night);
    }

    if (b <= 6.45 && flash.textContent) flash.textContent = '';
    captions(b);
    marks.forEach((m, i) => { const full = i ? ramp(b, SCENES[i - 1][1], SCENES[i][1]) : 1; if (m.full !== full) m.style.setProperty('--full', m.full = full); });
    const flip = (b > 6.9 && ret < .85) ? 1 : 0;
    root.style.setProperty('--fg', flip ? 'var(--paper)' : 'var(--ink)'); root.style.setProperty('--bg', flip ? '13 13 13' : '237 237 235'); root.style.setProperty('--flip', flip); root.style.setProperty('--low', flip && b > 8.1 ? 1 : 0);
    home.toggleAttribute('data-off', b < .5 || b > 17);
  }
  requestAnimationFrame(frame);
  addEventListener('load', refresh); if (document.readyState === 'complete') refresh();
}

// Swap the numbers from build time for the dashboard's current ones.
async function refresh() {
  try {
    const d = await (await fetch('https://tonyler.github.io/cybernetics-dashboard/data/snapshot.json', { priority: 'low' })).json();
    const n = x => Math.floor(x).toLocaleString('en-US');
    for (const el of nets) { const c = d.chains[el.dataset.net]; if (c?.tokens > 0) el.querySelector('[data-staked]').textContent = n(c.tokens); }
    const up = nets.map(el => d.uptime[el.dataset.net]);
    if (up.every(u => u?.window > 0)) {
      const all = up.reduce((a, u) => a + u.window, 0), missed = up.reduce((a, u) => a + u.missed, 0);
      document.querySelector('[data-signed]').textContent = n(all - missed); document.querySelector('[data-window]').textContent = n(all);
    }
  } catch { /* keep the numbers from the last build */ }
}
start().catch(e => { root.classList.remove('film'); console.error(e); refresh(); });
