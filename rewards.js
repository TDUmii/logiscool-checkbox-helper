(() => {
  const ORIGIN = "https://my.logiscool.com";
  const ALARM = "logiscool-helper-cookie-check";
  const MINUTE = 60_000;
  const INTERVAL = 30*MINUTE;
  const BACKGROUND_URL = ORIGIN + "/app/my-projects/my-projects";
  const VERIFY_NOTICE = "logiscool-helper-verify";
  const SETTINGS = ["enabled", "cookieBackgroundEnabled", "cookieKeepRunning", "cookieNextBackgroundAt",
    "cookieBackgroundEvent", "cookieRetryAt", "cookieNotifyVerification"];
  const settings = () => chrome.storage.local.get(SETTINGS);
  const enabled = async () => (await chrome.storage.local.get("enabled")).enabled === true;
  const standalone = prefs => prefs.cookieBackgroundEnabled !== false && prefs.cookieKeepRunning === true;
  const challenge = tab => /^just a moment(?:[.…\s]|$)/i.test(tab?.title?.trim() || "");
  const asleep = tab => tab.discarded || tab.frozen;
  const navigating = tab => tab.status === "loading" || Boolean(tab.pendingUrl);
  const ownerId = async () => (await chrome.storage.session.get("cookieBackgroundTab")).cookieBackgroundTab;
  let running = false;
  let rerun = false;
  let hydrationTimer;

  function appURL(value) {
    try {
      const url = new URL(value);
      return url.origin === ORIGIN && url.pathname.startsWith("/app/") && !url.username && !url.password;
    } catch { return false; }
  }

  function ownedURL(value) {
    if (!appURL(value)) return false;
    const url = new URL(value);
    const query = [...url.searchParams];
    return url.pathname === "/app/my-projects/my-projects" && !url.hash &&
      (query.length === 0 || (query.length === 1 && query[0][0] === "search" && query[0][1] === ""));
  }

  function bounded(operation, timeoutMs) {
    let timer;
    const timeout = new Promise((_,reject) => {
      timer = setTimeout(() => reject(new Error("SCRIPT_TIMEOUT")), timeoutMs);
    });
    return Promise.race([operation,timeout]).finally(() => clearTimeout(timer));
  }

  // Keep one short diagnostic only. Never store URLs, titles or browser errors.
  function record(phase, reason, defer = false) {
    const at = Date.now();
    const change = {cookieBackgroundEvent: {at, phase, reason}};
    if (defer) change.cookieNextBackgroundAt = at + INTERVAL;
    return chrome.storage.local.set(change);
  }

  async function release(id, phase, reason) {
    if (!Number.isInteger(id) || await ownerId() !== id) return;
    await chrome.storage.session.remove("cookieBackgroundTab");
    await record(phase, reason, true);
  }

  async function inspectOwner(id, phase) {
    let tab;
    try { tab = await chrome.tabs.get(id); } catch { /* A lookup failure is not a close event. */ }
    if (!tab || tab.id !== id) {
      const {cookieLookupMiss} = await chrome.storage.session.get("cookieLookupMiss");
      if (cookieLookupMiss?.id === id && Date.now() - cookieLookupMiss.at >= MINUTE) {
        // If the browser also lost the removal event, do not accumulate abandoned owners.
        const all = await chrome.tabs.query({});
        if (!all.some(t => t.id === id)) return release(id, phase, "MISSING");
      }
      if (cookieLookupMiss?.id !== id) await chrome.storage.session.set({cookieLookupMiss:{id,at:Date.now()}});
      await record(phase, "LOOKUP_ERROR");
      return;
    }
    await chrome.storage.session.remove("cookieLookupMiss");
    if (tab.active) return release(id, phase, "ACTIVE");
    if (navigating(tab)) return;
    if (!ownedURL(tab.url)) return release(id, phase, "URL");
    return tab;
  }

  async function background(tabs, expectedId, scan) {
    const prefs = await settings();
    if (!prefs.enabled || prefs.cookieBackgroundEnabled === false || await ownerId() !== expectedId) return;
    const owned = Number.isInteger(expectedId) ? await inspectOwner(expectedId, "CHECK") : null;
    if (Number.isInteger(expectedId) && !owned) return;
    const personal = tabs.some(tab => tab.id !== expectedId && appURL(tab.url));
    if (!personal && !standalone(prefs)) return;
    // A challenge must be left in place until the site finishes verification.
    if (challenge(owned) || scan.ownerBlocked || (!owned && scan.blocked)) return;
    // An unattended redirect may be a login page. Wait for an app session before creating another tab.
    if (!owned && !scan.ready && prefs.cookieBackgroundEvent?.reason === "URL") {
      scan.state = "NEEDS_APP";
      return;
    }
    if (!Number.isFinite(prefs.cookieNextBackgroundAt) || prefs.cookieNextBackgroundAt > Date.now()) return;

    const createOptions = {url:BACKGROUND_URL, active:false};
    if (!owned && !personal) {
      const windows = await chrome.tabs.query({active:true, windowType:"normal"});
      const target = windows.find(tab => !tab.incognito && Number.isInteger(tab.windowId));
      if (!target) return;
      createOptions.windowId = target.windowId;
    }
    const fresh = await settings();
    if (!fresh.enabled || fresh.cookieBackgroundEnabled === false || fresh.cookieNextBackgroundAt > Date.now() ||
        (!personal && !standalone(fresh)) || await ownerId() !== expectedId) return;
    if (owned) {
      const current = await inspectOwner(expectedId, "PRE_RELOAD");
      if (!current || challenge(current) || await ownerId() !== expectedId) return;
      await chrome.tabs.reload(expectedId);
      await record("BACKGROUND", "RELOADED", true);
      scan.state = "REFRESHING";
    } else {
      const created = await chrome.tabs.create(createOptions);
      if (!Number.isInteger(created.id) || created.active) {
        await record("BACKGROUND", "ACTIVE", true);
        return;
      }
      await chrome.storage.session.set({cookieBackgroundTab:created.id});
      await record("BACKGROUND", "CREATED", true);
      scan.state = "OPENING";
    }
  }

  async function pickTabs(tabs, owner, prefs, scan) {
    const available = [];
    let owned;
    for (const tab of tabs) {
      if (!appURL(tab.url) || (tab.id === owner && prefs.cookieBackgroundEnabled === false)) continue;
      scan.total++;
      if (asleep(tab)) { scan.suspended++; continue; }
      if (navigating(tab)) { scan.loading++; continue; }
      if (challenge(tab)) {
        scan.blocked++;
        if (tab.id === owner) scan.ownerBlocked = true;
        continue;
      }
      if (tab.id === owner) {
        if (ownedURL(tab.url) && !tab.active) owned = tab;
      } else available.push(tab);
    }

    // Reserve a place for the managed tab. Rotate the rest across worker restarts.
    const limit = owned ? 3 : 4;
    const {cookieCursor} = await chrome.storage.session.get("cookieCursor");
    const start = Math.max(0, available.findIndex(tab => tab.id === cookieCursor));
    const ordered = available.slice(start).concat(available.slice(0,start));
    if (ordered.length > limit) {
      await chrome.storage.session.set({cookieCursor:ordered[limit].id});
    } else if (cookieCursor !== undefined) {
      await chrome.storage.session.remove("cookieCursor");
    }
    return (owned ? [owned] : []).concat(ordered.slice(0,limit));
  }

  async function alignAlarm(deadline) {
    // A repeating alarm just before the claim deadline otherwise wastes a whole minute.
    if (!await enabled()) return;
    await chrome.alarms.create(ALARM, {when: deadline + 500, periodInMinutes:1});
    if (!await enabled()) await chrome.alarms.clear(ALARM);
  }

  async function saveScan(scan, prefs) {
    if (!scan.state) {
      scan.state = scan.pending ? "COOLDOWN" : scan.blocked ? "VERIFY" :
        scan.stopped ? "UNCERTAIN" : scan.ready ? "EMPTY" : scan.failed ? "UNAVAILABLE" :
        scan.loading ? "LOADING" : scan.suspended ? "SLEEPING" : "NO_TAB";
    }
    scan.at = Date.now();
    await chrome.storage.session.set({cookieScan:scan});
    const {cookieVerifySince} = await chrome.storage.session.get("cookieVerifySince");
    if (!scan.blocked || prefs.cookieNotifyVerification === false) {
      if (cookieVerifySince !== undefined) {
        await chrome.storage.session.remove("cookieVerifySince");
        await chrome.notifications.clear(VERIFY_NOTICE).catch(()=>{});
      }
      return;
    }
    if (!Number.isFinite(cookieVerifySince)) {
      await chrome.storage.session.set({cookieVerifySince:scan.at});
      return;
    }
    if (scan.at - cookieVerifySince < 90_000) return;
    const local = await chrome.storage.local.get(["cookieVerifyNotifiedAt","cookieNotifyVerification","enabled"]);
    if (!local.enabled || local.cookieNotifyVerification === false || local.cookieVerifyNotifiedAt >= cookieVerifySince ||
        scan.at - local.cookieVerifyNotifiedAt < INTERVAL) return;
    await chrome.notifications.create(VERIFY_NOTICE, {
      type:"basic", iconUrl:chrome.runtime.getURL("icon128.png"),
      title:"Logiscool đang chờ xác minh",
      message:"Khi tiện, hãy xác minh trên tab Logiscool. Tiện ích sẽ tự quét lại khi vào được ứng dụng.",
      priority:0
    }).then(() => chrome.storage.local.set({cookieVerifyNotifiedAt:scan.at})).catch(()=>{});
  }

  async function claim(tab, read, name, attempted, scan) {
    const key = "cookieAttempts:" + tab.id;
    const attempt = {documentId:read.documentId,names:[...attempted,name],stopped:true};
    const deadline = Date.now() + MINUTE;
    // Persist before dispatch. A worker restart must never replay an ambiguous result.
    await chrome.storage.local.set({[key]:attempt,cookieRetryAt:deadline});
    if (!await enabled()) return;
    let confirmed = false;
    let reason;
    try {
      const [result] = await bounded(chrome.scripting.executeScript({
        target:{tabId:tab.id,documentIds:[read.documentId]}, world:"MAIN",
        func:logiscoolRewardOperation, args:["collect",name]
      }),15_000);
      confirmed = result?.result?.status === "CREDIT_CONFIRMED" && result.result.serverStatisticIncreased === true;
      const status = result?.result?.status;
      reason = ["NO_CREDIT_OBSERVED","NOT_AVAILABLE","COLLECT_ERROR"].includes(status) ? status : "UNKNOWN_RESULT";
    } catch (error) {
      reason = error?.message === "SCRIPT_TIMEOUT" ? "SCRIPT_TIMEOUT" : "CHECK_ERROR";
    }
    // NOT_AVAILABLE is returned before the app callback runs. Only skip that position.
    const stopped = !confirmed && reason !== "NOT_AVAILABLE";
    const retryAt = confirmed ? deadline : Date.now() + MINUTE;
    const result = confirmed ? "CONFIRMED" : "WAITING";
    const changes = {cookieLastResult:result,cookieLastReason:confirmed ? null : reason,
      cookieLastCheckedAt:Date.now(),cookieRetryAt:retryAt};
    const stored = (await chrome.storage.local.get(key))[key];
    if (stored?.documentId === read.documentId) changes[key] = {...attempt,stopped};
    await chrome.storage.local.set(changes);
    scan.state = confirmed ? "CONFIRMED" : stopped ? "UNCERTAIN" : "CHANGED";
    await alignAlarm(retryAt).catch(()=>{});
  }

  async function check(requestAgain = false) {
    if (running) { rerun ||= requestAgain; return; }
    running = true;
    const scan = {total:0,read:0,ready:0,blocked:0,suspended:0,failed:0,loading:0,stopped:0,pending:0};
    let prefs;
    try {
      prefs = await settings();
      if (prefs.enabled !== true) return;
      const tabs = await chrome.tabs.query({url:ORIGIN + "/app/*"});
      const owner = await ownerId();
      const personal = tabs.some(tab => tab.id !== owner && appURL(tab.url));
      const startNow = standalone(prefs) && !tabs.length && !Number.isInteger(owner) && !prefs.cookieBackgroundEvent;
      if (prefs.cookieBackgroundEnabled !== false && (!Number.isFinite(prefs.cookieNextBackgroundAt) ||
          (startNow && prefs.cookieNextBackgroundAt > Date.now()))) {
        await chrome.storage.local.set({cookieNextBackgroundAt:Date.now() + (startNow ? 0 : INTERVAL)});
      }
      if (!personal && !standalone(prefs)) {
        scan.state = "NO_TAB";
        return;
      }
      const candidates = await pickTabs(tabs, owner, prefs, scan);
      for (const tab of candidates) {
        if (!await enabled()) return;
        scan.read++;
        let read;
        try {
          [read] = await bounded(chrome.scripting.executeScript({
            target:{tabId:tab.id,frameIds:[0]},world:"MAIN",func:logiscoolRewardOperation,args:["read"]
          }),5_000);
        } catch { scan.failed++; continue; }
        const result = read?.result;
        if (result?.status === "VERIFY") {
          scan.blocked++;
          if (tab.id === owner) scan.ownerBlocked = true;
          continue;
        }
        if (result?.status !== "READY" || !read.documentId || !Array.isArray(result.eligible)) {
          if (["WAIT","UNSUPPORTED_APP"].includes(result?.status)) scan.loading++;
          else scan.failed++;
          continue;
        }
        scan.ready++;
        if (Number.isSafeInteger(result.locationsChecked) && result.locationsChecked > 0) {
          scan.locations = result.locationsChecked;
        }
        const key = "cookieAttempts:" + tab.id;
        const previous = (await chrome.storage.local.get(key))[key];
        const sameDocument = previous?.documentId === read.documentId;
        if (sameDocument && previous.stopped) { scan.stopped++; continue; }
        const attempted = sameDocument && Array.isArray(previous.names) ? previous.names : [];
        const name = result.eligible.find(point => typeof point === "string" && !attempted.includes(point));
        if (!name) continue;
        let fresh;
        try { fresh = await chrome.tabs.get(tab.id); } catch { scan.failed++; continue; }
        if (fresh.url !== tab.url || navigating(fresh) || asleep(fresh) || challenge(fresh)) continue;
        const current = await settings();
        if (!current.enabled) return;
        if (tab.id === owner && (current.cookieBackgroundEnabled === false || await ownerId() !== owner ||
            fresh.active || (!personal && !standalone(current)))) continue;
        if (current.cookieRetryAt > Date.now()) { scan.pending++; continue; }
        await claim(tab, read, name, attempted, scan);
        return;
      }
      if (!scan.pending) await background(await chrome.tabs.query({url:ORIGIN + "/app/*"}),owner,scan);
    } catch {
      scan.state = "UNAVAILABLE";
    } finally {
      try {
        if (prefs?.enabled && await enabled()) await saveScan(scan,prefs);
      } catch { /* UI diagnostics must not hold the scheduler lock. */ }
      running = false;
      if (rerun) {
        rerun = false;
        void check();
      }
    }
  }

  async function configure() {
    if (!await enabled()) {
      clearTimeout(hydrationTimer);
      await chrome.alarms.clear(ALARM);
      await chrome.storage.session.remove("cookieVerifySince");
      await chrome.notifications?.clear(VERIFY_NOTICE).catch(()=>{});
      return;
    }
    if (!await chrome.alarms.get(ALARM)) await chrome.alarms.create(ALARM,{periodInMinutes:1});
    await check();
  }
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if (message?.type === "logiscool-helper:scan-now" && sender.id === chrome.runtime.id &&
        sender.url === chrome.runtime.getURL("options.html") && sender.frameId === 0) {
      check(true).then(() => respond(true), () => respond(false));
      return true;
    }
    if (message?.type!=="logiscool-helper:cookie-status" || sender.id!==chrome.runtime.id ||
        sender.frameId!==0 || !appURL(sender.url) || !appURL(sender.tab?.url)) return;
    (async()=>{
      const [alarm,local,session] = await Promise.all([
        chrome.alarms.get(ALARM),
        chrome.storage.local.get(["enabled","cookieNextBackgroundAt","cookieRetryAt"]),
        chrome.storage.session.get("cookieBackgroundTab")
      ]);
      let owned;
      if (Number.isInteger(session.cookieBackgroundTab)) {
        try { owned=await chrome.tabs.get(session.cookieBackgroundTab); } catch { /* The tab may be closed. */ }
      }
      return {enabled:local.enabled===true,checking:running,
        alarm:alarm?{scheduledTime:alarm.scheduledTime,periodInMinutes:alarm.periodInMinutes}:null,
        nextBackgroundAt:Number.isFinite(local.cookieNextBackgroundAt)?local.cookieNextBackgroundAt:null,
        retryAt:Number.isFinite(local.cookieRetryAt)?local.cookieRetryAt:null,
        background:owned?{id:owned.id,active:owned.active===true,discarded:owned.discarded===true,expectedURL:ownedURL(owned.url),status:owned.status}:null};
    })().then(respond,()=>respond({error:"STATUS_UNAVAILABLE"}));
    return true;
  });
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) void check(); });
  chrome.runtime.onInstalled.addListener(() => void configure());
  chrome.runtime.onStartup.addListener(() => void configure());
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== "local") return;
    if (changes.enabled) { void configure(); return; }
    if (changes.cookieKeepRunning || changes.cookieBackgroundEnabled || changes.cookieNotifyVerification) {
      void check(true);
    }
  });
  chrome.tabs.onUpdated.addListener((_id,change,tab) => {
    if (!appURL(tab.url) || (change.status !== "complete" && change.frozen !== false && change.discarded !== false)) return;
    void check(true);
    // The document can finish before the app is ready. Do one bounded follow-up.
    clearTimeout(hydrationTimer);
    hydrationTimer = setTimeout(() => void check(), 7_000);
  });
  chrome.tabs.onRemoved.addListener(id => {
    void chrome.storage.local.remove("cookieAttempts:" + id);
    void release(id, "REMOVED", "CLOSED");
  });
  chrome.tabs.onActivated.addListener(({tabId}) => void release(tabId, "ACTIVATED", "ACTIVE"));
  // A service worker may restart without an onStartup or onInstalled event.
  void configure().catch(()=>{});
})();
