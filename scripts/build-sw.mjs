import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

/** @param {string} publicDir */
export async function buildOfflineBundle(publicDir) {
  const root = pathToFileURL(resolve(publicDir) + sep);
  async function walk(path = "") {
    const out = [];
    for (const entry of await readdir(new URL(path, root), {
      withFileTypes: true,
    })) {
      const name = path + entry.name;
      if (entry.isDirectory()) out.push(...(await walk(name + "/")));
      else if (
        !["sw.js", "sw-meta.json", "200.html", "404.html"].includes(name) &&
        !/^_nuxt\/offline-code-[a-f0-9]{16}\.js$/.test(name) &&
        !name.endsWith(".map")
      )
        out.push(name);
    }
    return out.sort();
  }
  const files = await walk();
  const hash = createHash("sha256");
  const template = await readFile(
    new URL("./sw-template.js", import.meta.url),
    "utf8",
  );
  hash.update(template);
  const integrity = {};
  const code = {};
  for (const file of files) {
    const content = await readFile(new URL(file, root));
    hash.update(file).update(content);
    integrity["/" + file] = "sha256-" + createHash("sha256").update(content).digest("base64");
    if (file.startsWith("_nuxt/") && /\.(js|css)$/.test(file))
      code["/" + file] = gzipSync(content, { level: 9 }).toString("base64");
  }
  // The installed worker keeps its own scripts independently of Cache Storage.
  // Use an immutable import so update checks only need the small main worker.
  const payload = "self.offlineCode=" + JSON.stringify(code) + ";\n";
  const digest = createHash("sha256").update(payload).digest("hex").slice(0, 16);
  const codePath = "_nuxt/offline-code-" + digest + ".js";
  await writeFile(new URL(codePath, root), payload);
  hash.update(codePath);
  const version = hash.digest("hex").slice(0, 16);
  // Nuxt generates a separate timestamp for each HTML fallback. The host can
  // even return /404.html with status 404, which would abort cache.addAll().
  // Keep the exact, small app entry with its worker instead.
  const shell = await readFile(new URL("index.html", root), "utf8");
  await writeFile(
    new URL("sw.js", root),
    template
      .replace("__VERSION__", version)
      .replace("__ASSETS__", () => JSON.stringify(integrity))
      .replace("__CODE_PATH__", "/" + codePath)
      .replace("__INDEX_HTML__", () => JSON.stringify(shell)),
  );
  await writeFile(
    new URL("sw-meta.json", root),
    JSON.stringify({ version, assets: files.length }),
  );
  console.log(`Offline bundle ${version}: ${files.length} files`);
}
