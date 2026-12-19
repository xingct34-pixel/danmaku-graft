import { createPanel } from "./panel.js";
const [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
const send = async (payload) => {
  if (!tab?.id) throw Error("请先打开视频页面");
  let reply;
  try {
    reply = await chrome.tabs.sendMessage(tab.id, { graft: payload });
  } catch {
    throw Error("请打开普通视频网页，安装后请刷新播放页");
  }
  if (reply?.error) throw Error(reply.error);
  return reply;
};
const status = await send({ action: "status" }).catch(() => null);
document.body.append(createPanel({ send, status, popup: true, close: () => window.close() }));
