// The blog, one post at a time: its picture stands on the film's floor as a sheet of shards, and the next post is put
// together from the same shards. Blood cuts the sheet (shards.bin) and writes the page with all posts; this file plays it.
const root = document.documentElement, $ = s => document.querySelector(s);
const canvas = $('#screen'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const FOV = Math.tan(17 * Math.PI / 180), HORIZON = .36;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec2 uv_; layout(location=2) in float core; layout(location=3) in vec3 mid; layout(location=4) in vec4 rnd;
uniform mat3 turn; uniform float T, way, scat, dist, aspect, hover, mirror, slim, time; uniform vec2 shift, mouse; uniform vec3 burst;
out vec2 uv; out vec3 wp; out float t, low;
vec3 spin(vec3 p, vec3 k, float a){ float c=cos(a), s=sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.-c); }
vec4 seen(vec3 p){ p = turn*p; float z = dist - p.z; return vec4(p.x/${FOV.toFixed(5)}/aspect + shift.x*z, p.y/${FOV.toFixed(5)} + shift.y*z, (z-dist)*.1*z, z); }
void main(){
  vec3 c = mid, o = pos/4096. - mid; c.x *= slim; o.x *= slim;
  // The change runs across the sheet: each shard jumps out, turns over once and lands with the next picture on it.
  float order = clamp(way*mid.x/3.6 + .5, 0., 1.);
  t = smoothstep(0., 1., clamp(T*2. - mix(rnd.w, order, .72), 0., 1.));
  float fly = sin(t*3.14159265), s = scat*(.55+rnd.w);
  vec3 k = normalize(rnd.xyz + vec3(.01,.02,.03));
  c += fly*(rnd.xyz*vec3(.42,.34,.5) + vec3(way*.12,.05,.55)) + (rnd.xyz*vec3(4.,2.6,3.) + vec3(0.,0.,1.))*s;
  if (core < .5) { c += .035*sin(time*(.5+rnd.w) + rnd.xyz*6.); o = spin(o, k, time*.35*(rnd.x)); }   // the loose ones drift
  o = spin(o, k, t*6.2831853 + s*7.);
  vec4 q = seen(c); vec2 d = (q.xy/q.w - mouse)*vec2(aspect,1.); float push = exp(-dot(d,d)*22.)*hover;
  d = (q.xy/q.w - burst.xy)*vec2(aspect,1.); float r = length(d) - burst.z*1.7;
  push += burst.z < 2. ? exp(-r*r*45.)*pow(1.-burst.z*.5,2.) : 0.;
  c += push*(rnd.xyz*.2 + vec3(0.,0.,.3)); o = spin(o, k, push*(.8+1.6*rnd.w));
  vec3 p = c + o; low = p.y + .9;
  if (mirror > 0.) p.y = -1.86 - p.y;
  wp = p; uv = vec2((uv_.x-.5)*slim + .5, uv_.y); gl_Position = seen(p);
}`;
const FS = `#version 300 es
precision highp float; in vec2 uv; in vec3 wp; in float t, low;
uniform sampler2D from, to; uniform float scat, mirror; out vec4 col;
void main(){
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp))); n *= sign(n.z);
  float light = clamp(dot(n, normalize(vec3(-.45,.75,.55))), 0., 1.), solid = .07 + pow(light,1.7)*.86;
  float a = texture(from, uv).r, b = texture(to, uv).r, v = mix(a, b, smoothstep(.42,.58,t));
  v = .1 + v*.84; v *= mix(1., .55+light*.9, .35);
  v = mix(v, solid, max(clamp(scat*3.,0.,1.), smoothstep(0.,.3,t)*smoothstep(1.,.7,t)*.75));
  if (mirror > 0.) { if (low < 0.) discard; v *= .5*exp(-low*2.6); }
  col = vec4(vec3(max(v,.05)), 1.);
}`;
const BGV = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
// The film's monitor: five shades in a dot pattern, fat pixels, a grid floor and stars. Same numbers as in ../film.js.
const CRT = `#version 300 es
precision highp float; uniform sampler2D film; uniform vec2 out_; uniform float px, coarse, tear, time, travel, easy; out vec4 col;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
float light(vec2 uv, float lod){ return clamp((textureLod(film, uv, lod).r-.05)/.84, 0., 1.); }
void main(){
  float size = px*coarse; vec2 f = gl_FragCoord.xy, cell = floor(f/size), uv = (cell+.5)*size/out_;
  float band = floor(cell.y/5.), slip = step(.55, hash(vec2(band, floor(time*18.)))) * (hash(vec2(band+9., floor(time*18.)))-.5) * tear;
  uv.x += floor(slip*40.)/160.;
  int i = int(clamp(floor(pow(light(uv, 1.+log2(coarse)),.8)*4. + bayer(cell)), 0., 4.));
  vec3 c = vec3(i==0 ? .031 : i==1 ? .19 : i==2 ? .42 : i==3 ? .72 : 1.);
  float sky = floor(f.y/px)*px/out_.y - ${HORIZON}; bool empty = light(uv,1.) < .03;
  if (empty && sky < 0.) {
    float z = .16/(px*.5/out_.y - sky), w = px/out_.y; vec2 p = vec2((floor(f.x/px)+.5)*px/out_.x-.5, 0.); p.x = p.x*out_.x/out_.y*z*4. + travel; p.y = z*2.2 + time*.35;
    vec2 d = vec2(abs(fract(p.x)-.5), abs(fract(p.y+.5)-.5)), t = vec2(w*z*4.*max(1., abs(p.x-travel)/.64), w*z*z*13.75)*.55;
    c += (d.x < t.x || d.y < t.y ? .28 : 0.) * smoothstep(0., .07, -sky) * (1.-smoothstep(.1,.46,max(t.x,t.y)));
  }
  if (empty && abs(sky) < px*.5/out_.y) c += .4 * (1. - abs(uv.x*2.-1.));
  if (empty && sky > 0.) for (int n=0;n<3;n++) {
    float k = float(n+1); vec2 s = floor(f/px); s.x += floor(travel*k*9.);
    vec2 q = floor(s/37.), o = floor(vec2(hash(q+k), hash(q+k+7.))*36.);
    if (s-q*37. == o && hash(q+k*3.) > .45) c += .75 * (.25+.25*k) * (.6+.4*step(.3,fract(time*.7+hash(q))));
  }
  float glow = max(textureLod(film,f/out_,4.5).r-.05,0.)*.15 + max(textureLod(film,f/out_,6.).r-.05,0.)*.11;
  vec2 g = fract(f/px);
  c *= mix(1., mix(.62,.84,easy), step(1.-1./px*max(1.,floor(px/3.)), g.y)); c *= 1. - .1*step(1.-1./px, g.x);
  c *= 1. - .16*easy*smoothstep(.45,1.,c.r);
  vec2 e = f/out_*2.-1.; col = vec4((c + glow) * (1. - .38*pow(dot(e,e)*.5, 2.)), 1.);
}`;
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}

async function start() {
  if (!gl) return;
  const sheet = program(VS, FS), crt = program(BGV, CRT);
  const res = await fetch('shards.bin' + new URL(import.meta.url).search); if (!res.ok) throw new Error('shards.bin');
  const src = new Int16Array(await res.arrayBuffer()), corners = src.length / 6, mid = new Float32Array(corners * 3), rnd = new Float32Array(corners * 4);
  let seed = 7; const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < corners; i += 3) {
    const m = [0, 1, 2].map(k => (src[i * 6 + k] + src[i * 6 + 6 + k] + src[i * 6 + 12 + k]) / 12288), r = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1, rand()];
    for (let j = 0; j < 3; j++) { mid.set(m, (i + j) * 3); rnd.set(r, (i + j) * 4); }
  }
  gl.bindVertexArray(gl.createVertexArray());
  const buffer = data => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); };
  buffer(src); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0); gl.vertexAttribPointer(1, 2, gl.SHORT, true, 12, 6); gl.vertexAttribPointer(2, 1, gl.SHORT, true, 12, 10);
  buffer(mid); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
  buffer(rnd); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
  for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);

  // The pictures, fetched when their post is near; the last dozen stay ready. A missing one is a plain grey sheet.
  const art = new Map();
  const blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 90, 90, 255]));
  function picture(post) {
    const name = post?.dataset.art; if (!name) return Promise.resolve(blank);
    let p = art.get(name);
    if (!p) p = (async () => {
      const img = new Image(); img.src = 'art/' + name; await img.decode();
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      return t;
    })().catch(() => { art.delete(name); return blank; });
    art.delete(name); art.set(name, p);
    if (art.size > 12) { const [old, was] = art.entries().next().value; art.delete(old); was.then(t => t !== blank && t !== A && t !== B && gl.deleteTexture(t)); }
    return p;
  }

  const film = gl.createTexture(), soft = gl.createFramebuffer(), flat = gl.createFramebuffer(), ink = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  let W = 0, H = 0, OW = 0, OH = 0, px = 2, easy = false, dirty = true, plate = { dist: 5, x: 0, y: 0, slim: 1 };
  let A = blank, B = blank, T = 1, way = 1, intro = still ? 1 : 0, travel = 0, aim = 0, tear = 0, last = 0, lost = false;
  const mouse = { x: 9, y: 9, tx: 0, ty: 0, sx: 0, sy: 0, on: 0, want: 0 }, ring = { x: 0, y: 0, at: -9 };
  root.classList.add('film');

  // ---- One gesture, one post
  const all = [...document.querySelectorAll('#posts li')], reel = $('.reel'), topics = $('.topics'), label = $('.count');
  let list = all, at = 0, shown = null, wanted = 0;
  function fit(li) {                                      // as large as the free room under the picture allows
    const h2 = li.querySelector('h2'), tall = innerWidth < innerHeight, room = innerHeight * (tall ? .3 : innerHeight <= 520 ? .24 : .2);
    let size = Math.min(innerWidth * (tall ? .098 : .047), innerHeight * .105, 88); const least = tall ? 21 : 19;
    do { li.style.setProperty('--size', size + 'px'); size *= .93; } while (size > least && (h2.offsetHeight > room || h2.scrollWidth > h2.clientWidth + 1));
  }
  function show(i, first = false) {
    i = clamp(i, 0, list.length - 1); const li = list[i]; if (li === shown) { at = i; mark(); return; }
    const back = all.indexOf(li) < all.indexOf(shown), old = shown; at = i; shown = li; mark();
    for (const p of all) if (p !== old && p !== li) p.removeAttribute('data-on');
    for (const p of [old, li]) p?.toggleAttribute('data-back', back);
    if (old) { if (still) old.removeAttribute('data-on'); else { old.dataset.on = 'out'; old.inert = true; setTimeout(() => old !== shown && old.removeAttribute('data-on'), 320); } }
    li.inert = false; li.dataset.on = first ? 'still' : 'in'; fit(li);
    if (!first) history.replaceState(null, '', '#' + li.id);
    const n = ++wanted;
    picture(li).then(t => { if (n === wanted) next = { t, way: back ? -1 : 1 }; dirty = true; });
    for (const k of [1, -1, 2]) picture(list[i + k]);
  }
  let next = null;
  const two = n => String(n).padStart(2, '0');
  function mark() {
    label.textContent = `${two(at + 1)} / ${two(list.length)}`; reel.max = list.length; reel.value = at + 1;
    reel.setAttribute('aria-valuetext', `${at + 1} of ${list.length}: ${list[at].querySelector('a').getAttribute('aria-label')}`);
    reel.style.setProperty('--full', list.length > 1 ? at / (list.length - 1) : 1);
  }
  reel.addEventListener('input', () => show(reel.value - 1));
  topics.addEventListener('change', () => { list = topics.value ? all.filter(p => p.dataset.topic === topics.value) : all; show(topics.value ? 0 : list.indexOf(shown)); topics.blur(); });
  const linked = () => all.findIndex(p => p.id && p.id === location.hash.slice(1));
  addEventListener('hashchange', () => { const i = linked(); if (i >= 0) { list = all; topics.value = ''; show(i); } });
  let wheelAt = 0, wheelSize = 0, stepAt = -9e9, pushed = 0;    // as in the film: a flick counts once
  addEventListener('wheel', e => {
    if (e.ctrlKey) return; e.preventDefault();
    const now = performance.now(), d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 30 : 1), size = Math.abs(d);
    const rested = now - wheelAt > 140, harder = size >= 40 && size >= wheelSize; if (rested) pushed = 0;
    wheelAt = now; wheelSize = size; pushed += d;
    if (Math.abs(pushed) < 4 || now - stepAt < 600 || !(rested || harder || now - stepAt > 2000)) return;
    stepAt = now; show(at + Math.sign(d)); pushed = 0;
  }, { passive: false });
  let touch = null;
  addEventListener('touchstart', e => { touch = e.touches.length === 1 && !e.target.closest('.panel') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  addEventListener('touchmove', e => {
    if (!touch || e.touches.length > 1) return;
    const x = touch[0] - e.touches[0].clientX, y = touch[1] - e.touches[0].clientY, d = Math.abs(y) >= Math.abs(x) ? y : x;
    if (Math.abs(d) > 18) { touch = null; show(at + Math.sign(d)); }
  }, { passive: true });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('select') || (e.key === ' ' && e.target.closest('a'))) return;
    const to = { ArrowDown: at + 1, ArrowRight: at + 1, PageDown: at + 1, ' ': at + (e.shiftKey ? -1 : 1), ArrowUp: at - 1, ArrowLeft: at - 1, PageUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); show(to); }
  });
  const point = e => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2; if (!mouse.want) { mouse.x = mouse.tx; mouse.y = mouse.ty; } mouse.want = 1; };
  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', e => { point(e); ring.x = mouse.tx; ring.y = mouse.ty; ring.at = performance.now() / 1000; }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') mouse.want = 0; });
  root.addEventListener('pointerleave', () => mouse.want = 0);

  function size() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight, d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cw * d), h = Math.round(ch * d);
    canvas.width = OW = w; canvas.height = OH = h; dirty = true; easy = cw > 1000 && w > h;
    px = Math.max(2, Math.round(Math.min(w, h) / (easy ? 320 : 240))); W = Math.ceil(w / px) * 2; H = Math.ceil(h / px) * 2;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, film, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft);
    for (const [b, f, a] of [[ink, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); }
    // The picture stands on the horizon, between the menu and the words. Tall screens see a squarer cut of it, so it stays large.
    const tall = cw < ch, top = ch <= 520 ? 52 : tall ? 86 : 84, foot = ch * (1 - HORIZON) + (tall ? -ch * .06 : ch * .02), slim = tall ? .62 : 1;
    const high = Math.min(foot - top, cw * (tall ? .9 : .74) / (1.7778 * slim)), y = foot - high / 2;
    plate = { dist: 1.8 / 2 / FOV * ch / high, x: 0, y: 1 - y / ch * 2, slim };
    const wide = high * 1.7778 * slim; for (const [k, v] of [['--l', cw / 2 - wide / 2], ['--t', y - high / 2], ['--w', wide], ['--h', high]]) root.style.setProperty(k, v + 'px');
    if (shown) fit(shown);
  }
  addEventListener('resize', size); size(); show(Math.max(0, linked()), true); document.fonts?.ready.then(() => fit(shown));
  document.fonts?.load('700 40px Cybernetics').then(() => fit(shown)).catch(() => {});

  const plain = () => { root.classList.remove('film'); all.forEach(p => { p.inert = false; }); };
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true; const again = Date.now() - (sessionStorage.lostAt || 0) < 60000; sessionStorage.lostAt = Date.now(); if (again) return plain();
    const wait = setTimeout(plain, 3000); canvas.addEventListener('webglcontextrestored', () => { clearTimeout(wait); location.reload(); });
  });
  gl.clearColor(.05, .05, .05, 1);

  function frame(ms) {
    if (lost) return; requestAnimationFrame(frame);
    const now = ms / 1000, dt = Math.min(.25, now - last || .016); last = now;
    if (next && T >= 1) { A = B; B = next.t; way = next.way; next = null; T = still || A === blank && intro === 0 ? 1 : 0; if (!still) aim += way * .8; dirty = true; }
    if (still && !dirty) return; dirty = false;
    if (!still) { T = Math.min(1, T + dt / (next ? .45 : 1.15)); if (B !== blank || now > 4) intro = Math.min(1, intro + dt / 1.6); }
    const k = 1 - Math.exp(-dt * 7), slow = 1 - Math.exp(-dt * 2.6), was = travel; travel = lerp(travel, aim, 1 - Math.exp(-dt * 3.5));
    tear = lerp(tear, still ? 0 : clamp(Math.abs(travel - was) / dt / 5 - .1), k);
    mouse.x = lerp(mouse.x, mouse.tx, k); mouse.y = lerp(mouse.y, mouse.ty, k); mouse.on = lerp(mouse.on, mouse.want, k);
    mouse.sx = lerp(mouse.sx, mouse.want ? mouse.tx : 0, slow); mouse.sy = lerp(mouse.sy, mouse.want ? mouse.ty : 0, slow);
    const yaw = still ? -.1 : -.1 + mouse.sx * .16 + Math.sin(now * .45) * .05, pit = still ? .02 : .02 - mouse.sy * .08 + Math.sin(now * .37) * .015;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.useProgram(sheet.p); let u = sheet.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B); gl.uniform1i(u.from, 0); gl.uniform1i(u.to, 1);
    gl.uniformMatrix3fv(u.turn, false, [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
    gl.uniform1f(u.T, T); gl.uniform1f(u.way, way); gl.uniform1f(u.scat, (1 - intro) ** 3); gl.uniform1f(u.dist, plate.dist); gl.uniform1f(u.aspect, W / H); gl.uniform1f(u.slim, plate.slim); gl.uniform2f(u.shift, plate.x, plate.y);
    gl.uniform1f(u.time, still ? 0 : now % 1000); gl.uniform1f(u.hover, still ? 0 : mouse.on); gl.uniform2f(u.mouse, mouse.x, mouse.y); gl.uniform3f(u.burst, ring.x, ring.y, still ? 9 : now - ring.at);
    for (const m of [0, 1]) { gl.uniform1f(u.mirror, m); gl.drawArrays(gl.TRIANGLES, 0, corners); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, OW, OH); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.generateMipmap(gl.TEXTURE_2D);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(crt.p); u = crt.u;
    gl.uniform1i(u.film, 3); gl.uniform2f(u.out_, OW, OH); gl.uniform1f(u.px, px); gl.uniform1f(u.easy, easy ? 1 : 0); gl.uniform1f(u.coarse, 1 + Math.round(tear)); gl.uniform1f(u.tear, tear > .08 ? tear * .4 : 0);
    gl.uniform1f(u.time, still ? 0 : now % 600); gl.uniform1f(u.travel, travel); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
}
start().catch(e => { root.classList.remove('film'); console.error(e); });
