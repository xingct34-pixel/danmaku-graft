import { ordered } from "./core.js";

// A completed cache entry is never a scratch file. Only a failed segmented job
// leaves a separate checkpoint, reusable for 30 minutes across worker restarts.
const tasks = new Map();
const scratch = new Map();
const maxAge = 30 * 60 * 1000;
const maxFailures = 3;
let dbPromise;

async function checkpointStore() {
  if (!globalThis.indexedDB) return null;
  if (!dbPromise)
    dbPromise = new Promise((resolve) => {
      const req = indexedDB.open("graft-retry", 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore("parts").createIndex("updated", "updated");
      req.onerror = () => resolve(null);
      req.onsuccess = () => resolve(req.result);
    });
  return dbPromise;
}

// Best effort. Storage pressure must not turn a successful transfer into a failure.
async function checkpoint(key, value) {
  const now = Date.now();
  const write = value !== undefined;
  if (write) scratch.delete(key);
  for (const [k, v] of scratch) if (v.updated < now - maxAge) scratch.delete(k);
  try {
    const db = await checkpointStore();
    if (db) {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("parts", "readwrite");
        const store = tx.objectStore("parts");
        const req = write ? (value ? store.put(value, key) : store.delete(key)) : store.get(key);
        if (value || !write) {
          let count = 0;
          const sweep = store.index("updated").openKeyCursor(null, "prev");
          sweep.onsuccess = () => {
            const item = sweep.result;
            if (!item) return;
            if (++count > maxFailures || item.key < now - maxAge) store.delete(item.primaryKey);
            item.continue();
          };
        }
        tx.oncomplete = () =>
          resolve(!write && req.result?.updated >= now - maxAge ? req.result : null);
        tx.onabort = () => reject(tx.error);
      });
    }
  } catch {
    // Temporary in-memory fallback if IndexedDB is unavailable.
  }
  if (value) {
    scratch.set(key, value);
    if (scratch.size > maxFailures) scratch.delete(scratch.keys().next().value);
  }
  return scratch.get(key);
}

function prune() {
  for (const [key, t] of tasks) {
    if (t.finished && (Date.now() - t.finished > 3 * 60 * 1000 || tasks.size > 24))
      tasks.delete(key);
  }
}

export function progress(key) {
  prune();
  if (key !== undefined) return tasks.has(key) ? { ...tasks.get(key).state } : null;
  return Array.from(tasks.values(), (x) => ({ ...x.state }));
}

export function cancel(key) {
  const task = tasks.get(key);
  if (!task || task.state.state !== "loading") return false;
  task.controller.abort(new Error("已取消下载"));
  task.state.state = "cancelled";
  return true;
}

// Count occupied minutes (not the elapsed time between the first and last
// comment). Repetition is literal equality within a rolling ten second window.
export function quality(lines, duration) {
  const seconds = Number.isFinite(+duration) && +duration > 0 ? +duration : 0;
  const occupied = new Set(),
    last = new Map();
  let repeats = 0;
  for (const [at, message] of lines) {
    if (at >= 0 && at < seconds) occupied.add(Math.floor(at / 60));
    if (at - (last.get(message) ?? -Infinity) <= 10) repeats++;
    last.set(message, at);
  }
  return {
    coverage: seconds ? Math.round((occupied.size * 100) / Math.ceil(seconds / 60)) : null,
    repeat: lines.length ? Math.round((repeats * 100) / lines.length) : 0,
    duration: seconds,
  };
}

export function download(info, api, save) {
  prune();
  const { key, source, show, ep } = info;
  const active = tasks.get(key);
  if (active && ["loading", "saving"].includes(active.state.state)) return active.promise;
  const state = { key, source, show, ep, state: "loading", done: 0, total: 0, count: 0, error: "" };
  const task = { state, controller: new AbortController() };
  tasks.set(key, task);
  const signal = task.controller.signal;
  task.promise = (async () => {
    try {
      const lines = await api.read(show, ep, { key, state, signal });
      signal.throwIfAborted();
      if (!lines?.length) throw Error("没有可用弹幕，请尝试其他来源");
      state.count = lines.length;
      if (!state.total) state.done = state.total = 1;
      state.state = "saving";
      await save({ ...info, quality: quality(lines, ep.duration) }, lines);
      state.state = "done";
      return key;
    } catch (error) {
      state.state = signal.aborted ? "cancelled" : "failed";
      state.error = signal.aborted ? "已取消下载" : error.message || "下载失败，请重试";
      throw Error(state.error);
    } finally {
      task.finished = Date.now();
    }
  })();
  return task.promise;
}

export async function segments(duration, interval, read, task = {}, version = "") {
  const size = Math.ceil(duration / interval);
  if (!(size > 0 && size <= 600)) throw Error("片长未知或超出可获取范围");
  const { key, signal, state = {} } = task;
  const token = JSON.stringify([duration, interval, version]);
  const prior = key ? await checkpoint(key) : null;
  signal?.throwIfAborted();
  const reuse = prior?.token === token && Array.isArray(prior?.rows);
  const rows = reuse ? prior.rows : [];
  const pending = [];
  state.total = size;
  state.done = 0;
  state.count = 0;
  for (let n = 0; n < size; n++) {
    if (!Array.isArray(rows[n])) pending.push(n);
    else {
      state.done++;
      state.count += rows[n].length;
    }
  }
  let next = 0;
  const failed = [];
  async function consume() {
    while (next < pending.length && failed.length < 5) {
      const n = pending[next++];
      for (let pass = 0; pass < 2; pass++) {
        signal?.throwIfAborted();
        try {
          const lines = await read(n * interval, n);
          signal?.throwIfAborted();
          if (!Array.isArray(lines)) throw Error("弹幕格式异常");
          rows[n] = lines.filter(Boolean);
          state.count += rows[n].length;
          state.done++;
          break;
        } catch (e) {
          signal?.throwIfAborted();
          if (pass) failed.push([n + 1, e.message]);
          else await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(pending.length, 5) }, consume));
  signal?.throwIfAborted();
  if (failed.length) {
    if (key && state.done > 0) await checkpoint(key, { token, rows, updated: Date.now() });
    const retry = key && state.done > 0 ? "，重试会补齐缺段" : "";
    throw Error("分段 " + failed[0][0] + " 获取失败" + retry + "。" + failed[0][1]);
  }
  if (key && prior) await checkpoint(key, null);
  return ordered(rows.flat());
}
