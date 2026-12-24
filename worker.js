import { download, progress, cancel, quality } from "./transfer.js";
import { adapters } from "./sources.js";
import { safeId, ordered } from "./core.js";
import { cleanupKeys, canRemove } from "./library.js";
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

// Keep episode metadata, protection and payload changes in a single transaction.
async function writeArchive(fn) {
  const db = await database;
  return new Promise((ok, no) => {
    const tx = db.transaction(["info", "lines"], "readwrite");
    let value;
    tx.oncomplete = () => ok(value);
    tx.onabort = () => no(tx.error || Error("弹幕库写入已中断"));
    fn(tx.objectStore("info"), tx.objectStore("lines"), (result) => (value = result));
  });
}
async function save(info, lines) {
  if (!lines.length) throw Error("没有可用弹幕，请尝试其他来源");
  const bytes = new TextEncoder().encode(JSON.stringify(lines)).length;
  const saved = await writeArchive((meta, data, done) => {
    const lookup = meta.get(info.key);
    lookup.onsuccess = () => {
      const old = lookup.result;
      // A refresh that finishes after a removal must not restore the entry.
      if (old?.trashUntil) {
        done(old);
        return;
      }
      if (old && info.source === "local") {
        if (info.resumeSec != null && info.resumeSec !== old.resumeSec) {
          old.resumeSec = info.resumeSec;
          meta.put(old, info.key);
        }
        done(old);
        return;
      }
      const record = {
        ...info,
        bytes,
        count: lines.length,
        created: Date.now(),
        favorite: old?.favorite ?? !!info.favorite,
        watched: old?.watched ?? !!info.watched,
        lastUsed: old?.lastUsed || 0,
      };
      meta.put(record, info.key);
      data.put(lines, info.key);
      done(record);
    };
  });
  if (info.source !== "local") await archive("prune").catch(() => {});
  return saved;
}
function archiveFlags(keys, flags) {
  return writeArchive((meta) => {
    for (const id of new Set(keys)) {
      const req = meta.get(id);
      req.onsuccess = () => {
        const old = req.result;
        if (!old || old.trashUntil) return;
        for (const k of ["favorite", "watched"])
          if (typeof flags[k] === "boolean") old[k] = flags[k];
        if (flags.used) old.lastUsed = Date.now();
        meta.put(old, id);
      };
    }
  });
}
let sweep;
async function archive(op, { keys = [], includeFiles = false, batch } = {}) {
  const { archivePolicy = {} } = await chrome.storage.local.get("archivePolicy");
  const selection = new Set(keys);
  const changed = await writeArchive((meta, data, done) => {
    const req = meta.getAll();
    req.onsuccess = () => {
      const now = Date.now(),
        groups = new Map(),
        items = [];
      const deleting = op === "archiveRemove";
      const auto = op === "archive" || op === "prune";
      const expired = auto ? cleanupKeys(req.result, archivePolicy, now) : new Set();
      const token = crypto.randomUUID();
      let affected = 0;
      for (const item of req.result) {
        const id = item.key;
        if (item.trashUntil && item.trashUntil <= now) {
          meta.delete(id);
          data.delete(id);
          continue;
        }
        if (op === "archiveUndo" && batch && item.trashBatch === batch) {
          delete item.trashUntil;
          delete item.trashBatch;
          // Give a recovered entry a grace period before the next automatic sweep.
          item.restoredAt = now;
          meta.put(item, id);
          affected++;
        } else if (
          !item.trashUntil &&
          !busy(id) &&
          ((deleting && selection.has(id) && canRemove(item, includeFiles)) || expired.has(id))
        ) {
          item.trashUntil = now + 15000;
          item.trashBatch = token;
          meta.put(item, id);
          affected++;
        }
        if (item.trashUntil) {
          const g = groups.get(item.trashBatch) || {
            batch: item.trashBatch,
            until: item.trashUntil,
            count: 0,
          };
          g.count++;
          groups.set(g.batch, g);
        } else items.push(item);
      }
      done({
        items: items.sort((a, b) => b.created - a.created),
        groups: [...groups.values()],
        affected,
        policy: archivePolicy,
      });
    };
  });
  clearTimeout(sweep);
  if (changed.groups.length) {
    const next = Math.min(...changed.groups.map((g) => g.until));
    sweep = setTimeout(() => archive("purge").catch(() => {}), Math.max(0, next - Date.now()) + 50);
  }
  return changed;
}
const waiting = new Map();
let draining = false;
const busy = (key) => ["loading", "saving"].includes(progress(key)?.state);
async function drain() {
  if (draining) return;
  draining = true;
  try {
    for (const [key, job] of waiting) {
      waiting.delete(key);
      try {
        await run({ ...job, op: "cache" });
      } catch {
        /* failure details in progress() */
      }
    }
  } finally {
    draining = false;
  }
}
async function run({
  op,
  source,
  q,
  show,
  ep,
  key,
  rows,
  resumeSec,
  refresh,
  keys,
  watched,
  favorite,
  peek,
  includeFiles,
  batch,
  episodes,
}) {
  const api = adapters[source];
  if (op === "library")
    return (await query("info"))
      .filter((item) => !item.trashUntil)
      .sort((a, b) => b.created - a.created);
  if (op === "archiveFlags") return archiveFlags(keys, { watched, favorite });
  if (["archive", "archiveUndo", "archiveRemove"].includes(op))
    return archive(op, { keys, includeFiles, batch });
  if (op === "get") {
    const [meta, lines] = await Promise.all([query("info", key), query("lines", key)]);
    if (!meta || !lines || meta.trashUntil) throw Error("缓存不存在");
    if (!peek) await archiveFlags([key], { used: true });
    return { meta, lines };
  }
  if (op === "delete") return archive("archiveRemove", { keys: [key], includeFiles: true });
  if (op === "import")
    return save({ source: "local", show, ep, key, watched, favorite, resumeSec }, ordered(rows));
  if (op === "progress") {
    if (key) return waiting.get(key) || progress(key);
    return [...progress().filter((x) => !waiting.has(x.key)), ...waiting.values()];
  }
  if (op === "cancel") return waiting.delete(key) || cancel(key);
  if (op === "quality") {
    const item = await query("info", key);
    if (!item || item.trashUntil) throw Error("请先缓存");
    return {
      key,
      count: item.count,
      quality: item.quality || quality(await query("lines", key), item.ep.duration),
    };
  }
  if (!Object.hasOwn(adapters, source)) throw Error("未知来源");
  if (op === "search") return api.search(q);
  if (op === "list") return api.list(show);
  if (op === "queue") {
    const saved = new Set((await query("info")).map((x) => x.key));
    let added = 0;
    for (const ep of episodes) {
      const key = safeId(source, show.id, ep.id);
      if (!saved.has(key) && !busy(key) && !waiting.has(key)) {
        waiting.set(key, { key, source, show, ep, state: "waiting", done: 0, total: 0, count: 0 });
        added++;
      }
    }
    drain();
    return added;
  }
  if (op === "cache") {
    const id = safeId(source, show.id, ep.id);
    const stored = await query("info", id);
    if (stored?.trashUntil) throw Error("正在移除，请在弹幕库撤销或稍后重试");
    if (!refresh && stored) return id;
    waiting.delete(id);
    return download({ source, show, ep, key: id }, api, save);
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
