// Build from the same modules as the extension, without modifying desktop files.
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const base = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(base, name), "utf8").replace(/\r\n/g, "\n");
const version = JSON.parse(read("manifest.json")).version;
const hosts = [
  "mesh.if.iqiyi.com", "pcw-api.iqiyi.com", "cmts.iqiyi.com",
  "pbaccess.video.qq.com", "dm.video.qq.com", "api.bilibili.com",
  "mobileso.bz.mgtv.com", "pcweb.api.mgtv.com", "galaxy.bz.mgtv.com", "bullet-ws.hitv.com",
  "m.so.tv.sohu.com", "pl.hd.sohu.com", "api.danmu.tv.sohu.com",
];
const home = "https://github.com/xingct34-pixel/danmaku-graft";
const url = "https://raw.githubusercontent.com/xingct34-pixel/danmaku-graft/main/mobile/danmaku-graft.user.js";
const header = [
  "// ==UserScript==", "// @name         弹幕嫁接", "// @namespace    " + home,
  "// @version      " + version, "// @description  在视频网页搜节目、选集并播放跨站历史弹幕",
  "// @license      AGPL-3.0", "// @homepageURL  " + home,
  "// @downloadURL  " + url, "// @updateURL    " + url,
  "// @match        https://*/*", "// @noframes", "// @run-at       document-idle",
  "// @sandbox      DOM",
  ...["GM_getValue","GM_setValue","GM_deleteValue","GM_listValues","GM_xmlhttpRequest","GM_registerMenuCommand"]
    .map(k => "// @grant        " + k),
  ...hosts.map(host => "// @connect      " + host), "// ==/UserScript==",
].join("\n");

// Fail closed when desktop hooks change. Keep DOM, playback and network logic shared.
function adapt(name) {
  let code = read(name);
  function swap(from, to, replacement = "") {
    const start = code.indexOf(from);
    const end = to ? code.indexOf(to, start + from.length) : start + from.length;
    if (start < 0 || end < 0 || code.lastIndexOf(from) !== start)
      throw Error("Review mobile hook in " + name + ": " + from);
    code = code.slice(0, start) + replacement + code.slice(end);
  }
  if (name === "worker.js") {
    swap("const database =", "async function save(", 'import { query, writeArchive } from "./mobile/bridge.js";\n');
  } else if (name === "transfer.js") {
    swap("let dbPromise;", "// Best effort", "async function checkpointStore() { return null; }\n");
  } else if (name === "sources.js") {
    swap('  ["https://jadeite.migu.cn', "];\nlet ruleSetup");
    swap("let ruleSetup;", "async function request", 'import { mobileFetch } from "./mobile/bridge.js";\n');
    swap("  if (body && postOrigins", "  const u = new URL(url)");
    swap("await fetch(u,", null, "await mobileFetch(u,");
    swap("  });\n  if (!r.ok)", null, "  }, postOrigins);\n  if (!r.ok)");
    swap("async function gateway()", "export const adapters");
    swap("{ iqiyi, tencent, mango, sohu, bili, youku, migu, ddp }", null, "{ iqiyi, tencent, mango, sohu, bili }");
  } else if (name === "core.js") {
    for (const k of ["youku","migu","ddp"]) swap("  " + k + ": ", "\n");
    swap("  font: 22,", null, "  font: 17,");
  } else if (name === "playback.js") {
    swap('        ["avoidMouse", "鼠标避让"],', null);
    swap('  const hot = disclosure', '  const rules = disclosure');
    swap('body.append(hot, rules)', null, 'body.append(rules)');
  } else if (name === "panel.js") {
    swap("输入剧名或综艺名，例如 现在就出发", null, "输入剧名或综艺名");
    swap('"先选集缓存，再到视频页按 "', '\n                ),', '"先缓存，再到视频页点「弹」加载",');
    swap('  const style = el("link")', "  const panel =", '  const style = el("style"); style.textContent = MOBILE_CSS;\n');
    swap('  for (const css of ["library.css"', "  root.append(panel);", "  const styled = Promise.resolve();\n");
    swap('    const { endpoint = "" }', "    if (ticket !== epoch)");
    swap('    const service = el("details"', '\n  }\n  chrome.storage.local.get("source")');
  } else if (name === "screen.js") {
    code = 'import { positionSheet } from "./mobile/layout.js";\n' + code;
    swap("  root.append(css, stage);", null, "  root.append(css, stage);\n  positionSheet(host, root);");
    swap("    command,\n    key:", null, "    command,\n    panelOpen: () => !!panel,\n    key:");
  }
  return code;
}

esbuild.build({
  absWorkingDir: base, entryPoints: ["mobile/main.js"], outfile: "mobile/danmaku-graft.user.js",
  bundle: true, charset: "utf8", format: "iife", target: "chrome120",
  banner: { js: header }, inject: [path.join(__dirname, "bridge.js")],
  define: {
    MOBILE_VERSION: JSON.stringify(version), MOBILE_HOSTS: JSON.stringify(hosts.join(",")),
    MOBILE_LOGO: JSON.stringify("data:image/png;base64," + fs.readFileSync(path.join(base,"icons/48.png")).toString("base64")),
    MOBILE_CSS: JSON.stringify(["panel.css","library.css","playback.css","mobile/phone.css"].map(read).join("\n")),
  },
  plugins: [{ name: "phone", setup(build) {
    build.onLoad({ filter: /[\\/](worker|transfer|sources|core|panel|screen|playback)\.js$/ },
      args => ({ contents: adapt(path.basename(args.path)), loader: "js" }));
  }}],
}).catch(() => { process.exitCode = 1; });
