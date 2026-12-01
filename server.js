// Kichik lokal server: node server.js [port]
const http = require("http"), fs = require("fs"), path = require("path");
const root = __dirname, port = +process.argv[2] || 5180;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml", ".mp4": "video/mp4" };
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) { res.writeHead(404); return res.end("404"); }
    const type = T[path.extname(f)] || "application/octet-stream", cache = /\.(webp|jpg|png|mp4)$/.test(f) ? "public, max-age=86400" : "no-cache";
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (m) { // video needs byte ranges for seeking and looping
      const a = m[1] ? +m[1] : 0, b = m[2] ? Math.min(+m[2], s.size - 1) : s.size - 1;
      res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${a}-${b}/${s.size}`, "Accept-Ranges": "bytes", "Content-Length": b - a + 1, "Cache-Control": cache });
      return fs.createReadStream(f, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": s.size, "Accept-Ranges": "bytes", "Cache-Control": cache });
    fs.createReadStream(f).pipe(res);
  });
}).listen(port, () => console.log("Power for Afghanistan: http://localhost:" + port));
