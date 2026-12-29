// Plays the film, as an old studio monitor would show it. Geometry (film.bin) and the page come from the Blood build; this file only
// plays it: one scroll, swipe or key press runs the film to the next scene and stops there.
const HEAD = 0, WORDS = 1, CHAIN = 2, BLOCKS = 3;
// Each scene: the moment ("beat") the film rests on, and the seconds it takes to arrive from the scene before.
const SCENES = [['open', 0, 0], ['build', 2.7, 2], ['investors', 5.55, 2.3], ['networks', 12, 4],
  ['blocks', 13.9, 2.1], ['end', 15.9, 2.4]];
const FOV = Math.tan(17 * Math.PI / 180);
const root = document.documentElement;
const canvas = document.getElementById('screen');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });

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
uniform mat3 facing; uniform vec3 eye; uniform int kindA, kindB; uniform vec2 mouse; uniform vec4 burst; uniform vec3 inst[15];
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
  vec3 p = c + o, at = vec3(0.);
  float core = mix(coreA, coreB, step(.5,t));
  if (gl_InstanceID > 0) {
    vec3 g = inst[gl_InstanceID];
    float near = clamp(crowd*1.7 - float(gl_InstanceID)*.045, 0., 1.); near = near*near*(3.-2.*near);
    at = g*near;
    if (core < .5 || crowd <= 0.) p = vec3(0.,0.,1e4);
  }
  // The head is the logo: however the camera moves, it is always seen straight on, exactly as drawn.
  float logo = (kindA==0 ? 1.-t : 0.) + (kindB==0 ? t : 0.);
  vec3 from = (eye-at)*facing, h = p;
  h.xy -= (h.xy-from.xy) * clamp(h.z,-.9,.9)/from.z * smoothstep(2.,3.5,from.z);   // no perspective either, until the dive into the eye
  p = at + mix(p, facing*h, logo);
  wp = p; vA = uvA; vB = uvB; lit = w.y; tint = rnd.w;
  gl_Position = vp*vec4(p,1.);
}`;
const FS = `#version 300 es
precision highp float; precision highp int;
in vec2 vA, vB; in vec3 wp; in float t, lit; flat in float tint;
uniform sampler2D head, words; uniform int kindA, kindB; uniform float scat, fog; uniform vec3 eye;
uniform vec4 hole; // centre, radius, mode: 0 none, 1 keep inside, -1 keep outside
uniform vec2 res; uniform vec3 net[6];
out vec4 col;
vec4 art(int k, vec2 uv, vec4 solid){ return k==0 ? texture(head,uv) : k==1 ? vec4(vec3(.78),texture(words,uv).a) : solid; }
void main(){
  if (hole.w != 0.) {
    float d = length((gl_FragCoord.xy/res*2.-1.-hole.xy)*vec2(res.x/res.y,1.)) - hole.z;
    if (d*hole.w > 0.) discard;
  }
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp)));
  vec3 e = normalize(eye-wp); n *= sign(dot(n,e));
  float light = clamp(dot(n, normalize(vec3(-.45,.75,.55))),0.,1.);
  float rim = pow(1.-abs(dot(n,e)),3.);
  float face = .07 + pow(light,1.7)*.86 + rim*.14;               
  face *= mix(.24,1.,lit);
  vec4 solid = vec4(vec3(face),1.);
  vec4 a = art(kindA,vA,solid), b = art(kindB,vB,solid);
  float relief = (light-.62)*.16;
  if (kindA==0) a.rgb = vec3(mix(.21+max(relief,0.)*1.5, .93+min(relief,0.)*.6, a.r));
  if (kindB==0) b.rgb = vec3(mix(.21+max(relief,0.)*1.5, .93+min(relief,0.)*.6, b.r));
  float loose = clamp(scat*4.,0.,1.);
  a = mix(a, solid, max(loose, smoothstep(.02,.22,t))); b = mix(b, solid, smoothstep(.98,.8,t));
  vec4 c = mix(a,b,smoothstep(.45,.55,t));
  if (c.a < .06) discard;
  if (kindA==2) c.rgb *= mix(net[int(clamp(vA.x*6.,0.,5.))], vec3(1.), smoothstep(0.,.6,t));   // each link wears its network's colour
  vec3 bg = vec3(.05);
  float far = length(eye-wp);
  c.rgb = mix(c.rgb, bg, clamp((far-fog)/(fog*1.5),0.,.94));
  col = vec4(c.rgb, c.a);
}`;
const BGV = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
// The monitor: the film is drawn small, reduced to five shades with a dot pattern, and shown as fat pixels.
const CRT = `#version 300 es
#define HORIZON .36
#define LEAN .8
precision highp float; uniform sampler2D film; uniform vec4 hole; uniform vec2 out_; uniform float px, coarse, tear, time, travel, leap, easy; uniform vec4 land; uniform vec3 net[6]; uniform sampler2D say; uniform vec3 row[4]; uniform float rows, ride;   // leap: 0 to 1 on the way to the dashboard; land: where its floor lies
out vec4 col;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
float dim(){ return 1. - smoothstep(.3,.7,leap); }
float light(vec2 uv, float lod){ vec3 s = textureLod(film, uv, lod).rgb; return clamp((max(s.r,max(s.g,s.b))-.05)/.84, 0., 1.)*dim(); }
vec3 paint(vec2 uv, vec2 cell){
  float lod = 1. + log2(coarse), v = light(uv, lod), g = floor(uv.y*14.)/14.;
  int i = int(clamp(floor(pow(v,.8)*4. + bayer(cell)), 0., 4.));
  // White, grey and black, unless the film itself carries a network's colour.
  vec3 hue = max(textureLod(film, uv, lod).rgb-.05, 0.); hue /= max(max(hue.r,max(hue.g,hue.b)), .001);
  return i==0 ? vec3(.031) : i==1 ? hue*.19 : i==2 ? hue*.42 : i==3 ? hue*mix(.66,.84,smoothstep(.25,.85,g)) : mix(hue, vec3(1.), .3);
}
void main(){
  float size = px*coarse; vec2 f = gl_FragCoord.xy, cell = floor(f/size), uv = (cell+.5)*size/out_;
  float band = floor(cell.y/5.), slip = step(.55, hash(vec2(band, floor(time*18.)))) * (hash(vec2(band+9., floor(time*18.)))-.5) * tear;
  uv.x += floor(slip*40.)/160.;
  vec3 c = paint(uv, cell);
  // A bright rim on the edge between the two worlds.
  if (hole.w != 0.) { float d = length((uv*2.-1.-hole.xy)*vec2(out_.x/out_.y,1.)) - hole.z; if (abs(d) < .022) c = vec3(1.); }
  // Where the film is empty: a grid floor running to the horizon, and stars above it.
  float sky = floor(f.y/px)*px/out_.y - mix(HORIZON, land.x, smoothstep(0.,.8,leap)); bool empty = light(uv,1.) < .03;
  if (empty && sky < 0.) {
    float z = .16/(px*.5/out_.y - sky), w = px/out_.y; vec2 p = vec2((floor(f.x/px)+.5)*px/out_.x-.5, 0.); p.x *= out_.x/out_.y*z*4.; p.y = z*2.2 + time*.35 + travel*2.;
    vec2 d = vec2(abs(fract(p.x)-.5), abs(fract(p.y+.5)-.5)), t = vec2(w*z*4.*max(1., abs(p.x)/.64), w*z*z*13.75)*.55;
    c += (d.x < t.x || d.y < t.y ? .28 : 0.) * smoothstep(0., .07, -sky) * (1.-smoothstep(.1,.46,max(t.x,t.y))) * (1.-smoothstep(0.,.35,leap));
  }
  // Words painted on the floor (row: far edge, near edge, half width), riding in from the horizon and out past the viewer.
  if (sky < 0. && empty) for (int i=0; i<int(rows); i++) {
    float d = 1./max(-sky, .001) - ride, at = 1./max(d, .001), v = (row[i].y-at)/(row[i].y-row[i].x), x = ((floor(f.x/px)+.5)*px - out_.x*.5)/out_.y * at/-sky / (LEAN+at) / row[i].z;
    if (d <= 0. || v < 0. || v > 1. || abs(x) > 1.) continue;
    float lod = max(0., log2(1024.*px/out_.y / (row[i].z * (LEAN-sky))) - .5);
    vec4 s = textureLod(say, vec2(x*.5+.5, (float(i)+1.-v)/4.), lod);
    c = mix(c*.45, s.rgb/max(s.a,.01), step(.42, s.a)) ;
  }
  if (empty && abs(sky) < px*.5/out_.y) c += mix(.4 * (1. - abs(uv.x*2.-1.)), .5, smoothstep(.2,.8,leap));
  if (empty && sky > 0.) for (int n=0;n<3;n++) {
    float k = float(n+1); vec2 s = floor(f/px); s.y += floor(travel*k*14.);
    vec2 q = floor(s/37.), o = floor(vec2(hash(q+k), hash(q+k+7.))*36.);
    if (s-q*37. == o && hash(q+k*3.) > .45) c += .75 * (.25+.25*k) * (.6+.4*step(.3,fract(time*.7+hash(q))));
  }
  if (leap > 0.) {
    // The dashboard's road: six lanes in the networks' colours, drawn as dashboard/screen.js draws them.
    float rise = sin(3.14159*min(leap*1.12,1.)), y = -sky*out_.y, deep = land.x*out_.y - land.y, v = y/deep, s = mix(.42,1.,v), s2 = mix(.42,1.,v+px/deep), n = 1./.42-1.;
    float t = (1./s-1.)/n*10., t2 = (1./s2-1.)/n*10., run = 26.*leap*leap*(3.-2.*leap);
    float wide = land.z*s/3., u = ((floor(f.x/px)+.5)*px - land.w)/wide + 3., lane = floor(u), a = (u-lane-.05)/.9, dot_ = px/(wide*.9);
    if (y > 0. && lane >= 0. && lane < 6. && a >= 0. && a < 1. && v < smoothstep(.12,.6,leap)*2.4) {
      bool rim = a < dot_ || a > 1.-dot_ || floor(t+run) != floor(t2+run);
      if (rim) c = max(c, net[int(lane)] * min(1., mix(.2,.6,min(v,1.)) * (1.+rise*1.3)));
    }
    c += vec3(rise*.75) * exp(-abs(sky)*out_.y/px*.16) * (.35+.65*step(bayer(floor(f/px)), .9*exp(-abs(sky)*out_.y/px*.07)));
  }
  vec3 glow = max(textureLod(film,f/out_,4.5).rgb-.05,0.)*.15 + max(textureLod(film,f/out_,6.).rgb-.05,0.)*.11; glow *= dim();
  vec2 g = fract(f/px);
  c *= mix(1., mix(.62,.84,easy), step(1.-1./px*max(1.,floor(px/3.)), g.y)); c *= 1. - .1*step(1.-1./px, g.x);
  c *= 1. - .16*easy*smoothstep(.45,1.,min(c.r,min(c.g,c.b)));   // big screens: whites a little softer, colours untouched
  vec2 e = f/out_*2.-1.; c = (c + glow) * (1. - .38*(1.-leap)*pow(dot(e,e)*.5, 2.));
  col = vec4(c,1.);
}`;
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
  [0, 0, -.42, .2, 1.28, 1.6, -.1, .05, { 2: -.3, 4: .98 }], [1.3, 0, 0, .2, 2, 1.7, .5, .1, { 4: 1.6 }],
  [2.7, 0, -.2, 0, 2.4, 2, -.12, .04, { 2: -.35, 4: 2.2 }], [3.7, 0, 0, 0, 1.6, 1.6, -.4, .06, { 4: 1.4 }],
  [5.55, 0, -.85, -2, 3.9, 2.75, .12, .08, { 2: -.35, 4: 1.75 }], [6, 0, -.3, -1, 3, 2, 0, 0, { 4: 1.5 }], [7, -.021, .373, .5925, .016, .016, 0, 0],
];
const NIGHT = [
  [6.2, -5.4, 0, 0, 3.4, 2.4, .95, .3], [7.6, -3.9, -.4, 0, 1.5, 1.25, .6, .25, { 4: 1.15 }], [11, 3.9, -.4, 0, 1.5, 1.25, -.6, .3, { 4: 1.15 }],
  [12, 0, -1.9, 0, 5, 3.4, -.3, .34, { 1: -.4, 2: -1.4, 4: 2.1, 6: -1.05, 7: .42 }],
  [13.9, 0, -2.1, 0, 3.9, 3.3, .5, .42, { 2: -1.1, 4: 2.3, 7: .5 }],
  [15.2, 0, -.42, .2, 1.28, 1.6, .3, .05, { 2: -.3, 4: 1 }], [15.9, 0, -.42, .2, 1.28, 1.6, -.1, .05, { 2: -.3, 4: .98 }],
];
function camera(keys, b, aspect, swayX, swayY, roll, wide) {
  let i = 0; while (i < keys.length - 2 && b > keys[i + 1][0]) i++;
  const fit = k => aspect < 1 ? k.map((v, n) => k[8]?.[n] ?? v) : k;
  const A = fit(keys[i]), B = fit(keys[i + 1]), t = ease(ramp(b, A[0], B[0]));
  const m = n => lerp(A[n], B[n], t);
  const size = k => Math.max(k[5], k[4] / aspect) * (k[5] > .1 ? wide : 1); // the dive into the eye keeps its aim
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
  return { vp, eye, d, x: n(1), facing: new Float32Array([...r, ...u, ...f]) };
}

// ---- Captions: when each one arrives, rests and leaves
const nets = [...document.querySelectorAll('[data-net]')];
const names = nets.map(el => el.firstElementChild.textContent);
const tints = nets.map(el => getComputedStyle(el).getPropertyValue('--net').trim());
const flash = document.querySelector('.flash');
const caps = [[-2, -1, .1, .5], [1.75, 2.35, 2.85, 3.2], [4.7, 5.25, 5.65, 5.95], [11.35, 11.85, 12.1, 12.4],
  [13.1, 13.65, 14, 14.3], [15.05, 15.5, 98, 99]]
  .map((w, i) => ({ el: document.getElementById(SCENES[i][0]), w, fade: i === 0 || i === SCENES.length - 1 }));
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
const [crowdWide, crowdTall] = [WIDE, TALL].map(list => new Float32Array(list.flat()));

// The soundtrack (sound.js) is on at every visit. Browsers may keep a page silent until the first click, tap or
// key press; the music then starts with that one, wherever it is, without asking for it.
const sound = (() => {
  let ctx, synth, on = false;
  const button = document.querySelector('.sound');
  const playing = () => on && ctx?.state === 'running';
  const show = () => {
    button.textContent = on ? 'Sound on' : 'Sound off';
    button.setAttribute('aria-pressed', on);
  };
  async function turn(to) {
    on = to; if (!ctx) { ctx = new AudioContext(); ctx.addEventListener('statechange', show); }
    if (on) ctx.resume().catch(() => {});
    show();
    try { synth ||= import('./sound.js' + V).then(m => m.play(ctx, () => me.level)); const s = await synth; s.out.gain.setTargetAtTime(on ? .6 : 0, ctx.currentTime, on ? .3 : .08); }
    catch (e) { synth = null; on = false; show(); console.error(e); }
    if (!on) setTimeout(() => on || ctx.suspend(), 500);
  }
  button.addEventListener('click', () => turn(!playing()));
  for (const n of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(n, e => {
    if (on && !playing() && !button.contains(e.target)) ctx.resume().catch(() => {});
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume(); });
  const me = {
    level: 0, // the scene we are in: later scenes have more instruments
    begin() { turn(true); },
    stop() { if (on) turn(false); },
    go(time) { if (playing()) synth?.then(s => s.go(ctx.currentTime, time)); },
    hush(quiet) { if (on) synth?.then(s => s.out.gain.setTargetAtTime(quiet ? 0 : .6, ctx.currentTime, .25)); },
    touch() { if (playing()) synth?.then(s => s.touch(ctx.currentTime)); },
  };
  return me;
})();

// The offer in the "We build" scene is painted on the film's floor. The page holds the same words for reading aloud.
const HORIZON = .36, LEAN = .8, FREE = [1130, 20, 1948, 490]; // FREE: the empty corner beside "WE", in the pixels of words.webp
const lede = document.querySelector('#build .lede');
const LINES = [['Got an idea', 'for Cosmos?', 'We’ll help', 'you build it'], ['Got an idea for Cosmos?', 'We’ll help you build it']];
async function signs() {
  await document.fonts.load('700 120px Cybernetics', 'Got an idea?');
  return LINES.map(lines => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2048; c.height = 640;
    const wide = lines.map((text, i) => {
      text = text.toUpperCase(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = '700 150px Cybernetics, Quicksand, sans-serif'; g.letterSpacing = '9px';
      const w = g.measureText(text).width, cap = g.measureText('H').actualBoundingBoxAscent;
      g.setTransform(2008 / w, 0, 0, 132 / cap, 20, i * 160 + 146);
      let x = 0;
      for (const part of text.split(/(COSMOS)/)) { g.fillStyle = part === 'COSMOS' ? tints[0] : '#f0f0ee'; g.strokeStyle = g.fillStyle; g.lineWidth = 9; g.lineJoin = g.lineCap = 'round'; g.strokeText(part, x, 0); g.fillText(part, x, 0); x += g.measureText(part).width; }
      return w / cap;
    });
    return { c, wide };
  });
}
// Fits the lines between two heights (parts of the screen below the horizon); far lines are smaller, as on a road.
function lay(wide, top, foot, half) {
  const n = wide.length;
  for (let cap = .2; cap > .008; cap *= .97) {
    const rows = []; let y = foot, ok = true;
    for (let i = n - 1; i >= 0; i--) {
      const h = cap * .82 ** (n - 1 - i), near = y, far = y - h, slope = wide[i] * h * .5 / (near + far + 2 * LEAN);   // tall letters, like road paint
      ok &&= slope * (near + LEAN) <= half; rows[i] = [far, near, slope]; y = far - h * .26;
    }
    if (ok && rows[0][0] >= top) return { rows, cap: cap * .82 ** (n - 1) };
  }
}

async function start() {
  if (!gl) return;
  const main = program(VS, FS), crt = program(BGV, CRT);
  const [bin] = await Promise.all([fetch('film.bin' + V).then(r => { if (!r.ok) throw new Error('film.bin'); return r.arrayBuffer(); }), texture('head.webp', 0), texture('words.webp', 1)]), boards = await signs();
  boards.forEach(b => { b.t = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, b.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b.c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });

  // film.bin: four shapes, each a run of corners as six 16-bit numbers.
  const src = new Int16Array(bin), corners = src.length / 6 / 4, mid = new Float32Array(src.length / 2);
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

  // The small picture the film is drawn into before it reaches the screen.
  const film = gl.createTexture(), soft = gl.createFramebuffer(), flat = gl.createFramebuffer(), ink = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  function screen(w, h) {
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, film, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft);
    for (const [b, f, a] of [[ink, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b);
    }
  }

  bind(HEAD, 0, 6); bind(WORDS, 3, 7);
  root.classList.add('film');
  let W = 0, H = 0, OW = 0, OH = 0, px = 3, easy = false, tear = 0, beat = 0, scene = 0, trip = { from: 0, to: 0, at: 0, time: 0 }, seen = -1, last = 0, born = 0, intro = still ? 1 : 0, speed = 0, dirty = true;
  const mouse = { x: 9, y: 9, tx: 9, ty: 9, sx: 0, sy: 0, on: 0, want: 0 }, ring = { x: 0, y: 0, at: -9 };
  // ---- One gesture, one scene. The film never rests between scenes.
  const reel = document.querySelector('.reel');
  const marks = SCENES.map(([id], i) => {
    const b = document.createElement('button'); b.type = 'button';
    b.setAttribute('aria-label', `Scene ${i + 1}: ${document.querySelector(`#${id} :is(h1, h2)`).textContent.trim() || 'The Cybernetics'}`);
    b.addEventListener('click', () => go(i)); reel.append(b); return b;
  });
  function go(i, now = performance.now() / 1000) {
    i = clamp(i, 0, SCENES.length - 1); if (i === scene || leap) return;
    // Time for the scenes crossed; a long jump fast-forwards.
    const time = SCENES.slice(Math.min(i, scene) + 1, Math.max(i, scene) + 1).reduce((a, s) => a + s[2], 0);
    const whole = Math.abs(SCENES[i][1] - SCENES[scene][1]), left = Math.abs(SCENES[i][1] - beat);
    sound.go(clamp(time * Math.min(1.3, left / whole), .7, 4));
    scene = i; trip = { from: beat, to: SCENES[i][1], at: now, time: clamp(time * Math.min(1.3, left / whole), .7, 4) };
    history.replaceState(null, '', i ? '#' + SCENES[i][0] : location.pathname + location.search);
    mark();
  }
  const label = document.querySelector('.count');
  const mark = () => { sound.level = scene; label.textContent = `0${scene + 1} / 0${SCENES.length}`; marks.forEach((b, i) => i === scene ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); };
  document.querySelector('.next').addEventListener('click', () => go(1));
  // #staked and #rewards from older links lead to the scenes that now hold them.
  const linked = () => { const id = document.getElementById(location.hash.slice(1))?.closest('.cap')?.id; return SCENES.findIndex(s => s[0] === id); };
  const jump = () => { scene = Math.max(0, linked()); beat = SCENES[scene][1]; trip = { from: beat, to: beat, at: 0, time: 1 }; mark(); };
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
  addEventListener('hashchange', () => { const i = linked(); if (i >= 0) go(i); });
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w === OW && h === OH) return;
    canvas.width = OW = w; canvas.height = OH = h; dirty = true;
    // About 240 fat pixels on the short side, like the old machines. A big screen fills more of
    // the view, so it gets finer pixels, a wider shot, fainter scan lines and less drift.
    easy = canvas.clientWidth > 1000 && w > h;
    px = Math.max(2, Math.round(Math.min(w, h) / (easy ? 320 : 240))); W = Math.ceil(w / px) * 2; H = Math.ceil(h / px) * 2; screen(W, H);
  };
  // Where the "We build" words go: the first line beside "WE", the offer on the floor below "BUILD".
  let sign = null;
  function place() {
    const w = canvas.clientWidth, h = canvas.clientHeight, { vp } = camera(DAY, 2.7, w / h, 0, 0, 0, easy ? 1.22 : 1);
    const at = (u, v) => { const x = (u - 1024) / 488, y = (520 - v) / 488, q = vp[3] * x + vp[7] * y + vp[15]; return [((vp[0] * x + vp[4] * y + vp[12]) / q + 1) / 2 * w, (1 - (vp[1] * x + vp[5] * y + vp[13]) / q) / 2 * h]; };
    const [l, t] = at(FREE[0], FREE[1]), [r, b] = at(FREE[2], FREE[3]), low = at(1024, 1020)[1];
    lede.style.cssText = `left:${l}px;top:${t}px;width:${r - l + 8}px;height:${b - t}px;font-size:${Math.min((r - l) / 9.7, (b - t) / 4.9)}px`;
    const pad = parseFloat(getComputedStyle(lede.parentElement).left) || 18, foot = document.querySelector('.panel').getBoundingClientRect().top - 14;
    const top = Math.max(.05, (low + 14) / h - 1 + HORIZON), half = Math.min(w / 2 - pad, 620) / h;
    sign = null;
    (w < h ? boards.slice(0, 1) : boards).forEach(o => { const s = lay(o.wide, top, foot / h - 1 + HORIZON, half); if (s && (!sign || s.cap > sign.cap * 1.05)) sign = { ...s, t: o.t }; });
    if (sign && sign.cap * h < 15) sign = null;   // too small to read as paint: the page shows the line itself
    document.querySelector('#build').classList.toggle('plain', !sign);
  }
  addEventListener('resize', () => { size(); place(); }); size(); place(); jump(); sound.begin();
  const point = e => {
    mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2;
    if (!mouse.want) { mouse.x = mouse.tx; mouse.y = mouse.ty; } mouse.want = 1;
  };
  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', e => { point(e); if (!e.target.closest('a, button')) sound.touch(); ring.x = mouse.tx; ring.y = mouse.ty; ring.at = performance.now() / 1000; }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') mouse.want = 0; });
  root.addEventListener('pointerleave', () => mouse.want = 0);
  // Keyboard users tabbing to the last links are taken to the scene that holds them.
  document.querySelector('.end').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) go(SCENES.length - 1); });
  const home = document.querySelector('.home');
  home.addEventListener('click', e => { e.preventDefault(); go(0); });

  // To the dashboard: the picture breaks up, the floor lights up in six lanes and runs into the dashboard's own.
  let leap = null;
  const leave = () => { if (leap && !leap.gone) { leap.gone = true; location.href = leap.url; } };
  for (const a of document.querySelectorAll('a[href="dashboard/"]')) a.addEventListener('click', e => {
    if (still || lost || !root.classList.contains('film') || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); if (leap) return;
    leap = { url: a.href, at: 0 }; root.classList.add('leaving'); sound.hush(true);
    try { sessionStorage.leap = Date.now(); } catch { /* the dashboard then simply opens */ }
    setTimeout(leave, 2000);   // never wait on a slow picture
  });
  addEventListener('pageshow', e => { if (e.persisted && leap) { leap = null; root.classList.remove('leaving'); sound.hush(false); dirty = true; } });
  // Everything the dashboard needs is fetched ahead, so it opens at once.
  const ahead = async () => {
    const html = await (await fetch('dashboard/', { priority: 'low' })).text();
    for (const [, url] of html.matchAll(/(?:src|href)="([^":]+\?v=\d+)"/g)) document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: 'dashboard/' + url }));
  };
  if (!still) setTimeout(() => ahead().catch(() => {}), 3000);

  // Devices sometimes take the graphics away (sleep, low memory). Reload once they return it;
  // if they do not, or it happens again within a minute, show the plain reading version.
  let lost = false;
  const plain = () => { root.classList.remove('film'); sound.stop(); };   // no button there, so no sound
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true;
    const again = Date.now() - (sessionStorage.lostAt || 0) < 60000; sessionStorage.lostAt = Date.now();
    if (again) return plain();
    const wait = setTimeout(plain, 3000);
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(wait); location.reload(); });
  });

  gl.enable(gl.DEPTH_TEST); gl.clearColor(.05, .05, .05, 1);
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  const hues = tints.flatMap(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  for (const p of [main, crt]) { gl.useProgram(p.p); gl.uniform3fv(p.u.net, hues); }

  function draw(s, cam, now, hole) {
    const u = main.u, asp = W / H, age = now - ring.at;
    gl.useProgram(main.p); bind(s.A, 0, 6); bind(s.B, 3, 7);
    gl.uniform1i(u.kindA, s.A); gl.uniform1i(u.kindB, s.B); gl.uniform1i(u.head, 0); gl.uniform1i(u.words, 1);
    gl.uniform1f(u.T, clamp(s.T)); gl.uniform1f(u.scat, s.scat || 0); gl.uniform1f(u.crowd, s.crowd || 0); gl.uniform1f(u.front, s.front || 0);
    gl.uniform1f(u.time, now % 1000); gl.uniform1f(u.life, still ? 0 : 1); gl.uniform1f(u.aspect, asp);
    gl.uniform1f(u.hover, still ? 0 : mouse.on); gl.uniform2f(u.mouse, mouse.x, mouse.y);
    gl.uniform4f(u.burst, ring.x, ring.y, age * 1.7, still || age > 2 ? 0 : (1 - age / 2) ** 2);
    gl.uniformMatrix3fv(u.facing, false, cam.facing); gl.uniform3fv(u.inst, asp < 1 ? crowdTall : crowdWide); gl.uniformMatrix4fv(u.vp, false, cam.vp); gl.uniform3fv(u.eye, cam.eye);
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
    seen = beat; dirty = false;
    if (leap) leap.at ||= now;
    const q = leap ? clamp((now - leap.at) / 1.15) : 0;
    const k = 1 - Math.exp(-dt * 7), slow = 1 - Math.exp(-dt * 2.6);
    mouse.x = lerp(mouse.x, mouse.tx, k); mouse.y = lerp(mouse.y, mouse.ty, k); mouse.on = lerp(mouse.on, mouse.want, k);
    mouse.sx = lerp(mouse.sx, mouse.want ? mouse.tx : 0, slow); mouse.sy = lerp(mouse.sy, mouse.want ? mouse.ty : 0, slow);
    const b = beat, asp = W / H, calm = (1 - ramp(b, 6, 6.8) + ramp(b, 7, 7.6)) * (easy ? .6 : 1);
    const swayX = still ? 0 : (mouse.sx * .22 + Math.sin(now * .45) * .05) * calm, swayY = still ? 0 : (-mouse.sy * .12 + Math.sin(now * .37) * .02) * calm;
    const run = ramp(b, 7.5, 11.2);
    const roll = clamp(speed * .02, -.09, .09) * calm + Math.sin(run * Math.PI * 2) * .28;

    const diag = Math.hypot(asp, 1) * 1.02;
    const portal = ramp(b, 6.45, 7), ret = ramp(b, 14.6, 15.25);
    let hole = [0, 0, 0, 0];
    if (b < 7 && portal > 0) hole = [0, 0, diag * portal ** 2.2, 1];
    if (ret > 0) { hole = [0, 0, diag * ease(ret), 1]; if (ret >= 1) { hole[3] = 0; } }

    gl.bindFramebuffer(gl.FRAMEBUFFER, soft); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const apart = ramp(q, 0, .75) ** 2 * 1.4;   // the picture's shards fly off
    const outside = [hole[0], hole[1], hole[2], hole[3] ? -1 : 0];
    if (b < 7) {
      const cam = camera(DAY, b, asp, swayX, swayY, roll, easy ? 1.22 : 1);
      const s = b < 2.7 ? { A: HEAD, B: WORDS, T: (b - .08) / 2, scat: (1 - intro) ** 3 }
                        : { A: WORDS, B: HEAD, T: (b - 2.72) / 1.4, crowd: ramp(b, 3.85, 5.4), fog: cam.d + 3 };
      s.scat = Math.max(s.scat || 0, apart);
      // In the shader, hole.w = 1 drops what is outside the circle and -1 drops what is inside.
      draw(s, cam, now, outside);
    }
    if (b > 6.45) {
      const cam = camera(NIGHT, b, asp, swayX, swayY, roll, easy ? 1.22 : 1);
      const s = b < 13.4 ? { A: CHAIN, B: BLOCKS, T: (b - 12.05) / 1.3, scat: (1 - ramp(b, 6.3, 7.6)) ** 2 }
                         : { A: BLOCKS, B: HEAD, T: (b - 13.95) / 1.5 };
      s.scat = Math.max(s.scat || 0, apart);
      s.front = -3 + ramp(b, 12.7, 13.9) * 34;
      const near = clamp(Math.round(cam.x / 1.56 + 2.5), 0, 5), name = b > 7.35 && b < 11.25 ? names[near] : '';
      if (flash.textContent !== name) { flash.textContent = name; flash.style.color = tints[near]; }
      if (b < 7) { gl.clear(gl.DEPTH_BUFFER_BIT); draw(s, cam, now, hole); }
      else draw(s, cam, now, [0, 0, 0, 0]);
    }

    // Small picture to the monitor.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, OW, OH);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, film); gl.generateMipmap(gl.TEXTURE_2D);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(crt.p);
    const rush = still ? 0 : clamp(Math.abs(speed) / 2.2 - .12); tear = lerp(tear, rush, k);
    const u = crt.u; gl.uniform1i(u.film, 3); gl.uniform4fv(u.hole, hole); gl.uniform2f(u.out_, OW, OH);
    gl.uniform1f(u.px, px); gl.uniform1f(u.easy, easy ? 1 : 0); gl.uniform1f(u.coarse, 1 + Math.round(tear * (easy ? 1 : 2))); gl.uniform1f(u.tear, Math.max(tear > .08 ? tear * (easy ? .5 : 1) : 0, Math.sin(Math.PI * q) * .5));
    const come = 1 - ramp(b, 1.75, 2.6), past = ramp(b, 2.8, 3.3), shown = sign && b > 1.75 && b < 3.3;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, (sign || boards[0]).t); gl.activeTexture(gl.TEXTURE3);
    gl.uniform1i(u.say, 4); gl.uniform1f(u.rows, shown && !leap ? sign.rows.length : 0); gl.uniform1f(u.ride, come ** 2 * 60 - past ** 2 * 24);
    if (shown) gl.uniform3fv(u.row, sign.rows.flat());
    gl.uniform1f(u.time, still ? 0 : now % 600); gl.uniform1f(u.travel, b + q * q * 2);
    const d = OW / canvas.clientWidth, w = canvas.clientWidth, h = canvas.clientHeight, low = h <= 560 && w > 640 || h <= 500 && w >= 560 || h <= 720 && w > 640 && w < 900, tall = !low && w < 768, short = tall && h <= 600, keys = low ? 48 : short ? 52 : tall ? 84 : 92, side = tall ? 6 : low ? 10 : clamp(w * .032, 16, 52);   // as in dash.css
    gl.uniform1f(u.leap, q); gl.uniform4f(u.land, (keys + (low ? h <= 340 ? 52.5 : 72.5 : short ? 58.5 : Math.max(84, h * .19) + 28.5)) / h, keys * d, (w - side * 2 + 6) / 2 * d, OW / 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (b <= 6.45 && flash.textContent) flash.textContent = '';
    captions(b);
    marks.forEach((m, i) => { const full = i ? ramp(b, SCENES[i - 1][1], SCENES[i][1]) : 1; if (m.full !== full) m.style.setProperty('--full', m.full = full); });
    root.style.setProperty('--low', b > 7.35 && b < 14.6 ? 1 : b > 3.3 && b < 7.35 ? .6 : 0);
    home.toggleAttribute('data-off', !leap && (b < .5 || b > 15));
    if (q === 1) leave();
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
      const i = SCENES.findIndex(s => s[0] === 'blocks'); document.querySelectorAll('.reel button')[i]?.setAttribute('aria-label', `Scene ${i + 1}: ${n(all - missed)}`);
    }
  } catch { /* keep the numbers from the last build */ }
}
start().catch(e => { root.classList.remove('film'); sound.stop(); console.error(e); refresh(); });
