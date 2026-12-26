(() => {
  const ORIGIN = "https://my.logiscool.com";
  const ALARM = "logiscool-helper-cookie-check";
  const MINUTE = 60_000;
  const PAIR_DELAY = 5_000;
  const INTERVAL = 30*MINUTE;
  const BACKGROUND_URL = ORIGIN + "/app/my-projects/my-projects";
  const VERIFY_NOTICE = "logiscool-helper-verify";
  const SETTINGS = ["enabled", "cookieBackgroundEnabled", "cookieKeepRunning", "cookieNextBackgroundAt",
    "cookieBackgroundEvent", "cookieRetryAt", "cookieNotifyVerification", "cookieKeepAwake", "cookiePairEnabled"];
  const settings = () => chrome.storage.local.get(SETTINGS);
  const enabled = async () => (await chrome.storage.local.get("enabled")).enabled === true;
  const standalone = prefs => prefs.cookieBackgroundEnabled !== false && prefs.cookieKeepRunning === true;
  const challenge = tab => /^just a moment(?:[.…\s]|$)/i.test(tab?.title?.trim() || "");
  const asleep = tab => tab.discarded || tab.frozen;
  const navigating = tab => tab.status === "loading" || Boolean(tab.pendingUrl);
  const loadingAssets = tab => tab.status === "loading" && !tab.pendingUrl && ownedURL(tab.url) &&
    !tab.active && !tab.pinned && !asleep(tab) && !challenge(tab);
  const ownerId = async () => (await chrome.storage.session.get("cookieBackgroundTab")).cookieBackgroundTab;
  const heldTab = async () => (await chrome.storage.session.get("cookieHeldTab")).cookieHeldTab;
  const siteTabs = async () => (await bounded(chrome.tabs.query({url:ORIGIN + "/*"}), 5_000)).filter(t=>!t.incognito);
  const getTab = id => bounded(chrome.tabs.get(id), 5_000);
  const previousSlot = prefs => ["OPENING","CREATED","RELOADING","RELOADED","ACTIVE","URL","PINNED",
    "LOOKUP_ERROR","REPLACED","RESUMED","REUSED"].includes(prefs.cookieBackgroundEvent?.reason);
  let running = false;
  let rerun = false;
  let rerunVisibleOnly = false;
  let hydrationTimer;
  let routeTimer;
  let readRetryTimer;
  let nextReadRetry = 0;
  let pairTimer;
  let pair;
  let visibleHint;
  let nextHintAt = 0;
  let hintTimer;
  let renderTimer;
  let slotChanges = Promise.resolve();

  // Activation, removal and navigation notifications can arrive between two storage awaits.
  function changeSlot(action) {
    const next = slotChanges.then(action);
    slotChanges = next.catch(()=>{});
    return next;
  }

  function appURL(value) {
    try {
      const url = new URL(value);
      return url.origin === ORIGIN && url.pathname.startsWith("/app/") && !url.username && !url.password;
    } catch { return false; }
  }

  function signIn(tab) {
    try {
      const url = new URL(tab.url);
      return url.origin === ORIGIN && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:login|sign-?in|logout|auth|sso)(?:\/|$)/i.test(url.pathname);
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

  // Only undo a change we made ourselves. Never change selection, focus or user tab settings.
  async function protect(tab) {
    const {cookieProtectedTab:id} = await chrome.storage.session.get("cookieProtectedTab");
    if (Number.isInteger(id) && id !== tab?.id) {
      try { await bounded(chrome.tabs.update(id,{autoDiscardable:true}),3_000); } catch { /* Closed. */ }
      await chrome.storage.session.remove("cookieProtectedTab");
    }
    if (!tab || tab.id === id || tab.autoDiscardable !== true || tab.active || tab.pinned ||
        !ownedURL(tab.url) || navigating(tab) || asleep(tab) || challenge(tab)) return;
    const prefs = await settings();
    if (!prefs.enabled || prefs.cookieKeepAwake === false || prefs.cookieBackgroundEnabled === false ||
        await ownerId() !== tab.id) return;
    try {
      await chrome.storage.session.set({cookieProtectedTab:tab.id});
      await bounded(chrome.tabs.update(tab.id,{autoDiscardable:false}),3_000);
    } catch { /* A browser may decline the hint. The normal schedule still applies. */ }
  }

  function release(id, phase, reason, replacement) {
    return changeSlot(async () => {
      if (!Number.isInteger(id)) return;
      const held = await heldTab();
      const owned = await ownerId() === id;
      if (!owned && held?.id !== id) return;
      if (!owned && (reason === "ACTIVE" || (held.reason === reason && replacement === undefined))) return;
      if (owned && Number.isInteger(replacement)) {
        // Discarding a tab can replace its browser id without adding a tab. Transfer
        // ownership only along the browser's replacement event, never by URL alone.
        const next = await getTab(replacement).catch(()=>null);
        if (next && !next.active && !next.pinned && !next.incognito && ownedURL(next.url) &&
            (!next.pendingUrl || ownedURL(next.pendingUrl))) {
          await chrome.storage.session.set({cookieBackgroundTab:replacement});
          const {cookieProtectedTab} = await chrome.storage.session.get("cookieProtectedTab");
          if (cookieProtectedTab === id) await chrome.storage.session.set({cookieProtectedTab:replacement});
          await record("REPLACED","RESUMED");
          return;
        }
      }
      if (reason === "CLOSED" || reason === "MISSING") {
        await chrome.storage.session.remove("cookieHeldTab");
      } else {
        // Keep the slot occupied even if this tab is now in use or has left the app.
        await chrome.storage.session.set({cookieHeldTab:{id:replacement ?? id,reason}});
      }
      if (owned) await chrome.storage.session.remove("cookieBackgroundTab");
      await protect(null);
      await record(phase, reason === "MISSING" && held?.reason === "URL" ? "URL" : reason, true);
    });
  }

  async function resumePaused(tabs, prefs) {
    const held = await heldTab();
    if (!held || prefs.cookieBackgroundEnabled === false) return;
    const tab = tabs.find(t => t.id === held.id);
    if (!tab) {
      // A tab may still exist on another site. Only an independently confirmed
      // removal may free its slot, even when a lookup fails transiently.
      try { await getTab(held.id); } catch {
        const all = await bounded(chrome.tabs.query({}),5_000);
        if (!all.some(t=>t.id === held.id)) await release(held.id,"CHECK","MISSING");
      }
      return;
    }
    if (held.reason !== "ACTIVE" || navigating(tab)) return;
    if (!ownedURL(tab.url) || tab.pinned) return release(held.id,"CHECK",tab.pinned ? "PINNED" : "URL");
    if (tab.active || (!standalone(prefs) && !tabs.some(t => t.id !== held.id && appURL(t.url)))) return;
    await changeSlot(async () => {
      const paused = await heldTab();
      if (paused?.id !== held.id || paused.reason !== "ACTIVE" || Number.isInteger(await ownerId())) return;
      const current = await getTab(held.id);
      if (current.active || current.pinned || navigating(current) || !ownedURL(current.url)) return;
      await chrome.storage.session.set({cookieBackgroundTab:held.id});
      await chrome.storage.session.remove("cookieHeldTab");
      await record("CHECK","RESUMED");
    });
  }

  async function inspectOwner(id, phase, allowSlowLoad = false) {
    let tab;
    try { tab = await getTab(id); } catch { /* A lookup failure is not a close event. */ }
    if (!tab || tab.id !== id) {
      const {cookieLookupMiss} = await chrome.storage.session.get("cookieLookupMiss");
      if (cookieLookupMiss?.id === id && Date.now() - cookieLookupMiss.at >= MINUTE) {
        // If the browser also lost the removal event, do not accumulate abandoned owners.
        const all = await bounded(chrome.tabs.query({}),5_000);
        if (!all.some(t => t.id === id)) return release(id, phase, "MISSING");
      }
      if (cookieLookupMiss?.id !== id) await chrome.storage.session.set({cookieLookupMiss:{id,at:Date.now()}});
      await record(phase, "LOOKUP_ERROR");
      return;
    }
    await chrome.storage.session.remove("cookieLookupMiss");
    if (tab.pinned) return release(id, phase, "PINNED");
    if (tab.active) return release(id, phase, "ACTIVE");
    if (navigating(tab) && !(allowSlowLoad && loadingAssets(tab))) return;
    if (!ownedURL(tab.url)) return release(id, phase, "URL");
    return tab;
  }

  // Session ownership is cleared on extension reload. A matching URL is a reason to
  // avoid opening another tab, never authority to refresh an existing one.
  function existingSlot(tabs, prefs, scan) {
    const projects = tabs.filter(t => ownedURL(t.url) || ownedURL(t.pendingUrl));
    if (tabs.some(signIn) && (!scan.ready || previousSlot(prefs))) {
      if (!scan.blocked) scan.state = "NEEDS_APP";
      return true;
    }
    if (projects.length < 2 && !(projects.length && previousSlot(prefs))) return false;
    scan.existing = projects.length;
    const tab = projects[0];
    if (projects.length === 1 && !tab.active && !tab.pinned && !tab.incognito && !navigating(tab) &&
        !challenge(tab) && (standalone(prefs) || tabs.some(t => t.id !== tab.id && appURL(t.url)))) {
      scan.reusable = tab.id;
    }
    return true;
  }

  async function reuseTab() {
    const {cookieScan:scan} = await chrome.storage.session.get("cookieScan");
    if (!Number.isInteger(scan?.reusable)) return false;
    const used = await changeSlot(async () => {
      const prefs = await settings();
      const held = await heldTab();
      if (!prefs.enabled || prefs.cookieBackgroundEnabled === false || (held && held.id !== scan.reusable) ||
          Number.isInteger(await ownerId())) return false;
      const tabs = await siteTabs();
      const fresh = {ready:scan.ready};
      if (!existingSlot(tabs,prefs,fresh) || fresh.reusable !== scan.reusable) return false;
      const tab = await getTab(scan.reusable);
      if (tab.active || tab.pinned || tab.incognito || navigating(tab) || challenge(tab) || !ownedURL(tab.url)) return false;
      await record("OPTIONS","REUSED",true);
      await chrome.storage.session.set({cookieBackgroundTab:tab.id});
      await chrome.storage.session.remove("cookieHeldTab");
      return true;
    });
    await check(true);
    return used;
  }

  async function background(tabs, expectedId, scan) {
    const prefs = await settings();
    if (!prefs.enabled || prefs.cookieBackgroundEnabled === false || await ownerId() !== expectedId) return;
    const owned = Number.isInteger(expectedId) ? await inspectOwner(expectedId, "CHECK",scan.slowReady) : null;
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
    if (!owned) {
      const held = await heldTab();
      const existing = existingSlot(tabs,prefs,scan);
      if (held && held.id !== scan.reusable) delete scan.reusable;
      if (held || existing) return;
    }
    if (!Number.isFinite(prefs.cookieNextBackgroundAt) || prefs.cookieNextBackgroundAt > Date.now()) return;

    const createOptions = {url:BACKGROUND_URL, active:false};
    if (!owned && !personal) {
      const windows = await bounded(chrome.tabs.query({active:true, windowType:"normal"}),5_000);
      const target = windows.find(tab => !tab.incognito && Number.isInteger(tab.windowId));
      if (!target) return;
      createOptions.windowId = target.windowId;
    }
    const fresh = await settings();
    if (!fresh.enabled || fresh.cookieBackgroundEnabled === false || fresh.cookieNextBackgroundAt > Date.now() ||
        (!personal && !standalone(fresh)) || await ownerId() !== expectedId) return;
    if (owned) {
      const current = await inspectOwner(expectedId, "PRE_RELOAD",scan.slowReady);
      if (!current || challenge(current) || await ownerId() !== expectedId) return;
      // Reserve the interval before a browser-side effect, including if it never replies.
      await record("BACKGROUND", "RELOADING", true);
      const last = await settings();
      if (!last.enabled || last.cookieBackgroundEnabled === false || (!personal && !standalone(last)) ||
          await ownerId() !== expectedId) return;
      const live = await getTab(expectedId);
      if (live.active || live.pinned || (navigating(live) && !(scan.slowReady && loadingAssets(live))) ||
          !ownedURL(live.url) || challenge(live)) return;
      await bounded(chrome.tabs.reload(expectedId),8_000);
      if (await ownerId() !== expectedId) return;
      await record("BACKGROUND", "RELOADED", true);
      scan.state = "REFRESHING";
    } else {
      await changeSlot(async () => {
        if (await heldTab() || Number.isInteger(await ownerId())) return;
        const latest = await siteTabs();
        const current = await settings();
        if (!current.enabled || current.cookieBackgroundEnabled === false || current.cookieNextBackgroundAt > Date.now() ||
            (!standalone(current) && !latest.some(t=>appURL(t.url))) || latest.some(challenge) ||
            existingSlot(latest,current,scan)) return;
        await record("BACKGROUND", "OPENING", true);
        const created = await bounded(chrome.tabs.create(createOptions),8_000);
        if (!Number.isInteger(created?.id)) return;
        if (created.active) {
          await chrome.storage.session.set({cookieHeldTab:{id:created.id,reason:"ACTIVE"}});
          await record("BACKGROUND", "ACTIVE", true);
          return;
        }
        await chrome.storage.session.set({cookieBackgroundTab:created.id});
        await record("BACKGROUND", "CREATED", true);
        scan.state = "OPENING";
      });
    }
  }

  async function pickTabs(tabs, owner, prefs, scan, proof) {
    const available = [];
    let owned;
    // A committed page may be usable while a secondary resource is still loading.
    // Never treat a pending navigation, a verification page or a personal tab this way.
    const {cookieSlowLoad:slow} = await chrome.storage.session.get("cookieSlowLoad");
    const slowTab = tabs.find(t => t.id === owner && loadingAssets(t));
    if (slowTab && slow?.id !== owner) {
      await chrome.storage.session.set({cookieSlowLoad:{id:owner,at:Date.now()}});
    } else if (!slowTab && slow) {
      await chrome.storage.session.remove("cookieSlowLoad");
    }
    for (const tab of tabs) {
      if (tab.incognito || (tab.id === owner && prefs.cookieBackgroundEnabled === false)) continue;
      if (!appURL(tab.url) && !challenge(tab)) continue;
      scan.total++;
      if (challenge(tab)) {
        scan.blocked++;
        if (asleep(tab)) scan.suspended++;
        if (tab.id === owner) scan.ownerBlocked = true;
        continue;
      }
      if (asleep(tab)) { scan.suspended++; continue; }
      if (navigating(tab)) {
        if (tab !== slowTab || slow?.id !== owner || Date.now()-slow.at < 90_000) {
          scan.loading++; continue;
        }
        scan.slow = true;
      }
      if (tab.id === owner) {
        if (ownedURL(tab.url) && !tab.active && !tab.pinned) owned = tab;
      } else available.push(tab);
    }

    // Reserve a place for the managed tab. Rotate the rest across worker restarts.
    const limit = owned ? 3 : 4;
    const {cookieCursor,cookieLastServed} = await chrome.storage.session.get(["cookieCursor","cookieLastServed"]);
    const start = Math.max(0, available.findIndex(tab => tab.id === cookieCursor));
    const ordered = available.slice(start).concat(available.slice(0,start));
    if (ordered.length < 2 && cookieCursor !== undefined) {
      await chrome.storage.session.remove("cookieCursor");
    }
    const candidates = ordered.slice(0,limit);
    if (owned) candidates.splice(cookieLastServed === owner ? 1 : 0,0,owned);
    const active = ordered.find(t=>t.active);
    // Read the outstanding document before a different collection can change
    // the shared statistic. This is a read only, never a retry of the old call.
    if (proof) {
      const pending = proof.id === owned?.id ? owned : available.find(t=>t.id === proof.id);
      if (pending) {
        const index = candidates.indexOf(pending);
        if (index >= 0) candidates.splice(index,1);
        candidates.unshift(pending);
        if (candidates.length > 4) {
          const spare = candidates.findLastIndex(t=>t !== pending && t !== owned && t !== active);
          candidates.splice(spare,1);
        }
      }
    }
    // A successful claim ends the pass early. Rotate only past pages actually read.
    return {candidates, active, nextAfter(tab) {
      if (tab === owned || ordered.length < 2 || ordered.indexOf(tab) >= limit) return;
      return ordered[(ordered.indexOf(tab) + 1) % ordered.length].id;
    }};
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
        scan.stopped ? "UNCERTAIN" : scan.partial ? "PARTIAL" : scan.ready ? "EMPTY" : scan.failed ? "UNAVAILABLE" :
        scan.loading ? "LOADING" : scan.suspended ? "SLEEPING" : "NO_TAB";
    }
    scan.at = Date.now();
    await chrome.storage.session.set({cookieScan:scan});
    const {cookieVerifySince} = await chrome.storage.session.get("cookieVerifySince");
    if (!scan.blocked || prefs.cookieNotifyVerification === false) {
      if (cookieVerifySince !== undefined) {
        await chrome.storage.session.remove("cookieVerifySince");
        await bounded(chrome.notifications.clear(VERIFY_NOTICE),3_000).catch(()=>{});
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
    await bounded(chrome.notifications.create(VERIFY_NOTICE, {
      type:"basic", iconUrl:chrome.runtime.getURL("icon128.png"),
      title:"Logiscool đang chờ xác minh",
      message:"Khi tiện, hãy xác minh trên tab Logiscool. Tiện ích sẽ tự quét lại khi vào được ứng dụng.",
      priority:0
    }),3_000).then(() => chrome.storage.local.set({cookieVerifyNotifiedAt:scan.at})).catch(()=>{});
  }

  const dayKey = at => {
    const d = new Date(at);
    return [d.getFullYear(),d.getMonth()+1,d.getDate()].join("-");
  };

  async function daily(confirmed, uncertain, previousAt) {
    const day = dayKey(Date.now());
    const {cookieDaily:last} = await chrome.storage.local.get("cookieDaily");
    const counts = last?.day === day ? last : {day,confirmed:0,uncertain:0};
    if (confirmed) counts.confirmed++;
    if (uncertain) counts.uncertain++;
    if (previousAt && dayKey(previousAt) === day) counts.uncertain = Math.max(0, counts.uncertain-1);
    return counts;
  }

  async function confirmLate(tab, read, previous, scan) {
    const {cookiePendingProof:proof} = await chrome.storage.session.get("cookiePendingProof");
    if (!proof || proof.id !== tab.id || proof.documentId !== read.documentId ||
        previous.names?.at(-1) !== proof.name) return false;
    if (Date.now() - proof.at > 5*MINUTE) return false;
    const result = read.result;
    // Never replay the old call. Both the application counter and that exact offer
    // must have changed in the same document, with no newer attempt in this profile.
    if (result.statistic !== proof.before + 1 || result.locationsFailed || result.eligible.includes(proof.name)) return false;
    const key = "cookieAttempts:" + tab.id;
    const stored = await chrome.storage.local.get([key,"cookieLastCheckedAt","cookieLastResult","enabled"]);
    if (!stored.enabled || stored.cookieLastResult !== "WAITING" || stored.cookieLastCheckedAt !== proof.at ||
        stored[key]?.documentId !== read.documentId || !stored[key].stopped) return false;
    await chrome.storage.local.set({[key]:{...previous,stopped:false},cookieLastCheckedAt:Date.now(),
      cookieLastResult:"CONFIRMED",cookieLastReason:null,cookieDaily:await daily(true,false,proof.at)});
    await chrome.storage.session.remove("cookiePendingProof");
    scan.late = true;
    return true;
  }

  // The fast follow-up is single-use. A new view is never trusted just because
  // its URL changed. A freshly rendered button must be verified in that view.
  function cancelPair() {
    clearTimeout(pairTimer);
    pair = undefined;
  }

  function armPair(receipt, url, target) {
    cancelPair();
    pair = {...receipt,url,target};
    const delay = receipt.readyAt-Date.now();
    if (delay > 0) pairTimer = setTimeout(()=>void check(true),delay+100);
  }

  function forgetReceipt() {
    cancelPair();
    visibleHint = undefined;
    clearTimeout(hintTimer);
    clearTimeout(renderTimer);
    hintTimer = undefined;
    return chrome.storage.session.remove("cookieVisibleReceipt");
  }

  // The content script only signals a possible button. It sends no page text,
  // URL, position, or reward name. Coalesce bursts from rerendering the card.
  function rewardAppeared(sender) {
    clearTimeout(renderTimer);
    visibleHint = {id:sender.tab.id,documentId:sender.documentId,url:sender.tab.url,until:Date.now()+15_000,reads:0};
    if (hintTimer !== undefined) return;
    const wake = () => {
      hintTimer = undefined;
      nextHintAt = Date.now()+1_000;
      void check(true,true);
    };
    if (Date.now() >= nextHintAt) wake();
    else hintTimer = setTimeout(wake,nextHintAt-Date.now());
  }

  // The button and the app's permission/statistic can become ready in either
  // order. Limit extra reads to the render that sent the signal.
  function waitForRender(hint) {
    if (!hint || visibleHint !== hint || hint.reads >= 3) return;
    const delay = [600,1_800,4_000][hint.reads++];
    if (Date.now()+delay >= hint.until) return;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(()=>{
      if (visibleHint === hint && Date.now() < hint.until) void check(true,true);
    },delay);
  }

  function pairedOffer(tab, read, previous, name, prefs) {
    if (!pair || prefs.cookiePairEnabled === false || pair.id !== tab.id || pair.url !== tab.url ||
        pair.target !== read.documentId || pair.deadline !== prefs.cookieRetryAt ||
        Date.now() < pair.readyAt || Date.now() >= pair.deadline ||
        !previous || previous.stopped || previous.documentId !== pair.documentId ||
        previous.names?.at(-1) !== pair.previous || name === pair.previous) return false;
    const state = read.result;
    return !state.locationsFailed && state.statistic === pair.statistic &&
      !state.eligible.includes(pair.previous) && state.onScreen?.includes(name) === true;
  }

  async function claim(tab, read, name, attempted, previous, scan, second = false) {
    const key = "cookieAttempts:" + tab.id;
    const attempt = {documentId:read.documentId,names:[...attempted,name],stopped:true};
    if (previous?.documentId === read.documentId && previous.skipUntil > Date.now()) {
      attempt.skipped = previous.skipped;
      attempt.skipUntil = previous.skipUntil;
    }
    const deadline = Date.now() + MINUTE;
    const followUp = second ? {statistic:pair.statistic,previous:pair.previous} : null;
    await forgetReceipt();
    // Persist before dispatch. A worker restart must never replay an ambiguous result.
    await chrome.storage.session.remove("cookiePendingProof");
    await chrome.storage.local.set({[key]:attempt,cookieRetryAt:deadline});
    const prefs = await settings();
    if (!prefs.enabled || (second && prefs.cookiePairEnabled === false)) {
      // No dispatch took place. Do not quarantine the page if the switch changed.
      if (second) await chrome.storage.local.set({[key]:{...attempt,names:attempted,stopped:false}});
      return;
    }
    await chrome.storage.session.set({cookieLastServed:tab.id});
    let confirmed = false;
    let reason, creditedStatistic;
    try {
      const [result] = await bounded(chrome.scripting.executeScript({
        target:{tabId:tab.id,documentIds:[read.documentId]}, world:"MAIN",
        func:logiscoolRewardOperation, args:second ? ["collect",name,followUp] : ["collect",name]
      }),15_000);
      confirmed = result?.result?.status === "CREDIT_CONFIRMED" && result.result.serverStatisticIncreased === true;
      creditedStatistic = result?.result?.after?.statistic;
      const status = result?.result?.status;
      reason = ["NOT_AVAILABLE","NOT_APP","UNSUPPORTED_APP"].includes(status) ? "NOT_AVAILABLE" :
        ["NO_CREDIT_OBSERVED","COLLECT_ERROR"].includes(status) ? status : "UNKNOWN_RESULT";
    } catch (error) {
      reason = error?.message === "SCRIPT_TIMEOUT" ? "SCRIPT_TIMEOUT" : "CHECK_ERROR";
    }
    // NOT_AVAILABLE is returned before the app callback runs. Only skip that position.
    const stopped = !confirmed && reason !== "NOT_AVAILABLE";
    const retryAt = confirmed ? deadline : Date.now() + MINUTE;
    const result = confirmed ? "CONFIRMED" : "WAITING";
    const changes = {cookieLastResult:result,cookieLastReason:confirmed ? null : reason,
      cookieLastCheckedAt:Date.now(),cookieRetryAt:retryAt,cookieDaily:await daily(confirmed,stopped)};
    const stored = (await chrome.storage.local.get(key))[key];
    if (stored?.documentId === read.documentId) {
      changes[key] = !confirmed && reason === "NOT_AVAILABLE"
        ? {...attempt,names:attempted,stopped:false,skipped:name,skipUntil:retryAt+MINUTE}
        : {...attempt,stopped};
    }
    await chrome.storage.local.set(changes);
    if (stopped && ["NO_CREDIT_OBSERVED","SCRIPT_TIMEOUT"].includes(reason) &&
        Number.isSafeInteger(read.result.statistic) && changes[key]) {
      await chrome.storage.session.set({cookiePendingProof:{id:tab.id,documentId:read.documentId,
        at:changes.cookieLastCheckedAt,name,before:read.result.statistic}});
      scan.proofUntil = changes.cookieLastCheckedAt+5*MINUTE;
    }
    scan.state = confirmed ? "CONFIRMED" : stopped ? "UNCERTAIN" : "CHANGED";
    if (confirmed || stopped) {
      scan.remaining = Math.max(0,scan.remaining-1);
      if (read.result.onScreen?.includes(name)) scan.onScreen = Math.max(0,scan.onScreen-1);
      if (confirmed && second) scan.paired = true;
    }
    if (confirmed && !second && changes[key] && prefs.cookiePairEnabled !== false && !read.result.locationsFailed &&
        Number.isSafeInteger(creditedStatistic) && creditedStatistic === read.result.statistic + 1) {
      const receipt = {id:tab.id,documentId:read.documentId,previous:name,statistic:creditedStatistic,
        readyAt:Date.now()+PAIR_DELAY,deadline:retryAt};
      // A tab can change sections while the first receipt is in flight.
      // Save only the short-lived proof, never a profile URL or a balance.
      const now = await settings();
      if (now.enabled && now.cookiePairEnabled !== false) {
        await chrome.storage.session.set({cookieVisibleReceipt:receipt});
        if (read.result.onScreen?.includes(name)) {
          armPair(receipt,tab.url,read.documentId);
          scan.pairAt = receipt.readyAt;
        }
      }
    }
    await alignAlarm(retryAt).catch(()=>{});
  }

  async function check(requestAgain = false, visibleOnly = false) {
    if (visibleOnly && !visibleHint) return;
    if (running) {
      if (requestAgain) {
        rerunVisibleOnly = visibleOnly && (!rerun || rerunVisibleOnly);
        rerun = true;
      }
      return;
    }
    running = true;
    const scan = {total:0,read:0,ready:0,blocked:0,suspended:0,failed:0,loading:0,stopped:0,pending:0,
      remaining:0,onScreen:0};
    let prefs, cursor, guard;
    try {
      prefs = await settings();
      if (prefs.enabled !== true) return;
      let {cookiePendingProof:proof,cookieVisibleReceipt:receipt} =
        await chrome.storage.session.get(["cookiePendingProof","cookieVisibleReceipt"]);
      if (receipt && (receipt.deadline <= Date.now() || receipt.deadline !== prefs.cookieRetryAt ||
          prefs.cookiePairEnabled === false)) {
        await chrome.storage.session.remove("cookieVisibleReceipt");
        receipt = null;
      }
      if (visibleHint && visibleHint.until <= Date.now()) visibleHint = undefined;
      const hint = visibleHint;
      if (visibleOnly && !hint) return;
      if (proof && Date.now() - proof.at > 5*MINUTE) {
        await chrome.storage.session.remove("cookiePendingProof");
        proof = null;
      }
      const tabs = await siteTabs();
      await resumePaused(tabs,prefs);
      const owner = await ownerId();
      const personal = tabs.some(tab => tab.id !== owner && appURL(tab.url));
      const startNow = standalone(prefs) && !personal && !tabs.some(t=>signIn(t) || challenge(t)) &&
        !Number.isInteger(owner) && !prefs.cookieBackgroundEvent;
      if (prefs.cookieBackgroundEnabled !== false && (!Number.isFinite(prefs.cookieNextBackgroundAt) ||
          (startNow && prefs.cookieNextBackgroundAt > Date.now()))) {
        await chrome.storage.local.set({cookieNextBackgroundAt:Date.now() + (startNow ? 0 : INTERVAL)});
      }
      if (!personal && !standalone(prefs)) {
        scan.state = tabs.some(challenge) ? "VERIFY" : tabs.some(signIn) ? "NEEDS_APP" : "NO_TAB";
        scan.blocked = tabs.filter(challenge).length;
        return;
      }
      if (pair && (pair.deadline <= Date.now() || prefs.cookiePairEnabled === false)) cancelPair();
      const {candidates,active,nextAfter} = await pickTabs(tabs, owner, prefs, scan, visibleOnly ? hint : proof || hint || pair);
      if (hint && scan.loading && !candidates.some(t=>t.id === hint.id)) waitForRender(hint);
      let choice;
      for (const tab of candidates) {
        if (visibleOnly && (tab.id !== hint.id || hint.url !== tab.url)) continue;
        if (choice && !tab.active) continue;
        if (!await enabled()) return;
        cursor = nextAfter(tab) ?? cursor;
        scan.read++;
        let read;
        try {
          [read] = await bounded(chrome.scripting.executeScript({
            target:{tabId:tab.id,frameIds:[0]},world:"MAIN",func:logiscoolRewardOperation,args:["read"]
          }),5_000);
        } catch (error) {
          scan.failed++;
          if (error?.message === "SCRIPT_TIMEOUT") scan.readTimedOut = true;
          continue;
        }
        const result = read?.result;
        if (result?.status === "VERIFY") {
          scan.blocked++;
          if (tab.id === owner) scan.ownerBlocked = true;
          continue;
        }
        if (result?.status !== "READY" || !read.documentId || !Array.isArray(result.eligible)) {
          if (["WAIT","UNSUPPORTED_APP"].includes(result?.status)) {
            scan.loading++;
            if (hint?.id === tab.id && hint.documentId === read.documentId) waitForRender(hint);
            if (result.status === "UNSUPPORTED_APP") scan.unsupported = (scan.unsupported || 0) + 1;
          }
          else scan.failed++;
          continue;
        }
        scan.ready++;
        if (tab.id === owner && scan.slow) scan.slowReady = true;
        if (Number.isSafeInteger(result.locationsChecked) && result.locationsChecked > 0) {
          scan.locations = Math.max(scan.locations || 0,result.locationsChecked);
        }
        if (result.locationsFailed) scan.partial = (scan.partial || 0) + 1;
        const key = "cookieAttempts:" + tab.id;
        const previous = (await chrome.storage.local.get(key))[key];
        const sameDocument = previous?.documentId === read.documentId;
        const attempted = sameDocument && Array.isArray(previous.names) ? previous.names : [];
        const offers = [...new Set(result.eligible.filter(point=>typeof point === "string" && !attempted.includes(point)))];
        const onScreen = Array.isArray(result.onScreen)
          ? [...new Set(result.onScreen.filter(point=>offers.includes(point)))] : [];
        const currentView = hint?.id === tab.id && hint.url === tab.url && hint.documentId === read.documentId &&
          hint.until > Date.now();
        if (currentView && !onScreen.length && receipt?.id === tab.id) waitForRender(hint);
        scan.remaining += offers.length;
        scan.onScreen += onScreen.length;
        if (sameDocument && previous.stopped && !await confirmLate(tab, read, previous, scan)) {
          if (proof?.id === tab.id && proof.documentId === read.documentId) scan.proofUntil = proof.at+5*MINUTE;
          scan.stopped++; continue;
        }
        const available = point => !sameDocument || previous.skipped !== point || !(previous.skipUntil > Date.now());
        if (visibleOnly && (!currentView || !onScreen.length)) {
          if (offers.length) scan.pending++;
          continue;
        }
        const name = onScreen.find(available) || (!visibleOnly && offers.find(available));
        if (!name && offers.length) scan.pending++;
        if (!name) continue;
        let fresh;
        try { fresh = await getTab(tab.id); } catch { scan.failed++; continue; }
        if (fresh.url !== tab.url || asleep(fresh) || challenge(fresh) ||
            (navigating(fresh) && !(tab.id === owner && scan.slowReady && loadingAssets(fresh)))) continue;
        const current = await settings();
        if (!current.enabled) return;
        if (tab.id === owner && (current.cookieBackgroundEnabled === false || await ownerId() !== owner ||
            fresh.active || fresh.pinned || (!personal && !standalone(current)))) continue;
        if (tab.id === owner && current.cookieKeepAwake !== false) guard = fresh;
        if (currentView && hint.until > Date.now() &&
            onScreen.includes(name) && !result.locationsFailed && receipt?.id === tab.id &&
            current.cookiePairEnabled !== false && receipt.deadline === current.cookieRetryAt &&
            receipt.deadline > Date.now() && previous?.documentId === receipt.documentId && !previous.stopped &&
            previous.names?.at(-1) === receipt.previous && result.statistic === receipt.statistic &&
            !result.eligible.includes(receipt.previous) && name !== receipt.previous) {
          armPair(receipt,tab.url,read.documentId);
          if (visibleHint === hint) visibleHint = undefined;
        }
        if (currentView && receipt?.id === tab.id && onScreen.length && receipt.statistic !== result.statistic &&
            result.statistic < receipt.statistic) waitForRender(hint);
        const second = pairedOffer(tab,read,previous,name,current);
        if (current.cookieRetryAt > Date.now() && !second) {
          scan.pending++;
          if (pair?.id === tab.id && pair.readyAt > Date.now()) scan.pairAt = pair.readyAt;
          continue;
        }
        const focusOffer = fresh.active && onScreen.includes(name);
        if (!choice || focusOffer || second) choice = {tab,read,name,attempted,previous,second,cursor:nextAfter(tab)};
        // Only spend an extra read on the active page when it could change the
        // choice. Empty scans still rotate the entire batch across many tabs.
        if (!second && !focusOffer && active && !candidates.includes(active) && scan.read < 4) {
          candidates.push(active);
        }
        if (second || focusOffer || !candidates.some(t=>t.active && t.id !== tab.id)) break;
      }
      if (choice) {
        const {tab,read,name,attempted,previous,second} = choice;
        cursor = choice.cursor;
        if (tab.id === owner && guard) {
          await changeSlot(()=>protect(guard));
          if (await ownerId() !== owner) return;
        }
        // Another tab may have taken several seconds to respond since this read.
        const live = await getTab(tab.id);
        const latest = await settings();
        if (!latest.enabled || live.url !== tab.url || live.incognito || asleep(live) || challenge(live) ||
            (navigating(live) && !(tab.id === owner && scan.slowReady && loadingAssets(live))) ||
            (tab.id === owner && (live.active || live.pinned || latest.cookieBackgroundEnabled === false ||
              (!personal && !standalone(latest)) || await ownerId() !== owner))) {
          scan.state = "CHANGED";
          return;
        }
        if (second ? !pairedOffer(live,read,previous,name,latest) : latest.cookieRetryAt > Date.now()) {
          scan.pending++;
          return;
        }
        await claim(tab, read, name, attempted, previous, scan, second);
        return;
      }
      // Retry a missed read once, independently of the normal background schedule.
      if (scan.readTimedOut && !scan.ready && !scan.blocked && Date.now() >= nextReadRetry) {
        nextReadRetry = Date.now()+MINUTE;
        clearTimeout(readRetryTimer);
        readRetryTimer = setTimeout(()=>void check(true),3_000);
      }
      if (!visibleOnly && !scan.pending && !(pair?.readyAt > Date.now())) await background(await siteTabs(),owner,scan);
    } catch {
      scan.state = "UNAVAILABLE";
    } finally {
      try {
        if (prefs?.enabled && await enabled()) {
          if (!visibleOnly && Number.isInteger(cursor)) await chrome.storage.session.set({cookieCursor:cursor});
          if (!visibleOnly || guard) await changeSlot(()=>protect(guard));
          if (!visibleOnly || scan.onScreen || scan.state || scan.stopped) await saveScan(scan,prefs);
        }
      } catch { /* UI diagnostics must not hold the scheduler lock. */ }
      running = false;
      if (rerun) {
        const onlyVisible = rerunVisibleOnly;
        rerun = false;
        rerunVisibleOnly = false;
        void check(false,onlyVisible);
      }
    }
  }

  async function configure() {
    if (!await enabled()) {
      clearTimeout(hydrationTimer);
      clearTimeout(routeTimer);
      clearTimeout(readRetryTimer);
      await forgetReceipt();
      await chrome.alarms.clear(ALARM);
      await changeSlot(()=>protect(null));
      await chrome.storage.session.remove("cookieVerifySince");
      await chrome.storage.session.remove("cookiePendingProof");
      await chrome.notifications?.clear(VERIFY_NOTICE).catch(()=>{});
      return;
    }
    if (!await chrome.alarms.get(ALARM)) await chrome.alarms.create(ALARM,{periodInMinutes:1});
    await check();
  }
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    // On a client-side route change the content script can keep the URL it
    // started at. Bind the signal to the current tab URL and document instead.
    if (message?.type === "logiscool-helper:offer-visible" && sender.id === chrome.runtime.id &&
        sender.frameId === 0 && sender.documentId && Number.isInteger(sender.tab?.id) &&
        !sender.tab.incognito && appURL(sender.url) && appURL(sender.tab.url)) {
      rewardAppeared(sender);
      respond(true);
      return;
    }
    if (message?.type === "logiscool-helper:reuse-tab" && sender.id === chrome.runtime.id &&
        sender.url === chrome.runtime.getURL("options.html") && sender.frameId === 0) {
      reuseTab().then(respond, () => respond(false));
      return true;
    }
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
        try { owned=await getTab(session.cookieBackgroundTab); } catch { /* The tab may be closed. */ }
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
    if (changes.cookiePairEnabled?.newValue === false) void forgetReceipt();
    if (changes.cookieKeepRunning || changes.cookieBackgroundEnabled || changes.cookieNotifyVerification ||
        changes.cookieKeepAwake || changes.cookiePairEnabled) {
      void check(true);
    }
  });
  chrome.tabs.onUpdated.addListener((id,change,tab) => {
    if (pair?.id === id && change.url && pair.url !== change.url) cancelPair();
    if (visibleHint?.id === id && change.url && visibleHint.url !== change.url) visibleHint = undefined;
    if (change.url && !appURL(change.url)) void clearTabReceipt(id);
    if (change.pinned === true || (change.url && !ownedURL(change.url))) {
      void release(id,"NAVIGATED",change.pinned ? "PINNED" : "URL").catch(()=>{});
    }
    if (change.url && appURL(change.url) && change.status !== "complete") {
      clearTimeout(routeTimer);
      routeTimer = setTimeout(()=>void check(true),700);
    }
    if (!appURL(tab.url) || (change.status !== "complete" && change.frozen !== false && change.discarded !== false)) return;
    void check(true);
    // The document can finish before the app is ready. Do one bounded follow-up.
    clearTimeout(hydrationTimer);
    hydrationTimer = setTimeout(() => void check(true), 7_000);
  });
  async function clearTabReceipt(id) {
    if (pair?.id === id) cancelPair();
    if (visibleHint?.id === id) visibleHint = undefined;
    const {cookieVisibleReceipt:receipt} = await chrome.storage.session.get("cookieVisibleReceipt");
    if (receipt?.id === id) await chrome.storage.session.remove("cookieVisibleReceipt");
  }
  chrome.tabs.onRemoved.addListener(id => {
    void clearTabReceipt(id);
    void chrome.storage.local.remove("cookieAttempts:" + id);
    void release(id, "REMOVED", "CLOSED").catch(()=>{});
  });
  chrome.tabs.onActivated.addListener(({tabId}) => void release(tabId, "ACTIVATED", "ACTIVE").catch(()=>{}));
  chrome.tabs.onReplaced?.addListener((added,removed) => {
    void clearTabReceipt(removed);
    void chrome.storage.local.remove("cookieAttempts:" + removed);
    void release(removed, "REPLACED", "REPLACED",added).catch(()=>{});
  });
  // A service worker may restart without an onStartup or onInstalled event.
  void configure().catch(()=>{});
})();
