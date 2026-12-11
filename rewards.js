(() => {
  const ORIGIN = "https://my.logiscool.com";
  const ALARM = "logiscool-helper-cookie-check";
  const MINUTE = 60_000;
  const BACKGROUND_URL = ORIGIN + "/app/my-projects/my-projects";
  let running = false;
  const appURL = value => {
    try { const url = new URL(value); return url.origin === ORIGIN && url.pathname.startsWith("/app/"); }
    catch { return false; }
  };
  const enabled = async () => (await chrome.storage.local.get("enabled")).enabled === true;

  async function background(tabs) {
    const settings = await chrome.storage.local.get(["cookieBackgroundEnabled","cookieNextBackgroundAt"]);
    if (settings.cookieBackgroundEnabled === false || !await enabled()) return;
    const saved = await chrome.storage.session.get("cookieBackgroundTab");
    let owned;
    if (Number.isInteger(saved.cookieBackgroundTab)) {
      try { owned = await chrome.tabs.get(saved.cookieBackgroundTab); } catch { /* Closed by the user. */ }
      if (!owned || owned.active || owned.url !== BACKGROUND_URL) {
        await chrome.storage.session.remove("cookieBackgroundTab");
        await chrome.storage.local.set({cookieNextBackgroundAt:Date.now()+30*MINUTE});
        return;
      }
    }
    // Only work while a user-owned Logiscool app tab remains open.
    if (!tabs.some(tab=>tab.id!==owned?.id)) return;
    if (!Number.isFinite(settings.cookieNextBackgroundAt)) {
      await chrome.storage.local.set({cookieNextBackgroundAt:Date.now()+30*MINUTE});
      return;
    }
    if (settings.cookieNextBackgroundAt > Date.now()) return;
    await chrome.storage.local.set({cookieNextBackgroundAt:Date.now()+30*MINUTE});
    if (!await enabled()) return;
    if (owned) {
      const current = await chrome.tabs.get(owned.id);
      if (current.active || current.url !== BACKGROUND_URL) { await chrome.storage.session.remove("cookieBackgroundTab"); return; }
      await chrome.tabs.reload(owned.id);
    } else {
      const created = await chrome.tabs.create({url:BACKGROUND_URL,active:false});
      await chrome.storage.session.set({cookieBackgroundTab:created.id});
    }
  }

  async function check() {
    if (running) return;
    running = true;
    let reservation;
    try {
      if (!await enabled()) return;
      const settings = await chrome.storage.local.get(["cookieBackgroundEnabled","cookieNextBackgroundAt"]);
      if (settings.cookieBackgroundEnabled !== false && !Number.isFinite(settings.cookieNextBackgroundAt)) {
        await chrome.storage.local.set({cookieNextBackgroundAt:Date.now()+30*MINUTE});
      }
      const saved = await chrome.storage.local.get("cookieRetryAt");
      const claimCooling = saved.cookieRetryAt > Date.now();
      const tabs = await chrome.tabs.query({url: ORIGIN + "/app/*"});
      const owner = (await chrome.storage.session.get("cookieBackgroundTab")).cookieBackgroundTab;
      if (!tabs.some(tab=>tab.id!==owner)) return;
      let sawReady = false, hasPendingClaim = false;
      for (const tab of tabs.slice(0, 4)) {
        if (tab.id===owner && settings.cookieBackgroundEnabled===false) continue;
        if (!appURL(tab.url) || !await enabled()) continue;
        const [read] = await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:"MAIN",func:logiscoolRewardOperation,args:["read"]});
        if (read?.result?.status !== "READY" || !read.documentId) continue;
        sawReady = true;
        const key = "cookieAttempts:" + tab.id;
        const previous = (await chrome.storage.local.get(key))[key];
        const attempted = previous?.documentId === read.documentId && Array.isArray(previous.names) ? previous.names : [];
        if (previous?.documentId === read.documentId && previous.stopped) continue;
        const name = read.result.eligible.find(name => !attempted.includes(name));
        if (!name) continue;
        const fresh = await chrome.tabs.get(tab.id);
        if (fresh.url !== tab.url || !await enabled()) continue;
        if (claimCooling) { hasPendingClaim = true; continue; }
        // Persist before dispatch: a worker or extension reload cannot repeat an uncertain claim.
        await chrome.storage.local.set({[key]:{documentId:read.documentId,names:[...attempted,name],stopped:true},cookieRetryAt:Date.now()+MINUTE});
        reservation = {key,documentId:read.documentId,names:[...attempted,name]};
        if (!await enabled()) return;
        const [claim] = await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[read.documentId]},world:"MAIN",func:logiscoolRewardOperation,args:["collect",name]});
        const confirmed = claim?.result?.status === "CREDIT_CONFIRMED" && claim.result.serverStatisticIncreased === true;
        const reason = ["NO_CREDIT_OBSERVED","NOT_AVAILABLE","COLLECT_ERROR"].includes(claim?.result?.status) ? claim.result.status : "UNKNOWN_RESULT";
        await chrome.storage.local.set({cookieLastResult:confirmed?"CONFIRMED":"WAITING",cookieLastReason:confirmed?null:reason,cookieLastCheckedAt:Date.now()});
        await chrome.storage.local.set({[key]:{documentId:read.documentId,names:[...attempted,name],stopped:!confirmed}});
        if (!confirmed) {
          await chrome.storage.local.set({[key]:{documentId:read.documentId,names:[...attempted,name],stopped:true},cookieRetryAt:Date.now()+MINUTE});
        }
        return;
      }
      if (sawReady && !hasPendingClaim) await background(tabs);
    } catch {
      if (reservation) await chrome.storage.local.set({[reservation.key]:{documentId:reservation.documentId,names:reservation.names,stopped:true}}).catch(()=>{});
      await chrome.storage.local.set({cookieRetryAt:Date.now()+MINUTE}).catch(()=>{});
      await chrome.storage.local.set({cookieLastResult:"WAITING",cookieLastReason:"CHECK_ERROR",cookieLastCheckedAt:Date.now()}).catch(()=>{});
    } finally { running = false; }
  }

  async function configure() {
    if (!await enabled()) { await chrome.alarms.clear(ALARM); return; }
    if (!await chrome.alarms.get(ALARM)) await chrome.alarms.create(ALARM,{periodInMinutes:1});
    await check();
  }
  chrome.alarms.onAlarm.addListener(alarm => {if(alarm.name===ALARM) void check();});
  chrome.runtime.onInstalled.addListener(()=>void configure());
  chrome.runtime.onStartup.addListener(()=>void configure());
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local" && changes.enabled) void configure();});
  chrome.tabs.onUpdated.addListener((_id,change,tab)=>{if(change.status==="complete" && appURL(tab.url)) void check();});
  chrome.tabs.onRemoved.addListener(id=>{void chrome.storage.local.remove("cookieAttempts:"+id);});
  chrome.tabs.onActivated.addListener(({tabId})=>{
    void chrome.storage.session.get("cookieBackgroundTab").then(async saved=>{
      if (saved.cookieBackgroundTab!==tabId) return;
      await chrome.storage.session.remove("cookieBackgroundTab");
      await chrome.storage.local.set({cookieNextBackgroundAt:Date.now()+30*MINUTE});
    });
  });
})();
