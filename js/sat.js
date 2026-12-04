/* Three lines over real satellite terrain (MapLibre GL, loaded only when the reader gets close).
   Imagery: Sentinel-2 cloudless 2022 by EOX (CC BY-NC-SA 4.0). Terrain: Mapzen Terrain Tiles on AWS.
   Only the end points are known from the sources, so each route is drawn as an approximate straight line. */
(function () {
"use strict";
var PF = window.PF, clamp = PF.clamp, smooth = PF.smooth;
var ROUTES = {
  uz: { a: [67.28, 37.22], b: [68.71, 35.94], na: "Surkhan (approx.)", nb: "Pul-e-Khumri", river: { at: [67.42, 37.18], name: "Amu Darya" } },
  tj: { a: [69.07, 38.04], b: [68.86, 36.73], na: "Sangtuda", nb: "Kunduz", river: { at: [68.95, 37.22], name: "Panj" } },
  tm: { a: [61.83, 37.6], b: [62.2, 34.35], na: "Mary", nb: "Herat", river: null }
};
var TS = window.PF_T ? window.PF_T.sat : null;
if (TS) Object.keys(ROUTES).forEach(function (k) { ROUTES[k].na = TS[k][0]; ROUTES[k].nb = TS[k][1]; if (ROUTES[k].river) ROUTES[k].river.name = TS[k][2]; });
var frames = [].slice.call(document.querySelectorAll(".frame.sat")), map = null, box = null, loading = false, cur = null, ready = false, markers = [];

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpLL(A, B, t) { return [lerp(A[0], B[0], t), lerp(A[1], B[1], t)]; }
function bearing(A, B) {
  var r = Math.PI / 180, y = Math.sin((B[0] - A[0]) * r) * Math.cos(B[1] * r),
      x = Math.cos(A[1] * r) * Math.sin(B[1] * r) - Math.sin(A[1] * r) * Math.cos(B[1] * r) * Math.cos((B[0] - A[0]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function loadLib(cb) {
  if (window.maplibregl) return cb();
  if (loading) return; loading = true;
  var css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css"; document.head.appendChild(css);
  var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js"; s.onload = cb; document.head.appendChild(s);
}
function label(text, cls) { var el = document.createElement("div"); el.className = "satlbl " + (cls || ""); el.textContent = text; return el; }

function build() {
  box = document.createElement("div"); box.className = "satmap"; box.setAttribute("aria-hidden", "true");
  frames[0].insertBefore(box, frames[0].firstChild);
  map = new maplibregl.Map({
    container: box, interactive: false, attributionControl: false, fadeDuration: 0,
    pixelRatio: Math.min(devicePixelRatio || 1, PF.phone ? 1.25 : 1.35),   // sharp enough for satellite texture, far lighter on the GPU
    center: ROUTES.uz.a, zoom: 7.5, pitch: 55, bearing: 150, maxPitch: 75,
    style: {
      version: 8,
      sources: {
        s2: { type: "raster", tileSize: 256, maxzoom: 13, tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2022_3857/default/g/{z}/{y}/{x}.jpg"] },
        dem: { type: "raster-dem", tileSize: 256, maxzoom: 10, encoding: "terrarium", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"] },
        route: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        full: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        head: { type: "geojson", data: { type: "FeatureCollection", features: [] } }
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#05070c" } },
        // night grade on the daylight mosaic, so it sits with the rest of the site
        { id: "s2", type: "raster", source: "s2", paint: { "raster-brightness-max": 0.74, "raster-saturation": -0.3, "raster-contrast": 0.12 } },
        { id: "full", type: "line", source: "full", paint: { "line-color": "#eaf4ff", "line-opacity": 0.45, "line-width": 1.4, "line-dasharray": [2, 3] } },
        { id: "glow", type: "line", source: "route", layout: { "line-cap": "round" }, paint: { "line-color": "#ff8a3d", "line-width": 12, "line-blur": 8, "line-opacity": 0.55 } },
        { id: "core", type: "line", source: "route", layout: { "line-cap": "round" }, paint: { "line-color": "#ffd2a8", "line-width": 3 } },
        { id: "headglow", type: "circle", source: "head", paint: { "circle-radius": 18, "circle-color": "#ff8a3d", "circle-blur": 1, "circle-opacity": 0.8 } },
        { id: "headcore", type: "circle", source: "head", paint: { "circle-radius": 4, "circle-color": "#ffffff" } }
      ]
    }
  });
  map.on("load", function () {
    map.setTerrain({ source: "dem", exaggeration: 2 });
    try { map.setSky({ "sky-color": "#0b1424", "horizon-color": "#1b2b47", "fog-color": "#0a1222", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.7, "fog-ground-blend": 0.35 }); } catch (e) {}
    ready = true;
    if (cur) { setRoute(cur, true); frame(cur, 0); }
  });
}
function setRoute(key, force) {
  if (!map || (key === cur && !force)) return;
  cur = key;
  var fr = frames.filter(function (f) { return f.dataset.route === key; })[0];
  if (box.parentNode !== fr) { fr.insertBefore(box, fr.firstChild); map.resize(); }
  if (!ready) return;
  var R = ROUTES[key];
  map.getSource("full").setData({ type: "Feature", geometry: { type: "LineString", coordinates: [R.a, R.b] } });
  markers.forEach(function (m) { m.remove(); }); markers = [];
  markers.push(new maplibregl.Marker({ element: label(R.na, "end"), anchor: "bottom" }).setLngLat(R.a).addTo(map));
  markers.push(new maplibregl.Marker({ element: label(R.nb, "end"), anchor: "bottom" }).setLngLat(R.b).addTo(map));
  if (R.river) markers.push(new maplibregl.Marker({ element: label(R.river.name, "riv"), anchor: "center" }).setLngLat(R.river.at).addTo(map));
}
// scroll → camera: wide view, then follow the head of the line, then settle over the Afghan end
function frame(key, p) {
  if (!ready || cur !== key) return;
  var R = ROUTES[key], br = bearing(R.a, R.b), mid = lerpLL(R.a, R.b, .5);
  var t = smooth((p - .12) / .7), head = lerpLL(R.a, R.b, t);
  if (Math.abs(t - (frame.lt == null ? -1 : frame.lt)) < 1e-4 && frame.lk === key) { /* same line length */ } else { frame.lt = t; frame.lk = key; map.getSource("route").setData({ type: "Feature", geometry: { type: "LineString", coordinates: [R.a, t > .001 ? head : lerpLL(R.a, R.b, .001)] } });
  map.getSource("head").setData({ type: "Feature", geometry: { type: "Point", coordinates: head } }); }
  var span = Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1]), zWide = Math.max(7, (PF.phone ? 7.1 : 7.6) - Math.log2(span / 1.6)), zNear = PF.phone ? 8.8 : 9.3;   // a lower horizon loads far fewer tiles
  var w = 1 - smooth(p / .18) + smooth((p - .86) / .14);               // 1 = wide, 0 = close
  w = clamp(w, 0, 1);
  var behind = lerpLL(head, R.a, .12 * (1 - w));                         // camera looks a little behind the head
  var center = [lerp(behind[0], mid[0], w), lerp(behind[1], mid[1], w)];
  var cam = [center[0], center[1], lerp(zNear, zWide, w), lerp(62, 46, w), br - 18 + 18 * w], lc = frame.lc;
  if (lc && Math.abs(cam[0] - lc[0]) < 1e-5 && Math.abs(cam[1] - lc[1]) < 1e-5 && Math.abs(cam[2] - lc[2]) < 1e-4 && Math.abs(cam[4] - lc[4]) < .01) return;
  frame.lc = cam;
  map.jumpTo({ center: [cam[0], cam[1]], zoom: cam[2], pitch: cam[3], bearing: cam[4] });
}
// keep the map in the line that is on screen
["uz", "tj", "tm"].forEach(function (key) {
  PF.on(key, function (sc) {
    if (!map) return;
    if (cur !== key && sc.rect.top < PF.vh * .6 && sc.rect.bottom > PF.vh * .4) setRoute(key);
    if (cur === key) frame(key, sc.p);
  });
});
// start loading a screen and a half before the first line
PF.on("frame", function () {
  if (map || loading) return;
  var first = PF.byName.uz; if (first && first.dist < 3) loadLib(function () { if (!map) { build(); setRoute("uz", true); } });
});
PF.on("resize", function () { if (map) map.resize(); });
})();

/* Warm-up (desktop only): while one line is on screen, quietly fetch the satellite and terrain tiles the next
   line's camera will need, so the browser cache already has them when the reader arrives. */
(function () {
  var PF = window.PF; if (!PF || PF.phone) return;
  var S2 = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2022_3857/default/g/{z}/{y}/{x}.jpg",
      DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
  var R = { uz: [[67.28, 37.22], [68.71, 35.94]], tj: [[69.07, 38.04], [68.86, 36.73]], tm: [[61.83, 37.6], [62.2, 34.35]] };
  var done = {}, queue = [], active = 0;
  function tx(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
  function ty(lat, z) { var r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z)); }
  function add(tpl, z, x, y) { var u = tpl.replace("{z}", z).replace("{x}", x).replace("{y}", y); if (!done[u]) { done[u] = 1; queue.push(u); } }
  function plan(key) {
    if (done["route:" + key]) return; done["route:" + key] = 1;
    var a = R[key][0], b = R[key][1];
    for (var i = 0; i <= 8; i++) {
      var t = i / 8, lon = a[0] + (b[0] - a[0]) * t, lat = a[1] + (b[1] - a[1]) * t;
      [8, 9].forEach(function (z) { var X = tx(lon, z), Y = ty(lat, z); for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) add(S2, z, X + dx, Y + dy); });
      [8, 9, 10].forEach(function (z) { add(DEM, z, tx(lon, z), ty(lat, z)); });
    }
    pump();
  }
  function pump() {
    while (active < 4 && queue.length) {
      var u = queue.shift(); active++;
      fetch(u, { mode: "cors", credentials: "omit", priority: "low" }).catch(function () {}).then(function () { active--; (window.requestIdleCallback || setTimeout)(pump); });
    }
  }
  var NEXT = { uz: "tj", tj: "tm" };
  ["uz", "tj"].forEach(function (k) { PF.on(k, function (sc) { if (sc.p > .05) plan(NEXT[k]); }); });
  PF.on("frame", function () { var f = PF.byName.uz; if (f && f.dist < 3) plan("uz"); });
})();
