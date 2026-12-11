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

async function activeTab(tabId, expectedURL) {
  const tab = await chrome.tabs.get(tabId);
  const window = await chrome.windows.get(tab.windowId);
  return tab.active && window.focused && isRootURL(tab.url) && (!expectedURL || tab.url === expectedURL);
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
    await show("LOAD", "chưa nạp mã hỗ trợ; tải lại tab Logiscool một lần");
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
    await show("WAIT", "đã có lần thử; hãy tick tay hoặc tải lại sau 60 giây");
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
    await show("FRM", "không kết nối được iframe; kiểm tra quyền challenges.cloudflare.com rồi tải lại tab");
    return;
  }
  if (!root.focused || !await activeTab(tabId, root.href)) {
    await show("FOC", "đang chờ bạn đóng menu và chọn lại nội dung tab Logiscool");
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
  let reserved = false;
  let retrying = false;
  let point;
  const waitForFocus = async () => {
    retrying = true;
    await badge(tabId, "FOC", "đang chờ bạn đóng menu và chọn lại nội dung tab Logiscool", "#895515");
    return { retry: true, reason: "FOCUS" };
  };
  try {
    if (!await enabled()) return { retry: true, reason: "OFF" };
    if (!await activeTab(tabId)) return await waitForFocus();
    const readPoint = async () => {
      const checkbox = await chrome.tabs.sendMessage(tabId, { type: PREFIX + "checkbox" }, { documentId: sender.documentId });
      if (!checkbox) return null;
      return chrome.tabs.sendMessage(tabId, {
        type: PREFIX + "frame", frameURL: sender.url, point: checkbox
      }, { frameId: 0 });
    };
    point = await readPoint();
    if (point?.retry && point.reason === "FOCUS") return await waitForFocus();
    if (!validPoint(point)) throw new Error("Không xác định được đúng ô tick đang hiển thị; hãy tick tay.");
    const previous = (await chrome.storage.session.get(key))[key];
    if (previous && (previous.documentKey === point.documentKey || Date.now() - previous.at < COOLDOWN)) {
      await terminalBadge(tabId, point.documentKey, "WAIT", "đã thử ở trang này; hãy tick tay hoặc tải lại sau 60 giây", "#895515");
      return { retry: false };
    }

    await chrome.debugger.attach(target, "1.3");
    attached = true;
    // The debugger warning bar can shift the viewport. Measure again after attaching.
    const fresh = await readPoint();
    if (fresh?.retry && fresh.reason === "FOCUS") return await waitForFocus();
    if (!validPoint(fresh) || fresh.documentKey !== point.documentKey || fresh.href !== point.href) {
      throw new Error("Trang hoặc ô tick đã thay đổi; hãy tick tay.");
    }
    if (!await enabled()) { retrying = true; return { retry: true, reason: "OFF" }; }
    if (!await activeTab(tabId, fresh.href)) return await waitForFocus();
    point = fresh;
    await chrome.storage.session.set({ [key]: { documentKey: point.documentKey, at: Date.now() } });
    reserved = true;
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
    if (!await enabled()) { retrying = true; return { retry: true, reason: "OFF" }; }
    if (!await activeTab(tabId, point.href)) return await waitForFocus();
    const finalPoint = await readPoint();
    if (finalPoint?.retry && finalPoint.reason === "FOCUS") return await waitForFocus();
    if (!validPoint(finalPoint) || finalPoint.documentKey !== point.documentKey || finalPoint.href !== point.href) {
      throw new Error("Ô tick đã biến mất hoặc trang đã chuyển; đã hủy thao tác.");
    }
    point = finalPoint;
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mousePressed", x: point.x, y: point.y, button: "left", buttons: 1, clickCount: 1
    });
    pressed = true;
    await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 1
    });
    pressed = false;
    await terminalBadge(tabId, point.documentKey, "1", "đã gửi một lần tick; Cloudflare quyết định kết quả");
    return { retry: false, clicked: true };
  } catch (error) {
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
    if (reserved && retrying) {
      try { await chrome.storage.session.remove(key); } catch { /* Preserve the safe cooldown if cleanup fails. */ }
    }
    running.delete(tabId);
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || typeof message.type !== "string") return;
  if (message.type === PREFIX + "root-ready" && validRootSender(sender)) {
    (async () => {
      if (!await enabled()) return;
      // Focusing the root also wakes a child whose scan window has expired.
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

chrome.action.onClicked.addListener(async () => {
  const on = !await enabled();
  const tabs = await chrome.tabs.query({ url: ORIGIN + "/*" });
  await updateAction(on);
  for (const tab of tabs) {
    revisions.set(tab.id, (revisions.get(tab.id) || 0) + 1);
    await badge(tab.id, on ? "ON" : "OFF", on ? "đang bật; bấm để tắt" : "đang tắt; bấm để bật", on ? "#315c45" : "#687078");
  }
  // Publish enabled only after ON/OFF is drawn; a scan outcome must win over it.
  await chrome.storage.local.set({ enabled: on });
  for (const tab of tabs) {
    try { await chrome.tabs.sendMessage(tab.id, { type: PREFIX + "wake" }); } catch { /* Diagnose below shows LOAD. */ }
    if (on) await diagnose(tab.id);
  }
});

chrome.tabs.onRemoved.addListener(tabId => {
  revisions.delete(tabId);
  chrome.storage.session.remove(["attempt:" + tabId, "outcome:" + tabId]).catch(() => {});
});
chrome.runtime.onInstalled.addListener(() => { updateAction().catch(console.error); });
chrome.runtime.onStartup.addListener(() => { updateAction().catch(console.error); });
