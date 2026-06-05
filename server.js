const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const { sendJson } = require("./api/_shared");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const routes = {
  "/api/config": require("./api/config"),
  "/api/unlock": require("./api/unlock"),
  "/api/login": require("./api/login"),
  "/api/me": require("./api/me"),
  "/api/events": require("./api/events")
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function sendStatic(res, status, body, contentType) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store"
  });
  res.end(body);
}

async function handleApi(req, res, url) {
  if (routes[url.pathname]) {
    await routes[url.pathname](req, res);
    return;
  }

  const eventMatch = url.pathname.match(/^\/api\/events\/([^/]+)$/);
  if (eventMatch) {
    req.query = { id: decodeURIComponent(eventMatch[1]) };
    await require("./api/events/[id]")(req, res);
    return;
  }

  sendJson(res, 404, { error: "찾을 수 없습니다." });
}

async function serveStatic(req, res, url) {
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(PUBLIC_DIR, requestedPath));
  const relativePath = path.relative(PUBLIC_DIR, filePath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    sendJson(res, 404, { error: "찾을 수 없습니다." });
    return;
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    sendStatic(res, 200, data, mimeTypes[ext] || "application/octet-stream");
  } catch {
    sendJson(res, 404, { error: "찾을 수 없습니다." });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname.startsWith("/api/")) {
    await handleApi(req, res, url);
    return;
  }

  await serveStatic(req, res, url);
});

server.listen(PORT, () => {
  console.log(`Ming Yeoni calendar is running at http://localhost:${PORT}`);
});
