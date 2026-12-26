/* Only inspect the real checkbox. Clicking is delegated to the browser input API. */
(() => {
  const PREFIX = "logiscool-helper:";
  const ROOT_ORIGIN = "https://my.logiscool.com";
  const WIDGET_ORIGIN = "https://challenges.cloudflare.com";
  const rootDocument = location.origin === ROOT_ORIGIN && window === window.top;
  const widgetDocument = location.origin === WIDGET_ORIGIN &&
    location.pathname.startsWith("/cdn-cgi/challenge-platform/") &&
    location.pathname.includes("/turnstile/") && window !== window.top && window.parent === window.top;
  if (!rootDocument && !widgetDocument) return;
  if (globalThis.__logiscoolHelperRuntime === chrome.runtime) return;
  globalThis.__logiscoolHelperRuntime = chrome.runtime;

  const documentKey = crypto.randomUUID();
  // Loading a section can replace the entire app view without a browser load
  // event. Notify the scheduler when a possible reward actually enters view.
  // Only the scheduler can validate the app component and submit a claim.
  if (rootDocument && location.pathname.startsWith("/app/") &&
      typeof MutationObserver === "function" && typeof IntersectionObserver === "function") {
    const image = "button[type='button'] > div > span + img[alt='']";
    const watched = new Set();
    let changes, visibility, signal, lastSignal = 0, revision = 0;
    function stopWatching() {
      changes?.disconnect();
      visibility?.disconnect();
      changes = visibility = undefined;
      watched.clear();
      clearTimeout(signal);
      signal = undefined;
    }
    function notify() {
      signal = undefined;
      if (!visibility || !location.pathname.startsWith("/app/")) return;
      lastSignal = Date.now();
      try {
        chrome.runtime.sendMessage({type:PREFIX+"offer-visible"}).catch(() => {
          if (!chrome.runtime?.id) stopWatching();
        });
      } catch { stopWatching(); }
    }
    function scheduleSignal() {
      if (signal !== undefined || !visibility) return;
      const delay = lastSignal+1200-Date.now();
      // Hidden renderers can defer both intersection events and timers.
      // Wake once from the DOM mutation, then let the worker check geometry.
      if (document.hidden && delay <= 0) notify();
      else signal = setTimeout(notify,Math.max(180,delay));
    }
    function watch(node) {
      if (node.nodeType !== 1 || !node.isConnected || watched.size >= 64) return;
      const add = img => {
        const button = img.closest("button");
        if (!button || watched.has(button) || watched.size >= 64) return;
        watched.add(button);
        visibility.observe(button);
        if (document.hidden && !button.disabled) scheduleSignal();
      };
      if (node.localName === "img" && node.matches(image)) add(node);
      if (node.childElementCount) for (const img of node.querySelectorAll(image)) add(img);
    }
    function configureWatch(on) {
      stopWatching();
      if (!on) return;
      visibility = new IntersectionObserver((entries,observer) => {
        if (observer !== visibility || signal !== undefined || !entries.some(entry => entry.isIntersecting &&
            entry.target.isConnected && !entry.target.disabled)) return;
        scheduleSignal();
      });
      changes = new MutationObserver((records,observer) => {
        if (observer !== changes) return;
        if (!chrome.runtime?.id) { stopWatching(); return; }
        for (const button of watched) {
          if (button.isConnected) continue;
          visibility.unobserve(button);
          watched.delete(button);
        }
        for (const record of records) {
          for (const node of record.addedNodes) watch(node);
        }
      });
      changes.observe(document,{subtree:true,childList:true});
      if (document.documentElement) watch(document.documentElement);
    }
    chrome.storage.onChanged.addListener((delta,area)=>{
      if (area !== "local" || !delta.enabled) return;
      revision++;
      configureWatch(delta.enabled.newValue === true);
    });
    chrome.storage.local.get("enabled").then(saved=>{
      if (!revision) configureWatch(saved.enabled === true);
    }).catch(stopWatching);
  }
  let timer;
  let pending = false;
  let finished = false;
  let deadline = 0;
  let generation = 0;
  let lastDiagnostic = "";
  let startupTimer;
  let nextAttemptAt = 0;

  function shadowOf(element) {
    return element instanceof HTMLElement ? chrome.dom.openOrClosedShadowRoot(element) : null;
  }

  function* elements(root = document) {
    for (const element of root.querySelectorAll("*")) {
      yield element;
      const shadow = shadowOf(element);
      if (shadow) yield* elements(shadow);
    }
  }

  function hitAt(x, y) {
    let root = document;
    let hit = root.elementFromPoint(x, y);
    for (let depth = 0; hit && depth < 20; depth++) {
      const shadow = shadowOf(hit);
      if (!shadow) return hit;
      const child = shadow.elementFromPoint(x, y);
      if (!child || child === hit) return hit;
      root = shadow;
      hit = child;
    }
    return hit;
  }

  function viewportNormal() {
    const viewport = window.visualViewport;
    return !viewport || (viewport.scale === 1 && viewport.offsetLeft === 0 && viewport.offsetTop === 0);
  }

  function clickPoint(element, input, isLabel = false) {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    if (style.display === "none" || style.visibility !== "visible" ||
        box.width < 8 || box.height < 8 || (!isLabel && (box.width > 64 || box.height > 64))) return null;
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null;
    const hit = hitAt(x, y);
    if (!hit || hit.closest("a, button, select, textarea") || (hit.matches("input") && hit !== input)) return null;
    if (hit !== input && hit.closest("label")?.control !== input) return null;
    return { x, y, width: innerWidth, height: innerHeight };
  }

  function checkboxState() {
    if (!widgetDocument) return { reason: "HIDDEN", inputCount: 0 };
    if (!viewportNormal()) return { reason: "ZOOM", inputCount: 0 };
    const matches = [];
    let inputCount = 0;
    let available = 0;
    for (const element of elements()) {
      if (!element.matches('input[type="checkbox"]')) continue;
      inputCount++;
      if (element.checked || element.disabled || element.matches(":disabled")) continue;
      available++;
      let point = clickPoint(element, element);
      if (!point) {
        const labels = new Set(element.labels || []);
        const enclosing = element.closest("label");
        if (enclosing?.control === element) labels.add(enclosing);
        for (const label of labels) {
          if (label.control !== element) continue;
          point = clickPoint(label, element, true);
          if (point) break;
        }
      }
      if (point) matches.push(point);
    }
    return {
      point: matches.length === 1 ? matches[0] : null,
      inputCount,
      reason: matches.length === 1 ? "READY" : matches.length > 1 ? "AMBIGUOUS" :
        !inputCount ? "NO_CHECKBOX" : !available ? "CHECKED_OR_DISABLED" : "NO_CLICK_TARGET"
    };
  }

  function rootStatus() {
    if (!rootDocument) return null;
    const status = { documentKey, href: location.href, challenge: /just a moment/i.test(document.title), frameCount: 0, focused: document.hasFocus() };
    if (!status.challenge) return status;
    let frameCount = 0;
    for (const element of elements()) {
      if (element.tagName !== "IFRAME") continue;
      try {
        const url = new URL(element.src);
        if (url.origin === WIDGET_ORIGIN && url.pathname.startsWith("/cdn-cgi/challenge-platform/") &&
            url.pathname.includes("/turnstile/")) frameCount++;
      } catch { /* Ignore unrelated frames. */ }
    }
    return { ...status, frameCount };
  }

  function framePoint(frameURL, point) {
    if (!rootDocument || !viewportNormal() || !/just a moment/i.test(document.title)) return null;
    let parsed;
    try { parsed = new URL(frameURL); } catch { return null; }
    if (parsed.origin !== WIDGET_ORIGIN || !parsed.pathname.startsWith("/cdn-cgi/challenge-platform/") ||
        !parsed.pathname.includes("/turnstile/")) return null;
    const frames = [...elements()].filter(element => element.tagName === "IFRAME" && element.src === parsed.href);
    if (frames.length !== 1) return null;
    const frame = frames[0];
    // Direct child frames only; stop rather than guess nested-frame coordinates.
    for (let ancestor = frame; ancestor; ancestor = ancestor.parentElement || ancestor.getRootNode().host) {
      const style = getComputedStyle(ancestor);
      if (style.display === "none" || style.visibility !== "visible" || Number(style.opacity) === 0) return null;
      const matrix = new DOMMatrixReadOnly(style.transform);
      if (!matrix.is2D || matrix.b !== 0 || matrix.c !== 0 || matrix.a <= 0 || matrix.d <= 0) return null;
      if ((style.rotate && style.rotate !== "none") || (style.scale && style.scale !== "none")) return null;
      if (style.perspective && style.perspective !== "none") return null;
    }
    if (!point || ![point.x, point.y, point.width, point.height].every(Number.isFinite) ||
        point.width <= 0 || point.height <= 0 || point.x < 0 || point.y < 0 ||
        point.x >= point.width || point.y >= point.height || !frame.offsetWidth || !frame.offsetHeight) return null;
    const box = frame.getBoundingClientRect();
    const scaleX = box.width / frame.offsetWidth;
    const scaleY = box.height / frame.offsetHeight;
    if (Math.abs(frame.clientWidth - point.width) > 2 || Math.abs(frame.clientHeight - point.height) > 2) return null;
    const x = box.left + (frame.clientLeft + point.x) * scaleX;
    const y = box.top + (frame.clientTop + point.y) * scaleY;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 ||
        x >= innerWidth || y >= innerHeight || hitAt(x, y) !== frame) return null;
    return { x, y, documentKey, href: location.href };
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    try {
      if (message.type === PREFIX + "checkbox" && widgetDocument) respond(checkboxState().point || null);
      if (message.type === PREFIX + "frame" && rootDocument) respond(framePoint(message.frameURL, message.point));
      if (message.type === PREFIX + "status" && rootDocument) respond(rootStatus());
      if (message.type === PREFIX + "widget-status" && widgetDocument) {
        const state = checkboxState();
        respond({ ready: true, url: location.href, checkbox: Boolean(state.point), reason: state.reason, inputCount: state.inputCount });
      }
      if (message.type === PREFIX + "wake") start();
    } catch (error) {
      respond({ error: true, reason: "ERR", detail: String(error.message || error).slice(0, 120) });
    }
  });

  async function diagnostic(state) {
    const signature = state.reason + ":" + state.inputCount;
    if (signature === lastDiagnostic) return;
    lastDiagnostic = signature;
    await chrome.runtime.sendMessage({ type: PREFIX + "diagnostic", reason: state.reason, inputCount: state.inputCount, detail: state.detail });
  }

  async function reportRoot() {
    try { if (rootDocument) await chrome.runtime.sendMessage({ type: PREFIX + "root-ready" }); }
    catch { /* Old document callbacks can outlive an unpacked extension reload. */ }
  }

  async function scan() {
    if (pending || finished || Date.now() > deadline) {
      if (finished || Date.now() > deadline) clearInterval(timer);
      if (!finished && Date.now() > deadline) diagnostic({ reason: "TIMEOUT", inputCount: 0 }).catch(() => {});
      return;
    }
    if (Date.now() < nextAttemptAt) return;
    pending = true;
    try {
      let state;
      try { state = checkboxState(); }
      catch (error) {
        finished = true;
        clearInterval(timer);
        await diagnostic({ reason: "ERR", inputCount: 0, detail: String(error.message || error).slice(0, 120) }).catch(() => {});
        return;
      }
      if (!state.point) {
        await diagnostic(state).catch(() => {});
        return;
      }
      let response;
      try { response = await chrome.runtime.sendMessage({ type: PREFIX + "candidate" }); }
      catch {
        nextAttemptAt = Date.now() + 1500;
        return;
      }
      if (response?.retry) {
        if (response.reason === "OFF") { clearInterval(timer); return; }
        const delay = Number.isFinite(response.retryAfterMs) ? response.retryAfterMs : 1500;
        const maxDelay = response.reason === "WAIT" ? 60_000 : 5000;
        nextAttemptAt = Date.now() + Math.max(750, Math.min(maxDelay, delay));
        return;
      }
      if (!response?.retry) {
        finished = true;
        clearInterval(timer);
      }
    } finally { pending = false; }
  }

  async function start(keepDeadline = false) {
    const current = ++generation;
    clearInterval(timer);
    clearTimeout(startupTimer);
    if (!widgetDocument || finished) return;
    if (!keepDeadline) deadline = Date.now() + 90_000;
    if (Date.now() > deadline) return;
    try {
      const allowed = await chrome.runtime.sendMessage({ type: PREFIX + "allowed" });
      if (current !== generation || allowed === false) return;
      if (allowed !== true) throw new Error("Startup pending");
      timer = setInterval(scan, 750);
      await scan();
    } catch {
      if (current === generation && Date.now() < deadline) {
        startupTimer = setTimeout(() => {
          if (current === generation) start(true);
        }, 1500);
      }
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.enabled) return;
    if (changes.enabled.newValue) {
      lastDiagnostic = "";
      nextAttemptAt = 0;
      start();
      reportRoot();
    }
    else {
      generation++;
      clearInterval(timer);
      clearTimeout(startupTimer);
      nextAttemptAt = 0;
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      start();
      reportRoot();
    }
  });
  window.addEventListener("focus", () => { start(); reportRoot(); });
  if (widgetDocument) start();
  if (rootDocument) {
    reportRoot();
    setTimeout(reportRoot, 1500);
  }
})();
