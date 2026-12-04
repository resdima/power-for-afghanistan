/* Winter valley in 3D: a hydro dam, a river, a lattice line and a village at night, in snow.
   Scrolling freezes the river, slows the spillway and turns the current from orange to grey
   ("Insufficient data": grey is not red). Illustration only, not to scale. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { member, V, halfW, ARMS, towerGeometry, attach } from "./lattice.js";

const PF = window.PF, sc = PF.byName.winter, clamp = PF.clamp, smooth = PF.smooth;
const frameEl = sc.el.querySelector(".frame"), canvas = document.createElement("canvas");
canvas.id = "w3d"; canvas.setAttribute("aria-hidden", "true");
frameEl.insertBefore(canvas, frameEl.querySelector("#snow"));

const FOG = new THREE.Color(0x0c1322), FOGD = 0.0042;
const U = {
  time: { value: 0 }, freeze: { value: 0 }, grey: { value: 0 }, phase: { value: 0 }, dim: { value: 0 },
  fogC: { value: FOG }, fogD: { value: FOGD }, cam: { value: new THREE.Vector3() }, pr: { value: 1 }
};
let snowPts = null, renderer, scene, camera, composer, built = false, quality = 1, slow = 0, cvW = 1, cvH = 1, shown = false;
const rnd = (function (a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(7);

// fog + noise snippets shared by the custom shaders
const FOGF = "uniform vec3 uFogC; uniform float uFogD; vec3 fogit(vec3 c, float d){ float f=1.-exp(-uFogD*uFogD*d*d); return mix(c,uFogC,f); }";
const NOISE = "float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}" +
  "float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}" +
  "float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=vn(p)*a;p*=2.03;a*=.5;}return s;}";
const WVS = "varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }";

/* ---------------- renderer ---------------- */
function initGL() {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: !!PF.CAP }); }
  catch (e) { return false; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
  renderer.setClearColor(0x05070c, 1);
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(FOG, FOGD);
  camera = new THREE.PerspectiveCamera(36, 1, 0.5, 2400);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.16;
  scene.add(new THREE.HemisphereLight(0x34508f, 0x05070d, 0.32));
  const moon = new THREE.DirectionalLight(0xa9c0ff, 0.62); moon.position.set(140, 200, 240); scene.add(moon);
  const fill = new THREE.DirectionalLight(0x5a70b0, 0.22); fill.position.set(-260, 90, -200); scene.add(fill);
  return true;
}
// no bloom here: it washed the moonlit snow out; the glow is drawn by soft halo tubes instead (cheaper too)
function setupComposer() { composer = null; }
function resize() {
  if (!renderer) return;
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  cvW = w; cvH = h;
  const pr = Math.min(devicePixelRatio || 1, 1.3) * quality;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); U.pr.value = pr;
  camera.aspect = w / h; camera.fov = PF.phone ? 50 : 36;
  // desktop: the text sits on the left, so the valley is framed a little to the right (no zoom)
  if (PF.phone) camera.clearViewOffset(); else camera.setViewOffset(w * 1.3, h, 0, 0, w, h);
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
}

/* ---------------- terrain: snowy river valley ---------------- */
const RZ = 18;                 // river runs along x at this z
function hsh(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hsh(ix, iz), b = hsh(ix + 1, iz), c = hsh(ix, iz + 1), d = hsh(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function ridged(x, z) { let s = 0, amp = 1, f = 1, w = 1; for (let o = 0; o < 6; o++) { let n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.7); s += n * amp; amp *= .5; f *= 2.07; } return s; }
function heightAt(x, z) {
  const back = smooth((-z - 60) / 90), front = smooth((z - 120) / 110) * .55, ends = smooth((Math.abs(x + 20) - 230) / 110);
  const m = Math.max(back, front, ends * .9);
  let y = (vnoise(x * .03, z * .03) - .5) * 3 + (vnoise(x * .09, z * .09) - .5) * 1.1;
  y += m * (6 + ridged(x * .0085 + 3.1, z * .0085) * 62);
  y -= Math.exp(-Math.pow((z - RZ) / 6.5, 2)) * 3.4 * (1 - m);    // river channel
  return y;
}
function terrain() {
  const sx = PF.phone ? 150 : 230, sz = PF.phone ? 105 : 160;
  const g = new THREE.PlaneGeometry(900, 640, sx, sz); g.rotateX(-Math.PI / 2); g.translate(-20, 0, 40);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(p.count * 3);
  const snow = new THREE.Color(0x7d8db0), shade = new THREE.Color(0x515f84), rock = new THREE.Color(0x1d2433), bank = new THREE.Color(0x3a4558), cc = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i), slope = 1 - nrm.getY(i), n = hsh(Math.round(p.getX(i) * .5), Math.round(z * .5));
    cc.copy(snow).lerp(shade, clamp(.25 + n * .35, 0, 1));
    cc.lerp(rock, smooth((slope - .5) / .28) * (y > 6 ? .85 : .3));
    cc.lerp(bank, Math.exp(-Math.pow((z - RZ) / 5.5, 2)) * .55 * (y < 1 ? 1 : 0));
    col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .86, metalness: 0 });
  // tiny frost sparkles that catch the moon as the camera moves
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; float sh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}").replace("#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\nfloat sp=step(.9965,sh(floor(vWP*3.1)));float vd=length(vWP-cameraPosition);totalEmissiveRadiance+=vec3(.75,.85,1.)*sp*exp(-vd*.012)*1.6;");
  };
  scene.add(new THREE.Mesh(g, m));
}

/* ---------------- sky: gradient, moon, stars ---------------- */
function sky() {
  const g = new THREE.SphereGeometry(1800, 32, 16);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uMoon: { value: new THREE.Vector3(260, 210, -420).normalize() } },
    vertexShader: "varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 uMoon; varying vec3 vD; void main(){ float y=clamp(vD.y,-.1,1.); vec3 c=mix(vec3(.07,.1,.18),vec3(.012,.018,.035),pow(max(y,0.),.55));" +
      " float md=max(dot(vD,uMoon),0.); c+=vec3(.55,.65,.9)*pow(md,90.)*.35+vec3(.3,.38,.6)*pow(md,8.)*.08; c+=vec3(1.,.97,.9)*smoothstep(.99965,.9998,md)*1.6; gl_FragColor=vec4(c,1.); }" });
  scene.add(new THREE.Mesh(g, m));
  const n = PF.phone ? 900 : 1800, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = rnd() * 6.283, ph = Math.acos(.08 + rnd() * .9), r = 1700; pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.cos(ph); pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xc8d6ff, size: 1.5, sizeAttenuation: false, fog: false, transparent: true, opacity: .7 })));
}

/* ---------------- river: flowing water that freezes from the banks in ---------------- */
function river() {
  const g = new THREE.PlaneGeometry(760, 11, 1, 1); g.rotateX(-Math.PI / 2); g.translate(-20, -1.6, RZ);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { uTime: U.time, uFreeze: U.freeze, uFogC: U.fogC, uFogD: U.fogD },
    vertexShader: WVS,
    fragmentShader: "uniform float uTime,uFreeze; varying vec2 vUv; varying vec3 vW;" + FOGF + NOISE +
      "vec2 cell(vec2 p){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);vec2 r=o+vec2(h1(i+o),h1(i+o+7.))-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return vec2(sqrt(d1),sqrt(d2));}" +
      "void main(){ float across=abs(vUv.y-.5)*2.;" +
      " float flow=1.-uFreeze*.92; vec2 q=vec2(vW.x*.08-uTime*.9*flow, vW.z*.6);" +
      " float r=fbm(q*vec2(1.,3.))*.7+fbm(q*vec2(2.6,7.)+3.)*.3; float glint=smoothstep(.68,.92,r);" +
      " vec3 water=mix(vec3(.02,.05,.11),vec3(.08,.18,.34),r)+glint*vec3(.55,.7,1.)*.55;" +
      " vec2 cv=cell(vW.xz*vec2(.35,.9)); float crack=1.-smoothstep(.02,.07,cv.y-cv.x);" +
      " vec3 ice=mix(vec3(.46,.56,.7),vec3(.72,.8,.9),fbm(vW.xz*.25))-crack*vec3(.22,.2,.15)+vec3(.15,.18,.25)*fbm(vW.xz*1.7)*.4;" +
      " float front=1.-uFreeze*1.25+fbm(vW.xz*.12)*.35-.12; float k=smoothstep(front,front+.1,across);" +
      " k=max(k,smoothstep(.85,1.,uFreeze));" +
      " vec3 c=mix(water,ice*.62,k); float edge=smoothstep(1.,.86,across);" +
      " gl_FragColor=vec4(fogit(c,length(vW-cameraPosition)),edge); }" });
  scene.add(new THREE.Mesh(g, m));
}

/* ---------------- hydro dam upstream: spillway slows as the river freezes ---------------- */
let damLight;
function dam() {
  const X = -232, conc = new THREE.MeshStandardMaterial({ color: 0x6b7486, roughness: .78, metalness: .05 });
  const wall = new THREE.BoxGeometry(7, 26, 90); wall.translate(X, 10, RZ);
  const crest = new THREE.BoxGeometry(9, 1.4, 92); crest.translate(X, 23.6, RZ);
  scene.add(new THREE.Mesh(mergeGeometries([wall, crest]), conc));
  const res = new THREE.PlaneGeometry(240, 150); res.rotateX(-Math.PI / 2); res.translate(X - 124, 21.5, RZ);
  const rm = new THREE.ShaderMaterial({ uniforms: { uFreeze: U.freeze, uFogC: U.fogC, uFogD: U.fogD }, vertexShader: WVS, toneMapped: false,
    fragmentShader: "uniform float uFreeze; varying vec2 vUv; varying vec3 vW;" + FOGF + NOISE +
      "void main(){ vec3 w=vec3(.03,.07,.14)+vec3(.2,.28,.45)*pow(fbm(vW.xz*.05),3.)*.6; vec3 i=mix(vec3(.4,.5,.64),vec3(.62,.7,.82),fbm(vW.xz*.08));" +
      " vec3 c=mix(w,i*.6,smoothstep(.2,.8,uFreeze)); gl_FragColor=vec4(fogit(c,length(vW-cameraPosition)),1.); }" });
  scene.add(new THREE.Mesh(res, rm));
  const sp = new THREE.PlaneGeometry(26, 22); sp.rotateY(Math.PI / 2); sp.translate(X + 3.6, 10, RZ);
  const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uTime: U.time, uFreeze: U.freeze, uFogC: U.fogC, uFogD: U.fogD }, vertexShader: WVS,
    fragmentShader: "uniform float uTime,uFreeze; varying vec2 vUv; varying vec3 vW;" + FOGF +
      "float h(float x){return fract(sin(x*91.7)*437.5);} void main(){ float s=h(floor(vUv.x*170.)); float f=fract(vUv.y*2.5+uTime*(1.1+s)*(1.-uFreeze*.85)+s);" +
      " vec3 c=mix(vec3(.18,.32,.5),vec3(.75,.85,.95),pow(f,5.)); float a=(.75-.55*uFreeze)*smoothstep(0.,.08,vUv.x)*smoothstep(1.,.92,vUv.x); gl_FragColor=vec4(fogit(c,length(vW-cameraPosition)),a); }" });
  scene.add(new THREE.Mesh(sp, sm));
  // powerhouse with a row of lit windows
  const ph = new THREE.BoxGeometry(12, 8, 30); ph.translate(X + 12, 4, RZ - 30);
  scene.add(new THREE.Mesh(ph, new THREE.MeshStandardMaterial({ color: 0x232a37, roughness: .8 })));
  const wg = []; for (let i = 0; i < 9; i++) { const b = new THREE.PlaneGeometry(1.6, 1); b.rotateY(Math.PI / 2); b.translate(X + 18.05, 5, RZ - 42 + i * 3); wg.push(b); }
  scene.add(new THREE.Mesh(mergeGeometries(wg), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, .6), toneMapped: false })));
  // a row of lamps along the crest
  const lg = []; for (let i = 0; i < 14; i++) { const b = new THREE.SphereGeometry(.32, 8, 6); b.translate(X, 24.8, RZ - 42 + i * 6.4); lg.push(b); }
  scene.add(new THREE.Mesh(mergeGeometries(lg), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, .8), toneMapped: false })));
  damLight = new THREE.PointLight(0xffa860, 60, 70, 2); damLight.position.set(X + 20, 9, RZ - 30); scene.add(damLight);
}

/* ---------------- line: lattice towers + glowing conductors ---------------- */
const TX = [-196, -166, -136, -106, -76, -46, -16, 14, 44];
function line() {
  const steel = new THREE.MeshStandardMaterial({ color: 0xa3adbf, metalness: .7, roughness: .42, envMapIntensity: 1 });
  const geo = towerGeometry(), inst = new THREE.InstancedMesh(geo, steel, TX.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const base = TX.map((x) => Math.max(0, heightAt(x, 0)));
  TX.forEach((x, i) => { m4.compose(V(x, base[i] - .3, 0), q, V(1, 1, 1)); inst.setMatrixAt(i, m4); });
  scene.add(inst);
  // snow on the cross arms
  const caps = []; TX.forEach((x, i) => ARMS.forEach((a) => { const w = halfW(a.y), b = new THREE.BoxGeometry(1.1, .18, (w + a.L) * 2); b.translate(x, a.y + base[i] + .12, 0); caps.push(b); }));
  scene.add(new THREE.Mesh(mergeGeometries(caps), new THREE.MeshStandardMaterial({ color: 0xd6e0f0, roughness: .9 })));
  // insulators
  const ig = new THREE.CylinderGeometry(.32, .32, .12, 10), parts = [];
  TX.forEach((x, i) => ARMS.forEach((a) => [-1, 1].forEach((sd) => { for (let k = 0; k < 8; k++) { const g = ig.clone(); g.translate(x, a.y - .25 - k * .26 + base[i], sd * (halfW(a.y) + a.L)); parts.push(g); } })));
  scene.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x8fd0c4, roughness: .2, emissive: 0x1d4a44, emissiveIntensity: .5 })));
  // conductors: current pulses run toward the village; they slow down and turn grey in winter
  const cm = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { uPhase: U.phase, uGrey: U.grey, uTime: U.time, uFogC: U.fogC, uFogD: U.fogD },
    vertexShader: WVS,
    fragmentShader: "uniform float uPhase,uGrey,uTime; varying vec2 vUv; varying vec3 vW;" + FOGF +
      "void main(){ float x=vUv.x; float pu=pow(fract(x*46.-uPhase),12.); vec3 hot=vec3(1.,.54,.24), cold=vec3(.54,.58,.66);" +
      " vec3 col=mix(hot,cold,uGrey); float fl=1.-uGrey*.35*step(.82,fract(sin(floor(uTime*7.)*12.9)*437.5));" +
      " vec3 c=col*(.55-uGrey*.2)*fl+mix(vec3(1.,.86,.66),vec3(.85,.88,.95),uGrey)*pu*(2.6-uGrey*1.3)*fl;" +
      " float d=length(vW-cameraPosition); gl_FragColor=vec4(mix(c,uFogC,(1.-exp(-uFogD*uFogD*d*d))*.7),1.); }" });
  const halo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uGrey: U.grey, uFogC: U.fogC, uFogD: U.fogD },
    vertexShader: "varying vec3 vN, vW; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*mv; }",
    fragmentShader: "uniform float uGrey,uFogD; uniform vec3 uFogC; varying vec3 vN, vW; void main(){ float f=pow(abs(vN.z),3.); float d=length(vW-cameraPosition); float k=exp(-uFogD*uFogD*d*d); gl_FragColor=vec4(mix(vec3(1.,.5,.2),vec3(.5,.55,.65),uGrey), f*(.32-uGrey*.18)*k); }" });
  const earth = new THREE.MeshStandardMaterial({ color: 0x5b6475, metalness: .7, roughness: .5 });
  const pts = [attach(-226, .5).map((v) => v.add(V(0, 9, 0)))].concat(TX.map((x, i) => attach(x, 1).map((v) => v.add(V(0, base[i], 0))))).concat([attach(76, .5).map((v) => v.add(V(0, heightAt(76, 0), 0)))]);
  for (let c = 0; c < 5; c++) {
    const P = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i][c], B = pts[i + 1][c], span = B.x - A.x, sag = (c === 4 ? 1 : 1.7) * Math.max(.6, span / 14);
      for (let k = 0; k < 16; k++) { const t = k / 16; P.push(V(A.x + span * t, A.y + (B.y - A.y) * t - sag * 4 * t * (1 - t), A.z + (B.z - A.z) * t)); }
    }
    P.push(pts[pts.length - 1][c].clone());
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, "centripetal"), P.length * 3, c === 4 ? .05 : .09, 6, false);
    scene.add(new THREE.Mesh(tube, c === 4 ? earth : cm));
    if (c < 4) scene.add(new THREE.Mesh(new THREE.TubeGeometry(tube.parameters.path, P.length * 2, .55, 6, false), halo));
  }
}

/* ---------------- village: snowy roofs, warm windows that dim a little ---------------- */
function village() {
  const N = PF.phone ? 110 : 180, wallG = new THREE.BoxGeometry(1, 1, 1); wallG.translate(0, .5, 0);
  const rs = new THREE.Shape(); rs.moveTo(-.56, 0); rs.lineTo(.56, 0); rs.lineTo(0, .5); rs.lineTo(-.56, 0);   // gable profile across the house
  const roofG = new THREE.ExtrudeGeometry(rs, { depth: 1, bevelEnabled: false }); roofG.translate(0, 0, -.5); roofG.rotateY(Math.PI / 2);
  const walls = new THREE.InstancedMesh(wallG, new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: .9 }), N);
  const roofs = new THREE.InstancedMesh(roofG, new THREE.MeshStandardMaterial({ color: 0xdbe4f2, roughness: .85 }), N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), win = [];
  for (let i = 0; i < N; i++) {
    const r = Math.pow(rnd(), .65) * 52, a = rnd() * 6.283, x = 112 + Math.cos(a) * r * 1.25, z = -8 + Math.sin(a) * r * .75;
    if (Math.abs(z - RZ) < 8) continue;
    const y = heightAt(x, z), w = 3 + rnd() * 2.6, d = 2.6 + rnd() * 2, hh = 2.2 + rnd() * 1.4, ry = (rnd() - .5) * .6 + (rnd() > .5 ? 1.5708 : 0);
    q.setFromAxisAngle(V(0, 1, 0), ry);
    m4.compose(V(x, y - .2, z), q, V(w, hh, d)); walls.setMatrixAt(i, m4);
    m4.compose(V(x, y - .2 + hh, z), q, V(w * 1.04, 1.6 + rnd() * .6, d * 1.04)); roofs.setMatrixAt(i, m4);
    const nw = 2 + Math.floor(rnd() * 3), c = Math.cos(ry), s = Math.sin(ry);
    for (let k = 0; k < nw; k++) { const lx = (rnd() - .5) * w * .7, lz = (k % 2 ? -1 : 1) * (d / 2 + .12); win.push(x + lx * c + lz * s, y + hh * .32, z - lx * s + lz * c, rnd(), r / 52); }
  }
  scene.add(walls, roofs);
  const n = win.length / 5, pos = new Float32Array(n * 3), aR = new Float32Array(n), aD = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = win[i * 5]; pos[i * 3 + 1] = win[i * 5 + 1]; pos[i * 3 + 2] = win[i * 5 + 2]; aR[i] = win[i * 5 + 3]; aD[i] = win[i * 5 + 4]; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aR", new THREE.BufferAttribute(aR, 1)); g.setAttribute("aD", new THREE.BufferAttribute(aD, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uDim: U.dim, uPR: U.pr, uTime: U.time },
    vertexShader: "attribute float aR,aD; uniform float uDim,uPR,uTime; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.);" +
      " float off=step(aR,uDim*.22); float fl=1.-uDim*.5*step(.93,fract(sin(aR*91.+floor(uTime*3.))*437.5)); vA=(1.-off)*(.6+.4*fract(aR*37.))*fl;" +
      " gl_PointSize=max(3.5*uPR,uPR*(2100./-mv.z))*(1.-off); gl_Position=projectionMatrix*mv; }",
    fragmentShader: "varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.66,.3)*1.75, smoothstep(.5,0.,d)*vA); }" });
  scene.add(new THREE.Points(g, pm));
  // warm haze over the village
  const gg = new THREE.PlaneGeometry(170, 110); gg.rotateX(-Math.PI / 2); gg.translate(112, 1.2, -8);
  scene.add(new THREE.Mesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uDim: U.dim },
    vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float uDim; varying vec2 vUv; void main(){ float d=length((vUv-.5)*vec2(1.,1.3)); gl_FragColor=vec4(vec3(1.,.58,.25), smoothstep(.5,0.,d)*.45*(1.-uDim*.4)); }" })));
  // small substation where the line ends
  const st = [], X = 80, Y = heightAt(80, 0);
  for (let i = 0; i < 3; i++) { const gx = X + i * 4; [-5, 5].forEach((gz) => member(st, V(gx, Y, gz), V(gx, Y + 8, gz), .22)); member(st, V(gx, Y + 8, -5), V(gx, Y + 8, 5), .26); }
  scene.add(new THREE.Mesh(mergeGeometries(st), new THREE.MeshStandardMaterial({ color: 0x8691a6, metalness: .78, roughness: .48 })));
}

/* ---------------- falling snow around the camera ---------------- */
function snowfall() {
  const n = PF.phone ? 1600 : 4200, pos = new Float32Array(n * 3), aS = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(); pos[i * 3 + 1] = rnd(); pos[i * 3 + 2] = rnd(); aS[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { uTime: U.time, uCam: U.cam, uPR: U.pr, uFreeze: U.freeze },
    vertexShader: "attribute float aS; uniform float uTime,uPR,uFreeze; uniform vec3 uCam; varying float vA;" +
      "void main(){ vec3 B=vec3(150.,70.,150.); vec3 p=position*B; p.y-=uTime*(2.6+aS*2.2); p.x+=uTime*1.4+sin(uTime*.6+aS*20.)*1.6; p.z+=cos(uTime*.5+aS*13.)*1.2;" +
      " p=mod(p-uCam+B*.5,B)-B*.5+uCam; vec4 mv=viewMatrix*vec4(p,1.); float d=-mv.z;" +
      " vA=step(aS,.45+.55*uFreeze)*smoothstep(1.,6.,d)*(1.-smoothstep(50.,75.,d))*(.45+.55*aS);" +
      " gl_PointSize=uPR*(1.2+aS*2.2)*(90./d); gl_Position=projectionMatrix*mv; }",
    fragmentShader: "varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.9,.94,1.), smoothstep(.5,.1,d)*vA*.85); }" });
  const pts = snowPts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
}

/* ---------------- camera path ---------------- */
const KEYS = [[V(-128, 22, 84), V(-232, 12, 14)], [V(-118, 22, 100), V(-80, 12, 0)], [V(-40, 20, 96), V(30, 10, 0)], [V(36, 13, 76), V(112, 6, -8)]];
const KEYS_P = [[V(-122, 26, 98), V(-232, 12, 14)], [V(-116, 26, 116), V(-80, 12, 0)], [V(-44, 24, 112), V(30, 10, 0)], [V(28, 16, 92), V(112, 6, -8)]];
const camP = V(0, 0, 0), camT = V(0, 0, 0);
function cameraAt(p) {
  const K = PF.phone ? KEYS_P : KEYS, n = K.length - 1, f = clamp(p, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = smooth(f - i);
  camP.copy(K[i][0]).lerp(K[i + 1][0], t); camT.copy(K[i][1]).lerp(K[i + 1][1], t);
}

/* ---------------- build + loop ---------------- */
// built in small pieces, one per frame, so scrolling never freezes
const tasks = [];
function build() {
  tasks.push(() => { if (!initGL()) { tasks.length = 0; return; } terrain(); }, () => { sky(); river(); dam(); }, line, () => { village(); snowfall(); }, finish);
}
function finish() {
  // custom shaders are written in display colours: convert them, so they look the same with or without bloom
  scene.traverse((o) => { const m = o.material; if (!m || !m.isShaderMaterial || m._cs) return; m._cs = true; const f = m.fragmentShader, i = f.lastIndexOf("}"); m.fragmentShader = f.slice(0, i) + "gl_FragColor.rgb=pow(max(gl_FragColor.rgb,0.),vec3(2.2));\n#include <colorspace_fragment>\n}"; });
  setupComposer(); resize();
  // shaders compile in the background where the browser supports it
  const done = () => { built = true; };
  if (renderer.compileAsync) renderer.compileAsync(scene, camera).then(done, done); else { renderer.compile(scene, camera); done(); }
}
let mx = 0, my = 0;
addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
function frame(s, dt) {
  if (!built || mode !== "live" || PF.CAP) return;
  const p = s.p, ds = Math.min(50, dt) / 1000;
  U.time.value += PF.RM ? 0 : ds;
  U.freeze.value = smooth((p - .18) / .5);
  U.grey.value = smooth((p - .3) / .45);
  U.dim.value = smooth((p - .45) / .45);
  U.phase.value += PF.RM ? 0 : ds * (1.5 - U.grey.value * 1.1);
  cameraAt(p);
  camera.position.copy(camP);
  camera.position.y += Math.sin(U.time.value * .35) * .35;
  if (!PF.phone) { camera.position.x += mx * 3; camera.position.y -= my * 1.6; }
  camera.lookAt(camT);
  U.cam.value.copy(camera.position);
  damLight.intensity = 60 * (1 - U.dim.value * .3);
  if (composer) composer.render(); else renderer.render(scene, camera);
  if (!shown) { shown = true; sc.el.classList.add("w3d-on"); label(); }
  // adaptive quality: slow device → lower resolution, then drop bloom
  if (dt > 30) slow++; else if (slow > 0) slow -= .5;
  if (slow > 50) { slow = 0; if (quality > .7) { quality = .7; resize(); } else if (!PF.CAP) toFrames(); }
}
function label() { const lb = frameEl.querySelector(".ai"); if (lb) lb.textContent = PF.T ? "3D-иллюстрация, не в масштабе" : "3D illustration, not to scale"; }

/* ---------------- pre-rendered frames: phones (and computers that are too slow for live 3D) ----------------
   The same valley, rendered once into 120 pictures; scrolling moves through them. The light snow stays live (2D). */
const NF = 120;
let mode = PF.CAP || !(PF.phone || /[?&]frames/.test(location.search)) ? "live" : "frames";
function toFrames() {
  mode = "frames"; tasks.length = 0;
  if (renderer) { renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); renderer = null; }
  canvas.style.display = "none"; sc.el.classList.remove("w3d-on");
  const cv = document.createElement("canvas"); cv.className = "seq"; cv.setAttribute("aria-hidden", "true");
  cv.dataset.seq = "winter"; cv.dataset.from = 0; cv.dataset.to = NF - 1; cv.dataset.tiers = "ms";
  frameEl.insertBefore(cv, canvas);
  PF.addSeq(sc, cv); label();
}
if (mode === "frames") toFrames();
PF.on("winter", () => { if (mode === "frames" && sc.seq && sc.seq.drawn >= 0 && !sc.el.classList.contains("wseq")) sc.el.classList.add("wseq"); });

/* capture tool (local only, ?capture): render frame i of n at exactly w x h pixels */
let capPhase = 0;
if (PF.CAP) PF.capWinter = (i, n, w, h) => {
  if (!built) return null;
  const p = i / (n - 1), T = 40;
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); U.pr.value = w / (PF.phone ? 390 : 1440);
  camera.aspect = w / h; camera.fov = PF.phone ? 50 : 36;
  if (PF.phone) camera.clearViewOffset(); else camera.setViewOffset(w * 1.3, h, 0, 0, w, h);
  camera.updateProjectionMatrix();
  if (i === 0) capPhase = 0;
  U.time.value = p * T;
  U.freeze.value = smooth((p - .18) / .5); U.grey.value = smooth((p - .3) / .45); U.dim.value = smooth((p - .45) / .45);
  capPhase += (T / (n - 1)) * (1.5 - U.grey.value * 1.1); U.phase.value = capPhase;
  if (snowPts) snowPts.visible = false;
  cameraAt(p); camera.position.copy(camP); camera.lookAt(camT); U.cam.value.copy(camera.position);
  damLight.intensity = 60 * (1 - U.dim.value * .3);
  renderer.render(scene, camera);
  return canvas;
};
function startBuild() { if (sc._w3d) return; sc._w3d = true; build(); }
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1));
addEventListener("load", () => setTimeout(() => idle(() => { if (mode === "live") startBuild(); }, { timeout: 6000 }), 4500));
PF.on("frame", () => { if (mode !== "live") return; if (!built && sc.dist < 1.6) startBuild(); if (tasks.length && (sc.dist < 1 || !PF.scrolling)) tasks.shift()(); });
PF.on("winter", frame);
PF.on("resize", (changed) => { if (!built || mode !== "live") return; if (changed) setupComposer(); resize(); });
