// Lightweight entry point. The player and panel are loaded on first use.
(() => {
  let ready;
  const page = () => (ready ??= import(chrome.runtime.getURL("screen.js")).then((x) => x.attach()));
  const main = () =>
    [...document.querySelectorAll("video")].sort(
      (a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight,
    )[0];
  chrome.runtime.onMessage.addListener(({ graft }, sender, reply) => {
    if (!graft || sender.id !== chrome.runtime.id) return;
    if (graft.action === "status") {
      import(chrome.runtime.getURL("core.js")).then(
        ({ pageInfo }) => reply(pageInfo(document, main())),
        () => reply(null),
      );
      return true;
    }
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
      const k = e.key.toLowerCase();
      if (!["k", "d", "[", "]", ",", "."].includes(k) || !main()) return;
      e.preventDefault();
      page().then((x) => x.key(k));
    },
    true,
  );
})();
