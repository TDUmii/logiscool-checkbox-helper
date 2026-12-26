async function logiscoolRewardOperation(mode = "read", name = null) {
  if (location.origin !== "https://my.logiscool.com" || !location.pathname.startsWith("/app/")) return {status:"NOT_APP"};
  if (/^just a moment(?:[.…\s]|$)/i.test(document.title.trim()) ||
      document.querySelector?.("#challenge-running, #challenge-stage, #challenge-form[action*='__cf_chl']")) {
    return {status:mode === "read" ? "VERIFY" : "NOT_AVAILABLE"};
  }
  const names = ["aside-avatar","feed","digital-mission-banner","new-project","quiz-result-list","my-projects-list","notification-list","certificate-list","profile-trophy","popular-shared-projects","new-project-dialog","my-projects-filters","discover-projects-list","home-quiz-list","coding-challenge","highlighted-high-score-game","high-score-game-list","mini-challenge-list","avatar-list","dm2021-achi-list","theme-list","secret-code-unlocker","prev-event-list","bio-input","community-page-title","halloween-footer"];
  function findApp() {
    let root;
    function* roots() {
      yield document.getElementById("root");
      yield document.body;
      if (!document.body || !document.createTreeWalker) return;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
      for (let count=0;count<250 && walker.nextNode();count++) yield walker.currentNode;
    }
    for (const element of roots()) {
      if (!element) continue;
      const key = Object.keys(element).find(key=>/^__react(?:Container|Fiber|InternalInstance)\$/.test(key));
      if (key) {root=element[key];break;}
      if (element._reactRootContainer?._internalRoot?.current) {root=element._reactRootContainer._internalRoot.current;break;}
    }
    if (!root) return null;
    for(let count=0;root.return && count<300;count++) root=root.return;
    root=root.stateNode?.current || root.current || root;
    const stack=[root],seen=new Set(),hunts=new Set(),stores=new Set();
    let permitted=false;
    while(stack.length && seen.size<30000) {
      const fiber=stack.pop();
      if(!fiber || seen.has(fiber))continue;
      seen.add(fiber);
      if(fiber.child)stack.push(fiber.child);
      if(fiber.sibling)stack.push(fiber.sibling);
      if(fiber.tag!==10)continue;
      const value=fiber.memoizedProps?.value;
      if(!value || typeof value!=="object")continue;
      // New optional provider fields must not invalidate the two methods we actually use.
      const provider=fiber.return?.type;
      if(typeof value.isSpawnPointVisible==="function" && typeof value.collect==="function" &&
        (provider?.name==="CookieHuntProvider" || provider?.displayName==="CookieHuntProvider"))hunts.add(value);
      if(Array.isArray(value.grants?.["edup.universe"]?.["area.community"]) && value.grants["edup.universe"]["area.community"].length>0)permitted=true;
      if(typeof value.store?.getState==="function" && typeof value.store?.subscribe==="function") {
        let state;
        try { state=value.store.getState(); } catch { continue; }
        if(state?.client?.currency?.cookie && state.client.ready)stores.add(value.store);
      }
    }
    if(hunts.size!==1 || stores.size!==1)return null;
    return {hunt:[...hunts][0],store:[...stores][0],permitted};
  }
  function numbers(app) {
    const client=app.store.getState()?.client;
    const value=client?.currency?.cookie?.value;
    const statistic=client?.statistics?.["@SYSTEM:cookie-treasures-collected"];
    return {ready:Boolean(client?.ready?.app),balance:Number.isFinite(value)?value:null,statistic:Number.isFinite(statistic)?statistic:null};
  }
  const app=findApp();
  if(!app)return {status:"UNSUPPORTED_APP"};
  const state=numbers(app);
  const eligible=[];
  let locationsFailed=0;
  for(const point of names) {
    try { if(app.hunt.isSpawnPointVisible(point)===true)eligible.push(point); }
    catch { locationsFailed++; }
  }
  const snapshot={status:state.ready && app.permitted && state.statistic!==null && locationsFailed<names.length?"READY":"WAIT",
    ...state,permitted:app.permitted,eligible,locationsChecked:names.length,locationsFailed};
  if(mode==="read")return snapshot;
  if(mode!=="collect" || snapshot.status!=="READY" || !eligible.includes(name))return {status:"NOT_AVAILABLE"};
  const before={balance:state.balance,statistic:state.statistic};
  return new Promise(resolve=>{
    let timeout,unsubscribe=()=>{},finished=false;
    const finish=(status,after)=>{
      if(finished)return;
      finished=true;clearTimeout(timeout);unsubscribe();
      resolve({status,name,before,after,serverStatisticIncreased:before.statistic!==null && after.statistic!==null && after.statistic>before.statistic,
        serverBalanceIncreased:before.balance!==null && after.balance!==null && after.balance>before.balance});
    };
    const inspect=()=>{
      const after=numbers(app);
      if(before.statistic!==null && after.statistic!==null && after.statistic>before.statistic)finish("CREDIT_CONFIRMED",after);
    };
    unsubscribe=app.store.subscribe(inspect);
    // The store can update without notifying this listener before a hidden page's timer fires.
    timeout=setTimeout(()=>{
      const after=numbers(app);
      finish(after.statistic!==null && after.statistic>before.statistic?"CREDIT_CONFIRMED":"NO_CREDIT_OBSERVED",after);
    },10000);
    try {app.hunt.collect(name);inspect();}
    catch {finish("COLLECT_ERROR",numbers(app));}
  });
}
