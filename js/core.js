/* Core engine: one rAF loop, scroll scenes, frame sequences, reveals, and the live wire. */
(function () {
"use strict";
var PF = window.PF = { T: window.PF_T || null, hooks: {}, scenes: [], byName: {}, t: 0,
  RM: matchMedia("(prefers-reduced-motion: reduce)").matches };
var clamp = PF.clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
var smooth = PF.smooth = function (x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
PF.on = function (name, fn) { (PF.hooks[name] = PF.hooks[name] || []).push(fn); };

function measure() {
  PF.vw = innerWidth; PF.vh = innerHeight; PF.phone = PF.vw < 768;
  PF.dpr = Math.min(devicePixelRatio || 1, 2);
}
measure();

/* ---------------- image loader with priorities ---------------- */
var cache = {}, loading = {}, active = 0, MAXC = 6, seqs = [];
var Loader = PF.Loader = {
  get: function (url) { return cache[url]; },
  pump: function () {
    if (!PF.ext) return;                       // wait until we know whether AVIF works
    while (active < MAXC) {
      var best = null;
      for (var k = 0; k < seqs.length; k++) {
        var s = seqs[k];
        if (s.ptr >= s.list.length) continue;
        // near the screen: every frame; far away: only the poster until the page is idle
        if (!(s.dist < 2.5 || Loader.idle || s.ptr < 1)) continue;
        if (!best || s.dist < best.dist) best = s;
      }
      if (!best) return;
      var url = best.url(best.list[best.ptr++]);
      if (cache[url] || loading[url]) continue;
      Loader.fetch(url);
    }
  },
  fetch: function (url) {
    active++; loading[url] = 1;
    var img = new Image(); img.decoding = "async";
    var fin = function (ok) { active--; delete loading[url]; if (ok) cache[url] = img; Loader.pump(); };
    img.onload = function () { (img.decode ? img.decode() : Promise.resolve()).then(function () { fin(true); }, function () { fin(true); }); };
    img.onerror = function () { fin(false); };
    img.src = url;
  },
  idle: false
};
// after the first screen is ready, keep filling every sequence in the background
addEventListener("load", function () { if (PF.phone) return; setTimeout(function () { Loader.idle = true; Loader.pump(); }, 1500); });   // phones load only what is near, to save mobile data

/* ambient glow (phone): draw the frame into an 18x32 canvas; CSS stretches it into a soft full-screen colour field */
PF.ambient = function (ctx, im, iw, ih) {
  var s = Math.max(18 / iw, 32 / ih), w = iw * s, h = ih * s;
  try { ctx.drawImage(im, (18 - w) / 2, (32 - h) / 2, w, h); } catch (e) {}
};

/* ---------------- frame sequence on canvas ---------------- */
function tier() { return PF.phone ? "m" : (PF.vw * PF.dpr > 2100 ? "d" : "s"); }
PF.ext = null;
(function () {
  var t = PF.phone ? "m" : (Math.min(devicePixelRatio || 1, 2) * innerWidth > 2100 ? "d" : "s"), img = new Image(), done = false;
  function set(e) { if (done) return; done = true; PF.ext = e; Loader.pump(); }
  img.onload = function () { set(img.naturalWidth > 0 ? "avif" : "webp"); };
  img.onerror = function () { set("webp"); };
  setTimeout(function () { set("webp"); }, 2500);
  img.src = "seq/hero/" + t + "/001.avif";
})();
PF.CAP = /[?&]capture/.test(location.search);   // local tool: render the 3D scenes into frames
// a 3D scene can hand over to pre-rendered frames later (phones, slow computers)
PF.addSeq = function (sc, cv) { sc.seq = new Seq(cv); sc.seq.dist = sc.dist == null ? 99 : sc.dist; Loader.pump(); return sc.seq; };
function Seq(cv) {
  this.cv = cv; this.ctx = cv.getContext("2d", { alpha: false });
  this.name = cv.dataset.seq; this.from = +(cv.dataset.from || 0); this.to = +(cv.dataset.to || 95);
  this.tiers = cv.dataset.tiers || ""; this.tier = this.pick(); this.drawn = -1; this.w = 0; this.h = 0; this.dist = 99;
  var a = [], seen = {}, self = this;
  function push(i) { if (i >= self.from && i <= self.to && !seen[i]) { seen[i] = 1; a.push(i); } }
  push(this.from); push(this.to);
  [8, 4, 2, 1].forEach(function (st) { for (var i = self.from; i <= self.to; i += st) push(i); });
  this.list = a; this.ptr = 0;
  var am = document.createElement("canvas"); am.className = "amb"; am.width = 18; am.height = 32; am.setAttribute("aria-hidden", "true");
  cv.parentNode.insertBefore(am, cv); this.amb = am.getContext("2d");
  seqs.push(this);
}
// some films exist only in a few sizes (data-tiers="ms"): big screens then use the 1920 set
Seq.prototype.pick = function () { var t = tier(); return !this.tiers || this.tiers.indexOf(t) >= 0 ? t : (this.tiers.indexOf("s") >= 0 ? "s" : this.tiers[0]); };
Seq.prototype.url = function (i) { return "seq/" + this.name + "/" + this.tier + "/" + ("00" + (i + 1)).slice(-3) + "." + PF.ext; };
Seq.prototype.nearest = function (i) {
  for (var d = 0; d <= this.to - this.from; d++) {
    var a = i - d, b = i + d, im;
    if (a >= this.from && (im = cache[this.url(a)])) return [a, im];
    if (b <= this.to && (im = cache[this.url(b)])) return [b, im];
  }
  return null;
};
Seq.prototype.draw = function (p) {
  var cw = this.cv.clientWidth, ch = this.cv.clientHeight;
  if (!cw || !ch) return;
  var W = Math.round(cw * PF.dpr), H = Math.round(ch * PF.dpr);
  var resized = false;
  if (W !== this.w || H !== this.h) { this.cv.width = this.w = W; this.cv.height = this.h = H; resized = true; }
  // glide towards the scroll position, so wheel steps become one smooth motion
  var target = this.from + clamp(p, 0, 1) * (this.to - this.from), now = performance.now(), dt = Math.min(100, now - (this.lt || now));
  this.lt = now;
  this.cur = this.cur == null || PF.RM ? target : this.cur + (target - this.cur) * (1 - Math.exp(-dt / 110));
  var want = Math.round(this.cur);
  if (resized) this.clearBitmaps();
  this.prefetch(want, target >= (this.prevT || target) ? 1 : -1); this.prevT = target;
  // draw from ready bitmaps (decoded off the main thread); the plain image is only a first-paint fallback
  var hit = this.nearestBitmap(want); if (!hit) return;
  if (hit[0] === this.drawn && !resized) return;
  var im = hit[1], iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  var s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
  var ox = (W - dw) * (this.cv.dataset.ax ? +this.cv.dataset.ax : 0.5), oy = (H - dh) * 0.5;
  this.ctx.imageSmoothingEnabled = true; this.ctx.imageSmoothingQuality = "high";
  this.ctx.drawImage(im, ox, oy, dw, dh);
  if (PF.phone) PF.ambient(this.amb, im, iw, ih);
  this.drawn = hit[0];
};
/* bitmap window: decode a few frames around the current one, at exactly the size they are drawn */
Seq.prototype.clearBitmaps = function () {
  if (this.bm) this.bm.forEach(function (b) { b.close && b.close(); });
  this.bm = new Map(); this.pend = {}; this.gen = (this.gen || 0) + 1;
};
Seq.prototype.prefetch = function (want, dir) {
  if (!this.bm) this.clearBitmaps();
  if (!window.createImageBitmap) return;
  var self = this, MAXB = PF.phone ? 16 : 22, order = [];
  for (var d = 0; d <= 8; d++) { order.push(want + d * dir); if (d && d <= 3) order.push(want - d * dir); }
  var busy = Object.keys(this.pend).length;
  for (var k = 0; k < order.length && busy < 3; k++) {
    var i = order[k]; if (i < this.from || i > this.to || this.bm.has(i) || this.pend[i]) continue;
    var img = cache[this.url(i)]; if (!img) continue;
    var iw = img.naturalWidth, ih = img.naturalHeight, sc = Math.min(1, Math.max(this.w / iw, this.h / ih));
    this.pend[i] = 1; busy++;
    (function (i, gen) {
      fetch(self.url(i)).then(function (r) { return r.blob(); }).then(function (blob) { return createImageBitmap(blob, { resizeWidth: Math.round(iw * sc), resizeHeight: Math.round(ih * sc), resizeQuality: "high" }); }).then(function (b) {
        delete self.pend[i];
        if (gen !== self.gen) { b.close && b.close(); return; }
        self.bm.set(i, b);
        if (self.bm.size > MAXB) { // drop the frame farthest from where we are
          var far = -1, fd = -1; self.bm.forEach(function (_, j) { var dd = Math.abs(j - Math.round(self.cur || 0)); if (dd > fd) { fd = dd; far = j; } });
          var fb = self.bm.get(far); fb && fb.close && fb.close(); self.bm.delete(far);
        }
      }, function () { delete self.pend[i]; });
    })(i, this.gen);
  }
};
Seq.prototype.nearestBitmap = function (i) {
  if (!this.bm || !this.bm.size) return null;
  for (var d = 0; d <= this.to - this.from; d++) {
    if (this.bm.has(i - d)) return [i - d, this.bm.get(i - d)];
    if (this.bm.has(i + d)) return [i + d, this.bm.get(i + d)];
  }
  return null;
};

/* ---------------- scenes ---------------- */
[].forEach.call(document.querySelectorAll(".scene"), function (el) {
  var sc = { el: el, name: el.dataset.scene, p: 0, vis: false, steps: [], step: -1, seq: null, rv: [] };
  var cv = el.querySelector("canvas.seq"); if (cv) sc.seq = new Seq(cv);
  PF.scenes.push(sc); PF.byName[sc.name] = sc;
});
PF.refreshSteps = function (sc) {
  sc.steps = [].slice.call(sc.el.querySelectorAll(".step"));
  sc.dots = [].slice.call(sc.el.querySelectorAll(".dots i"));
  sc.step = -1;
};
PF.scenes.forEach(PF.refreshSteps);

/* reveals: inside a pinned scene they follow the scene progress; in normal flow they follow position */
var flowRv = [];
[].forEach.call(document.querySelectorAll(".rv"), function (el) {
  var host = el.closest(".scene");
  if (host) { var sc = PF.scenes.filter(function (s) { return s.el === host; })[0]; el._k = sc.rv.length; sc.rv.push(el); }
  else flowRv.push(el);
  el._v = -1;
});
function setV(el, v) {
  if (Math.abs(v - el._v) < 0.004 && !(v === 1 && el._v !== 1)) return;
  el._v = v; el.style.setProperty("--v", v.toFixed(3));
  var d = v > 0.995; if (d !== el._d) { el._d = d; el.classList.toggle("done", d); }
}
PF.setV = setV;

/* ---------------- the wire ---------------- */
var wcv = document.getElementById("wire"), wx = wcv.getContext("2d"), nodes = [], wd = 1;
var spark = document.createElement("canvas"); spark.width = spark.height = 96;
(function () { var g = spark.getContext("2d"), r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  r.addColorStop(0, "rgba(255,250,240,1)"); r.addColorStop(.12, "rgba(255,200,140,.9)"); r.addColorStop(.4, "rgba(255,138,61,.28)"); r.addColorStop(1, "rgba(255,138,61,0)");
  g.fillStyle = r; g.fillRect(0, 0, 96, 96); })();
function sizeWire() {
  wd = Math.min(devicePixelRatio || 1, PF.phone ? 1.75 : 2);
  wcv.width = Math.round(PF.vw * wd); wcv.height = Math.round(PF.vh * wd);
}
sizeWire();
PF.collectNodes = function () { nodes = [].slice.call(document.querySelectorAll(".node")); };
PF.collectNodes();
var flick = 1;
function bez(a, b, i) {
  var dy = b.y - a.y, dx = b.x - a.x, bow = Math.abs(dx) < 60 ? -40 * (PF.phone ? .25 : 1) : 0; // bow outwards, into the margin, never over text
  return [a.x, a.y, a.x + bow, a.y + dy * .5, b.x + bow, b.y - dy * .5, b.x, b.y];
}
function bzY(c, t) { var u = 1 - t; return u * u * u * c[1] + 3 * u * u * t * c[3] + 3 * u * t * t * c[5] + t * t * t * c[7]; }
function bzX(c, t) { var u = 1 - t; return u * u * u * c[0] + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t * t * t * c[6]; }
var nodePts = [];
function readNodes() {
  nodePts = [];
  for (var i = 0; i < nodes.length; i++) {
    var r = nodes[i].getBoundingClientRect();
    if (!r.width) continue;
    nodePts.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, n: nodes[i], gap: nodes[i].hasAttribute("data-gap") });
  }
}
function drawWire(dt) {
  var vw = PF.vw, vh = PF.vh, head = vh * (PF.phone ? .5 : .58);
  var pts = nodePts, i;
  wx.setTransform(wd, 0, 0, wd, 0, 0);
  wx.clearRect(0, 0, vw, vh);
  var segs = [];
  for (i = 0; i < pts.length - 1; i++) {
    var a = pts[i], b = pts[i + 1];
    if (a.gap) continue;
    if (Math.max(a.y, b.y) < -80 || Math.min(a.y, b.y) > vh + 80) continue;
    segs.push(bez(a, b, i));
  }
  // winter: the current turns cold and flickers
  var w = PF.byName.winter, cold = 0;
  if (w && w.rect) { cold = w.rect.top < head && w.rect.bottom > head ? 1 : 0; }
  if (cold && !PF.RM) { if (Math.random() < .08) flick = .25 + Math.random() * .5; else flick += (1 - flick) * .08; } else flick = 1;
  function path() { wx.beginPath(); segs.forEach(function (c) { wx.moveTo(c[0], c[1]); wx.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); }); }
  path();
  wx.lineCap = "round";
  wx.strokeStyle = "rgba(234,244,255,.13)"; wx.lineWidth = 1.25; wx.setLineDash([]); wx.stroke();
  wx.save(); wx.beginPath(); wx.rect(0, -10, vw, head + 10); wx.clip();
  path();
  wx.globalAlpha = flick;
  wx.strokeStyle = cold ? "rgba(140,180,255,.16)" : "rgba(255,138,61,.17)"; wx.lineWidth = PF.phone ? 6 : 8; wx.stroke();
  wx.strokeStyle = cold ? "#a9c6ff" : "#ffb37a"; wx.lineWidth = 1.8; wx.stroke();
  if (!PF.RM) {
    PF.flow = (PF.flow || 0) + dt * .09;
    wx.setLineDash([3, 26]); wx.lineDashOffset = -PF.flow; wx.strokeStyle = "rgba(255,248,236,.95)"; wx.lineWidth = 2.6; wx.stroke(); wx.setLineDash([]);
  }
  wx.restore(); wx.globalAlpha = 1;
  // head spark at the frontier
  for (i = 0; i < segs.length; i++) {
    var c = segs[i];
    if ((c[1] - head) * (c[7] - head) <= 0 && c[1] !== c[7]) {
      var lo = 0, hi = 1, up = c[7] > c[1];
      for (var k = 0; k < 18; k++) { var m = (lo + hi) / 2; if ((bzY(c, m) < head) === up) lo = m; else hi = m; }
      var hx = bzX(c, lo), sz = (PF.phone ? 64 : 84) * (cold ? flick : 1);
      wx.globalCompositeOperation = "lighter"; wx.drawImage(spark, hx - sz / 2, head - sz / 2, sz, sz); wx.globalCompositeOperation = "source-over";
    }
  }
  // broken line: sparks at both ends of the gap
  for (i = 0; i < pts.length - 1; i++) {
    if (!pts[i].gap || pts[i].y > head || PF.RM) continue;
    [pts[i], pts[i + 1]].forEach(function (q, j) {
      wx.strokeStyle = "rgba(255,200,140,.85)"; wx.lineWidth = 1.2; wx.beginPath();
      for (var s = 0; s < (PF.phone ? 3 : 6); s++) { if (Math.random() < .5) continue; var an = Math.random() * 6.28, l = 6 + Math.random() * 18; wx.moveTo(q.x, q.y); wx.lineTo(q.x + Math.cos(an) * l, q.y + Math.sin(an) * l); }
      wx.stroke();
      wx.globalCompositeOperation = "lighter"; var sz2 = 40 + Math.random() * 30; wx.drawImage(spark, q.x - sz2 / 2, q.y - sz2 / 2, sz2, sz2); wx.globalCompositeOperation = "source-over";
    });
  }
  pts.forEach(function (q) { var on = q.y < head; if (on !== q.n._on) { q.n._on = on; q.n.classList.toggle("on", on); } });
}

/* ---------------- smooth wheel scrolling with a hard speed limit (mouse and trackpad; touch keeps native momentum) ----------------
   The wheel sets a target; each frame the page glides towards it, but never faster than SCROLL_CAP screens per second.
   Keys and the scrollbar still work natively. Clicks on menu links glide there on purpose (not limited). */
var SCROLL_CAP = 1.0, WHEEL_MULT = 0.4, GLIDE_MS = 130;
function SmoothScroll() {
  var s = this; s.cur = s.target = s.scroll = scrollY; s.anim = null;
  function maxScroll() { return Math.max(0, document.documentElement.scrollHeight - innerHeight); }
  addEventListener("wheel", function (e) {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;   // pinch-zoom and sideways scrolling stay native
    e.preventDefault();
    var d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);
    if (s.anim) { s.anim = null; s.target = s.cur; }
    s.target = clamp(s.target + d * WHEEL_MULT, 0, maxScroll());
  }, { passive: false });
  addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName))) return;
    var h = innerHeight, d = { ArrowDown: 80, ArrowUp: -80, PageDown: h * .85, PageUp: -h * .85, " ": e.shiftKey ? -h * .85 : h * .85 }[e.key];
    if (e.key === "Home") d = -1e9; if (e.key === "End") d = 1e9;
    if (d == null) return;
    e.preventDefault(); if (s.anim) { s.anim = null; s.target = s.cur; }
    s.target = clamp(s.target + d, 0, maxScroll());
  });
  addEventListener("scroll", function () {          // scrollbar, find-in-page: follow them
    if (Math.abs(scrollY - s.cur) > 2) { s.cur = s.target = s.scroll = scrollY; s.anim = null; }
  }, { passive: true });
  s.raf = function (now) {
    var dt = Math.min(64, now - (s.last || now)); s.last = now;
    if (s.anim) {
      var t = clamp((now - s.anim.t0) / s.anim.d, 0, 1), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      s.cur = s.anim.from + (s.anim.to - s.anim.from) * e;
      if (t >= 1) { s.anim = null; s.target = s.cur; }
    } else {
      var diff = s.target - s.cur;
      if (Math.abs(diff) < .5) s.cur = s.target;
      else {
        var step = diff * (1 - Math.exp(-dt / GLIDE_MS)), cap = SCROLL_CAP * innerHeight * Math.min(dt, 34) / 1000;
        s.cur += clamp(step, -cap, cap);
      }
    }
    if (Math.abs(s.cur - scrollY) >= 1) scrollTo(0, s.cur);
    s.scroll = s.cur;
  };
  s.scrollTo = function (to, o) {
    o = o || {};
    var y = typeof to === "number" ? to : to.getBoundingClientRect().top + scrollY;
    y = clamp(y, 0, maxScroll());
    if (o.immediate) { s.anim = null; s.cur = s.target = s.scroll = y; scrollTo(0, y); }
    else s.anim = { from: s.cur, to: y, t0: performance.now(), d: (o.duration || 1.2) * 1000 };
  };
  s.resize = function () {};
}
if (!PF.RM && !PF.phone && (matchMedia("(any-pointer: fine)").matches || /[?&]smooth=1/.test(location.search))) {
  PF.lenis = new SmoothScroll();
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var id = a.getAttribute("href"), el = id === "#top" ? 0 : document.querySelector(id); if (el === null) return;
    e.preventDefault(); PF.lenis.scrollTo(el, { duration: 1.6 });
  });
}

/* ---------------- auto scroll: one button plays the whole story at a steady pace ---------------- */
var autoBtn = document.getElementById("auto"), auto = { on: false, y: 0 };
function maxY() { return document.documentElement.scrollHeight - innerHeight; }
function setAuto(on) {
  auto.on = on; autoBtn.classList.toggle("on", on); autoBtn.setAttribute("aria-pressed", on ? "true" : "false");
  var TA = window.PF_T ? window.PF_T.auto : { start: "Auto scroll", pause: "Pause", again: "Play again" };
  autoBtn.querySelector("span").textContent = on ? TA.pause : (scrollY >= maxY() - 4 ? TA.again : (PF.phone && TA.startPh ? TA.startPh : TA.start));
  if (on) {
    if (scrollY >= maxY() - 4) { if (PF.lenis) PF.lenis.scrollTo(0, { immediate: true, force: true }); else scrollTo(0, 0); auto.y = 0; }
    else auto.y = PF.lenis ? PF.lenis.scroll : scrollY;
  }
}
autoBtn.addEventListener("click", function () { setAuto(!auto.on); });
if (PF.phone && window.PF_T && window.PF_T.auto.startPh) autoBtn.querySelector("span").textContent = window.PF_T.auto.startPh;
// any manual scroll or tap hands control back to the visitor
["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (ev) {
  addEventListener(ev, function (e) { if (auto.on && !(e.target && e.target.closest && e.target.closest("#auto"))) setAuto(false); }, { passive: true });
});
function autoStep(dt) {
  if (!auto.on) return;
  auto.y += PF.vh * (PF.phone ? .22 : .25) * dt / 1000;   // about one screen every 4 seconds
  var m = maxY(); if (auto.y >= m) { auto.y = m; setAuto(false); }
  if (PF.lenis) PF.lenis.scrollTo(auto.y, { immediate: true, force: true }); else scrollTo(0, auto.y);
}

/* ---------------- main loop ---------------- */
var bar = document.getElementById("bar"), last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  var dt = Math.min(64, now - last); last = now; PF.t = now;
  autoStep(dt);
  if (PF.lenis) PF.lenis.raf(now);
  var vh = PF.vh, rects = [], i;
  for (i = 0; i < PF.scenes.length; i++) rects.push(PF.scenes[i].el.getBoundingClientRect());     // read phase
  var flowRects = flowRv.map(function (e) { return e.getBoundingClientRect(); });
  readNodes();
  for (i = 0; i < PF.scenes.length; i++) {
    var sc = PF.scenes[i], r = rects[i];
    sc.rect = r;
    var raw = clamp(-r.top / Math.max(1, r.height - vh), 0, 1), wasVis = sc.vis;
    sc.vis = r.bottom > -40 && r.top < vh + 40;
    // steady pace: the page itself is speed-limited, so the animation only glides after it (never slower than
    // the page). If it lagged behind, it would have to jump to its end when the scene scrolls away.
    if (sc.ps == null || !wasVis || PF.RM) sc.ps = raw;
    else {
      var span = Math.max(1, r.height - vh), maxStep = (1.4 * vh / span) * dt / 1000;
      var st = (raw - sc.ps) * (1 - Math.exp(-dt / 90));
      sc.ps += clamp(st, -maxStep, maxStep);
      if (raw === 1 || raw === 0) sc.ps += (raw - sc.ps) * (1 - Math.exp(-dt / 60));   // settle fully at the ends
    }
    sc.raw = raw; sc.p = sc.ps;
    sc.dist = r.bottom < 0 ? -r.bottom / vh : r.top > vh ? (r.top - vh) / vh : 0;
    if (sc.seq) { sc.seq.dist = sc.dist; if (sc.dist > 1.5 && sc.seq.bm && sc.seq.bm.size) sc.seq.clearBitmaps(); } // free memory far away
    if (!sc.vis) continue;
    // steps
    if (sc.steps.length) {
      var N = sc.steps.length, x = sc.p * N, si = Math.min(N - 1, Math.floor(x)), s = x - si;
      for (var j = 0; j < N; j++) {
        var v = 0;
        if (j === si) v = Math.min(si === 0 ? 1 : smooth(s / .22), si === N - 1 ? 1 : smooth((1 - s) / .16));
        setV(sc.steps[j], v);
      }
      if (si !== sc.step) { sc.step = si; sc.dots.forEach(function (d, k) { d.classList.toggle("on", k === si); }); if (sc.onStep) sc.onStep(si); }
      sc.local = s;
    }
    // scene reveals (staggered)
    var start = +(sc.el.dataset.rv || 0);
    for (j = 0; j < sc.rv.length; j++) {
      var el = sc.rv[j];
      if (sc.name === "hero") continue;
      setV(el, smooth((sc.p - start - el._k * .05) / .18));
    }
    if (sc.seq) sc.seq.draw(sc.seqP != null ? sc.seqP : sc.p);
    var hs = PF.hooks[sc.name]; if (hs) for (j = 0; j < hs.length; j++) hs[j](sc, dt);
  }
  for (i = 0; i < flowRv.length; i++) {
    var e = flowRv[i], rr = flowRects[i];
    if (rr.top > vh * 1.1 || rr.bottom < -vh * .2) continue;
    setV(e, smooth((vh * .94 - rr.top) / (vh * .3)));
  }
  var hs2 = PF.hooks.frame; if (hs2) for (i = 0; i < hs2.length; i++) hs2[i](dt);
  drawWire(dt);
  var d = document.documentElement;
  bar.style.transform = "scaleX(" + (scrollY / Math.max(1, d.scrollHeight - vh)).toFixed(4) + ")";
  Loader.pump();
}
var rT, lastRW = innerWidth;
addEventListener("resize", function () {
  clearTimeout(rT);
  rT = setTimeout(function () {
    // phone address bar: only the height moved; canvases are sized in svh, so skip the costly rebuilds
    if (PF.touch && innerWidth === lastRW) { measure(); return; }
    lastRW = innerWidth;
    var wasPhone = PF.phone; measure(); sizeWire();
    PF.scenes.forEach(function (sc) { if (sc.seq) { var t = sc.seq.pick(); if (t !== sc.seq.tier) { sc.seq.tier = t; sc.seq.ptr = 0; } sc.seq.drawn = -1; } });
    var hs = PF.hooks.resize; if (hs) hs.forEach(function (f) { f(wasPhone !== PF.phone); });
  }, 120);
});
// touch screens: the address bar changes the height while scrolling; that is not a real resize
PF.touch = matchMedia("(pointer: coarse)").matches;
PF.scrolling = false; var sT; addEventListener("scroll", function () { PF.scrolling = true; clearTimeout(sT); sT = setTimeout(function () { PF.scrolling = false; }, 220); }, { passive: true });
PF.start = function () { requestAnimationFrame(frame); };
})();
