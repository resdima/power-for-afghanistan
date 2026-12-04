/* Night map of the region (illustration). Real borders from Natural Earth (world-atlas), lights are
   an illustration of the story, not measured brightness. Scroll steps:
   0 neighbours glow · 1 three lines ignite · 2 the region carries the load · 3 winter dims Tajikistan */
(function () {
"use strict";
var PF = window.PF, clamp = PF.clamp, smooth = PF.smooth, sc = PF.byName.map;
var cv = document.getElementById("mapc"), ctx = cv.getContext("2d");
var world = null, W = 0, H = 0, D = 1, proj, geoPath, layers = {}, ready = false;
var lightPts = [], parts = [], numVis = 0;
// the big number of each step, read once from the page (exactly the sourced value shown in the text)
var NUMS = [].map.call(document.querySelectorAll("#map .step"), function (st) { var n = st.querySelector(".num"); return n ? n.textContent.trim() : ""; });

var ID = { AF: "004", UZ: "860", TJ: "762", TM: "795", KZ: "398", KG: "417", IR: "364", PK: "586", CN: "156", IN: "356" };
// city lights: [lon, lat, weight, group]
var CITIES = [
  [69.24, 41.31, 1, "ca"], [66.96, 39.65, .6, "ca"], [64.42, 39.77, .45, "ca"], [71.67, 41.0, .5, "ca"], [72.34, 40.78, .5, "ca"], [71.78, 40.38, .45, "ca"],
  [59.6, 42.46, .35, "ca"], [67.28, 37.22, .35, "ca"], [65.79, 38.86, .4, "ca"], [65.38, 40.1, .3, "ca"], [60.63, 41.55, .35, "ca"], [67.84, 40.12, .3, "ca"],
  [58.38, 37.95, .7, "ca"], [61.83, 37.6, .4, "ca"], [63.58, 39.08, .35, "ca"], [59.97, 41.84, .3, "ca"], [54.37, 39.51, .25, "ca"], [52.97, 40.02, .25, "ca"],
  [69.6, 42.32, .5, "ca"], [71.37, 42.9, .35, "ca"], [65.5, 44.85, .3, "ca"], [74.59, 42.87, .6, "ca"], [72.8, 40.53, .4, "ca"], [73.0, 40.93, .25, "ca"],
  [68.79, 38.56, .7, "tj"], [69.62, 40.28, .45, "tj"], [69.78, 37.91, .3, "tj"], [68.78, 37.84, .3, "tj"], [69.07, 38.04, .15, "tj"],
  [59.6, 36.3, .6, "ot"], [57.68, 36.21, .25, "ot"], [71.58, 34.0, .5, "ot"], [73.05, 33.68, .6, "ot"], [66.99, 30.18, .3, "ot"], [74.35, 31.55, .7, "ot"],
  [69.17, 34.53, .4, "af"], [67.11, 36.71, .2, "af"], [62.2, 34.35, .2, "af"], [65.71, 31.61, .15, "af"], [70.45, 34.43, .12, "af"], [68.86, 36.73, .12, "af"], [68.71, 35.94, .1, "af"]];
var LN = [
  { a: [67.28, 37.22], b: [68.71, 35.94], na: "Surkhan", nb: "Pul-e-Khumri", grp: "uz" },
  { a: [69.07, 38.04], b: [68.86, 36.73], na: "Sangtuda", nb: "Kunduz", grp: "tj" },
  { a: [61.83, 37.6], b: [62.2, 34.35], na: "Mary", nb: "Herat", grp: "tm" }];
var TMAP = window.PF_T ? window.PF_T.map : null;
var NAMES = [["UZBEKISTAN", 63.6, 41.6], ["TAJIKISTAN", 71.0, 38.9], ["TURKMENISTAN", 58.6, 39.4], ["AFGHANISTAN", 65.6, 33.6], ["KAZAKHSTAN", 66.5, 44.2], ["IRAN", 56.6, 33.4], ["PAKISTAN", 69.4, 30.6]];
if (TMAP) NAMES.forEach(function (n, i) { n[0] = TMAP.names[i]; });

// tiny seeded random so the lights never jump between visits
var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function gauss() { return (rnd() + rnd() + rnd() - 1.5) / 1.5; }

var glow = document.createElement("canvas"); glow.width = glow.height = 32;
(function () { var g = glow.getContext("2d"), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, "rgba(255,236,200,1)"); r.addColorStop(.25, "rgba(255,190,110,.75)"); r.addColorStop(1, "rgba(255,150,60,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); })();

function bbox() { return PF.phone ? [[58, 31.2], [72.5, 43.2]] : [[52.5, 30], [76, 45]]; }
function layer() { var c = document.createElement("canvas"); c.width = W; c.height = H; return c; }

var tasks = [], VC = window.PF_VC || {}, countries = null; PF._vc = VC;
function build() {
  if (!world) return;
  ready = false; tasks = [];
  var r = cv.getBoundingClientRect(); D = Math.min(devicePixelRatio || 1, 2);
  W = cv.width = Math.max(1, Math.round(r.width * D)); H = cv.height = Math.max(1, Math.round(r.height * D));
  var b = bbox(), pad = (PF.phone ? 12 : 50) * D, bottom = PF.phone ? H * .66 : H - pad;
  var padL = PF.phone ? pad : W * .16;
  proj = d3.geoMercator().fitExtent([[padL, pad + (PF.phone ? 56 : 30) * D], [W - pad, bottom]], { type: "MultiPoint", coordinates: [b[0], b[1], [b[0][0], b[1][1]], [b[1][0], b[0][1]]] });
  if (!countries) countries = topojson.feature(world, world.objects.countries).features;
  tasks.push(function () {
  // base land
  var base = layers.base = layer(), g = base.getContext("2d"); geoPath = d3.geoPath(proj, g);
  countries.forEach(function (f) {
    var id = f.id, ca = id === ID.UZ || id === ID.TJ || id === ID.TM || id === ID.KZ || id === ID.KG;
    g.beginPath(); geoPath(f); g.fillStyle = id === ID.AF ? "#06080c" : ca ? "#0c1220" : "#090c13"; g.fill();
  });
  g.beginPath(); geoPath(topojson.mesh(world, world.objects.countries, function (a, b) { return a !== b; }));
  g.strokeStyle = "rgba(234,244,255,.16)"; g.lineWidth = 1 * D; g.stroke();
  var af = countries.filter(function (f) { return f.id === ID.AF; })[0];
  g.beginPath(); geoPath(af); g.strokeStyle = "rgba(255,138,61,.35)"; g.lineWidth = 1.4 * D; g.stroke();
  // river: Amu Darya and Panj along Afghanistan's northern border
  var riv = layers.riv = layer(), gr = riv.getContext("2d"), rp = d3.geoPath(proj, gr);
  var river = topojson.mesh(world, world.objects.countries, function (a, b) { var s = [a.id, b.id]; return s.indexOf(ID.AF) >= 0 && (s.indexOf(ID.UZ) >= 0 || s.indexOf(ID.TJ) >= 0); });
  gr.beginPath(); rp(river); gr.lineCap = "round"; gr.lineJoin = "round";
  gr.strokeStyle = "rgba(44,95,160,.35)"; gr.lineWidth = 9 * D; gr.stroke();
  gr.strokeStyle = "#4a86d0"; gr.lineWidth = 2 * D; gr.stroke();
  });
  // lights per group
  lightPts = [];
  ["ca", "tj", "ot", "af"].forEach(function (grp) { tasks.push(function () {
    var L = layers[grp] = layer(), gl = L.getContext("2d"); gl.globalCompositeOperation = "lighter"; seed = grp.length * 977 + 13;
    // villages: faint scattered lights inside the country shapes
    var vb = bbox(), want = { ca: [ID.UZ, ID.TM, ID.KZ, ID.KG], tj: [ID.TJ], ot: [ID.IR, ID.PK], af: [ID.AF] }[grp];
    var feats = countries.filter(function (f) { return want.indexOf(f.id) >= 0; }), tries = { ca: 2600, tj: 700, ot: 900, af: 900 }[grp];
    var vc = VC[grp + PF.phone];
    if (!vc) {
      vc = { pts: [] }; var paths = feats.map(function (ft) { var p2 = new Path2D(); d3.geoPath(proj, p2)(ft); return p2; });
      for (var v = 0; v < tries; v++) {
        var lo = vb[0][0] + rnd() * (vb[1][0] - vb[0][0]), la = vb[0][1] + rnd() * (vb[1][1] - vb[0][1]);
        var pq = proj([lo, la]);
        for (var fi = 0; fi < feats.length; fi++) if (gl.isPointInPath(paths[fi], pq[0], pq[1])) {
          if (grp === "af" && rnd() > .25) break;
          var sr = 2 + rnd() * 2.6;
          vc.pts.push([lo, la, sr, grp === "af" ? .22 : grp === "ot" ? .16 : .3 + rnd() * .2]); break;
        }
      }
      vc.seed = seed; VC[grp + PF.phone] = vc;
    } else seed = vc.seed;
    vc.pts.forEach(function (q) { var pp = proj([q[0], q[1]]), ss = q[2] * D; gl.globalAlpha = q[3]; gl.drawImage(glow, pp[0] - ss / 2, pp[1] - ss / 2, ss, ss); });
    CITIES.forEach(function (c) {
      if (c[3] !== grp) return;
      var hp = proj([c[0], c[1]]), hs = (30 + c[2] * 110) * D;
      gl.globalAlpha = grp === "ot" ? .1 : grp === "af" ? .14 : .22; gl.drawImage(glow, hp[0] - hs / 2, hp[1] - hs / 2, hs, hs);
      var n = Math.round(30 + c[2] * 170), sg = .1 + c[2] * .32;
      for (var i = 0; i < n; i++) {
        var lon = c[0] + gauss() * sg * 1.25, lat = c[1] + gauss() * sg, pt = proj([lon, lat]);
        var core = Math.abs(gauss()) < .25, s = (core ? 7 : 3.2 + rnd() * 3) * D * (grp === "ot" ? .8 : 1);
        gl.globalAlpha = grp === "ot" ? .32 : (core ? .9 : .5);
        gl.drawImage(glow, pt[0] - s / 2, pt[1] - s / 2, s, s);
        if ((grp === "ca" || grp === "tj") && core && pt[0] > 0 && pt[0] < W && pt[1] > 0 && pt[1] < H) lightPts.push([pt[0], pt[1]]);
      }
    });
  }); });
  tasks.push(function () {
  LN.forEach(function (l) {
    var A = proj(l.a), B = proj(l.b), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1];
    l.A = A; l.B = B; l.c = [mx - dy * .18, my + dx * .18];
  });
  buildNumerals();
  ready = true;
  });
}
function pumpTasks() { if (tasks.length) tasks.shift()(); }

/* ---- idea 3: each step's number is assembled from the region's city lights, and flies back when you move on ---- */
function numeralPoints(str) {
  var step = Math.max(3, Math.round((PF.phone ? 3.4 : 4.2) * D));
  var c = document.createElement("canvas"); c.width = Math.ceil(W / step); c.height = Math.ceil(H / step);
  var g = c.getContext("2d"); g.scale(1 / step, 1 / step); var fs = Math.round(H * (PF.phone ? .15 : .15)), at = proj(PF.phone ? [66.2, 34.6] : [65.4, 32.2]);
  g.font = "700 " + fs + "px Unbounded, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
  var tw = g.measureText(str).width;
  if (tw > W * .76) { fs = Math.floor(fs * W * .76 / tw); g.font = "700 " + fs + "px Unbounded, sans-serif"; tw = g.measureText(str).width; }   // always fits the screen
  var x = clamp(at[0], tw / 2 + 12 * D, W - tw / 2 - 12 * D), y = clamp(at[1], fs * .6, (PF.phone ? H * .62 : H) - fs * .7);
  g.fillText(str, x, y);
  var cw = c.width, ch = c.height, data = g.getImageData(0, 0, cw, ch).data, out = [];
  for (var yy = 0; yy < ch; yy++) for (var xx = 0; xx < cw; xx++) if (data[(yy * cw + xx) * 4 + 3] > 140) out.push([xx * step, yy * step]);
  for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t; }
  return out;
}
function buildNumerals() {
  if (!lightPts.length) return;
  var T = NUMS.map(function (s) { return s ? numeralPoints(s) : []; });
  var n = 0; T.forEach(function (t) { n = Math.max(n, t.length); }); n = Math.min(n, PF.phone ? 700 : 1500);
  parts = [];
  for (var i = 0; i < n; i++) {
    var h = lightPts[Math.floor(rnd() * lightPts.length)];
    parts.push({ h: h, t: T.map(function (t) { return t.length ? t[i % t.length] : null; }), d: rnd(), lift: 40 + rnd() * 120, s: (2.4 + rnd() * 2.4) });
  }
}
function drawNumerals(s) {
  numVis = 0;
  if (!parts.length || PF.RM) return;
  var si = Math.min(3, Math.floor(s)), loc = s - si;
  // gather in the first third of a step, hold, scatter back near its end (the last step holds)
  var gth = smooth((loc - .06) / .34) * (si === 3 ? 1 : 1 - smooth((loc - .8) / .18));
  numVis = gth; if (gth <= .001) return;
  ctx.globalCompositeOperation = "lighter";
  for (var i = 0; i < parts.length; i++) {
    var P = parts[i], tg = P.t[si]; if (!tg) continue;
    var k = clamp(gth * 1.35 - P.d * .35, 0, 1), e = k * k * (3 - 2 * k), u = 1 - e;
    var x = P.h[0] * u + tg[0] * e, y = P.h[1] * u + tg[1] * e - Math.sin(e * Math.PI) * P.lift * D * .5;
    var sz = P.s * D * (1 + 1.6 * (1 - Math.abs(e * 2 - 1)) * (e < 1 ? 1 : 0)) * (e > .98 ? 1.15 : 1);
    ctx.globalAlpha = .35 + .65 * e;
    ctx.drawImage(glow, x - sz, y - sz, sz * 2, sz * 2);
  }
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
}
function qp(l, t) { var u = 1 - t; return [u * u * l.A[0] + 2 * u * t * l.c[0] + t * t * l.B[0], u * u * l.A[1] + 2 * u * t * l.c[1] + t * t * l.B[1]]; }

function label(txt, x, y, o, size, col, spacing) {
  ctx.globalAlpha = o; ctx.font = "500 " + size * D + "px 'Inter Tight', sans-serif"; ctx.fillStyle = col;
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = (spacing || 0) * D + "px";
  ctx.shadowColor = "rgba(0,0,0,.9)"; ctx.shadowBlur = 6 * D; ctx.fillText(txt, x, y); ctx.shadowBlur = 0;
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "0px";
}

var flow = 0;
function draw(p, dt) {
  if (!ready) return;
  var s = p * 4;                                   // 0..4 across the four steps
  var ca = smooth(s / .8), lines = clamp((s - .9) / 1.1, 0, 1), region = smooth((s - 2) / .6), winter = smooth((s - 3.05) / .5);
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H); ctx.drawImage(layers.base, 0, 0);
  ctx.globalAlpha = .55 + .45 * ca; ctx.drawImage(layers.riv, 0, 0);
  ctx.globalCompositeOperation = "lighter";
  // step 3: the 14 August 2026 disturbance — the supplying systems flicker and dip together, then recover [28, 29, 57]
  var dl = s - 2, out = (dl > .35 && dl < .75) ? smooth((dl - .35) / .08) * (1 - smooth((dl - .62) / .13)) : 0;
  if (out > 0 && !PF.RM && Math.random() < .25) out *= .6 + Math.random() * .5;
  var sys = 1 - .78 * out;
  ctx.globalAlpha = (.1 + .9 * ca) * sys; ctx.drawImage(layers.ca, 0, 0);
  ctx.globalAlpha = (.1 + .9 * ca) * (1 - .7 * winter) * sys; ctx.drawImage(layers.tj, 0, 0);
  ctx.globalAlpha = .55; ctx.drawImage(layers.ot, 0, 0);
  ctx.globalAlpha = .18 + .55 * lines * (1 - .35 * winter); ctx.drawImage(layers.af, 0, 0);
  // lines
  flow += dt * .00035;
  LN.forEach(function (l, i) {
    var k = smooth((lines - i * .22) / .5); if (k <= 0) return;
    var dim = l.grp === "tj" ? 1 - .75 * winter : 1, steps = 48, n = Math.max(2, Math.round(steps * k));
    ctx.beginPath(); for (var j = 0; j <= n; j++) { var q = qp(l, j / steps * (n / n)); if (j === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }
    ctx.lineCap = "round";
    ctx.globalAlpha = .3 * dim; ctx.strokeStyle = "#ff8a3d"; ctx.lineWidth = (8 + 6 * region) * D; ctx.stroke();
    ctx.globalAlpha = .95 * dim; ctx.strokeStyle = "#ffc58f"; ctx.lineWidth = 2 * D; ctx.stroke();
    // pulses travelling to Afghanistan
    if (!PF.RM) for (var m = 0; m < 3; m++) {
      var t = ((flow * (1 + i * .15) + m / 3) % 1) * k, q2 = qp(l, t), sz = 18 * D;
      ctx.globalAlpha = dim * (l.grp === "tj" && winter > .3 && Math.random() < .3 ? .2 : 1); ctx.drawImage(glow, q2[0] - sz / 2, q2[1] - sz / 2, sz, sz);
    }
    // end points
    var e = 12 * D; ctx.globalAlpha = dim; ctx.drawImage(glow, l.A[0] - e / 2, l.A[1] - e / 2, e, e);
    if (k > .98) ctx.drawImage(glow, l.B[0] - e, l.B[1] - e, e * 2, e * 2);
  });
  ctx.globalCompositeOperation = "source-over";
  drawNumerals(s);
  // winter frost
  if (winter > 0) { ctx.globalAlpha = .18 * winter; ctx.fillStyle = "#6f8fc4"; ctx.fillRect(0, 0, W, H); }
  // labels
  var big = PF.phone ? 9.5 : 11.5;
  NAMES.forEach(function (n) {
    var pt = proj([n[1], n[2]]); if (pt[0] < 0 || pt[0] > W || pt[1] < 0 || pt[1] > H) return;
    var af = NAMES.indexOf(n) === 3;
    label(n[0], pt[0], pt[1], af ? .85 * (1 - numVis) : .5, af ? big + 2 : big, af ? "#ffd2a8" : "#c4cee0", af ? 3.2 : 2.4);
  });
  ctx.textAlign = "left";
  LN.forEach(function (l, i) {
    var k = smooth((lines - i * .22) / .5); if (k < .6) return;
    var o = smooth((k - .6) / .4) * (l.grp === "tj" ? 1 - .5 * winter : 1), fs = PF.phone ? 10.5 : 13;
    var left = l.grp === "uz";
    ctx.textAlign = left ? "right" : "left";
    label(TMAP ? TMAP.ln[i][0] : l.na, l.A[0] + (left ? -10 : 10) * D, l.A[1] + (left ? 4 : -6) * D, o, fs, "#ffe2c4", 0);
    ctx.textAlign = "left";
    label(TMAP ? TMAP.ln[i][1] : l.nb, l.B[0] + 10 * D, l.B[1] + (l.grp === "tj" ? -4 : 14) * D, o, fs, "#ffe2c4", 0);
  });
  var ap = proj([64.2, 38.25]); label(TMAP ? TMAP.amu : "Amu Darya", ap[0], ap[1], .7 * (.55 + .45 * ca), PF.phone ? 9.5 : 11.5, "#8db8ee", 1.2);
  ctx.globalAlpha = 1;
}

PF.on("map", function (s, dt) { draw(s.p, dt); });
var started = false;
function start() { if (started || !world) return; started = true; build(); }
PF.on("frame", function () { if (!started && world && sc.dist < 1.2) start(); if (tasks.length && (sc.dist < 1.2 || !PF.scrolling)) pumpTasks(); });
if (document.fonts) document.fonts.ready.then(function () { if (ready) buildNumerals(); });
var lastW = innerWidth;
PF.on("resize", function () { if (!started || innerWidth === lastW && PF.touch) return; lastW = innerWidth; build(); });
fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json").then(function (r) { return r.json(); }).then(function (j) {
  world = j; (window.requestIdleCallback || setTimeout)(start, { timeout: 5000 });
}).catch(function () { document.querySelector(".map .frame").style.background = "radial-gradient(60% 60% at 60% 45%,#0c1220,#030405)"; });
})();
