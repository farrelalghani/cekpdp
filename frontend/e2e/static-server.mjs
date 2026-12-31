import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";

const PORT = Number(process.env.PORT || 4173);
const OUT_DIR = resolve(process.cwd(), "out");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  let filePath = join(OUT_DIR, decodeURIComponent(urlPath));

  if (!filePath.startsWith(OUT_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, "index.html");
  } else if (!existsSync(filePath)) {
    const withIndex = join(filePath, "index.html");
    const withHtml = `${filePath}.html`;
    if (existsSync(withIndex)) {
      filePath = withIndex;
    } else if (existsSync(withHtml)) {
      filePath = withHtml;
    } else {
      filePath = join(OUT_DIR, "404.html");
    }
  }

  if (!existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = extname(filePath);
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Static test server listening on http://127.0.0.1:${PORT}`);
});
