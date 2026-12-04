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
var snow = $("#snow"), sx = snow.getContext("2d"), flakes = [];
function sizeSnow() {
  var r = snow.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
  snow.width = Math.max(1, Math.round(r.width * d)); snow.height = Math.max(1, Math.round(r.height * d)); snow._d = d;
  flakes = []; var n = PF.phone ? 0 : 150;
  for (var i = 0; i < n; i++) flakes.push({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .9, s: Math.random() * 6.28 });
}
sizeSnow(); PF.on("resize", sizeSnow);
PF.on("winter", function (sc, dt) {
  wimg.style.transform = "translate3d(0," + ((.5 - sc.p) * 5).toFixed(2) + "%,0)";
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
var MSG = ["", "“Current construction schedule, and why did completion move from Q1 2027 to August 2027?” sent to the Ministry of Energy of Uzbekistan.", "No reply in 7 working days: a reminder goes to the same office.", "No reply after 14 days: the working group discusses the entry.", "Open after 30 days: it goes on the energy ministers’ agenda (L2)."];
var ANS = "<b>For example:</b> if the ministry sends a confirmed schedule within 14 days, the entry closes. Check B stays Not ready (the line is still being built) but now has a confirmed date. Entries still open after 30 days, such as winter export volumes and the ADB grant, go to the ministers before the next season.";
PF.on("clock", function (sc) {
  var c = clamp((sc.p - .03) / .88, 0, 1), day = Math.round(c * 30), lv = day >= 30 ? 4 : day >= 14 ? 3 : day >= 7 ? 2 : 1, ans = sc.p > .93;
  if (day !== lastDay) { lastDay = day; dayEl.textContent = day; }
  var key = ans ? 9 : lv; if (key === lastLv) return; lastLv = key;
  ladder.forEach(function (li) { var l = +li.dataset.l; li.classList.toggle("here", ans ? l === 4 : l === lv); });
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
  // linear: scroll distance maps 1:1 to film time, so the bulb never speeds up or slows down by itself
  sc.seqP = clamp(sc.p / .85, 0, 1);
});

/* ---------- each line's main problem, moving with the scroll ---------- */
function setK(el, k) { if (el && Math.abs(k - (el._k || -1)) > .003) { el._k = k; el.style.setProperty("--k", k.toFixed(3)); } }
var probUZ = $("[data-prob=uz]"), probTM = $("[data-prob=tm]"), tjMonths = $$("[data-prob=tj] .months i"), tmCells = $$("[data-prob=tm] .nd-grid i");
PF.on("uz", function (sc) { setK(probUZ, smooth((sc.p - .12) / .6)); });              // the finish date slides from Q1 to August 2027
PF.on("tj", function (sc) {                                                            // export months light up one by one
  var lit = Math.round(clamp((sc.p - .1) / .65, 0, 1) * 6);
  tjMonths.forEach(function (m, i) { var on = i >= 3 && i <= 8 && i - 3 < lit; if (on !== m._on) { m._on = on; m.classList.toggle("on", on); } });
});
PF.on("tm", function (sc) {                                                            // the cells stay empty: a question mark per month
  var k = clamp((sc.p - .1) / .65, 0, 1) * 12; setK(probTM, smooth((sc.p - .1) / .65));
  tmCells.forEach(function (c, i) { var on = i < k; if (on !== c._on) { c._on = on; c.classList.toggle("on", on); } });
});

/* ---------- sources: every [number] links to the paper's reference list ---------- */
var REFS = window.PF_REFS || {}, list = $("#reflist"), keys = Object.keys(REFS).sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
list.innerHTML = keys.map(function (k) {
  var r = REFS[k], t = r.text.replace(/[<>&]/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]; });
  return "<li id=\"ref-" + k + "\" value=\"" + parseInt(k, 10) + "\"><span class=\"rn\">[" + k + "]</span> " + t + (r.url ? " <a href=\"" + r.url + "\" target=\"_blank\" rel=\"noopener\">link</a>" : "") + "</li>";
}).join("");
$("#srcn").textContent = "(" + keys.length + ")";
$$("sup.s").forEach(function (sup) {
  sup.innerHTML = sup.innerHTML.replace(/\[([\d.,\s]+)\]/g, function (m, inner) {
    return "[" + inner.split(",").map(function (x) { var k = x.trim(); return REFS[k] ? "<a href=\"#ref-" + k + "\" class=\"rl\">" + k + "</a>" : k; }).join(", ") + "]";
  });
});
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a.rl"); if (!a) return;
  var li = document.querySelector(a.getAttribute("href")); $("#srcd").open = true;
  e.preventDefault(); e.stopPropagation();
  $$(".reflist li.hit").forEach(function (x) { x.classList.remove("hit"); }); li.classList.add("hit");
  if (PF.lenis) PF.lenis.scrollTo(li.getBoundingClientRect().top + scrollY - PF.vh * .3, { duration: 1.4 }); else li.scrollIntoView({ block: "center" });
}, true);

/* ---------- chapter rail (desktop): where you are in the story ---------- */
var CH = [["top", "Start"], ["map", "Region"], ["gaps", "Gaps"], ["lines", "Three lines"], ["model", "3D line"], ["winter", "Winter"], ["card", "The card"], ["clock", "The rule"], ["next", "Next step"], ["sources", "Sources"]];
var rail = $("#rail"), chEls = CH.map(function (c) { return document.getElementById(c[0]); });
rail.innerHTML = CH.map(function (c) { return "<li><a href=\"#" + c[0] + "\" tabindex=\"-1\"><i></i><span>" + c[1] + "</span></a></li>"; }).join("");
var railLis = $$("li", rail), curCh = -1;
var railTick = 0;
PF.on("frame", function () {
  if (++railTick % 8) return;
  var y = PF.vh * .4, k = 0;
  for (var i = 0; i < chEls.length; i++) if (chEls[i] && chEls[i].getBoundingClientRect().top <= y) k = i;
  if (k !== curCh) { curCh = k; railLis.forEach(function (li, j) { li.classList.toggle("on", j === k); li.classList.toggle("past", j < k); }); }
});

PF.start();
})();
