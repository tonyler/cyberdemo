// The picture on the stake page: six emblems. The chosen one stands large on the film's floor, the others wait small in their
// seats in the row below. Choosing one sends its shards up to the middle, while the last one returns to its seat.
// stake.wasm (Blood) builds the emblems; this file only shows them.
const SHARDS = 6000, CORNERS = SHARDS * 3, STEP = 28, SEAT = .88, BYTES = CORNERS * STEP, FOV = Math.tan(17 * Math.PI / 180);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 pA; layout(location=1) in vec3 mA; layout(location=2) in float toneA; layout(location=3) in vec4 rnd;
uniform mat3 turn; uniform float T, scat, dist, aspect, hover, mirror, ground, lift; uniform vec2 shift, mouse; uniform vec3 seat; uniform vec4 burst;
out vec3 wp; out float t, low; flat out float tone;
vec3 spin(vec3 p, vec3 k, float a){ float c=cos(a), s=sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.-c); }
vec4 seen(vec3 p, vec2 at){ float z = dist - p.z; return vec4(p.x/${FOV.toFixed(5)}/aspect + at.x*z, p.y/${FOV.toFixed(5)} + at.y*z, (z-dist)*.1*z, z); }
void main(){
  // t is the way of one shard: 0 in the seat, 1 on the floor. They do not all leave at once.
  float order = mix(rnd.w, clamp(mA.x*.45+.5,0.,1.), .5); t = smoothstep(0.,1.,clamp(T*1.8 - order*.8,0.,1.)); float fly = sin(t*3.14159265), big = mix(seat.z*(1.+.16*lift), 1., t);
  vec2 at = mix(seat.xy, shift, t); vec3 k = normalize(rnd.xyz + vec3(.01,.02,.03)), c = turn*mA*big, o = turn*(pA-mA)*big;
  c += fly*(rnd.xyz*vec3(.6,.5,.7) + vec3(0.,.1,.35));
  float s = scat*(.4+rnd.w); c += (rnd.xyz*vec3(3.,2.,2.) + vec3(0.,.2,.6))*s*mix(.4,1.,t); o = spin(o, k, fly*(3.+5.*rnd.w) + s*7.);
  float free = step(0., toneA);   // 0 for a logo: its thin layers bend as one, or they would mix
  vec4 q = seen(c + o*(1.-free), at); vec2 d = (q.xy/q.w - mouse)*vec2(aspect,1.); float push = exp(-dot(d,d)*26.)*hover;
  d = (q.xy/q.w - burst.xy)*vec2(aspect,1.); float r = length(d) - burst.z*1.5; push += burst.z < 1.6 ? exp(-r*r*40.)*pow(1.-burst.z/1.6,2.)*burst.w : 0.; push *= t;
  c += push*(rnd.xyz*.22*free + vec3(0.,0.,.14+.16*free)); o = spin(o, k, push*(.8+1.8*rnd.w)*free);
  vec3 p = c + o; low = p.y - ground; if (mirror > 0.) p.y = 2.*ground - p.y;
  wp = p; tone = toneA; gl_Position = seen(p, at);
}`;
const FS = `#version 300 es
precision highp float; in vec3 wp; in float t, low; flat in float tone; uniform vec3 hue; uniform float mirror, dist, lift; out vec4 col;
// The tones are listed in stake/emblem.blood.
vec3 paint(){
  if (tone < 0.) return floor(mod(vec3(-tone)/vec3(65536.,256.,1.), 256.))/255.;
  return tone < 1. ? hue*tone : mix(hue, vec3(1.), tone-1.);
}
void main(){
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp))), e = normalize(vec3(0.,0.,dist)-wp); n *= sign(dot(n,e));
  float light = clamp(dot(n, normalize(vec3(-.45,.6,.8))),0.,1.), face = .13 + pow(light,1.5)*.8 + pow(1.-abs(dot(n,e)),3.)*.16, near = smoothstep(.8,1.,t);
  if (mirror > 0.) { if (low < 0. || near == 0.) discard; face *= .4*exp(-low*2.6)*near; }
  if (tone < 0.) face = mix(face, mirror > 0. ? .1*near : 1., .6);   // a logo's own colours stay close to the logo
  if (mirror == 0.) face *= mix(1.3+.4*lift, 1., t);                 // small ones need more light to read well
  col = vec4(max(paint()*face, vec3(.05)) + (mirror > 0. ? 0. : .035), 1.);
}`;
const BGV = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
// The film's monitor: five shades in a dot pattern, fat pixels, a grid floor and stars. Same numbers as in ../film.js.
const CRT = `#version 300 es
precision highp float; uniform sampler2D film; uniform vec2 out_; uniform float px, time, easy, horizon; out vec4 col;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
void main(){
  vec2 f = gl_FragCoord.xy, cell = floor(f/px), uv = (cell+.5)*px/out_;
  vec3 s = textureLod(film, uv, 1.).rgb, hue = max(s-.05, 0.); float v = clamp((max(s.r,max(s.g,s.b))-.05)/.84, 0., 1.); hue /= max(max(hue.r,max(hue.g,hue.b)), .001);
  int i = int(clamp(floor(pow(v,.8)*4. + bayer(cell)), 0., 4.));
  vec3 c = i==0 ? vec3(.031) : i==1 ? hue*.19 : i==2 ? hue*.42 : i==3 ? hue*.76 : mix(hue, vec3(1.), .3);
  float sky = floor(f.y/px)*px/out_.y - horizon; bool empty = v < .03;
  if (empty && sky < 0.) {
    float z = .16/(px*.5/out_.y - sky), w = px/out_.y; vec2 p = vec2((floor(f.x/px)+.5)*px/out_.x-.5, 0.); p.x = p.x*out_.x/out_.y*z*4.; p.y = z*2.2 + time*.35;
    vec2 d = vec2(abs(fract(p.x)-.5), abs(fract(p.y+.5)-.5)), t = vec2(w*z*4.*max(1., abs(p.x)/.64), w*z*z*13.75)*.55;
    c += (d.x < t.x || d.y < t.y ? .28 : 0.) * smoothstep(0., .07, -sky) * (1.-smoothstep(.1,.46,max(t.x,t.y)));
  }
  if (empty && abs(sky) < px*.5/out_.y) c += .4 * (1. - abs(uv.x*2.-1.));
  if (empty && sky > 0.) for (int n=0;n<3;n++) {
    float k = float(n+1); vec2 s = floor(f/px), q = floor(s/37.), o = floor(vec2(hash(q+k), hash(q+k+7.))*36.);
    if (s-q*37. == o && hash(q+k*3.) > .45) c += .75 * (.25+.25*k) * (.6+.4*step(.3,fract(time*.7+hash(q))));
  }
  vec3 glow = max(textureLod(film,f/out_,4.5).rgb-.05,0.)*.2 + max(textureLod(film,f/out_,6.).rgb-.05,0.)*.16;
  vec2 g = fract(f/px); c *= mix(1., mix(.62,.84,easy), step(1.-1./px*max(1.,floor(px/3.)), g.y)); c *= 1. - .1*step(1.-1./px, g.x);
  vec2 e = f/out_*2.-1.; col = vec4((c + glow) * (1. - .38*pow(dot(e,e)*.5, 2.)), 1.);
}`;

/** Shows the chosen emblem in `stage` and the others in `seats`, all elements of the page. `make(i)` returns the shards of emblem i. */
export function createEmblem(canvas, stage, seats, make, hues, first, still) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const solid = program(VS, FS), crt = program(BGV, CRT);
  const rnd = new Float32Array(CORNERS * 4); let seed = 7; const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < CORNERS; i += 3) { const r = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1, rand()]; for (let j = 0; j < 3; j++) rnd.set(r, (i + j) * 4); }
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const random = buffer(rnd), empty = gl.createVertexArray();
  // Each emblem: its way from the seat (0) to the middle (1) and its speed, how far it has come together, and how much it is pointed at.
  const all = hues.map((hue, i) => ({ hue, way: i === first ? 1 : 0, speed: 0, intro: still ? 1 : 0, lift: 0, over: 0, seat: null, shape: null }));
  const build = n => {
    const data = make(n); gl.bindVertexArray(all[n].shape = gl.createVertexArray()); buffer(data);
    [3, 3, 1].forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, STEP, i * 12); });
    gl.bindBuffer(gl.ARRAY_BUFFER, random); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); dirty = true;
  };

  const film = gl.createTexture(), soft = gl.createFramebuffer(), flat = gl.createFramebuffer(), ink = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const GROUND = -1.2;                                 // the emblem floats a little above the floor
  let W = 0, H = 0, OW = 0, OH = 0, px = 2, easy = false, at = { dist: 5, x: 0, y: 0, horizon: .3 }, chosen = first, last = 0, usual = .016, dirty = true, lost = false, boom = -9;
  const mouse = { x: 9, y: 9, tx: 9, ty: 9, on: 0, want: 0 }, ring = { x: 0, y: 0, at: -9, force: 1 };

  function size() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cw * d), h = Math.round(ch * d); if (!w || !h) return;
    if (w !== OW || h !== OH) {
      canvas.width = OW = w; canvas.height = OH = h; easy = cw > 1000 && w > h; px = Math.max(2, Math.round(Math.min(w, h) / (easy ? 320 : 240))); W = Math.ceil(w / px) * 2; H = Math.ceil(h / px) * 2;
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, film, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, soft);
      for (const [r, f, to] of [[ink, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, to, gl.RENDERBUFFER, r); }
    }
    // The stage's foot is the horizon; the emblem is as large as the stage allows.
    const s = stage.getBoundingClientRect(), c = canvas.getBoundingClientRect(), one = Math.min(s.height / 2.34, s.width / 2.2), foot = s.bottom - c.top;
    at = { dist: ch / 2 / FOV / one, x: (s.left + s.width / 2 - c.left) / cw * 2 - 1, y: 1 - (foot + GROUND * one) / ch * 2, horizon: 1 - foot / ch };
    seats.forEach((seat, i) => { const r = seat.getBoundingClientRect(); all[i].seat = r.width ? [(r.left + r.width / 2 - c.left) / cw * 2 - 1, 1 - (r.top + r.height / 2 - c.top) / ch * 2, Math.min(r.width, r.height) * SEAT / 2.24 / one] : null; });
    dirty = true;
  }
  const watch = new ResizeObserver(size); for (const e of [stage, ...seats]) watch.observe(e); addEventListener('resize', size); size();

  seats.forEach((seat, i) => { for (const [n, v] of [['pointerenter', 1], ['pointerleave', 0]]) seat.addEventListener(n, e => { if (e.pointerType === 'mouse') { all[i].over = v; dirty = true; } }); });
  const point = e => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / canvas.clientHeight * 2; if (!mouse.want) { mouse.x = mouse.tx; mouse.y = mouse.ty; } mouse.want = 1; };
  addEventListener('pointermove', point, { passive: true });
  stage.addEventListener('pointerdown', e => { point(e); Object.assign(ring, { x: mouse.tx, y: mouse.ty, at: performance.now() / 1000, force: 1 }); }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') mouse.want = 0; });
  document.documentElement.addEventListener('pointerleave', () => mouse.want = 0);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; canvas.hidden = true; document.body.dataset.flat = ''; });
  gl.clearColor(.05, .05, .05, 1);

  // The chosen emblem comes first, the rest one at a time, so the page stays quick.
  const rest = n => { if (lost || n >= all.length) return; if (!all[n].shape) build(n); setTimeout(rest, 40, n + 1); };
  build(first); setTimeout(rest, still ? 0 : 300, 0);

  function frame(ms) {
    if (lost) return; requestAnimationFrame(frame); if (still && !dirty) return; dirty = false;
    const now = ms / 1000, late = Math.min(.25, now - last || .016), dt = Math.min(late, Math.max(.04, usual * 1.5)); last = now; usual = lerp(usual, late, .1);
    const soon = 1 - Math.exp(-dt * 9);
    all.forEach((m, i) => {   // a change of mind on the way turns the shards around softly
      if (!m.shape) return; const to = i === chosen ? 1 : 0; m.intro = Math.min(1, m.intro + dt / 1.5); m.lift = still ? m.over : lerp(m.lift, m.over, soon);
      m.speed = lerp(m.speed, to ? 1 : -1, soon); m.way = still ? to : clamp(m.way + m.speed * dt / 1.4); if (m.way === to) m.speed = 0;
    });
    const k = 1 - Math.exp(-dt * 7);
    mouse.x = lerp(mouse.x, mouse.tx, k); mouse.y = lerp(mouse.y, mouse.ty, k); mouse.on = lerp(mouse.on, mouse.want, k);
    const yaw = .18, pit = .06;   // the emblem stands still, turned just enough to show its depth
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), since = (now - boom) / 2.2;
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(solid.p); let u = solid.u;
    gl.uniformMatrix3fv(u.turn, false, [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
    gl.uniform1f(u.dist, at.dist); gl.uniform1f(u.aspect, W / H); gl.uniform1f(u.ground, GROUND); gl.uniform2f(u.shift, at.x, at.y);
    gl.uniform1f(u.hover, still ? 0 : mouse.on); gl.uniform2f(u.mouse, mouse.x, mouse.y); gl.uniform4f(u.burst, ring.x, ring.y, still ? 9 : now - ring.at, ring.force);
    for (const mirror of [1, 0]) {   // the reflection lies under everything else
      gl.uniform1f(u.mirror, mirror); if (!mirror) gl.clear(gl.DEPTH_BUFFER_BIT);
      all.forEach((m, i) => {
        if (!m.shape || mirror && !m.way || !m.seat && i !== chosen) return; const cheer = i === chosen && since < 1 ? Math.sin(Math.PI * Math.sqrt(since)) ** 2 * .3 : 0;
        gl.uniform3fv(u.seat, m.seat || [at.x, at.y, 0]); gl.uniform1f(u.T, m.way); gl.uniform1f(u.lift, m.lift); gl.uniform1f(u.scat, (1 - m.intro) ** 3 + cheer); gl.uniform3fv(u.hue, m.hue);
        gl.bindVertexArray(m.shape); gl.drawArrays(gl.TRIANGLES, 0, CORNERS);
      });
    }
    gl.bindVertexArray(empty);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, OW, OH); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.generateMipmap(gl.TEXTURE_2D); gl.disable(gl.DEPTH_TEST); gl.useProgram(crt.p); u = crt.u;
    gl.uniform1i(u.film, 3); gl.uniform2f(u.out_, OW, OH); gl.uniform1f(u.px, px); gl.uniform1f(u.easy, easy ? 1 : 0); gl.uniform1f(u.horizon, at.horizon); gl.uniform1f(u.time, still ? 0 : now % 600); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
  return {
    show(n) { chosen = n; dirty = true; },
    touch() { Object.assign(ring, { x: at.x, y: at.y, at: performance.now() / 1000, force: .45 }); },   // a small ripple, for a new amount
    cheer() { boom = performance.now() / 1000; },                                                       // staked: apart and together again
  };
}
export { BYTES, SHARDS };
