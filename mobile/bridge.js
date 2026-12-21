// Private to the userscript sandbox. Never put privileged methods onto window.
const listeners = new Set();
const local = {
  async get(keys) {
    return Object.fromEntries([keys].flat().map(k => [k, GM_getValue("pref:" + k)]));
  },
  async set(values) {
    const changes = {};
    for (const [key, newValue] of Object.entries(values)) {
      GM_setValue("pref:" + key, newValue);
      changes[key] = { newValue };
    }
    for (const fn of listeners) fn(changes, "local");
  },
};
let handler;
export const chrome = {
  storage: { local, onChanged: { addListener: fn => listeners.add(fn) } },
  runtime: {
    id: "graft-mobile",
    getManifest: () => ({ version: MOBILE_VERSION }),
    getURL: () => MOBILE_LOGO,
    onMessage: { addListener: fn => { handler = fn; } },
    sendMessage: msg => new Promise(resolve => handler(msg, { id: "graft-mobile" }, resolve)),
  },
};

// Each episode has separate keys so a second tab cannot overwrite a whole catalog.
function store(name) {
  const prefix = name + ":";
  const get = k => GM_getValue(prefix + k);
  return {
    get, put: (value, k) => GM_setValue(prefix + k, value),
    delete: k => GM_deleteValue(prefix + k),
    getAll: () => GM_listValues().filter(k => k.startsWith(prefix))
      .map(k => GM_getValue(k)).filter(Boolean),
  };
}
export async function query(name, key) {
  const table = store(name);
  return key === undefined ? table.getAll() : table.get(key);
}

// Replay the worker's metadata callbacks synchronously, then write payloads
// before making new entries visible. No site-owned IndexedDB or localStorage.
export async function writeArchive(change) {
  const meta = store("info"), data = store("lines");
  const reads = [], writes = [];
  const read = result => {
    const request = { result };
    reads.push(request);
    return request;
  };
  let result;
  change({
    get: k => read(meta.get(k)),
    getAll: () => read(meta.getAll()),
    put: (value, k) => writes.push(() => meta.put(value, k)),
    delete: k => writes.push(() => meta.delete(k)),
  }, data, value => { result = value; });
  for (const request of reads) request.onsuccess();
  for (const write of writes) write();
  return result;
}

export function mobileFetch(u, options, origins) {
  const { signal, method = "GET", body, headers = {} } = options;
  const url = u.href;
  if (u.protocol !== "https:" || !MOBILE_HOSTS.split(",").includes(u.host))
    throw Error("未授权的弹幕来源");
  const origin = origins.find(([path]) => path === u.origin + u.pathname)?.[1];
  if (method === "POST") {
    if (!origin) throw Error("不支持该请求");
    headers.Origin = origin;
    headers.Referer = origin + "/";
  }
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const abort = () => {
      reject(signal.reason);
      job.abort();
    };
    const finish = fn => value => {
      signal.removeEventListener("abort", abort);
      fn(value);
    };
    const failed = finish(() => reject(Error(u.hostname + " 请求失败，请检查篡改猴授权或换源")));
    const job = GM_xmlhttpRequest({
      url, method, headers, data: body, anonymous: true, redirect: "error",
      responseType: "arraybuffer", timeout: 15000,
      onabort: failed, ontimeout: failed, onerror: failed,
      onload: finish(r => {
        if (r.status !== 200 || !r.response || (r.finalUrl && new URL(r.finalUrl).origin !== u.origin))
          return reject(Error(u.hostname + " 返回 " + r.status));
        resolve(new Response(r.response));
      }),
    });
    signal.addEventListener("abort", abort, { once: true });
  });
}
