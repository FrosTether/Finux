import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

function safeFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const cleaned = path.normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  let file = path.join(root, cleaned);
  if (file.endsWith(path.sep) || decoded.endsWith("/")) file = path.join(file, "index.html");
  if (!file.startsWith(root)) return null;
  return file;
}

const server = http.createServer((req, res) => {
  const host = String(req.headers.host || "").split(":")[0].toLowerCase();
  let urlPath = req.url || "/";
  if (host === "gta.finux.tech" || host === "gta.localhost") {
    if (urlPath === "/" || urlPath.startsWith("/?")) urlPath = "/gta/";
  }
  const file = safeFile(urlPath);
  if (!file) {
    res.writeHead(400);
    res.end("Bad path");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log("finux.tech preview on http://127.0.0.1:" + port);
});
