import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const integrity = (text: string) => "sha256-" + createHash("sha256").update(text).digest("base64");
const assets = { "/index.html": integrity("offline-shell"), "/_nuxt/app.js": integrity("offline-code") };
const source = readFileSync(new URL("../scripts/sw-template.js", import.meta.url), "utf8")
  .replace("__VERSION__", "test")
  .replace("__INDEX_HTML__", JSON.stringify("offline-shell"))
  .replace("__ASSETS__", JSON.stringify(assets));

function worker({ fail = false, pages = 0, waiting = false, full = false, packed = "", unavailable = false } = {}) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const deleted: string[] = [];
  const added: string[] = [];
  let skipped = 0, claimed = 0, network = 0;
  const files = new Map([["/index.html", "offline-shell"], ["/_nuxt/app.js", "offline-code"]]);
  const cache = {
    addAll: async (requests: Request[]) => {
      for (const request of requests) {
        added.push(request.url);
        assert.equal(request.integrity, assets[request.url as keyof typeof assets]);
      }
      if (fail) throw Error("offline");
      for (const request of requests) files.set(request.url, request.url === "/_nuxt/app.js" ? "offline-code" : "offline-shell");
    },
    match: async (path: string) => files.has(path) ? new Response(files.get(path)) : undefined,
    put: async (path: string, value: Response) => {
      if (full) throw Error("Quota exceeded");
      files.set(path, await value.text());
    },
  };
  const self = {
    addEventListener: (name: string, fn: (event: unknown) => void) => { handlers[name] = fn; },
    registration: { waiting },
    clients: { matchAll: async () => Array.from({ length: pages }, (_, index) => ({ id: "page-" + index })), claim: async () => { claimed++; } },
    skipWaiting: async () => { skipped++; },
    location: { origin: "https://sideline.test" },
  };
  class LocalRequest {
    integrity: string;
    constructor(public url: string, options: RequestInit) {
      this.integrity = options.integrity!;
    }
  }
  vm.runInNewContext(source, {
    self,
    Response,
    crypto,
    btoa, atob,
    DecompressionStream: packed ? DecompressionStream : undefined,
    importScripts: () => Object.assign(self, { offlineCode: { "/_nuxt/app.js": gzipSync(packed).toString("base64") } }),
    caches: {
      keys: async () => ["another-site", "sideline-shell-old", "sideline-shell-test"],
      open: async () => {
        if (unavailable) throw Error("Cache unavailable");
        return cache;
      },
      delete: async (name: string) => { deleted.push(name); },
      match: async () => undefined,
    },
    Request: LocalRequest,
    URL,
    fetch: async () => { network++; throw Error("offline"); },
  });
  async function event(name: string, extra: Record<string, unknown> = {}) {
    let promise: Promise<unknown> | undefined;
    handlers[name]!({
      waitUntil: (p: Promise<unknown>) => { promise = p; },
      respondWith: (p: Promise<unknown>) => { promise = p; },
      ...extra,
    });
    const response = await promise;
    return response instanceof Response ? response.text() : response;
  }
  async function ready() {
    let result: boolean | undefined;
    await event("message", {
      data: "CHECK_READY",
      source: { postMessage: (value: { ready: boolean }) => { result = value.ready; } },
    });
    return result;
  }
  return { event, deleted, added, files, ready, metrics: () => ({ skipped, claimed, network }) };
}

test("install checks every asset and waits for an explicit activation mid-game", async () => {
  const w = worker();
  await w.event("install");
  assert.deepEqual(w.added, ["/_nuxt/app.js"]);
  assert.equal(w.files.get("/index.html"), "offline-shell");
  assert.equal(w.metrics().skipped, 0);
  await w.event("message", { data: "ACTIVATE" });
  assert.equal(w.metrics().skipped, 1);
});

test("failed partial install discards only its own cache", async () => {
  const w = worker({ fail: true });
  await assert.rejects(w.event("install"));
  assert.deepEqual(w.deleted, ["sideline-shell-test"]);
});

test("activation protects open games and only cleans previous app caches without clients", async () => {
  for (const pages of [0, 1, 2]) {
    const w = worker({ pages });
    await w.event("activate");
    assert.equal(w.metrics().claimed, 1);
    assert.deepEqual(w.deleted, pages ? [] : ["sideline-shell-old"]);
  }
});

test("cold navigation and scripts are served without network access", async () => {
  const w = worker();
  const request = { url: "https://sideline.test/", method: "GET", mode: "navigate" };
  assert.equal(await w.event("fetch", { request }), "offline-shell");
  assert.equal(await w.event("fetch", {
    request: { ...request, url: "https://sideline.test/_nuxt/app.js", mode: "cors" },
  }), "offline-code");
  assert.equal(w.metrics().network, 0);
});

test("readiness checks do not refetch cached files or intercept foreign origins", async () => {
  const w = worker();
  assert.equal(await w.ready(), true);
  assert.equal(await w.event("fetch", {
    request: { url: "https://other.test/", method: "GET", mode: "navigate" },
  }), undefined);
  assert.equal(w.metrics().network, 0);
  assert.deepEqual(w.added, []);
});

test("reconnect repairs only missing assets and simultaneous requests share the same operation", async () => {
  const w = worker();
  w.files.delete("/_nuxt/app.js");
  assert.deepEqual(await Promise.all([w.ready(), w.ready()]), [true, true]);
  assert.deepEqual(w.added, ["/_nuxt/app.js"]);
  assert.equal(w.files.get("/_nuxt/app.js"), "offline-code");
  assert.equal(w.files.get("/index.html"), "offline-shell");
});

test("unavailable or mismatched assets leave the working part of the cache untouched", async () => {
  const w = worker({ fail: true });
  w.files.delete("/_nuxt/app.js");
  assert.equal(await w.ready(), false);
  assert.deepEqual(w.deleted, []);
  assert.equal(w.files.get("/index.html"), "offline-shell");
});

test("a truncated cache hit is detected, repaired and checked again", async () => {
  for (const fail of [true, false]) {
    const w = worker({ fail });
    w.files.set("/_nuxt/app.js", "truncated");
    assert.equal(await w.ready(), !fail);
    assert.deepEqual(w.added, ["/_nuxt/app.js"]);
    assert.equal(w.files.get("/_nuxt/app.js"), fail ? "truncated" : "offline-code");
    assert.equal(w.files.get("/index.html"), "offline-shell");
  }
});

test("offline navigation restores the exact entry compiled into the worker", async () => {
  const w = worker({ fail: true });
  w.files.set("/index.html", "broken");
  const request = { url: "https://sideline.test/", method: "GET", mode: "navigate" };
  assert.equal(await w.event("fetch", { request }), "offline-shell");
  assert.equal(w.files.get("/index.html"), "offline-shell");
  assert.equal(await w.ready(), true);
  assert.equal(w.metrics().network, 0);
});

test("a missing entry still opens offline when storage cannot be repaired", async () => {
  const w = worker({ fail: true, full: true });
  w.files.delete("/index.html");
  const request = { url: "https://sideline.test/#live", method: "GET", mode: "navigate" };
  assert.equal(await w.event("fetch", { request }), "offline-shell");
  assert.equal(await w.ready(), false);
  assert.equal(w.metrics().network, 0);
});

test("a clean boot prunes stale versions only when no other tab or waiting release needs them", async () => {
  for (const pages of [1, 2]) {
    for (const waiting of [false, true]) {
      const w = worker({ pages, waiting });
      await w.event("message", { data: "CLEAN_PREVIOUS", source: { id: "page-0" } });
      assert.deepEqual(w.deleted, pages === 1 && !waiting ? ["sideline-shell-old"] : []);
    }
  }
});


test("the installed code package boots even with an unreadable or full app cache", async () => {
  const request = { url: "https://sideline.test/_nuxt/app.js", method: "GET", mode: "cors" };
  for (const options of [{}, { unavailable: true }, { full: true }]) {
    const w = worker({ packed: "offline-code", fail: true, ...options });
    w.files.set("/_nuxt/app.js", "cut");
    assert.equal(await w.event("fetch", { request }), "offline-code");
    assert.equal(await w.ready(), !options.unavailable && !options.full);
    assert.equal(w.metrics().network, 0);
    assert.deepEqual(w.added, []);
  }
});

test("install and later repairs unpack exact code locally instead of downloading it twice", async () => {
  const w = worker({ packed: "offline-code", fail: true });
  w.files.clear();
  await w.event("install");
  assert.equal(w.files.get("/_nuxt/app.js"), "offline-code");
  w.files.clear();
  assert.equal(await w.ready(), true);
  assert.equal(w.files.get("/index.html"), "offline-shell");
  assert.equal(w.files.get("/_nuxt/app.js"), "offline-code");
  assert.deepEqual(w.added, []);
  assert.equal(w.metrics().network, 0);
});

test("a mismatched boot script can never be installed or served as the current version", async () => {
  const w = worker({ packed: "wrong-version" });
  await assert.rejects(w.event("install"), /Invalid offline code/);
  assert.deepEqual(w.deleted, ["sideline-shell-test"]);
  w.files.delete("/_nuxt/app.js");
  const request = { url: "https://sideline.test/_nuxt/app.js", method: "GET", mode: "cors" };
  await assert.rejects(w.event("fetch", { request }), /Invalid offline code/);
  assert.equal(await w.ready(), false);
});
