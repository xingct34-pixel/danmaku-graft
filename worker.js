import { adapters } from "./sources.js";
import { safeId, ordered } from "./core.js";
const database = new Promise((accept, reject) => {
  const req = indexedDB.open("graft-archive", 1);
  req.onupgradeneeded = () => {
    for (const name of ["info", "lines"]) req.result.createObjectStore(name);
  };
  req.onerror = () => reject(req.error);
  req.onsuccess = () => accept(req.result);
});
async function query(name, key) {
  const db = await database;
  return new Promise((ok, no) => {
    const store = db.transaction(name).objectStore(name);
    const req = key === undefined ? store.getAll() : store.get(key);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
}
async function save(info, lines) {
  const db = await database;
  return new Promise((ok, no) => {
    const tx = db.transaction(["info", "lines"], "readwrite");
    tx.oncomplete = () => ok(info);
    tx.onabort = () => no(tx.error);
    if (lines) {
      if (!lines.length) throw Error("没有可用弹幕，请尝试其他来源");
      tx.objectStore("info").put({ ...info, count: lines.length, created: Date.now() }, info.key);
      tx.objectStore("lines").put(lines, info.key);
    } else for (const name of ["info", "lines"]) tx.objectStore(name).delete(info.key);
  });
}
const live = new Map();
async function run({ op, source, q, show, ep, key, rows, refresh }) {
  const api = adapters[source];
  if (op === "library") return (await query("info")).sort((a, b) => b.created - a.created);
  if (op === "get") {
    const [meta, lines] = await Promise.all([query("info", key), query("lines", key)]);
    if (!meta || !lines) throw Error("缓存不存在");
    return { meta, lines };
  }
  if (op === "delete") return save({ key });
  if (op === "import") return save({ source: "local", show, ep, key }, ordered(rows));
  if (!Object.hasOwn(adapters, source)) throw Error("未知来源");
  if (op === "search") return api.search(q);
  if (op === "list") return api.list(show);
  if (op === "cache") {
    const id = safeId(source, show.id, ep.id);
    if (!refresh && (await query("info", id))) return id;
    if (!live.has(id)) {
      live.set(
        id,
        api
          .read(show, ep)
          .then((lines) => save({ source, show, ep, key: id }, lines))
          .then(() => id)
          .finally(() => live.delete(id)),
      );
    }
    return live.get(id);
  }
  throw Error("未知操作");
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !msg.op) return;
  run(msg).then(
    (value) => reply({ value }),
    (e) => reply({ error: e.message }),
  );
  return true;
});
