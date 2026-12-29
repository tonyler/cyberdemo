// The blog. Both pages open with a post: its picture stands on the film's floor as a sheet of shards, put together when the
// page opens, and coming apart as the reader scrolls on. Blood cuts the sheet (shards.bin) and writes the pages.
const root = document.documentElement, $ = s => document.querySelector(s), hero = $('.hero'), list = $('#posts');
const canvas = $('#screen'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const FOV = Math.tan(17 * Math.PI / 180);

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec2 uv_; layout(location=2) in float core; layout(location=3) in vec3 mid; layout(location=4) in vec4 rnd;
uniform mat3 turn; uniform float scat, dist, aspect, hover, mirror, slim, time; uniform vec2 shift, mouse; uniform vec3 burst;
out vec2 uv; out vec3 wp; out float low;
vec3 spin(vec3 p, vec3 k, float a){ float c=cos(a), s=sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.-c); }
vec4 seen(vec3 p){ p = turn*p; float z = dist - p.z; return vec4(p.x/${FOV.toFixed(5)}/aspect + shift.x*z, p.y/${FOV.toFixed(5)} + shift.y*z, (z-dist)*.1*z, z); }
void main(){
  vec3 c = mid, o = pos/4096. - mid; c.x *= slim; o.x *= slim;
  float s = scat*(.55+rnd.w); vec3 k = normalize(rnd.xyz + vec3(.01,.02,.03));
  c += (rnd.xyz*vec3(4.,2.6,3.) + vec3(0.,0.,1.))*s;
  if (core < .5) { c += .035*sin(time*(.5+rnd.w) + rnd.xyz*6.); o = spin(o, k, time*.35*(rnd.x)); }   // the loose ones drift
  o = spin(o, k, s*7.);
  vec4 q = seen(c); vec2 d = (q.xy/q.w - mouse)*vec2(aspect,1.); float push = exp(-dot(d,d)*22.)*hover;
  d = (q.xy/q.w - burst.xy)*vec2(aspect,1.); float r = length(d) - burst.z*1.7;
  push += burst.z < 2. ? exp(-r*r*45.)*pow(1.-burst.z*.5,2.) : 0.;
  c += push*(rnd.xyz*.2 + vec3(0.,0.,.3)); o = spin(o, k, push*(.8+1.6*rnd.w));
  vec3 p = c + o; low = p.y + .9;
  if (mirror > 0.) p.y = -1.86 - p.y;
  wp = p; uv = vec2((uv_.x-.5)*slim + .5, uv_.y); gl_Position = seen(p);
}`;
const FS = `#version 300 es
precision highp float; in vec2 uv; in vec3 wp; in float low;
uniform sampler2D art; uniform float scat, mirror; out vec4 col;
void main(){
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp))); n *= sign(n.z);
  float light = clamp(dot(n, normalize(vec3(-.45,.75,.55))), 0., 1.), solid = .07 + pow(light,1.7)*.86;
  float v = .1 + texture(art, uv).r*.84; v *= mix(1., .55+light*.9, .35);
  v = mix(v, solid, clamp(scat*3.,0.,1.));
  if (mirror > 0.) { if (low < 0.) discard; v *= .5*exp(-low*2.6); }
  col = vec4(vec3(max(v,.05)), 1.);
}`;
const BGV = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
// The film's monitor: five shades in a dot pattern, fat pixels, a grid floor and stars. Same numbers as in ../film.js.
const CRT = `#version 300 es
precision highp float; uniform sampler2D film; uniform vec2 out_; uniform float px, time, easy, horizon; out vec4 col;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
float light(vec2 uv, float lod){ return clamp((textureLod(film, uv, lod).r-.05)/.84, 0., 1.); }
void main(){
  vec2 f = gl_FragCoord.xy, cell = floor(f/px), uv = (cell+.5)*px/out_;
  int i = int(clamp(floor(pow(light(uv, 1.),.8)*4. + bayer(cell)), 0., 4.));
  vec3 c = vec3(i==0 ? .031 : i==1 ? .19 : i==2 ? .42 : i==3 ? .72 : 1.);
  float sky = floor(f.y/px)*px/out_.y - horizon; bool empty = light(uv,1.) < .03;
  if (empty && sky < 0.) {
    float z = .16/(px*.5/out_.y - sky), w = px/out_.y; vec2 p = vec2((floor(f.x/px)+.5)*px/out_.x-.5, 0.); p.x = p.x*out_.x/out_.y*z*4.; p.y = z*2.2 + time*.35;
    vec2 d = vec2(abs(fract(p.x)-.5), abs(fract(p.y+.5)-.5)), t = vec2(w*z*4.*max(1., abs(p.x)/.64), w*z*z*13.75)*.55;
    c += (d.x < t.x || d.y < t.y ? .28 : 0.) * smoothstep(0., .07, -sky) * (1.-smoothstep(.1,.46,max(t.x,t.y)));
  }
  if (empty && abs(sky) < px*.5/out_.y) c += .4 * (1. - abs(uv.x*2.-1.));
  if (empty && sky > 0.) for (int n=0;n<3;n++) {
    float k = float(n+1); vec2 s = floor(f/px);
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
  const res = await fetch(new URL('shards.bin' + new URL(import.meta.url).search, import.meta.url)); if (!res.ok) throw new Error('shards.bin');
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

  const art = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, art); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 90, 90, 255]));   // a plain grey sheet until the picture is there
  let ready = !hero.dataset.art;
  if (!ready) {
    const img = new Image(); img.src = new URL('art/' + hero.dataset.art, import.meta.url);
    img.decode().then(() => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, art); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    }).catch(() => {}).then(() => { ready = dirty = true; });
  }

  const film = gl.createTexture(), soft = gl.createFramebuffer(), flat = gl.createFramebuffer(), ink = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  let W = 0, H = 0, OW = 0, OH = 0, CW = 0, CH = 0, px = 2, easy = false, dirty = true, horizon = .36, plate = { dist: 5, x: 0, y: 0, slim: 1 }, intro = still ? 1 : 0, last = 0, usual = .016, lost = false;
  const mouse = { x: 9, y: 9, tx: 0, ty: 0, sx: 0, sy: 0, on: 0, want: 0 }, ring = { x: 0, y: 0, at: -9 };
  root.classList.add('lit');

  function fit() {                                      // the headline is as large as its room allows
    const title = hero.querySelector('h1, h2'), tall = innerWidth < innerHeight, beside = list && CW >= 1000;
    const room = beside ? CH * .46 : tall ? innerHeight * .3 : innerHeight * (innerHeight <= 520 ? .24 : .2);
    let size = beside ? Math.min(innerWidth * .036, 52) : Math.min(innerWidth * (tall ? .098 : .047), innerHeight * .105, 88); const least = tall ? 21 : 19;
    do { hero.style.setProperty('--size', size + 'px'); size *= .93; } while (size > least && (title.offsetHeight > room || title.scrollWidth > title.clientWidth + 1));
  }
  const point = e => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - (e.clientY + scrollY) / canvas.clientHeight * 2; if (!mouse.want) { mouse.x = mouse.tx; mouse.y = mouse.ty; } mouse.want = 1; };
  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', e => { point(e); ring.x = mouse.tx; ring.y = mouse.ty; ring.at = performance.now() / 1000; }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') mouse.want = 0; });
  root.addEventListener('pointerleave', () => mouse.want = 0);

  function size() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight; if (cw === CW && ch === CH) return; CW = cw; CH = ch;   // a phone's address bar comes and goes
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cw * d), h = Math.round(ch * d);
    canvas.width = OW = w; canvas.height = OH = h; dirty = true; easy = cw > 1000 && w > h;
    px = Math.max(2, Math.round(Math.min(w, h) / (easy ? 320 : 240))); W = Math.ceil(w / px) * 2; H = Math.ceil(h / px) * 2;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, film, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft);
    for (const [b, f, a] of [[ink, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); }
    // The picture stands on the horizon, under the menu: above the words, or on a wide blog page to their left.
    const tall = cw < ch, beside = list && cw >= 1000, top = ch <= 520 ? 52 : tall ? 86 : 84, slim = tall ? .62 : 1; horizon = beside ? .2 : .36;
    const foot = ch * (1 - horizon) + (tall ? -ch * .06 : ch * .02), row = list?.getBoundingClientRect();
    const high = Math.min(foot - top, (beside ? row.width * .51 : cw * (tall ? .9 : .74)) / (1.7778 * slim)), x = beside ? row.left + high * .8889 : cw / 2;
    plate = { dist: 1.8 / 2 / FOV * ch / high, x: x / cw * 2 - 1, y: 1 - (foot - high / 2) / ch * 2, slim };
    fit();
  }
  addEventListener('resize', size); size();
  addEventListener('scroll', () => dirty = true, { passive: true });
  document.fonts?.load('700 40px Cybernetics').then(fit).catch(() => {});

  const plain = () => root.classList.remove('lit');
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true; const again = Date.now() - (sessionStorage.lostAt || 0) < 60000; sessionStorage.lostAt = Date.now(); if (again) return plain();
    const wait = setTimeout(plain, 3000); canvas.addEventListener('webglcontextrestored', () => { clearTimeout(wait); location.reload(); });
  });
  gl.clearColor(.05, .05, .05, 1);

  function frame(ms) {
    if (lost) return; requestAnimationFrame(frame);
    const now = ms / 1000, late = Math.min(.25, now - last || .016), dt = Math.min(late, Math.max(.04, usual * 1.5)); last = now; usual = lerp(usual, late, .1);
    const gone = clamp(scrollY / CH); if (gone === 1 || still && !dirty) return; dirty = false;
    if (ready || now > 4) intro = Math.min(1, intro + dt / 1.6);
    const k = 1 - Math.exp(-dt * 7), slow = 1 - Math.exp(-dt * 2.6);
    mouse.x = lerp(mouse.x, mouse.tx, k); mouse.y = lerp(mouse.y, mouse.ty, k); mouse.on = lerp(mouse.on, mouse.want, k);
    mouse.sx = lerp(mouse.sx, mouse.want ? mouse.tx : 0, slow); mouse.sy = lerp(mouse.sy, mouse.want ? mouse.ty : 0, slow);
    const yaw = still ? -.1 : -.1 + mouse.sx * .16 + Math.sin(now * .45) * .05, pit = still ? .02 : .02 - mouse.sy * .08 + Math.sin(now * .37) * .015;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.useProgram(sheet.p); let u = sheet.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, art); gl.uniform1i(u.art, 0);
    gl.uniformMatrix3fv(u.turn, false, [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
    gl.uniform1f(u.scat, Math.max((1 - intro) ** 3, still ? 0 : gone ** 2 * .5)); gl.uniform1f(u.dist, plate.dist); gl.uniform1f(u.aspect, W / H); gl.uniform1f(u.slim, plate.slim); gl.uniform2f(u.shift, plate.x, plate.y);
    gl.uniform1f(u.time, still ? 0 : now % 1000); gl.uniform1f(u.hover, still ? 0 : mouse.on); gl.uniform2f(u.mouse, mouse.x, mouse.y); gl.uniform3f(u.burst, ring.x, ring.y, still ? 9 : now - ring.at);
    for (const m of [0, 1]) { gl.uniform1f(u.mirror, m); gl.drawArrays(gl.TRIANGLES, 0, corners); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, OW, OH); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.generateMipmap(gl.TEXTURE_2D);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(crt.p); u = crt.u;
    gl.uniform1i(u.film, 3); gl.uniform2f(u.out_, OW, OH); gl.uniform1f(u.px, px); gl.uniform1f(u.easy, easy ? 1 : 0); gl.uniform1f(u.horizon, horizon);
    gl.uniform1f(u.time, still ? 0 : now % 600); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
}
start().catch(e => { root.classList.remove('lit'); console.error(e); });

// The blog page shows a dozen posts and adds more when asked. Without this script they are all there.
if (list) {
  const all = [...list.children], more = $('#more'), STEP = 12;
  const show = n => { all.forEach((li, i) => { li.hidden = i >= n; }); more.hidden = n >= all.length; history.replaceState({ shown: n }, ''); };
  const linked = () => all.findIndex(li => li.id && li.id === location.hash.slice(1));
  const fresh = !history.state; let n = Math.max(history.state?.shown || STEP, Math.ceil((linked() + 1) / STEP) * STEP); show(n);
  if (fresh && linked() >= 0) all[linked()].scrollIntoView({ behavior: 'instant' });
  more.addEventListener('click', () => { const first = all[n]; show(n += STEP); first?.querySelector('a').focus({ preventScroll: true }); });
}

// How far the reader is, as the line at the foot of the film.
const along = $('.along');
if (along) { const read = () => along.style.setProperty('--full', clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight))); for (const n of ['scroll', 'resize', 'load']) addEventListener(n, read, { passive: true }); read(); }
