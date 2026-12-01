/* Section behaviour: hero, counters, lines, gaps, winter, card, clock, finale. */
(function () {
"use strict";
var PF = window.PF, clamp = PF.clamp, smooth = PF.smooth, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

/* ---------- data (from the research; numbers carry sources in the HTML) ---------- */
var C = { ok: "var(--ok)", part: "var(--part)", nd: "var(--nd)", no: "var(--no)" };
var N = { ok: "Confirmed", part: "Conditional", nd: "Insufficient data", no: "Not ready" };
var QS = ["Power", "Line", "Contract", "Payment", "Follow-up"];
var Q = ["Extra power to sell?", "Line ready?", "Contract?", "Payment safe?", "Problems followed?"];
var QN = ["Is there extra electricity to sell?", "Is the power line ready?", "Is there a contract?", "Is payment safe?", "Is someone following the problems?"];
var LINES = PF.LINES = [
  { t: "Surkhan → Pul-e-Khumri", r: "Uzbekistan → Afghanistan", st: ["nd", "no", "part", "part", "nd"],
    n: ["No public numbers for winter", "Still being built; August 2027 is a projection", "2019 contract; terms for new power not public", "Paid on time now; new deals need bank checks", "Nobody keeps a list of problems"] },
  { t: "Sangtuda → Kunduz", r: "Tajikistan → Afghanistan", st: ["nd", "part", "part", "nd", "nd"],
    n: ["Sells mostly in summer; no monthly numbers", "Power flowed in 2025; line limits not checked", "Trade exists; contract details not checked", "Payment terms are not public", "No list of problems"] },
  { t: "Mary → Herat", r: "Turkmenistan → Afghanistan · TAP", st: ["nd", "no", "part", "nd", "nd"],
    n: ["No public export volumes", "No finish date; TAP not built yet", "Roadmap and talks; no contract seen", "Payment terms are not public", "No list of problems"] }];
PF.DATA = { C: C, N: N, QS: QS, Q: Q, QN: QN };

/* ---------- lamps under each line ---------- */
$$(".lamps").forEach(function (l) {
  l.innerHTML = l.dataset.st.split(",").map(function (s, i) {
    return '<div class="lamp" style="--c:' + C[s] + '"><i></i>' + QS[i] + '<em>' + N[s] + '</em></div>';
  }).join("");
});

/* ---------- card: board (desktop) and swipe cards (phone/tablet) ---------- */
$("#board").innerHTML = '<div class="h" role="columnheader">Five questions<span>A to E, from power to follow-up</span></div>' +
  LINES.map(function (L) { return '<div class="h" role="columnheader">' + L.t + '<span>' + L.r + '</span></div>'; }).join("") +
  QN.map(function (q, i) {
    return '<div class="qh" role="rowheader">' + "ABCDE"[i] + " · " + Q[i] + "<span>" + q + "</span></div>" +
      LINES.map(function (L) { var s = L.st[i]; return '<div class="c" role="cell" data-r="' + i + '" style="--c:' + C[s] + '"><i></i><b>' + N[s] + "</b><span>" + L.n[i] + "</span></div>"; }).join("");
  }).join("");
$("#cards").innerHTML = LINES.map(function (L) {
  return '<div class="cd"><h3>' + L.t + '</h3><div class="r">' + L.r + "</div>" + L.st.map(function (s, i) {
    return '<div class="q" style="--c:' + C[s] + '"><i></i><b>' + "ABCDE"[i] + " · " + Q[i] + " " + N[s] + "</b><span>" + L.n[i] + "</span></div>";
  }).join("") + "</div>";
}).join("");
// cells light row by row as the board scrolls through the screen
var cells = $$("#board .c");
PF.on("frame", function () {
  var b = $("#board"); if (!b.offsetParent) return;
  var r = b.getBoundingClientRect(); if (r.top > PF.vh || r.bottom < 0) return;
  var k = clamp((PF.vh * .85 - r.top) / (r.height * .9), 0, 1) * 5;
  cells.forEach(function (c) { var on = +c.dataset.r < k; if (on !== c._on) { c._on = on; c.classList.toggle("lit", on); } });
});

/* ---------- hero: words arrive from blur, scroll blurs them out again ---------- */
var hh = $("#hh"), t0 = performance.now();
hh.innerHTML = hh.textContent.trim().split(/\s+/).map(function (w) { return '<span class="w">' + w + "</span>"; }).join(" ");
var words = $$("#hh .w"), heroRv = PF.byName.hero.rv;
words.forEach(function (w) { w._v = -1; });
PF.on("hero", function (sc) {
  var t = performance.now() - t0, out = 1 - smooth((sc.p - .66) / .32);
  words.forEach(function (w, k) {
    var v = (PF.RM ? 1 : smooth((t - 150 - k * 110) / 900)) * out;
    if (Math.abs(v - w._v) < .004) return; w._v = v;
    w.style.opacity = (.04 + .96 * v).toFixed(3);
    w.style.filter = v > .995 ? "none" : "blur(" + ((1 - v) * 16).toFixed(1) + "px)";
  });
  heroRv.forEach(function (el, k) { PF.setV(el, (PF.RM ? 1 : smooth((t - 700 - k * 160) / 900)) * out); });
});

/* ---------- counters on the map steps ---------- */
var tweens = [];
function countUp(el) {
  if (PF.RM) return;
  var raw = el._raw || (el._raw = el.textContent), m = raw.match(/^([\d,.]+)(.*)$/); if (!m) return;
  var end = parseFloat(m[1].replace(/,/g, "")), dec = (m[1].split(".")[1] || "").length;
  tweens.push({ t0: performance.now(), d: 1100, el: el, raw: raw, f: function (k) { el.textContent = (end * k).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[2]; } });
}
// time-based, so the final number is always the exact sourced value
PF.on("frame", function () {
  var now = performance.now();
  for (var i = tweens.length - 1; i >= 0; i--) { var w = tweens[i], k = clamp((now - w.t0) / w.d, 0, 1); if (k >= 1) { w.el.textContent = w.raw; tweens.splice(i, 1); } else w.f(1 - Math.pow(1 - k, 3)); }
});
PF.byName.map.onStep = function (i) { var n = PF.byName.map.steps[i].querySelector("[data-count]"); if (n) countUp(n); };

/* ---------- gaps: headline behind the tower, tower rises ---------- */
var gt = $(".gtext"), gw = $(".gtower");
PF.on("gaps", function (sc) {
  var p = sc.p;
  gw.style.transform = "translate3d(-50%," + ((1 - p) * 14 - 6).toFixed(2) + "%,0)";
  gt.style.transform = "translate3d(0,calc(-50% + " + ((.5 - p) * 60).toFixed(1) + "px),0)";
  var v = smooth(p / .3); gt.style.opacity = (.1 + .9 * v).toFixed(3); gt.style.filter = v > .995 ? "none" : "blur(" + ((1 - v) * 18).toFixed(1) + "px)";
});

/* ---------- winter: slow drift, months light, snow ---------- */
var wimg = $(".wimg"), wam = document.createElement("canvas"); wam.className = "amb"; wam.width = 18; wam.height = 32; wimg.parentNode.insertBefore(wam, wimg);
function wAmb() { if (wimg.naturalWidth) PF.ambient(wam.getContext("2d"), wimg, wimg.naturalWidth, wimg.naturalHeight); }
if (wimg.complete) wAmb(); else wimg.addEventListener("load", wAmb);
var months = $$("#months i"), snow = $("#snow"), sx = snow.getContext("2d"), flakes = [];
function sizeSnow() {
  var r = snow.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
  snow.width = Math.max(1, Math.round(r.width * d)); snow.height = Math.max(1, Math.round(r.height * d)); snow._d = d;
  flakes = []; var n = PF.phone ? 0 : 150;
  for (var i = 0; i < n; i++) flakes.push({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .9, s: Math.random() * 6.28 });
}
sizeSnow(); PF.on("resize", sizeSnow);
PF.on("winter", function (sc, dt) {
  wimg.style.transform = "translate3d(0," + ((.5 - sc.p) * 5).toFixed(2) + "%,0)";
  var lit = Math.round(clamp((sc.p - .08) / .45, 0, 1) * 6);
  months.forEach(function (m, i) { var on = i >= 3 && i <= 8 && i - 3 < lit; if (on !== m._on) { m._on = on; m.classList.toggle("on", on); } });
  if (!flakes.length || PF.RM) return;
  var W = snow.width, H = snow.height, d = snow._d;
  sx.clearRect(0, 0, W, H); sx.fillStyle = "rgba(235,242,255,.8)";
  flakes.forEach(function (f) {
    f.y += f.z * dt * .00006; f.s += dt * .001; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
    var x = (f.x + Math.sin(f.s) * .006) * W, y = f.y * H, r = f.z * 1.6 * d;
    sx.globalAlpha = .35 + f.z * .5; sx.beginPath(); sx.arc(x, y, r, 0, 6.283); sx.fill();
  });
  sx.globalAlpha = 1;
});

/* ---------- clock: working days count up, the question climbs ---------- */
var dayEl = $("#day"), qtok = $("#qtok"), ladder = $$("#ladder li"), lastLv = -1, lastDay = -1;
var MSG = ["", "“When will the Surkhan line be ready?” sent to the Ministry of Energy of Uzbekistan.", "No reply in 7 working days: a polite reminder goes to the same office.", "No reply in 14 days: the working group takes the question.", "No reply in 30 days: it is on the energy ministers’ table."];
var ANS = "<b>Answered after the ministers stepped in:</b> “still being built; August 2027 restated as a projection.” The card updates: the line stays red, now with an official source.";
PF.on("clock", function (sc) {
  var c = clamp((sc.p - .04) / .9, 0, 1), day = Math.round(c * 34), lv = day >= 30 ? 4 : day >= 14 ? 3 : day >= 7 ? 2 : 1, ans = c > .97;
  if (day !== lastDay) { lastDay = day; dayEl.textContent = day; }
  var key = ans ? 9 : lv; if (key === lastLv) return; lastLv = key;
  ladder.forEach(function (li) { var l = +li.dataset.l; li.classList.toggle("here", !ans && l === lv); li.classList.toggle("done", ans && l === 4); });
  qtok.innerHTML = ans ? ANS : MSG[lv];
});

/* ---------- finale: the current reaches the bulb and it lights ---------- */
var fin = PF.byName.finale, sock = $(".socket"), fframe = $(".finale .frame");
fin.el.dataset.rv = ".3";
function placeSocket() {
  var fw = fframe.clientWidth, fh = fframe.clientHeight;
  if (PF.phone) { sock.style.left = (fw / 2 - 7) + "px"; sock.style.top = "60px"; return; }
  var dw = Math.max(fw, fh * 16 / 9), x = (fw - dw) / 2 + .46 * dw;
  sock.style.left = (x - 8) + "px"; sock.style.top = (PF.vh * .07) + "px";
}
placeSocket(); PF.on("resize", placeSocket);
PF.on("finale", function (sc) { sc.seqP = clamp(sc.p / .75, 0, 1); });
PF.byName.hero.seqP = 0;
// hero: the bulb flickers on and burns bright within the first part of the scroll
PF.on("hero", function (sc) {
  var q = clamp(sc.p / .78, 0, 1), f;
  if (q < .15) f = q / .15 * 10; else if (q < .7) f = 10 + (q - .15) / .55 * 30; else f = 40 + (q - .7) / .3 * 55;
  sc.seqP = f / 95;
});

/* ---------- the three line films play by themselves while on screen ---------- */
$$("video.lv").forEach(function (v) {
  function tierV() { return PF.phone ? "m" : (PF.vw * PF.dpr > 2100 ? "d" : "s"); }
  function setSrc() {
    var t = tierV(); if (v._t === t) return; v._t = t;
    v.poster = "seq/" + v.dataset.v + "/" + t + "/001.webp";
    var playing = !v.paused; v.src = "video/" + v.dataset.v + "-" + t + ".mp4"; if (playing) v.play().catch(function () {});
  }
  setSrc(); PF.on("resize", setSrc);
  // phone: soft ambient colour from the film behind it, refreshed ~8 times a second while playing
  var am = document.createElement("canvas"); am.className = "amb"; am.width = 18; am.height = 32; am.setAttribute("aria-hidden", "true");
  v.parentNode.insertBefore(am, v); var actx = am.getContext("2d"), lastA = 0;
  PF.on("frame", function () {
    if (!PF.phone || v.readyState < 2) return; var now = performance.now();
    if (now - lastA < 120 || (v.paused && v._amb)) return; lastA = now; v._amb = 1;
    PF.ambient(actx, v, v.videoWidth, v.videoHeight);
  });
  if (PF.RM) return;                                   // reduced motion: keep the still poster
  new IntersectionObserver(function (e) {
    if (e[0].isIntersecting) { v.preload = "auto"; v.play().catch(function () {}); } else v.pause();
  }, { threshold: 0.15 }).observe(v);
  // start downloading the next film a screen early
  new IntersectionObserver(function (e) { if (e[0].isIntersecting && v.preload !== "auto") { v.preload = "auto"; v.load(); } }, { rootMargin: "120% 0px" }).observe(v);
});

PF.start();
})();
