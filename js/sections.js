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
// Russian page: same statuses and sources, translated words
var TT = window.PF_T;
if (TT) { N = TT.N; QS = TT.QS; Q = TT.Q; QN = TT.QN; LINES.forEach(function (L, i) { L.t = TT.LINES[i].t; L.r = TT.LINES[i].r; L.n = TT.LINES[i].n; }); }
PF.DATA = { C: C, N: N, QS: QS, Q: Q, QN: QN };
// evidence behind every cell, from the paper: §7.1 (Uzbek line), §7.2 (Tajik line), §3.5 (TAP)
var EV = PF.EV = [
  { sec: "§7.1", c: [
    ["Uzbekistan is the current supplier, but no monthly firm export surplus for this new corridor was provided.", "A 12-month verified balance.", "[6, 7]"],
    ["A 500 kV line is planned and under construction. Completion was announced for Q1 2027 and later reported for August 2027; the ADB grant was 91% contracted with no disbursements (10 August 2026). No commissioning certificate or certified transfer capability was reviewed.", "Engineering acceptance and available transfer capacity.", "[24, 43, 44, 45]"],
    ["The 2017 agreement creates a working group (Art. 3) and leaves tariff and volume to separate agreements (Art. 9). A 10-year supply contract dates from 2019; a 2026 supply agreement was announced in November 2025.", "Verify the current parties, scope and approval clauses.", "[5, 6, 46]"],
    ["Uzbekistan's Minister of Energy said in October 2025 that payments arrive on time. OFAC General License 20 may authorise some transactions with DABS, with exclusions. Settlement terms for new volumes and a fallback channel were not reviewed.", "Bank and sanctions review for new volumes, and a fallback channel.", "[47, 48, 12]"],
    ["Public reports describe implementation meetings, but there is no verified, up-to-date list of open commitments and their owners.", "A source-based register, confirmed by the parties.", "[6]"]] },
  { sec: "§7.2", c: [
    ["There is no monthly firm-balance evidence. More than 90% of Tajikistan's 2025 exports took place in April–September.", "A monthly firm balance, especially for winter.", "[8]"],
    ["Actual transfers to Afghanistan in 2025 are documented, but forward transfer limits are not certified.", "Certified forward transfer limits.", "[8, 9]"],
    ["Trade relationships are documented, but the current contract clauses were not reviewed.", "Review of the current contract clauses.", ""],
    ["Settlement conditions are not publicly established.", "Published or verified settlement terms.", ""],
    ["A document trace could be prepared, but there is no independently verified live issues log.", "An issues log kept by the parties.", ""]] },
  { sec: "§3.5", c: [
    ["No official export volumes are published.", "Published or shared export volumes.", ""],
    ["No completion date or commissioning record has been published for the TAP line.", "A completion date and a commissioning record.", "[49, 51]"],
    ["A roadmap (January 2025) and technical talks on a 500 kV line (September 2026) are documented; operative contracts were not reviewed.", "The operative contracts.", "[50, 49, 51]"],
    ["No settlement terms are published.", "Published or verified settlement terms.", ""],
    ["There is not enough data on who follows the open problems.", "An issues register.", ""]] }];

/* ---------- card: board (desktop) and swipe cards (phone/tablet) ---------- */
$("#board").innerHTML = '<div class="h" role="columnheader">' + (TT ? TT.board.five : "Five questions") + '<span>' + (TT ? TT.board.az : "A to E, from power to follow-up") + '</span></div>' +
  LINES.map(function (L) { return '<div class="h" role="columnheader">' + L.t + '<span>' + L.r + '</span></div>'; }).join("") +
  QN.map(function (q, i) {
    return '<div class="qh" role="rowheader">' + "ABCDE"[i] + " · " + Q[i] + "<span>" + q + "</span></div>" +
      LINES.map(function (L) { var s = L.st[i]; return '<div class="c" role="cell" data-r="' + i + '" data-l="' + LINES.indexOf(L) + '" tabindex="0" style="--c:' + C[s] + '"><i></i><b>' + N[s] + "</b><span>" + L.n[i] + '</span><em class="more">' + (PF.T ? PF.T.ev : "Evidence") + " →</em></div>"; }).join("");
  }).join("");
$("#cards").innerHTML = LINES.map(function (L) {
  return '<div class="cd"><h3>' + L.t + '</h3><div class="r">' + L.r + "</div>" + L.st.map(function (s, i) {
    return '<div class="q" tabindex="0" data-r="' + i + '" data-l="' + LINES.indexOf(L) + '" style="--c:' + C[s] + '"><i></i><b>' + "ABCDE"[i] + " · " + Q[i] + " " + N[s] + "</b><span>" + L.n[i] + "</span></div>";
  }).join("") + "</div>";
}).join("");
// evidence panel: what the documents show, what is still needed, and the sources
var ev = document.getElementById("ev"), evLast = null;
function openEv(li, qi) {
  var L = LINES[li], s = L.st[qi], E = EV[li].c[qi];
  if (TT) E = [TT.EV[li][qi][0], TT.EV[li][qi][1], E[2]];
  ev.querySelector(".ev-line").textContent = L.t + " · " + L.r;
  ev.querySelector(".ev-q").textContent = "ABCDE"[qi] + " · " + QN[qi];
  var st = ev.querySelector(".ev-st"); st.textContent = N[s]; st.style.setProperty("--c", C[s]);
  ev.querySelector(".ev-what").textContent = E[0];
  ev.querySelector(".ev-need").textContent = E[1];
  var src = ev.querySelector(".ev-src"); src.innerHTML = "";
  (E[2] ? E[2].replace(/[\[\]\s]/g, "").split(",") : []).forEach(function (k) {
    var r = (window.PF_REFS || {})[k]; if (!r) return;
    var item = document.createElement("li"), b = document.createElement("b"); b.textContent = "[" + k + "] "; item.appendChild(b);
    item.appendChild(document.createTextNode(r.text + " "));
    if (r.url) { var a = document.createElement("a"); a.href = r.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "link"; item.appendChild(a); }
    src.appendChild(item);
  });
  var sec = document.createElement("li"); sec.className = "ev-sec"; sec.textContent = (PF.T ? PF.T.assess : "Assessment: research paper") + " " + EV[li].sec; src.appendChild(sec);
  evLast = document.activeElement; ev.hidden = false;
  requestAnimationFrame(function () { ev.classList.add("open"); ev.querySelector(".ev-close").focus(); });
}
function closeEv() { ev.classList.remove("open"); setTimeout(function () { ev.hidden = true; }, 250); if (evLast && evLast.focus) evLast.focus(); }
document.addEventListener("click", function (e) {
  var c = e.target.closest && e.target.closest("#board .c, #cards .q"); if (c) { openEv(+c.dataset.l, +c.dataset.r); return; }
  if (!ev.hidden && (e.target === ev || (e.target.closest && e.target.closest(".ev-close")))) closeEv();
});
document.addEventListener("keydown", function (e) {
  if (!ev.hidden && e.key === "Escape") { closeEv(); return; }
  var c = e.target.closest && e.target.closest("#board .c, #cards .q");
  if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); openEv(+c.dataset.l, +c.dataset.r); }
}, true);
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
  flakes = []; var n = PF.phone ? 55 : 150;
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
var MSG = TT ? TT.clock.msg : ["", "“Current construction schedule, and why did completion move from Q1 2027 to August 2027?” sent to the Ministry of Energy of Uzbekistan.", "No reply in 7 working days: a reminder goes to the same office.", "No reply after 14 days: the working group discusses the entry.", "Open after 30 days: it goes on the energy ministers’ agenda (L2)."];
var ANS = TT ? TT.clock.ans : "<b>For example:</b> if the ministry sends a confirmed schedule within 14 days, the entry closes. Check B stays Not ready (the line is still being built) but now has a confirmed date. Entries still open after 30 days, such as winter export volumes and the ADB grant, go to the ministers before the next season.";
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
if (TT) CH.forEach(function (c, i) { c[1] = TT.rail[i]; });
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

/* QR code for the site address, made in the page when the reader gets near (library loads only then) */
(function () {
  var URL_ = "https://resdima.github.io/power-for-afghanistan/", box = document.getElementById("qr"), made = false;
  if (!box) return;
  function make() {
    if (made) return; made = true;
    var s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
    s.onload = function () {
      var q = qrcode(0, "M"); q.addData(URL_); q.make();
      var n = q.getModuleCount(), m = 4, cell = 1, size = n + m * 2, path = "";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) path += "M" + (c + m) + " " + (r + m) + "h1v1h-1z";
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="' + path + '" fill="#05070c"/></svg>';
      box.innerHTML = svg;
      function save(blob, name) { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
      document.getElementById("qrsvg").onclick = function () { save(new Blob([svg], { type: "image/svg+xml" }), "power-for-afghanistan-qr.svg"); };
      document.getElementById("qrpng").onclick = function () {
        var px = 1200, k = px / size, cv = document.createElement("canvas"); cv.width = cv.height = px; var g = cv.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, px, px); g.fillStyle = "#05070c";
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(Math.floor((c + m) * k), Math.floor((r + m) * k), Math.ceil(k), Math.ceil(k));
        cv.toBlob(function (b) { save(b, "power-for-afghanistan-qr.png"); });
      };
    };
    document.head.appendChild(s);
  }
  new IntersectionObserver(function (e) { if (e[0].isIntersecting) make(); }, { rootMargin: "100% 0px" }).observe(box);
})();
