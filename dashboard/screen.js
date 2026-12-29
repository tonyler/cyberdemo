// The pixel screen behind the numbers. The scene is drawn small, one dot per fat pixel, then shown
// large with scan lines and a soft glow. dash.js says what to draw; this file only draws it.
export const COLOURS = [[.616, .42, 1], [.91, .302, .941], [1, .482, .486], [1, .427, .102], [.663, .675, .69], [1, .851, .18]];
const WHITE = [.957, .957, .949];
const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;

const SCENE = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D data, blocks;
uniform vec2 grid; uniform vec4 plot, road, floorP; uniform float time, bars, zero, pulse, chosen, still;
uniform vec4 ticks; uniform vec3 cursor, dot_; uniform vec2 pick; uniform vec3 net[6];
out vec4 col;
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
float steps(float v, vec2 c){ return clamp(floor(v*6. + bayer(c)) / 6., 0., 1.); }     // seven shades, mixed with dots
void main(){
  vec2 c = floor(gl_FragCoord.xy); c.y = grid.y - 1. - c.y;
  float B = plot.z, H = plot.z - plot.w; int x = int(c.x);
  vec4 d = texelFetch(data, ivec2(x,0), 0), k = texelFetch(data, ivec2(x,1), 0);
  float lo = floor(B - d.x*H), hi = floor(B - d.y*H);
  vec3 o = vec3(0.);
  bool sky = c.y < B;
  if (sky) {
    for (int i=0; i<4; i++) if (ticks[i] > 0. && c.y == floor(B - ticks[i]*H) && c.x < plot.y && mod(c.x,4.) < 1.) o = max(o, vec3(.3));
  }
  if (d.y > d.x && c.y >= hi && c.y < lo) {
    vec4 l = texelFetch(data, ivec2(max(x-1,0),0), 0), r = texelFetch(data, ivec2(x+1,0), 0);
    float edge = hi + 2.;                                                             // keep the crest joined on steep days
    if (l.y > l.x) edge = max(edge, floor(B - l.y*H)); if (r.y > r.x) edge = max(edge, floor(B - r.y*H));
    float deep = c.y - hi;
    float v = .42*exp(-deep/(H*.3)) + .06;
    if (c.y < edge) v = 1.;
    float solid = .8;
    if (d.w > .5) solid = (mod(c.x + c.y, 3.) < 1. || l.y <= l.x || r.y <= r.x || c.y == hi || c.y == lo-1.) ? .9 : 0.;
    if (mod(B - c.y, 4.) < 1. && c.y != hi) solid *= .12;                             // lamps, as on a level meter
    v = mix(v, solid, bars);
    o = k.rgb * v + vec3(k.a) * (.25 + v) * .8;
  }
  if (sky && bars > .5 && c.y == floor(B - zero*H) && c.x < plot.y && c.x >= plot.x) o = max(o, vec3(.55));
  if (d.z >= 0. && sky) {                                                             // second line, on its own scale
    vec4 l = texelFetch(data, ivec2(max(x-1,0),0), 0); float a = floor(B - d.z*H), b = l.z >= 0. ? floor(B - l.z*H) : a;
    if (c.y >= min(a,b)-1. && c.y <= max(a,b)+2.) o *= .15;
    if (c.y >= min(a,b) && c.y <= max(a,b)+1. && mod(c.x, 5.) < 3.) o = vec3(1.);
  }
  if (cursor.x >= 0.) {
    if (c.x == cursor.x && c.y > plot.w-6. && sky) o = max(o, vec3(.62));
    float e = length(c - cursor.xy); if (cursor.y >= 0.) o = e < 2.4 ? vec3(1.) : max(o, vec3(.55*exp(-(e-2.4)*.5)));
  }
  if (dot_.z > .5) { float e = length(c - dot_.xy); o = e < 2.4 ? vec3(1.) : max(o, vec3(.7*exp(-(e-2.4)*.35))); }
  // The road: one lane for each network, five blocks wide and ten long. Tilted up, it is the uptime wall.
  float T = road.x, F = road.y, far = min(floorP.x, .995);
  if (c.y >= T && c.y < F && floorP.y > 0.) {
    float v = (c.y - T + .5)/(F - T), v2 = v + 1./(F - T), s = mix(far, 1., v), s2 = mix(far, 1., min(v2,1.));
    float n = 1./far - 1., t = (1./s - 1.)/n, t2 = (1./s2 - 1.)/n;
    float half_ = floorP.z*s, u = (c.x + .5 - floorP.w)/half_*3. + 3., lane = floor(u), a = (u - lane - .05)/.9*5., cell = half_/3.*.9/5.;
    float P = floor(floorP.z*.06), first = floor(floorP.w + (lane-3.)*floorP.z/3. + (floorP.z/3. - P*5.)*.5 + .5);
    if (far >= .8 && P >= 3.) { cell = P; a = (c.x - first)/P; }                         // upright, the lamps stand on whole pixels, evenly spaced
    float row = floor(t*10.), tall = 1./max(1e-4, (t-t2)*10.), Q = floor((F-T)/10.), top = T + floor((F-T-Q*10.)*.5);
    bool even = far >= .98 && Q >= 3.;                                                // and so do their rows
    if (even) { row = floor((c.y-top)/Q); tall = Q; }
    bool gap = a < 0. || a >= 5. || (cell > 2.2 && fract(a)*cell < 1.) || (tall > 2.2 && row != floor(t2*10. + 1e-4));
    bool grid_ = far < .8;                           // lying down it is a grid of light, upright a panel of round lamps
    bool rim = a >= 0. && a < 5. && (a*cell < 1. || a >= 5. - 1./cell || (tall > 2.2 && row != floor(t2*10. + 1e-4)));
    if (lane >= 0. && lane < 6. && row >= 0. && row < 10.) {
      int i = int(lane);
      float ok = texelFetch(blocks, ivec2(int(row)*5 + int(clamp(floor(a),0.,4.)), i), 0).r;
      float w = pow(.5+.5*sin(t*7. + time*1.1 + lane*1.7), 8.)*.34*(1.-still);
      bool mine = chosen < 0. || chosen == lane;
      vec3 hue = mine ? net[i] : vec3(.5);
      float b = grid_ ? (mine ? mix(.2,.6,v) : .12) : (mine ? .68 : .16) + (mine ? w*.4 : 0.);
      if (chosen == lane) b += exp(-pow(t*10. - pulse, 2.)*.35)*1.2 + .12;
      if (ok < .25 && !grid_) b = gap ? 0. : .05;                                               // not known yet
      else if (ok >= .25 && ok < .75) { float fx = fract(a)*cell; b = !gap && (fx < 2. || fx > cell-1. || row != floor((1./mix(far,1.,v+2./(F-T))-1.)/n*10.)) ? 1. : 0.; hue = vec3(1.); }
      if (pick.x == lane && pick.y == row*5. + floor(a)) { hue = vec3(1.); b = 1.; }
      if (grid_) { if (a >= 0. && a < 5.) o = max(o, hue*(rim ? min(b, 1.) : 0.)); }
      else if (a >= 0. && a < 5.) {                                                   // a round lamp with a halo; a missed block is a white ring
        float sm = 1./(1. + n*(row+.5)/10.);
        vec2 mid = vec2(first + floor(a)*P + floor((P-1.)*.5), even ? top + row*Q + floor((Q-1.)*.5) : floor(T + (sm-far)/(1.-far)*(F-T))) + (P == 5. ? 0. : .5);
        float R = P == 5. ? 2.1 : max(1.5, floor(min(cell, tall)*.36) + .3), e = length(c + .5 - mid);
        if (ok >= .25 && ok < .75) o = max(o, vec3(e <= R && e > R - 1.3 ? 1. : 0.));
        else o = max(o, hue*(e <= R ? clamp(steps(min(b*1.25,1.) - .3*e/R*step(3.,R) + .12, c),0.,1.) : b*(cell < 8. ? .1 : .3)*exp(-(e-R)*.55)) + vec3(e <= R ? max(b-1.,0.) : 0.));
      }
      o = mix(vec3(0.), o, floorP.y);
    } 
    if (c.y == T && far < .9) o = max(o, vec3(.5)*floorP.y);
  }
  col = vec4(o, 1.);
}`;

const SHOW = `#version 300 es
precision highp float; uniform sampler2D film; uniform vec2 size, grid; uniform float px; out vec4 col;
void main(){
  vec2 f = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), cell = floor(f/px);
  vec3 c = texelFetch(film, ivec2(cell.x, grid.y - 1. - cell.y), 0).rgb;
  vec2 uv = vec2(f.x, grid.y*px - f.y)/(grid*px), g = fract(f/px);
  vec3 glow = textureLod(film, uv, 2.5).rgb*.13 + textureLod(film, uv, 4.5).rgb*.22 + textureLod(film, uv, 6.).rgb*.12;
  c *= mix(1., .66, step(1.-1./px*max(1.,floor(px/3.)), g.y)); c *= 1. - .1*step(1.-1./px, g.x);
  col = vec4(vec3(.031) + c*.969 + glow, 1.);
}`;

export function createScreen(canvas, { still }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return simpleScreen(canvas);
  const make = fs => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; at[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, at };
  };
  const texture = (filter) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  let scene, show, dataT, blockT, filmT, frame;
  const blocks = new Uint8Array(300);
  let cw = 0, ch = 0, W = 0, H = 0, px = 3, ratio = 1;
  let cur, tgt, start, from = null, last = 0, raf = 0, t0 = performance.now(), warm = 0;
  // What is on screen now, and what it is moving to.
  const now = { far: .42, road: 0, top: 0, bottom: 0, half: 0, mid: 0, bars: 0, zero: 0, base: 0, roof: 0, left: 0, right: 0 };
  const to = { ...now };
  const free = { ticks: [0, 0, 0, 0], chosen: -1, cursor: null, dot: null, pick: null, pulse: 99 };
  let shape = null, placed = false, moving = false, drag = 0;

  function setup() {
    scene = make(SCENE); show = make(SHOW);
    dataT = texture(gl.NEAREST); blockT = texture(gl.NEAREST); filmT = texture(gl.LINEAR_MIPMAP_LINEAR);
    frame = gl.createFramebuffer();
    gl.bindVertexArray(gl.createVertexArray());
    setBlocks();
    cw = 0;
  }
  function setBlocks() { gl.bindTexture(gl.TEXTURE_2D, blockT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 50, 6, 0, gl.RED, gl.UNSIGNED_BYTE, blocks); }

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (w === cw && h === ch) return false;
    const old = cur, oldW = W;
    cw = w; ch = h; ratio = Math.min(devicePixelRatio || 1, 2); px = w < 700 ? 2 : w > 1900 ? 4 : 3;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    W = Math.ceil(w / px); H = Math.ceil(h / px);
    cur = new Float32Array(W * 8); tgt = new Float32Array(W * 8); start = new Float64Array(W);
    for (let x = 0; x < W; x++) { cur[x * 4 + 2] = -1; if (old) for (let k = 0; k < 4; k++) { const f = Math.min(oldW - 1, Math.round(x / W * oldW)); cur[x * 4 + k] = old[f * 4 + k]; cur[(W + x) * 4 + k] = old[(oldW + f) * 4 + k]; } }
    gl.bindTexture(gl.TEXTURE_2D, filmT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, filmT, 0);
    return true;
  }

  // Works out the target of every column from the shape.
  function columns(sweep) {
    const { y = [], alt, zero = 0, bars, colour = WHITE } = shape, n = y.length, x0 = Math.round(to.left / px), x1 = Math.round(to.right / px), t = performance.now();
    const origin = from == null ? 0 : from / px, reach = Math.max(origin, W - origin);
    for (let x = 0; x < W; x++) {
      const i = x * 4, j = (W + x) * 4; let lo = zero, hi = zero, al = -1, out = 0;
      if (n && x >= x0 && x <= x1) {
        const p = (x - x0) / Math.max(1, x1 - x0);
        if (bars) {
          const w = (x1 - x0) / n, b = Math.min(n - 1, Math.floor((x - x0 + .5) / w)), inside = x - x0 - Math.round(b * w), wide = Math.max(1, Math.floor(w * .8));   // whole pixels, so every bar is as wide as the next
          if (inside >= 0 && inside < wide || w < 2) { const v = y[b]; if (v >= 0) hi = v ? Math.max(zero + .008, zero + v) : zero; else { lo = zero + v; out = 1; } }
          if (alt) { const q = Math.max(0, Math.min(n - 1, p * n - .5)), a = Math.floor(q); al = zero + alt[a] + (alt[Math.min(n - 1, a + 1)] - alt[a]) * (q - a); }
        } else {
          lo = 0; hi = 0;
          const q = p * (n - 1), a = Math.min(n - 1, Math.floor(q)), b = Math.min(n - 1, a + 1), mix = l => q === a || b === a ? l[a] : l[a] + (l[b] - l[a]) * (q - a);
          const v = mix(y); if (v === v) hi = v;
          if (alt) { const z = mix(alt); if (z === z) al = z; }
        }
      }
      tgt[i] = lo; tgt[i + 1] = hi; tgt[i + 2] = al; tgt[i + 3] = out;
      tgt[j] = colour[0]; tgt[j + 1] = colour[1]; tgt[j + 2] = colour[2]; tgt[j + 3] = 0;
      start[x] = still || !sweep ? 0 : t + (from == null ? 0 : 260) + Math.abs(x - origin) / reach * 520;
    }
  }

  function step(dt, t) {
    const f = still ? 1 : 1 - Math.exp(-dt * 9), g = still ? 1 : 1 - Math.exp(-dt * 6); let moving = false;
    for (const k in now) { const d = to[k] - now[k]; if (Math.abs(d) > .002) { now[k] += d * g; moving = true; } else now[k] = to[k]; }
    for (let x = 0; x < W; x++) {
      if (t < start[x]) { moving = true; continue; }
      const i = x * 4, j = (W + x) * 4;
      if (start[x]) { start[x] = 0; cur[j + 3] = from == null ? .25 : .9; }
      for (let k = 0; k < 2; k++) { const d = tgt[i + k] - cur[i + k]; cur[i + k] = Math.abs(d) < .001 ? tgt[i + k] : cur[i + k] + d * f; }   // lands exactly, so no line is left behind
      cur[i + 2] = cur[i + 2] < 0 || tgt[i + 2] < 0 ? tgt[i + 2] : cur[i + 2] + (tgt[i + 2] - cur[i + 2]) * f;
      cur[i + 3] = tgt[i + 3];
      for (let k = 0; k < 4; k++) cur[j + k] += (tgt[j + k] - cur[j + k]) * f;
      if (Math.abs(tgt[i + 1] - cur[i + 1]) + Math.abs(tgt[i] - cur[i]) > 0 || cur[j + 3] > .01) moving = true;
    }
    if (free.pulse < 14) { free.pulse += dt * 26; moving = true; }
    return moving;
  }

  function draw(t) {
    const time = still ? 3 : (t - t0) / 1000, r = v => Math.round(v / px);
    gl.bindTexture(gl.TEXTURE_2D, dataT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, W, 2, 0, gl.RGBA, gl.FLOAT, cur);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, W, H); gl.useProgram(scene.p);
    const u = scene.at;
    [[dataT, u.data], [blockT, u.blocks]].forEach(([x, l], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(l, i); });
    gl.activeTexture(gl.TEXTURE0);
    const base = r(now.base), roof = r(now.roof);
    gl.uniform2f(u.grid, W, H); gl.uniform4f(u.plot, r(now.left), r(now.right), base, roof);
    gl.uniform4f(u.road, r(now.top), r(now.bottom), 0, 0); gl.uniform4f(u.floorP, now.far, now.road, now.half / px, now.mid / px);
    gl.uniform1f(u.time, time); gl.uniform1f(u.bars, now.bars > .5 ? 1 : 0); gl.uniform1f(u.zero, now.zero);
    gl.uniform1f(u.pulse, free.pulse); gl.uniform1f(u.chosen, free.chosen); gl.uniform1f(u.still, still ? 1 : 0);
    gl.uniform4fv(u.ticks, free.ticks);
    const spot = q => { const x = r(now.left + q.x * (now.right - now.left)); return [x, q.y == null ? -1 : Math.floor(base - q.y * (base - roof))]; };
    gl.uniform3f(u.cursor, ...(free.cursor ? spot(free.cursor) : [-1, -1]), 0);
    if (free.dot) { const [x] = spot(free.dot), v = cur[Math.max(0, Math.min(W - 1, x)) * 4 + 1]; gl.uniform3f(u.dot_, x, Math.floor(base - v * (base - roof)), 1); } else gl.uniform3f(u.dot_, 0, 0, 0);
    gl.uniform2f(u.pick, ...(free.pick || [-1, -1]));
    gl.uniform3fv(u.net, COLOURS.flat());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, filmT); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(show.p);
    gl.uniform1i(show.at.film, 0); gl.uniform2f(show.at.size, canvas.width, canvas.height); gl.uniform2f(show.at.grid, W, H); gl.uniform1f(show.at.px, px * ratio);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(t) {
    raf = 0; if (document.hidden || !shape) return;
    if (!still && !moving && t - last < 30) return void (raf = requestAnimationFrame(loop));   // every frame while something changes, calm when nothing does
    const dt = Math.min(.4, (t - last) / 1000); last = t; drag = drag * .8 + dt * .2;                               // a slow computer skips ahead, never drags
    if (size()) columns(false);
    moving = step(Math.min(.1, dt), t); draw(t);
    const off = canvas.getBoundingClientRect().bottom < 0;
    if (!off && (moving || !still && drag < .15)) raf = requestAnimationFrame(loop);
  }
  const wake = () => { moving = true; if (!raf) raf = requestAnimationFrame(loop); };
  setup();
  document.addEventListener('visibilitychange', wake); addEventListener('scroll', wake, { passive: true });
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setup(); size(); columns(false); wake(); });

  return {
    // place: where things stand, in page pixels. shape: the data as heights from 0 to 1.
    set(place, next, { sweep = false, lane = null, lit = false } = {}) {
      size();
      Object.assign(to, place); if (!placed) { Object.assign(now, to); now.road = lit ? 1 : 0; placed = true; }
      shape = next; from = lane == null ? null : to.mid + (lane - 2.5) / 3 * to.half * to.far;
      to.bars = next.bars ? 1 : 0; to.zero = next.zero || 0; free.ticks = [0, 1, 2, 3].map(i => next.ticks?.[i] ?? 0); free.dot = next.dot || null; free.cursor = null;
      if (lane != null) free.pulse = -1;
      columns(sweep); wake();
    },
    choose(i) { free.chosen = i; wake(); },
    cursor(c) { free.cursor = c; wake(); },
    pick(p) { free.pick = p; wake(); },
    blocks(list) { blocks.set(list); setBlocks(); wake(); },
    wake
  };
}

// Without WebGL 2 the same shape is drawn plainly: no road, but every number is there.
function simpleScreen(canvas) {
  const g = canvas.getContext('2d'); let place, shape;
  const draw = () => {
    if (!shape) return; const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight;
    g.fillStyle = '#080808'; g.fillRect(0, 0, w, h);
    const { y, zero = 0, bars, colour = WHITE } = shape, n = y.length, X = place.right - place.left, Y = v => place.base - v * (place.base - place.roof);
    g.fillStyle = `rgb(${colour.map(c => c * 255 | 0)})`;
    if (bars) y.forEach((v, i) => { const a = Y(zero), b = Y(zero + v); g.globalAlpha = v < 0 ? .5 : 1; g.fillRect(place.left + (i + .15) * X / n, Math.min(a, b), X / n * .7, Math.max(2, Math.abs(a - b))); });
    else y.forEach((v, i) => { if (v === v) g.fillRect(place.left + i * X / Math.max(1, n - 1) - X / n / 2, Y(v), X / n + 1, 4); });
    g.globalAlpha = 1;
  };
  addEventListener('resize', draw);
  return { set(p, s) { place = p; shape = s; draw(); }, choose() {}, cursor() {}, pick() {}, blocks() {}, wake() {} };
}
