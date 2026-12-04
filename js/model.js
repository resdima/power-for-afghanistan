/* 3D line model (illustration, not to scale): power station → lattice towers → border river →
   Afghan substation → city. The five questions A–E stand on the line in their status colour. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { member, V, halfW, ARMS, towerGeometry, attach } from "./lattice.js";

const PF = window.PF, sc = PF.byName.model, D = PF.DATA, LINES = PF.LINES;
const clamp = PF.clamp, smooth = PF.smooth;
const HEX = { ok: 0x3ccf7a, part: 0xf2c94c, nd: 0x8a94a8, no: 0xff5a4e };
const COUNTRY = [
  { from: "Uzbekistan", st: "Surkhan substation", to: "Pul-e-Khumri", river: "Amu Darya", kind: "sub" },
  { from: "Tajikistan", st: "Sangtuda hydropower plant", to: "Kunduz", river: "Panj (Amu Darya)", kind: "hydro" },
  { from: "Turkmenistan", st: "Mary power plant", to: "Herat", river: null, kind: "gas" }];
let cur = 0;
const TM = window.PF_T ? window.PF_T.model : null;
if (TM) COUNTRY.forEach((C, i) => { Object.assign(C, TM.country[i]); });

/* ---------------- copy: three chapters in a row (idea 4), one per line, 6 steps each ---------------- */
const msteps = document.getElementById("msteps"), SPC = 6;
function renderCopy() {
  let h = "";
  LINES.forEach((L, c) => {
    const C = COUNTRY[c];
    h += '<article class="step"><p class="kick">' + (TM ? TM.line : "Line") + ' 0' + (c + 1) + ' ' + (TM ? TM.of : "of") + ' 03 · ' + C.from + '</p><h2 class="disp">' + L.t + '</h2><p class="mnote" style="margin-top:14px"><span class="lg">' + (TM ? TM.intro(C) : 'From ' + C.st + ' to ' + C.to + '. The five questions stand along the line itself. Grey is not red: every gap becomes a dated question to the office that knows.') + '</span><span class="sh">' + (TM ? TM.introSh : 'Five questions stand along the line. Grey is not red.') + '</span></p></article>';
    L.st.forEach((s, i) => {
      h += '<article class="step" style="--c:' + D.C[s] + '"><div class="mrow"><span class="ml">' + "ABCDE"[i] + '</span><div><p class="mq">' + D.QN[i] + '</p><p class="mst">' + D.N[s] + '</p><p class="mnote">' + L.n[i] + "</p></div></div></article>";
    });
  });
  msteps.innerHTML = h;
  PF.refreshSteps(sc);
}
renderCopy();
// the dots show the step inside the current line; the pills show which line you are in
sc.onStep = (si) => { sc.dots.forEach((d, k) => d.classList.toggle("on", k === si % SPC)); };
const tabs = [...document.querySelectorAll(".tabs button")];
function markTab(c) { tabs.forEach((t) => t.setAttribute("aria-pressed", +t.dataset.c === c ? "true" : "false")); }
tabs.forEach((b) => b.addEventListener("click", () => {
  const r = sc.el.getBoundingClientRect(), top = scrollY + r.top, span = sc.el.offsetHeight - innerHeight;
  const y = top + span * (+b.dataset.c / 3 + 0.04);
  if (PF.lenis) PF.lenis.scrollTo(y, { duration: 1.8 }); else scrollTo({ top: y, behavior: "smooth" });
}));
const chapEl = document.getElementById("mchap"), fadeEl = document.getElementById("mfade");

/* ---------------- renderer ---------------- */
const canvas = document.getElementById("m3d"), labelsEl = document.getElementById("mlabels");
let cvW = 1, cvH = 1, renderer, scene, camera, composer, bloom, built = false, quality = 1, slow = 0;
const U = { time: { value: 0 }, charge: { value: 0 }, lit: { value: 0 } };
const groups = {}, markers = [], tags = [];

function initGL() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: !!PF.CAP });
  } catch (e) { sc.el.classList.add("nogl"); return false; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x070b14, 1);
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070b14, 0.0046);
  camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000); PF.cam = camera;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0x2a3a66, 0x05070c, 0.55));
  const moon = new THREE.DirectionalLight(0xa9bcff, 0.9); moon.position.set(-60, 90, 70); scene.add(moon);
  const rim = new THREE.DirectionalLight(0xff9a50, 0.35); rim.position.set(80, 20, -90); scene.add(rim);
  resize();
  return true;
}
function setupComposer() {
  if (PF.phone && !PF.CAP) { composer = null; return; }
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.5, 0.42);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
function resize() {
  if (!renderer) return;
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  cvW = w; cvH = h;
  const pr = Math.min(devicePixelRatio || 1, PF.phone ? 1.4 : 1.35) * quality;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = PF.phone ? 50 : 34;
  // phone: the picture fills the screen and text covers the bottom, so lift the scene into the free upper part
  if (PF.phone) camera.setViewOffset(w, h, 0, h * .15, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
}

/* ---------------- materials ---------------- */
let steel, darkM, glassM, condMat, earthMat;
function materials() {
  steel = new THREE.MeshStandardMaterial({ color: 0x737f94, metalness: 0.8, roughness: 0.5, envMapIntensity: 0.55 });
  darkM = new THREE.MeshStandardMaterial({ color: 0x151b27, metalness: 0.4, roughness: 0.7 });
  glassM = new THREE.MeshStandardMaterial({ color: 0x7fc7b8, metalness: 0.1, roughness: 0.15, emissive: 0x1d4a44, emissiveIntensity: 0.6 });
  const vs = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }";
  condMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uCharge: U.charge, uCol: { value: new THREE.Color(0xff8a3d) }, uRep: { value: 70 } }, vertexShader: vs, toneMapped: false,
    fragmentShader: "uniform float uTime,uCharge,uRep; uniform vec3 uCol; varying vec2 vUv;" +
      "void main(){ float x=vUv.x; float on=1.-smoothstep(uCharge-.01,uCharge+.01,x);" +
      " float pu=pow(fract(x*uRep-uTime*1.4),10.); float hd=exp(-abs(x-uCharge)*90.)*step(.001,uCharge)*step(uCharge,.999);" +
      " vec3 c=vec3(.16,.18,.24)+on*(uCol*.75+vec3(1.,.86,.66)*pu*2.4)+hd*vec3(1.,.8,.55)*3.;" +
      " gl_FragColor=vec4(c,1.); }" });
  earthMat = new THREE.MeshStandardMaterial({ color: 0x5b6475, metalness: 0.7, roughness: 0.5 });
}

/* ---------------- world ---------------- */
function noise(x, z) { return Math.sin(x * 0.045) * Math.cos(z * 0.06) * 0.6 + Math.sin(x * 0.11 + z * 0.07) * 0.3 + Math.sin(x * 0.021 - z * 0.033) * 0.9; }
// value noise + ridged fractal for mountain ranges
function hsh(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hsh(ix, iz), b = hsh(ix + 1, iz), c = hsh(ix, iz + 1), d = hsh(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function ridged(x, z) { let s = 0, amp = 1, f = 1, w = 1; for (let o = 0; o < 5; o++) { let n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.6); s += n * amp; amp *= .5; f *= 2.05; } return s; }
function ground() {
  // a river valley: flat corridor for the line, foothills in front, high snowy ranges behind and at both ends
  const g = new THREE.PlaneGeometry(760, 520, PF.phone ? 190 : 280, PF.phone ? 130 : 190); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const rock = new THREE.Color(0x0a0f19), slope = new THREE.Color(0x182131), snow = new THREE.Color(0x5d6c88), cc = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const corridor = smooth((Math.abs(z) - 24) / 50);
    const back = smooth((-z - 50) / 90), front = smooth((z - 95) / 120) * .35, ends = smooth((Math.abs(x) - 205) / 120);
    const m = Math.max(back, front, ends * .8);
    let y = noise(x, z) * 2 * corridor + m * (6 + ridged(x * .011, z * .011) * 34);
    y -= Math.exp(-Math.pow(x / 9, 2)) * 2.6 * groups.riverOn * (1 - m);
    p.setY(i, y);
    cc.copy(rock).lerp(slope, smooth((y - 4) / 16)).lerp(snow, smooth((y - 24) / 16));
    col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0.0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\nvec2 gq=abs(fract(vWP.xz/12.)-.5)/fwidth(vWP.xz/12.);float gl=1.-min(min(gq.x,gq.y),1.);float fd=exp(-length(vWP.xz-vec2(0.,0.))*.006)*(1.-smoothstep(3.,10.,vWP.y));totalEmissiveRadiance+=vec3(.16,.24,.42)*gl*.35*fd;");
  };
  const mesh = new THREE.Mesh(g, m); scene.add(mesh); groups.groundMesh = mesh;
}
// drifting valley fog: soft noise sheets at low height, slowly moving
function fogSheets() {
  const n = PF.phone ? 2 : 4, fm = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(760, 420, 1, 1); g.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uK: { value: i * 13.7 } }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }",
      fragmentShader: "uniform float uTime,uK; varying vec3 vW;" +
        "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
        "void main(){ vec2 q=vW.xz*.012+vec2(uTime*.012+uK,uTime*.004); float f=n(q)*.55+n(q*2.3+uK)*.3+n(q*5.1)*.15; f=smoothstep(.45,.85,f);" +
        " float edge=(1.-smoothstep(120.,260.,length(vW.xz)))*(1.-smoothstep(40.,110.,-vW.z)); gl_FragColor=vec4(vec3(.5,.6,.8), f*.07*edge); }" });
    const mesh = new THREE.Mesh(g, mat); mesh.position.y = 3 + i * 3; scene.add(mesh);
  }
}
function river() {
  const g = new THREE.PlaneGeometry(12, 300, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: U.time }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec2 vUv; varying vec3 vW; void main(){vUv=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}",
    fragmentShader: "uniform float uTime; varying vec2 vUv; varying vec3 vW;" +
      "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
      "void main(){ vec2 q=vec2(vW.x*.5, vW.z*.12+uTime*.6); float r=n(q*3.)*.6+n(q*7.+3.)*.4; float st=smoothstep(.62,.9,r);" +
      " float edge=smoothstep(0.,.18,vUv.x)*smoothstep(1.,.82,vUv.x); vec3 c=mix(vec3(.05,.12,.24),vec3(.17,.37,.63),r)+st*vec3(.5,.7,1.)*.9;" +
      " float fd=exp(-abs(vW.z)*.012); gl_FragColor=vec4(c*(.28+.32*fd), edge*.9); }" });
  const mesh = new THREE.Mesh(g, m); mesh.position.y = -1.3; scene.add(mesh); groups.river = mesh;
  // border for the Turkmen line: a glowing dashed line on the ground
  const bg = new THREE.PlaneGeometry(0.5, 420); bg.rotateX(-Math.PI / 2);
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { uTime: U.time },
    vertexShader: "varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}",
    fragmentShader: "uniform float uTime; varying vec3 vW; void main(){ float d=step(.5,fract(vW.z*.25)); gl_FragColor=vec4(vec3(1.,.55,.25)*1.4, d*.8*exp(-abs(vW.z)*.008)); }" });
  const border = new THREE.Mesh(bg, bm); border.position.y = 0.15; scene.add(border); groups.border = border;
}
const TX = [-58, -44, -30, -16, -8.5, 8.5, 18, 32, 46];
const TS = [1, 1, 1, 1, 1.32, 1.32, 1, 1, 1];
function towersAndWires() {
  const geo = towerGeometry();
  const inst = new THREE.InstancedMesh(geo, steel, TX.length);
  const m4 = new THREE.Matrix4();
  TX.forEach((x, i) => { m4.compose(V(x, 0, 0), new THREE.Quaternion(), V(TS[i], TS[i], TS[i])); inst.setMatrixAt(i, m4); });
  scene.add(inst);
  // insulator strings
  const ig = new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12), parts = [];
  TX.forEach((x, i) => {
    const s = TS[i];
    ARMS.forEach((a) => [-1, 1].forEach((sd) => { for (let k = 0; k < 9; k++) { const g = ig.clone(); g.scale(s, s, s); g.translate(x, (a.y - 0.25 - k * 0.24) * s, sd * (halfW(a.y) + a.L) * s); parts.push(g); } }));
  });
  scene.add(new THREE.Mesh(mergeGeometries(parts), glassM)); parts.forEach((g) => g.dispose());
  // conductors: one continuous catenary each, from station gantry to the Afghan substation
  const ends = { a: -74, b: 60 };
  const ptsAt = [attach(ends.a, 0.55)].concat(TX.map((x, i) => attach(x, TS[i]))).concat([attach(ends.b, 0.55)]);
  for (let c = 0; c < 5; c++) {
    const pts = [];
    for (let i = 0; i < ptsAt.length - 1; i++) {
      const A = ptsAt[i][c], B = ptsAt[i + 1][c], span = B.x - A.x, sag = (c === 4 ? 0.9 : 1.5) * Math.max(0.6, span / 14) * (Math.abs(A.x + B.x) < 1 ? 1.6 : 1);
      for (let k = 0; k < 14; k++) { const t = k / 14; pts.push(V(A.x + span * t, A.y + (B.y - A.y) * t - sag * 4 * t * (1 - t), A.z + (B.z - A.z) * t)); }
    }
    pts.push(ptsAt[ptsAt.length - 1][c].clone());
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const tube = new THREE.TubeGeometry(curve, pts.length * 3, c === 4 ? 0.05 : 0.085, 6, false);
    scene.add(new THREE.Mesh(tube, c === 4 ? earthMat : condMat));
  }
}
function substation(x, z, s, parent) {
  const st = [], dk = [], glow = [];
  for (let i = 0; i < 4; i++) {           // gantries
    const gx = x - 8 + i * 5.2;
    [-6, 6].forEach((gz) => { member(st, V(gx - .5, 0, z + gz), V(gx - .5, 9 * s, z + gz), .25); member(st, V(gx + .5, 0, z + gz), V(gx + .5, 9 * s, z + gz), .25); });
    member(st, V(gx, 9 * s, z - 6), V(gx, 9 * s, z + 6), .3); member(st, V(gx, 8.2 * s, z - 6), V(gx, 8.2 * s, z + 6), .12);
  }
  for (let i = 0; i < 3; i++) {           // transformers with radiator fins
    const tx = x - 5 + i * 5.2, b = new THREE.BoxGeometry(2.6, 2.8, 2); b.translate(tx, 1.4, z); dk.push(b);
    for (let f = 0; f < 6; f++) { const fin = new THREE.BoxGeometry(.08, 2.2, 1.6); fin.translate(tx - 1.6 - f * .0 + (f % 2) * 0.0 - .1 * f, 1.3, z); dk.push(fin); }
    const bus = new THREE.CylinderGeometry(.12, .12, 4, 6); bus.translate(tx, 4.6, z); glow.push(bus);
  }
  [[x - 11, z - 8, x + 11, z - 8], [x + 11, z - 8, x + 11, z + 8], [x + 11, z + 8, x - 11, z + 8], [x - 11, z + 8, x - 11, z - 8]].forEach((f) => member(st, V(f[0], .9, f[1]), V(f[2], .9, f[3]), .06));
  const busbar = new THREE.CylinderGeometry(.1, .1, 22, 6); busbar.rotateZ(Math.PI / 2); busbar.translate(x, 8.2 * s, z); glow.push(busbar);
  parent.add(new THREE.Mesh(mergeGeometries(st), steel));
  parent.add(new THREE.Mesh(mergeGeometries(dk), darkM));
  parent.add(new THREE.Mesh(mergeGeometries(glow), new THREE.MeshBasicMaterial({ color: 0xffb070, toneMapped: false })));
  const lamp = new THREE.PointLight(0xff9a50, 30, 40, 2); lamp.position.set(x, 10, z); parent.add(lamp);
}
function stations() {
  ["sub", "hydro", "gas"].forEach((k) => { groups[k] = new THREE.Group(); scene.add(groups[k]); });
  substation(-80, 0, 1, groups.sub);
  // hydro: dam wall, spillway, reservoir, powerhouse
  const h = groups.hydro;
  const dam = new THREE.BoxGeometry(6, 22, 70); dam.translate(-104, 11, 0);
  h.add(new THREE.Mesh(dam, new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: .8, metalness: .1 })));
  const res = new THREE.PlaneGeometry(120, 160); res.rotateX(-Math.PI / 2); res.translate(-168, 19.5, 0);
  h.add(new THREE.Mesh(res, new THREE.MeshStandardMaterial({ color: 0x0c1a30, roughness: .15, metalness: .6 })));
  const spill = new THREE.PlaneGeometry(22, 1, 1, 1);
  const spillM = new THREE.ShaderMaterial({ uniforms: { uTime: U.time }, transparent: true, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float uTime; varying vec2 vUv; float h(float x){return fract(sin(x*91.7)*437.5);} void main(){ float s=h(floor(vUv.x*60.)); float f=fract(vUv.y*3.+uTime*(1.2+s)+s); vec3 c=mix(vec3(.12,.3,.5),vec3(.55,.65,.75),pow(f,4.)); gl_FragColor=vec4(c,.6); }" });
  const sp = new THREE.Mesh(spill, spillM); sp.scale.set(1, 22, 1); sp.rotation.y = Math.PI / 2; sp.position.set(-100.8, 11, 0); h.add(sp);
  const ph = new THREE.BoxGeometry(10, 7, 20); ph.translate(-94, 3.5, 0); h.add(new THREE.Mesh(ph, darkM));
  substation(-80, 0, .85, h);
  // gas: turbine halls, stacks with aviation lights, flare
  const gsg = groups.gas;
  const halls = [];
  [[-100, -10], [-100, 10]].forEach((p) => { const b = new THREE.BoxGeometry(16, 9, 12); b.translate(p[0], 4.5, p[1]); halls.push(b); });
  gsg.add(new THREE.Mesh(mergeGeometries(halls), darkM));
  [-12, 12].forEach((z) => {
    const st = new THREE.CylinderGeometry(1.1, 1.6, 34, 20); st.translate(-110, 17, z);
    gsg.add(new THREE.Mesh(st, new THREE.MeshStandardMaterial({ color: 0x4a515e, roughness: .6, metalness: .3 })));
    const av = new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false })); av.position.set(-110, 34.4, z); gsg.add(av); groups.av = (groups.av || []).concat(av);
  });
  const fl = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false, transparent: true, opacity: .9 }));
  fl.position.set(-92, 23, -22); gsg.add(fl); groups.flame = fl;
  const fs = new THREE.CylinderGeometry(.5, .6, 20, 10); fs.translate(-92, 10, -22); gsg.add(new THREE.Mesh(fs, steel));
  const fll = new THREE.PointLight(0xff8a30, 120, 70, 2); fll.position.set(-92, 24, -22); gsg.add(fll); groups.flameLight = fll;
  substation(-80, 0, .85, gsg);
  // Afghan side substation
  const af = new THREE.Group(); scene.add(af); substation(66, 0, .85, af);
}
function city() {
  const N = PF.phone ? 600 : 1100, g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
  const inst = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: .95 }), N);
  const m4 = new THREE.Matrix4(), win = [], rnd = mulberry(5);
  for (let i = 0; i < N; i++) {
    const r = Math.pow(rnd(), .7) * 46, a = rnd() * 6.283, x = 100 + Math.cos(a) * r * 1.2, z = Math.sin(a) * r * .9 - 4;
    const w = 1.2 + rnd() * 2.2, d = 1.2 + rnd() * 2.2, hgt = (1 + rnd() * 3.2) * (1.4 - r / 60);
    m4.compose(V(x, 0, z), new THREE.Quaternion(), V(w, hgt, d)); inst.setMatrixAt(i, m4);
    const nw = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < nw + 1; k++) { const fx = rnd() > .5; win.push(fx ? x + (rnd() > .5 ? 1 : -1) * (w / 2 + .06) : x + (rnd() - .5) * w * .8, hgt * (.25 + rnd() * .6), fx ? z + (rnd() - .5) * d * .8 : z + (rnd() > .5 ? 1 : -1) * (d / 2 + .06), rnd(), r / 46); }
  }
  scene.add(inst);
  const pg = new THREE.BufferGeometry(), n = win.length / 5, pos = new Float32Array(n * 3), aR = new Float32Array(n), aD = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = win[i * 5]; pos[i * 3 + 1] = win[i * 5 + 1]; pos[i * 3 + 2] = win[i * 5 + 2]; aR[i] = win[i * 5 + 3]; aD[i] = win[i * 5 + 4]; }
  pg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); pg.setAttribute("aR", new THREE.BufferAttribute(aR, 1)); pg.setAttribute("aD", new THREE.BufferAttribute(aD, 1));
  const pm = new THREE.ShaderMaterial({ uniforms: { uLit: U.lit, uPR: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: "attribute float aR,aD; uniform float uLit,uPR; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float on=step(aR, .08+uLit*.85-aD*.3*(1.-uLit)); vA=on*(.55+.45*fract(aR*37.)); gl_PointSize=on*max(2.5*uPR,uPR*(420./-mv.z)); gl_Position=projectionMatrix*mv; }",
    fragmentShader: "varying float vA; void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); float a=smoothstep(.5,.0,d); gl_FragColor=vec4(vec3(1.,.74,.4)*2.4, a*vA); }" });
  const pts = new THREE.Points(pg, pm); scene.add(pts); groups.winMat = pm;
  const gg = new THREE.PlaneGeometry(130, 100); gg.rotateX(-Math.PI / 2);
  const gm = new THREE.ShaderMaterial({ uniforms: { uLit: U.lit }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform float uLit; varying vec2 vUv; void main(){ float d=length((vUv-.5)*vec2(1.,1.3)); gl_FragColor=vec4(vec3(1.,.55,.2), smoothstep(.5,.0,d)*.32*uLit); }" });
  const glowP = new THREE.Mesh(gg, gm); glowP.position.set(100, .4, -4); scene.add(glowP);
}
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function sky() {
  const n = PF.phone ? 900 : 1800, pos = new Float32Array(n * 3), rnd = mulberry(11);
  for (let i = 0; i < n; i++) { const th = rnd() * 6.283, ph = Math.acos(rnd() * .9), r = 900; pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.cos(ph) + 40; pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc8d6ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .75 })));
}
// status markers: beam of light + ring + HTML tag
const MPOS = [V(-80, 14, 0), V(-30, 24, 0), V(0, 3, 0), V(66, 12, 0), V(100, 5, -4)];
function markerObjects() {
  const bg = new THREE.CylinderGeometry(.45, .45, 70, 24, 1, true); bg.translate(0, 35, 0);
  const rg = new THREE.RingGeometry(2.2, 2.7, 48); rg.rotateX(-Math.PI / 2);
  MPOS.forEach((p, i) => {
    const bm = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: "varying float vY; void main(){ vY=position.y/70.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform vec3 uCol; uniform float uA; varying float vY; void main(){ gl_FragColor=vec4(uCol*1.6, uA*pow(1.-vY,2.6)*.42); }" });
    const beam = new THREE.Mesh(bg, bm); beam.position.set(p.x, p.y - 12 < 0 ? 0 : 0, p.z);
    const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
    const ring = new THREE.Mesh(rg, rm); ring.position.set(p.x, .3, p.z);
    scene.add(beam, ring);
    markers.push({ p, beam, ring, tag: mkTags[i], bm, rm });
  });
}
// HTML labels: the five question pins and the place names (made once, used by live 3D and by the frames)
const mkTags = MPOS.map((p, i) => { const tag = document.createElement("div"); tag.className = "mk"; tag.innerHTML = "<b>" + "ABCDE"[i] + "</b><span>" + D.QS[i] + "</span>"; labelsEl.appendChild(tag); return tag; });
[["st", V(-80, 0, 16)], ["to", V(66, 0, 14)], ["river", V(0, 0, 30)], ["from", V(-40, 0, 34)], ["af", V(40, 0, 34)]].forEach((t) => {
  const el = document.createElement("div"); el.className = "mn"; labelsEl.appendChild(el); tags.push({ key: t[0], p: t[1], el });
});
function applyCountry() {
  const C = COUNTRY[cur], L = LINES[cur];
  mkTags.forEach((t, i) => t.style.setProperty("--c", D.C[L.st[i]]));
  tags.forEach((t) => { t.el.textContent = { st: C.st, to: TM ? TM.sub + " " + C.to : C.to + " substation", river: C.river || (TM ? TM.border : "Border"), from: C.from, af: TM ? TM.af : "Afghanistan" }[t.key]; });
  if (!groups.sub) return;
  groups.sub.visible = C.kind === "sub"; groups.hydro.visible = C.kind === "hydro"; groups.gas.visible = C.kind === "gas";
  groups.river.visible = !!C.river; groups.border.visible = !C.river;
  markers.forEach((m, i) => { const col = HEX[L.st[i]]; m.bm.uniforms.uCol.value.setHex(col); m.rm.color.setHex(col); });
  props.forEach((pr, i) => pr.mats.forEach((m) => m.color.setHex(HEX[L.st[i]])));
}

/* ---------------- idea 5: each question gets its own small scene on the line ----------------
   A power: a gauge whose level nobody can read · B line: a crane still at work beside a tower
   C contract: a document floating over the border · D payment: payments travelling back along the line
   E follow-up: dated questions climbing up, day 0 → 7 → 14 → 30 (the escalation rule from the paper) */
const props = [];
function textTex(lines, w, h, big) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
  g.fillStyle = "rgba(10,14,22,.86)"; g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 6;
  g.beginPath(); g.roundRect ? g.roundRect(6, 6, w - 12, h - 12, 28) : g.rect(6, 6, w - 12, h - 12); g.fill(); g.stroke();
  g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach((t, i) => { g.font = (i === 0 ? "700 " + big + "px Unbounded, sans-serif" : "500 " + Math.round(big * .55) + "px 'Inter Tight', sans-serif"); g.fillText(t, w / 2, h * (lines.length === 1 ? .5 : .36 + i * .34)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function glowMat(op) { return new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }); }
function questionProps() {
  // A — gauge at the station
  { const g = new THREE.Group(), mats = []; g.position.set(-86, 0, 18);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 16, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfd0ff, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false }));
    glass.position.y = 8; g.add(glass);
    for (let k = 1; k < 8; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.55, .05, 6, 40), new THREE.MeshBasicMaterial({ color: 0x8ea0c0, transparent: true, opacity: .5 })); r.rotation.x = Math.PI / 2; r.position.y = k * 2; g.add(r); }
    const fm = glowMat(.75); mats.push(fm);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1, 32), fm); g.add(fill);
    const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(["?"], 256, 256, 150), transparent: true, depthWrite: false })); q.scale.set(4, 4, 1); q.position.y = 19.5; g.add(q);
    props.push({ g, mats, k: 0, tick: (t) => { const lvl = 6 + Math.sin(t * 1.3) * 3 + Math.sin(t * 3.7) * 1.2; fill.scale.y = lvl; fill.position.y = lvl / 2; q.position.y = 19.5 + Math.sin(t * 2) * .4; } }); }
  // B — construction crane beside the line
  { const g = new THREE.Group(), mats = [], L = []; g.position.set(-24, 0, 12);
    for (let k = 0; k < 7; k++) { const y0 = k * 3.4, y1 = y0 + 3.4, w = .9; const c0 = [V(-w, y0, -w), V(w, y0, -w), V(w, y0, w), V(-w, y0, w)], c1 = [V(-w, y1, -w), V(w, y1, -w), V(w, y1, w), V(-w, y1, w)];
      for (let j = 0; j < 4; j++) { member(L, c0[j], c1[j], .16); member(L, c0[j], c1[(j + 1) % 4], .07); member(L, c1[j], c1[(j + 1) % 4], .08); } }
    const cm = new THREE.MeshStandardMaterial({ color: 0xffb340, metalness: .4, roughness: .45, emissive: 0x3a2200 });
    g.add(new THREE.Mesh(mergeGeometries(L), cm)); L.forEach((x) => x.dispose());
    const jib = new THREE.Group(); jib.position.y = 24; g.add(jib); const J = [];
    member(J, V(-6, 0, 0), V(18, 0, 0), .35); member(J, V(-6, 1.6, 0), V(12, 1.6, 0), .18);
    for (let x = -6; x < 12; x += 3) member(J, V(x, 0, 0), V(x + 3, 1.6, 0), .1);
    member(J, V(0, 0, 0), V(0, 4.5, 0), .3); member(J, V(0, 4.5, 0), V(18, 0, 0), .06); member(J, V(0, 4.5, 0), V(-6, 0, 0), .06);
    jib.add(new THREE.Mesh(mergeGeometries(J), cm)); J.forEach((x) => x.dispose());
    const cw = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 1.6), darkM); cw.position.set(-5, -.8, 0); jib.add(cw);
    const hm = glowMat(.95); mats.push(hm);
    const hook = new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 10), hm); jib.add(hook);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1, 4), new THREE.MeshBasicMaterial({ color: 0xc9d4e8 })); jib.add(cable);
    props.push({ g, mats, k: 0, tick: (t) => { jib.rotation.y = Math.sin(t * .35) * .9 - .4; const hx = 12 + Math.sin(t * .6) * 4, hy = -6 - (Math.sin(t * .8) * .5 + .5) * 10; hook.position.set(hx, hy, 0); cable.position.set(hx, hy / 2, 0); cable.scale.y = -hy; } }); }
  // C — contract document over the border
  { const g = new THREE.Group(), mats = []; g.position.set(0, 0, 6);
    const doc = new THREE.Mesh(new THREE.PlaneGeometry(6, 7.6), new THREE.MeshBasicMaterial({ map: textTex(["Contract", "terms?"], 420, 532, 70), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    g.add(doc);
    const sm = glowMat(.9); mats.push(sm);
    const seal = new THREE.Mesh(new THREE.RingGeometry(1, 1.4, 40), sm); g.add(seal);
    props.push({ g, mats, k: 0, tick: (t) => { const y = 15 + Math.sin(t * 1.2) * .6; doc.position.y = y; doc.rotation.y = Math.sin(t * .5) * .5; seal.position.set(Math.sin(t * .5) * 1.5, y - 3, .2); seal.rotation.z = t; seal.lookAt(camera.position); } }); }
  // D — payments travel from Afghanistan back to the seller, against the flow of power
  { const g = new THREE.Group(), mats = [], coins = []; const cmt = glowMat(.95); mats.push(cmt);
    const cg = new THREE.CylinderGeometry(1.1, 1.1, .22, 28); cg.rotateZ(Math.PI / 2);
    for (let k = 0; k < 18; k++) { const c = new THREE.Mesh(cg, cmt); g.add(c); coins.push(c); }
    props.push({ g, mats, k: 0, noScale: true, tick: (t) => { coins.forEach((c, k) => { const f = ((t * .11 + k / coins.length) % 1); const x = 62 - f * 60; c.position.set(x, 9 + Math.sin(f * Math.PI) * 4 + Math.sin(t * 3 + k) * .3, 6); c.rotation.x = t * 2 + k; const fade = Math.min(1, f * 8, (1 - f) * 8); c.scale.setScalar(.2 + .8 * fade); }); } }); }
  // E — dated questions climb towards the ministers
  { const g = new THREE.Group(), mats = [], cards = []; g.position.set(90, 0, 2);
    ["Day 0", "Day 7", "Day 14", "Day 30"].forEach((d, k) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex([d, ["office", "reminder", "working group", "ministers"][k]], 440, 220, 64), transparent: true, depthWrite: false, opacity: 0 }));
      sp.scale.set(7, 3.5, 1); sp.position.set((k % 2 ? 3.6 : -3.6), 4 + k * 4.2, 0); g.add(sp); cards.push(sp); });
    const lm = glowMat(.6); mats.push(lm);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 20, 6), lm); stem.position.y = 10; g.add(stem);
    props.push({ g, mats, k: 0, tick: (t) => { const ph = (t * .22) % 1.25; cards.forEach((c, k) => { const o = clamp((ph * 5 - k) * 2, 0, 1); c.material.opacity = o; c.position.y = 4 + k * 4.2 - (1 - o) * 2; }); } }); }
  props.forEach((pr) => { pr.g.visible = false; scene.add(pr.g); });
}

/* ---------------- camera path ---------------- */
// first key: high above the valley, the camera then swoops down over the ridges to the station
const KEYS = [
  [V(0, 74, 200), V(-28, 6, -6)],
  [V(-58, 26, 64), V(-90, 9, 0)],
  [V(-62, 30, 56), V(-30, 16, 0)],
  [V(-24, 22, 62), V(0, 9, 0)],
  [V(46, 16, 40), V(66, 6, 0)],
  [V(56, 52, 104), V(98, 2, -4)]];
const KEYS_P = [
  [V(-6, 64, 175), V(-8, 6, 0)],
  [V(-54, 32, 86), V(-90, 9, 0)],
  [V(-48, 40, 58), V(-30, 16, 0)],
  [V(-10, 22, 60), V(0, 8, 0)],
  [V(50, 22, 56), V(66, 6, 0)],
  [V(76, 44, 98), V(100, 3, -4)]];
const camP = V(0, 0, 0), camT = V(0, 0, 0), tmpP = V(0, 0, 0), tmpT = V(0, 0, 0);
let mouseX = 0, mouseY = 0, curP = -1;
addEventListener("pointermove", (e) => { mouseX = e.clientX / innerWidth - .5; mouseY = e.clientY / innerHeight - .5; }, { passive: true });
function cameraAt(p) {
  const K = PF.phone ? KEYS_P : KEYS, n = K.length, f = clamp(p * n - .5, 0, n - 1), i = Math.min(n - 2, Math.floor(f)), fr = f - i, t = smooth((fr - .12) / .76);
  tmpP.copy(K[i][0]).lerp(K[i + 1][0], t); tmpT.copy(K[i][1]).lerp(K[i + 1][1], t);
}

/* ---------------- build + loop ---------------- */
function build() {
  if (!initGL()) return;
  groups.riverOn = 1;
  materials(); ground(); fogSheets(); river(); towersAndWires(); stations(); city(); sky(); markerObjects(); questionProps();
  setupComposer(); applyCountry(); resize();
  pS = sc.p; cameraAt(pS); camP.copy(tmpP); camT.copy(tmpT);
  built = true;
}
const pv = new THREE.Vector3();
let pS = 0, pV = 0;
function frame(s, dt) {
  if (PF.CAP || (mode === "live" && !built)) return;
  // inertia: a critically damped spring follows the scroll, so the camera glides and settles softly
  const ds = Math.min(.05, dt / 1000);
  const now3 = performance.now(); if (now3 - (frame.last || 0) > 250) { pS = s.p; pV = 0; } frame.last = now3;
  if (PF.RM) { pS = s.p; pV = 0; } else { pV += ((s.p - pS) * 40 - pV * 12.6) * ds; pS += pV * ds; }
  // frames: the picture on screen decides where the story is, so the dark cut between lines matches it exactly
  if (mode === "frames") { if (!s.seq || s.seq.cur == null) return; pS = s.seq.cur / (NFM - 1); }
  // three chapters: the scene is rebuilt as the next line while the screen is dark between them
  const P = clamp(pS, 0, 1) * 3, c = Math.min(2, Math.floor(P)), p = P - c;
  if (c !== cur) { cur = c; applyCountry(); markTab(c); }
  const dB = Math.min(Math.abs(P - 1), Math.abs(P - 2)), fade = PF.RM ? 0 : 1 - smooth(dB / .09);
  fadeEl.style.opacity = fade.toFixed(3);
  const ci = Math.min(2, Math.round(P)), title = smooth((.08 - dB) / .04);
  if (chapEl._c !== ci) { chapEl._c = ci; chapEl.innerHTML = "<small>" + (TM ? TM.line : "Line") + " 0" + (ci + 1) + " " + (TM ? TM.of : "of") + " 03</small><b>" + LINES[ci].t + "</b><span>" + COUNTRY[ci].from + (TM ? " " + TM.toAf : " → Afghanistan") + "</span>"; }
  chapEl.style.opacity = (ci > 0 && !PF.RM ? title : 0).toFixed(3);
  if (mode === "frames") { frameLabels(s, c); return; }
  U.time.value += PF.RM ? 0 : dt / 1000;
  U.charge.value = clamp(p * 1.25 - .05, 0, 1);
  U.lit.value = smooth((p - .62) / .3);
  cameraAt(p);
  if (c < 2) { const up = smooth((p - .8) / .2); tmpP.y += up * 80; tmpP.z += up * 40; tmpT.y += up * 30; }   // rise out of the city into the dark
  camP.copy(tmpP); camT.copy(tmpT);
  camera.position.copy(camP);
  if (!PF.phone) { camera.position.x += mouseX * 3; camera.position.y -= mouseY * 2; }
  camera.lookAt(camT);
  if (groups.flame && groups.gas.visible) { const fl = .8 + Math.sin(U.time.value * 13) * .1 + Math.sin(U.time.value * 7.3) * .1; groups.flame.scale.set(1, fl, 1); groups.flameLight.intensity = 100 * fl; }
  if (groups.av) groups.av.forEach((a) => { a.visible = Math.sin(U.time.value * 3) > 0; });
  groups.winMat.uniforms.uPR.value = renderer.getPixelRatio();
  // active marker
  const act = Math.floor(s.step / SPC) === c ? (s.step % SPC) - 1 : -1;
  markers.forEach((m, i) => {
    const on = i === act, a = on ? 1 : 0.12;
    m.bm.uniforms.uA.value += (a - m.bm.uniforms.uA.value) * .12;
    m.rm.opacity += ((on ? .9 : .25) - m.rm.opacity) * .12;
    const sc2 = 1 + (on ? Math.sin(U.time.value * 3) * .15 : 0); m.ring.scale.set(sc2, 1, sc2);
  });
  // question scenes grow in when their question is on screen, and shrink away after
  props.forEach((pr, i) => {
    pr.k += ((i === act ? 1 : 0) - pr.k) * Math.min(1, dt / 160);
    pr.g.visible = pr.k > .01;
    if (!pr.g.visible) return;
    const e = pr.k * pr.k * (3 - 2 * pr.k);
    if (pr.noScale) pr.mats.forEach((m) => { m.opacity = .95 * e; }); else pr.g.scale.setScalar(Math.max(.001, e));
    pr.tick(U.time.value);
  });
  if (composer) composer.render(); else renderer.render(scene, camera);
  // HTML labels follow the 3D points
  const w = cvW, h = cvH;   // cached on resize: no layout read every frame
  markers.forEach((m, i) => {
    pv.copy(m.p); pv.project(camera);
    const vis = pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1;
    m.tag.style.opacity = vis ? 1 : 0;
    m.tag.style.transform = "translate(" + ((pv.x * .5 + .5) * w - 14).toFixed(1) + "px," + ((-pv.y * .5 + .5) * h - 40).toFixed(1) + "px)";
    m.tag.classList.toggle("on", i === act);
  });
  tags.forEach((t) => {
    pv.copy(t.p); pv.project(camera);
    const vis = pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1;
    t.el.style.opacity = vis && !(PF.phone && (t.key === "from" || t.key === "af")) ? .9 : 0;
    t.el.style.transform = "translate(" + ((pv.x * .5 + .5) * w).toFixed(1) + "px," + ((-pv.y * .5 + .5) * h).toFixed(1) + "px) translate(-50%,-50%)";
  });
  // adaptive quality: slow device → lower resolution, then drop bloom
  if (dt > 30) slow++; else if (slow > 0) slow -= .5;
  if (slow > 50) {
    slow = 0;
    if (quality > .7) { quality = .7; resize(); }
    else if (composer) { composer = null; }
    else if (!PF.CAP) toFrames();
  }
}

/* ---------------- pre-rendered frames: phones (and computers too slow for live 3D) ----------------
   The same scene rendered once into NFM pictures (with bloom); the HTML labels follow positions saved per frame. */
const NFM = 240;
let mode = PF.CAP || !(PF.phone || /[?&]frames/.test(location.search)) ? "live" : "frames", LB = null, lbTier = "", fcv = null, box = null;
function toFrames() {
  mode = "frames";
  if (renderer) { renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); renderer = null; }
  composer = null; built = false;
  fcv = document.createElement("canvas"); fcv.className = "seq"; fcv.setAttribute("aria-hidden", "true");
  fcv.dataset.seq = "model"; fcv.dataset.from = 0; fcv.dataset.to = NFM - 1; fcv.dataset.tiers = "ms";
  canvas.parentNode.insertBefore(fcv, canvas);
  sc.el.classList.add("mseq");
  PF.addSeq(sc, fcv); box = null; applyCountry();
}
function loadLabels() {
  const t = sc.seq.tier; if (lbTier === t) return; lbTier = t; LB = null;
  fetch("seq/model/" + t + ".json").then((r) => r.json()).then((j) => { if (lbTier === t) LB = j; }, () => {});
}
function frameLabels(s, c) {
  loadLabels();
  const act = Math.floor(s.step / SPC) === c ? (s.step % SPC) - 1 : -1;
  if (!box) box = { x: fcv.offsetLeft, y: fcv.offsetTop, w: fcv.clientWidth, h: fcv.clientHeight };
  if (!LB || !box.w) { mkTags.forEach((t) => { t.style.opacity = 0; }); tags.forEach((t) => { t.el.style.opacity = 0; }); return; }
  // the frame is drawn "cover" into the canvas: the same scale and offset place the labels
  const iw = LB.w, ih = LB.h, k = Math.max(box.w / iw, box.h / ih), dw = iw * k, dh = ih * k, ox = box.x + (box.w - dw) / 2, oy = box.y + (box.h - dh) / 2;
  const f = clamp(s.seq.cur, 0, NFM - 1), a = Math.floor(f), b = Math.min(NFM - 1, a + 1), u = f - a, A = LB.f[a], B = LB.f[b], R = u < .5 ? A : B;
  const X = (i) => ox + (A[i] + (B[i] - A[i]) * u) * dw, Y = (i) => oy + (A[i + 1] + (B[i + 1] - A[i + 1]) * u) * dh;
  mkTags.forEach((t, i) => {
    const j = i * 3; t.style.opacity = R[j + 2];
    t.style.transform = "translate(" + (X(j) - 14).toFixed(1) + "px," + (Y(j) - 40).toFixed(1) + "px)";
    t.classList.toggle("on", i === act);
  });
  tags.forEach((t, i) => {
    const j = 15 + i * 3; t.el.style.opacity = R[j + 2];
    t.el.style.transform = "translate(" + X(j).toFixed(1) + "px," + Y(j).toFixed(1) + "px) translate(-50%,-50%)";
  });
}
if (mode === "frames") toFrames();

/* capture tool (local only, ?capture): render frame i of n at w x h; returns the canvas and label positions */
if (PF.CAP) PF.capModel = (i, n, w, h) => {
  if (!built) return null;
  const g = i / (n - 1), P = clamp(g, 0, 1) * 3, c = Math.min(2, Math.floor(P)), p = P - c;
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(1); composer.setSize(w, h); }
  camera.aspect = w / h; camera.fov = PF.phone ? 50 : 34; camera.clearViewOffset(); camera.updateProjectionMatrix();
  if (c !== cur || i === 0) { cur = c; applyCountry(); }
  U.time.value = g * 120;
  U.charge.value = clamp(p * 1.25 - .05, 0, 1);
  U.lit.value = smooth((p - .62) / .3);
  cameraAt(p);
  if (c < 2) { const up = smooth((p - .8) / .2); tmpP.y += up * 80; tmpP.z += up * 40; tmpT.y += up * 30; }
  camera.position.copy(tmpP); camera.lookAt(tmpT);
  if (groups.flame && groups.gas.visible) { const fl = .8 + Math.sin(U.time.value * 13) * .1 + Math.sin(U.time.value * 7.3) * .1; groups.flame.scale.set(1, fl, 1); groups.flameLight.intensity = 100 * fl; }
  if (groups.av) groups.av.forEach((a) => { a.visible = Math.sin(U.time.value * 3) > 0; });
  groups.winMat.uniforms.uPR.value = w / (PF.phone ? 390 : 1037);
  const si = Math.min(17, Math.floor(g * 18)), act = Math.floor(si / SPC) === c ? (si % SPC) - 1 : -1, e0 = i === 0 ? 1 : .45;
  markers.forEach((m, k) => {
    const on = k === act;
    m.bm.uniforms.uA.value += ((on ? 1 : .12) - m.bm.uniforms.uA.value) * e0;
    m.rm.opacity += ((on ? .9 : .25) - m.rm.opacity) * e0;
    const s2 = 1 + (on ? Math.sin(U.time.value * 3) * .15 : 0); m.ring.scale.set(s2, 1, s2);
  });
  props.forEach((pr, k) => {
    pr.k += ((k === act ? 1 : 0) - pr.k) * e0; if (pr.k < .02 && k !== act) pr.k = 0;
    pr.g.visible = pr.k > .01; if (!pr.g.visible) return;
    const e = pr.k * pr.k * (3 - 2 * pr.k);
    if (pr.noScale) pr.mats.forEach((m) => { m.opacity = .95 * e; }); else pr.g.scale.setScalar(Math.max(.001, e));
    pr.tick(U.time.value);
  });
  if (composer) composer.render(); else renderer.render(scene, camera);
  const out = [], r4 = (x) => Math.round(x * 1e4) / 1e4;
  markers.forEach((m) => { pv.copy(m.p); pv.project(camera); const vis = pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1; out.push(r4(pv.x * .5 + .5), r4(-pv.y * .5 + .5), vis ? 1 : 0); });
  tags.forEach((t) => { pv.copy(t.p); pv.project(camera); const vis = pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1; out.push(r4(pv.x * .5 + .5), r4(-pv.y * .5 + .5), vis && !(PF.phone && (t.key === "from" || t.key === "af")) ? .9 : 0); });
  return { canvas, labels: out };
};
// build once the browser is idle (while the visitor reads the first screens), or at once if they jump close
function startBuild() { if (sc._init) return; sc._init = true; build(); if (built && !renderer.compileAsync) renderer.compile(scene, camera); else if (built) renderer.compileAsync(scene, camera); }
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1));
// build while the visitor is not scrolling (it takes a moment), or at once if they come close
let idleOk = false;
addEventListener("load", () => setTimeout(() => idle(() => { idleOk = true; }, { timeout: 4000 }), 1200));
PF.on("frame", () => { if (mode === "live" && !built && (sc.dist < 1.3 || (idleOk && !PF.scrolling))) startBuild(); });
PF.on("model", frame);
PF.on("resize", (changed) => { box = null; if (!built || mode !== "live") return; if (changed) setupComposer(); resize(); });
