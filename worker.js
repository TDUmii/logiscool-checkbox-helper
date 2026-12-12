importScripts("reward-operation.js", "rewards.js");
importScripts("updates.js");

const PREFIX = "logiscool-helper:";
const ORIGIN = "https://my.logiscool.com";
const WIDGET_ORIGIN = "https://challenges.cloudflare.com";
const COOLDOWN = 60_000;
const running = new Set();
const revisions = new Map();

function isRootURL(value) {
  try { return new URL(value).origin === ORIGIN; } catch { return false; }
}

function isWidgetURL(value) {
  try {
    const url = new URL(value);
    return url.origin === WIDGET_ORIGIN && url.pathname.startsWith("/cdn-cgi/challenge-platform/") &&
      url.pathname.includes("/turnstile/");
  } catch { return false; }
}

function validSender(sender) {
  return sender.id === chrome.runtime.id && Number.isInteger(sender.tab?.id) &&
    sender.frameId > 0 && typeof sender.documentId === "string" &&
    isRootURL(sender.tab.url) && isWidgetURL(sender.url);
}

function validRootSender(sender) {
  return sender.id === chrome.runtime.id && Number.isInteger(sender.tab?.id) &&
    sender.frameId === 0 && typeof sender.documentId === "string" &&
    isRootURL(sender.tab.url) && isRootURL(sender.url);
}

async function badge(tabId, text, title, color = "#315c45", current = () => true) {
  try {
    if (!current()) return;
    await chrome.action.setBadgeText({ tabId, text });
    if (!current()) return;
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    if (!current()) return;
    await chrome.action.setTitle({ tabId, title: "Logiscool Helper: " + title });
  } catch { /* The user may have closed the tab. */ }
}

async function enabled() {
  return (await chrome.storage.local.get("enabled")).enabled === true;
}

async function targetTab(tabId, expectedURL) {
  try {
    const tab = await chrome.tabs.get(tabId);
    return tab.id === tabId && isRootURL(tab.url) && (!expectedURL || tab.url === expectedURL);
  } catch { return false; /* The target may have closed or navigated. */ }
}

function validPoint(point) {
  return point && [point.x, point.y].every(Number.isFinite) &&
    point.x >= 0 && point.y >= 0 && point.x < 32768 && point.y < 32768 &&
    typeof point.documentKey === "string" && point.documentKey.length > 0 && isRootURL(point.href);
}

async function terminalBadge(tabId, documentKey, code, title, color) {
  if (documentKey) await chrome.storage.session.set({ ["outcome:" + tabId]: { documentKey, code, title, color } });
  await badge(tabId, code, title, color);
}

async function diagnose(tabId, hint = {}) {
  if (running.has(tabId) || !await enabled()) return;
  const revision = (revisions.get(tabId) || 0) + 1;
  revisions.set(tabId, revision);
  const current = () => !running.has(tabId) && (revisions.get(tabId) || 0) === revision;
  const show = (code, title, color = "#895515") => badge(tabId, code, title, color, current);
  let root;
  try {
    root = await chrome.tabs.sendMessage(tabId, { type: PREFIX + "status" }, { frameId: 0 });
  } catch { /* A tab opened before installation has no content script. */ }
  if (!current() || !await enabled()) return;
  if (!root || typeof root.documentKey !== "string" || !isRootURL(root.href)) {
    await show("LOAD", "chưa nạp mã hỗ trợ; kiểm tra quyền website và Reload tiện ích");
    return;
  }
  const keys = ["outcome:" + tabId, "attempt:" + tabId];
  const saved = await chrome.storage.session.get(keys);
  if (!current() || !await enabled()) return;
  const outcome = saved[keys[0]];
  if (outcome?.documentKey === root.documentKey) {
    await show(outcome.code, outcome.title || "đã có kết quả xử lý ở trang này; hãy tick tay nếu cần", outcome.color || "#315c45");
    return;
  }
  if (!root.challenge) {
    await show("ON", "đang bật; trang hiện tại không yêu cầu xác minh", "#315c45");
    return;
  }
  const previous = saved[keys[1]];
  if (previous && (previous.documentKey === root.documentKey || Date.now() - previous.at < COOLDOWN)) {
    await show("WAIT", previous.documentKey === root.documentKey ?
      "đã thử một lần trên trang này. Nếu vẫn chờ, hãy xác minh thủ công." :
      "đang chờ đủ 60 giây từ lần trước. Bạn không cần tải lại trang.");
    return;
  }
  if (hint.reason === "ERR") {
    await show("ERR", "lỗi nhận diện ô tick: " + String(hint.detail || "không đọc được widget").slice(0, 120), "#9b3b30");
    return;
  }
  if (root.frameCount !== 1) {
    await show("BOX", root.frameCount ? "có nhiều iframe xác minh; hãy tick tay" : "chưa tìm thấy iframe xác minh trên trang");
    return;
  }
  let widget;
  try {
    // Only a widget content script replies; the root deliberately stays silent.
    widget = await chrome.tabs.sendMessage(tabId, { type: PREFIX + "widget-status" });
  } catch { /* Missing child script or withheld iframe host access. */ }
  if (!current() || !await enabled()) return;
  if (widget?.reason === "ERR") {
    await show("ERR", "widget gặp lỗi nhận diện; hãy tick tay", "#9b3b30");
    return;
  }
  if (!widget?.ready || !isWidgetURL(widget.url)) {
    await show("FRM", "chưa kết nối được khung xác minh. Kiểm tra quyền truy cập challenges.cloudflare.com.");
    return;
  }
  if (!await targetTab(tabId, root.href)) {
    await show("LOAD", "trang đang thay đổi; đang chờ nội dung Logiscool sẵn sàng");
  } else if (widget.checkbox) {
    await show("SCAN", "đã nhận diện ô tick; đang kiểm tra trước khi thao tác", "#315c45");
  } else {
    const reason = String(hint.reason || widget.reason || "NO_CHECKBOX").slice(0, 40);
    const count = Number.isInteger(widget.inputCount) ? Math.max(0, Math.min(100, widget.inputCount)) : 0;
    await show("BOX", "chưa có ô tick có thể bấm (" + reason + ", " + count + " input); hãy tick tay nếu vẫn chờ");
  }
}

async function attempt(sender) {
  const tabId = sender.tab.id;
  if (running.has(tabId)) return { retry: true };
  running.add(tabId);
  revisions.set(tabId, (revisions.get(tabId) || 0) + 1);
  const target = { tabId };
  const key = "attempt:" + tabId;
  let attached = false;
  let pressed = false;
  let pressStarted = false;
  let reserved = false;
  let retrying = false;
  let point;
  const retry = async (reason, title) => {
    retrying = true;
    await badge(tabId, reason, title, "#895515");
    return { retry: true, reason, retryAfterMs: 1500 };
  };
  const waitForReady = () => retry("READY", "đang chờ trang và ô tick sẵn sàng; sẽ thử lại trong thời gian giới hạn");
  try {
    if (!await enabled()) return { retry: true, reason: "OFF" };
    if (!await targetTab(tabId, sender.tab.url)) return await waitForReady();
    const readPoint = async () => {
      const checkbox = await chrome.tabs.sendMessage(tabId, { type: PREFIX + "checkbox" }, { documentId: sender.documentId });
      if (!checkbox) return null;
      return chrome.tabs.sendMessage(tabId, {
        type: PREFIX + "frame", frameURL: sender.url, point: checkbox
      }, { frameId: 0 });
    };
    point = await readPoint();
    if (!point || point.retry) return await waitForReady();
    if (!validPoint(point)) throw new Error("Không xác định được đúng ô tick đang hiển thị; hãy tick tay.");
    const previous = (await chrome.storage.session.get(key))[key];
    if (previous?.documentKey === point.documentKey) {
      await terminalBadge(tabId, point.documentKey, "WAIT", "đã thử trên trang này. Nếu vẫn chờ, hãy xác minh thủ công.", "#895515");
      return { retry: false };
    }
    const remaining = previous?.at + COOLDOWN - Date.now();
    if (remaining > 0) {
      // A new page has no outcome yet. Leave its first attempt pending within the startup window.
      await badge(tabId, "WAIT", "đang chờ đủ 60 giây từ lần trước. Bạn không cần tải lại trang.", "#895515");
      return { retry: true, reason: "WAIT", retryAfterMs: remaining };
    }

    try {
      await chrome.debugger.attach(target, "1.3");
    } catch (error) {
      if (/another debugger.*attached|already attached.*debugger|debugger.*already attached/i.test(String(error.message || error))) {
        return await retry("BUSY", "tab đang được công cụ khác kiểm tra; sẽ thử lại trong thời gian giới hạn");
      }
      throw error;
    }
    attached = true;
    // The debugger warning bar can shift the viewport. Measure again after attaching.
    const fresh = await readPoint();
    if (!fresh || fresh.retry) return await waitForReady();
    if (!validPoint(fresh)) {
      throw new Error("Trang hoặc ô tick đã thay đổi; hãy tick tay.");
    }
    if (fresh.documentKey !== point.documentKey || fresh.href !== point.href) return await waitForReady();
    if (!await enabled()) { retrying = true; return { retry: true, reason: "OFF" }; }
    if (!await targetTab(tabId, fresh.href)) return await waitForReady();
    point = fresh;
    await chrome.storage.session.set({ [key]: { documentKey: point.documentKey, at: Date.now() } });
    reserved = true;
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
    if (!await enabled()) { retrying = true; return { retry: true, reason: "OFF" }; }
    if (!await targetTab(tabId, point.href)) return await waitForReady();
    const finalPoint = await readPoint();
    if (!finalPoint || finalPoint.retry) return await waitForReady();
    if (!validPoint(finalPoint)) {
      throw new Error("Ô tick đã biến mất hoặc trang đã chuyển; đã hủy thao tác.");
    }
    if (finalPoint.documentKey !== point.documentKey || finalPoint.href !== point.href) return await waitForReady();
    point = finalPoint;
    // A rejected press command can still have reached the page. Never retry it.
    pressStarted = true;
    pressed = true;
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mousePressed", x: point.x, y: point.y, button: "left", buttons: 1, clickCount: 1
    });
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 1
    });
    pressed = false;
    await terminalBadge(tabId, point.documentKey, "1", "đã gửi một lần tick; Cloudflare quyết định kết quả");
    return { retry: false, clicked: true };
  } catch (error) {
    if (!pressStarted && /Could not establish connection|Receiving end does not exist|message port closed|message channel closed|frame.*not.*found|No frame with id|document.*not.*found/i.test(String(error.message || error))) {
      return await waitForReady();
    }
    let documentKey = point?.documentKey;
    if (!documentKey) {
      try {
        const root = await chrome.tabs.sendMessage(tabId, { type: PREFIX + "status" }, { frameId: 0 });
        if (isRootURL(root?.href)) documentKey = root.documentKey;
      } catch { /* The root may have unloaded. */ }
    }
    await terminalBadge(tabId, documentKey, "ERR", String(error.message || error).slice(0, 180), "#9b3b30");
    return { retry: false, error: true };
  } finally {
    if (attached) {
      if (pressed && point) {
        try {
          await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
            type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 1
          });
        } catch { /* Detaching also releases the input session. */ }
      }
      try { await chrome.debugger.detach(target); } catch { /* Navigation or Cancel may have detached it already. */ }
    }
    if (reserved && retrying && !pressStarted) {
      try { await chrome.storage.session.remove(key); } catch { /* Preserve the safe cooldown if cleanup fails. */ }
    }
    running.delete(tabId);
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || typeof message.type !== "string") return;
  if (message.type === PREFIX + "set-enabled" && sender.id === chrome.runtime.id &&
      sender.url === chrome.runtime.getURL("options.html") && sender.frameId === 0 &&
      typeof message.enabled === "boolean") {
    setEnabled(message.enabled).then(() => respond(true), () => respond(false));
    return true;
  }
  if (message.type === PREFIX + "root-ready" && validRootSender(sender)) {
    (async () => {
      if (!await enabled()) return;
      // A root that finishes loading also wakes a child waiting for startup.
      try { await chrome.tabs.sendMessage(sender.tab.id, { type: PREFIX + "wake" }); } catch { /* Diagnose identifies missing scripts. */ }
      await diagnose(sender.tab.id);
    })().then(() => respond(true), () => respond(false));
    return true;
  }
  if (!validSender(sender)) return;
  if (message.type === PREFIX + "allowed") {
    enabled().then(respond, () => respond(false));
    return true;
  }
  if (message.type === PREFIX + "diagnostic") {
    diagnose(sender.tab.id, message).then(() => respond(true), () => respond(false));
    return true;
  }
  if (message.type === PREFIX + "candidate") {
    attempt(sender).then(respond, () => respond({ retry: false, error: true }));
    return true;
  }
});

async function updateAction(on) {
  if (on === undefined) on = await enabled();
  await chrome.action.setBadgeText({ text: on ? "ON" : "OFF" });
  await chrome.action.setBadgeBackgroundColor({ color: on ? "#315c45" : "#687078" });
  await chrome.action.setTitle({ title: "Logiscool Helper: " + (on ? "đang bật; bấm để tắt" : "đang tắt; bấm để bật") });
}

async function wakeExisting(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, {type:PREFIX+"status"}, {frameId:0});
  } catch {
    // Reloading an unpacked extension does not inject into documents already open.
    // Inject only our bundled helper; the user's document is never reloaded.
    await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:["content.js"]});
  }
  await chrome.tabs.sendMessage(tabId, {type:PREFIX+"wake"});
}

async function wakeOpenTabs(tabs) {
  await Promise.allSettled(tabs.filter(tab => !tab.discarded && !tab.frozen && tab.status !== "loading")
    .map(async tab => {
      try { await wakeExisting(tab.id); } catch { /* Diagnose reports unavailable scripts. */ }
      await diagnose(tab.id);
    }));
}

async function setEnabled(on) {
  const tabs = await chrome.tabs.query({ url: ORIGIN + "/*" });
  await updateAction(on);
  await Promise.allSettled(tabs.map(tab => {
    revisions.set(tab.id, (revisions.get(tab.id) || 0) + 1);
    return badge(tab.id, on ? "ON" : "OFF", on ? "đang bật, bấm để tắt" : "đang tắt, bấm để bật", on ? "#315c45" : "#687078");
  }));
  // Publish after drawing the default badge so that a more specific outcome wins.
  await chrome.storage.local.set({ enabled: on });
  if (on) void wakeOpenTabs(tabs);
}

chrome.action.onClicked.addListener(async () => setEnabled(!await enabled()));

chrome.tabs.onRemoved.addListener(tabId => {
  revisions.delete(tabId);
  chrome.storage.session.remove(["attempt:" + tabId, "outcome:" + tabId]).catch(() => {});
});

async function restore() {
  const on = await enabled();
  await updateAction(on);
  if (on) await wakeOpenTabs(await chrome.tabs.query({url:ORIGIN + "/*"}));
}
chrome.runtime.onInstalled.addListener(() => void restore().catch(()=>{}));
chrome.runtime.onStartup.addListener(() => void restore().catch(()=>{}));
