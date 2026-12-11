(() => {
  const ALARM = "logiscool-helper-update-check";
  const NOTIFICATION = "logiscool-helper-update";
  const RELEASE_API = "https://api.github.com/repos/TDUmii/logiscool-checkbox-helper/releases/latest";
  const RELEASE_PAGE = "https://github.com/TDUmii/logiscool-checkbox-helper/releases/latest";
  const DAY = 24 * 60 * 60 * 1000;
  let checking = false;

  function versionParts(value) {
    if (typeof value !== "string" || !/^v?(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2,3}$/.test(value)) return null;
    const parts = value.replace(/^v/, "").split(".").map(Number);
    if (parts.some(part => part > 65535) || parts.every(part => part === 0)) return null;
    while (parts.length < 4) parts.push(0);
    return parts;
  }

  function newer(left, right) {
    for (let index = 0; index < 4; index++) {
      if (left[index] !== right[index]) return left[index] > right[index];
    }
    return false;
  }

  async function ensureAlarm() {
    if (!await chrome.alarms.get(ALARM)) {
      await chrome.alarms.create(ALARM, { periodInMinutes: 24 * 60 });
    }
  }

  async function checkForUpdates() {
    if (checking) return;
    checking = true;
    try {
      const stored = await chrome.storage.local.get(["updateLastCheckedAt", "updateNotifiedVersion"]);
      const now = Date.now();
      const age = now - stored.updateLastCheckedAt;
      if (Number.isFinite(stored.updateLastCheckedAt) && age >= 0 && age < DAY) return;
      await chrome.storage.local.set({ updateLastCheckedAt: now });

      const response = await fetch(RELEASE_API, {
        headers: { Accept: "application/vnd.github+json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10_000)
      });
      if (!response.ok) return;
      const release = await response.json();
      if (!release || release.draft !== false || release.prerelease !== false) return;
      const latest = versionParts(release.tag_name);
      const current = versionParts(chrome.runtime.getManifest().version);
      const notified = versionParts(stored.updateNotifiedVersion);
      if (!latest || !current || !newer(latest, current) || (notified && !newer(latest, notified))) return;

      const version = release.tag_name.replace(/^v/, "");
      await chrome.notifications.create(NOTIFICATION, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icon128.png"),
        title: "Logiscool Helper có bản cập nhật",
        message: "Phiên bản " + version + " đã có. Bấm để mở trang tải và hướng dẫn cập nhật.",
        priority: 0
      });
      await chrome.storage.local.set({ updateNotifiedVersion: version });
    } catch {
      // Keep ordinary browsing unaffected when the network or notifications are unavailable.
    } finally {
      checking = false;
    }
  }

  async function initialize() {
    await ensureAlarm();
    await checkForUpdates();
  }

  chrome.runtime.onInstalled.addListener(() => initialize().catch(() => {}));
  chrome.runtime.onStartup.addListener(() => initialize().catch(() => {}));
  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === ALARM) return checkForUpdates();
  });
  chrome.notifications.onClicked.addListener(id => {
    if (id !== NOTIFICATION) return;
    return chrome.tabs.create({ url: RELEASE_PAGE })
      .then(() => chrome.notifications.clear(NOTIFICATION))
      .catch(() => {});
  });
  ensureAlarm().catch(() => {});
})();
