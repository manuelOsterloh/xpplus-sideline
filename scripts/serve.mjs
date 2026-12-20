import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".txt": "text/plain",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};
// The same server is used for preview and the offline browser tests. Tests
// can stop it without changing the browser's own service worker behavior.
export function createPreviewServer(directory = ".output/public") {
  const root = resolve(directory);
  return createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      let path = resolve(root, "." + pathname);
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403).end();
        return;
      }
      try {
        if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
      } catch {
        if (!extname(path)) path = resolve(root, "index.html");
      }
      const body = await readFile(path);
      res
        .writeHead(200, {
          "Content-Type": types[extname(path)] || "application/octet-stream",
          "Cache-Control": path.includes("/_nuxt/")
            ? "public,max-age=31536000,immutable"
            : "no-cache",
          "X-Content-Type-Options": "nosniff",
        })
        .end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number(process.env.PORT || 3002);
  createPreviewServer().listen(port, "127.0.0.1", () =>
    console.log(`MIDFIELD offline preview: http://127.0.0.1:${port}`),
  );
}
