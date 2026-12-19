// Lightweight entry point. The player and panel are loaded on first use.
(() => {
  let ready,
    held,
    version = 0,
    watching = [],
    bindings = {};
  const commands = ["k", "d", "[", "]", ",", ".", "h", "c"];
  const init = chrome.storage.local.get(["prefs", "follows"]).then((data) => {
    bindings = data.prefs?.shortcuts || {};
    watching = data.follows || [];
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.prefs) bindings = changes.prefs.newValue?.shortcuts || {};
    if (changes.follows) {
      watching = changes.follows.newValue || [];
      version++;
    }
  });
  const page = () => (ready ??= import(chrome.runtime.getURL("screen.js")).then((x) => x.attach()));
  const main = () =>
    [...document.querySelectorAll("video")].sort(
      (a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight,
    )[0];
  chrome.runtime.onMessage.addListener(({ graft }, sender, reply) => {
    if (!graft || sender.id !== chrome.runtime.id) return;
    if (graft.action === "status") {
      import(chrome.runtime.getURL("core.js")).then(
        async ({ pageInfo }) => {
          const info = ready
            ? await ready.then((x) => x.command({ action: "now" })).catch(() => null)
            : null;
          reply({ ...pageInfo(document, main()), playing: !!info?.title });
        },
        () => reply(null),
      );
      return true;
    }
    version++;
    const v = main(),
      src = v?.currentSrc;
    page()
      .then((x) => x.command(graft, v, src))
      .then(reply, (e) => reply({ error: e.message }));
    return true;
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        !e.isTrusted ||
        !e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        e.target.closest?.("input,textarea,select,[contenteditable=true]")
      )
        return;
      const k = commands.find((key) => (bindings[key] ?? key) === e.key.toLowerCase());
      if (!k || !main()) return;
      if (k === "c") held = e.code;
      version++;
      e.preventDefault();
      page().then((x) => x.key(k));
    },
    true,
  );
  const release = () => {
    if (held) {
      held = null;
      ready?.then((x) => x.key("release"));
    }
  };
  window.addEventListener(
    "keyup",
    (e) => {
      if (e.code === held || e.key === "Alt") release();
    },
    true,
  );
  window.addEventListener("blur", release);
  const attempted = new WeakMap();
  async function tryFollow(v) {
    const turn = version;
    await init;
    if (!watching.some((x) => x.auto) || !v || v !== main() || v.paused || !v.currentSrc || ready)
      return;
    const src = v.currentSrc;
    if (attempted.get(v) === src) return;
    attempted.set(v, src);
    const match = () => turn === version && v === main() && v.currentSrc === src && !v.paused;
    if (!match()) return;
    const mod = await import(chrome.runtime.getURL("follow.js"));
    if (match()) await mod.startFollow(v, page, watching, match);
  }
  const schedule = (v) => setTimeout(() => tryFollow(v).catch(() => {}), 550);
  document.addEventListener(
    "playing",
    (e) => {
      if (e.target instanceof HTMLVideoElement) schedule(e.target);
    },
    true,
  );
  init.then(() => {
    if (watching.some((x) => x.auto)) schedule(main());
  });
})();
