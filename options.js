const byId = id => document.getElementById(id);
const options = {
  pair:"cookiePairEnabled",
  background:"cookieBackgroundEnabled",
  awake:"cookieKeepAwake",
  standalone:"cookieKeepRunning",
  notify:"cookieNotifyVerification"
};
const statuses = {
  OFF:["Đang tắt", "Bật tiện ích để hỗ trợ xác minh và tự nhận cookie."],
  STARTING:["Đang bắt đầu", "Tiện ích đang kiểm tra các tab Logiscool."],
  NEEDS_APP:["Cần mở lại MyLogiscool", "Hãy kiểm tra đăng nhập trên tab Logiscool hiện có. Tiện ích đang tạm dừng mở tab."],
  NO_TAB:["Chưa có tab Logiscool", "Mở MyLogiscool hoặc bật chế độ tiếp tục khi đã đóng các tab."],
  CONFIRMED:["Đã nhận cookie", "Ứng dụng đã ghi nhận lượt thu thập."],
  EMPTY:["Đã quét xong", "Các trang vừa kiểm tra không còn vị trí mới có thể nhận."],
  VERIFY:["Đang chờ xác minh", "Nếu vẫn thấy ô xác minh, hãy hoàn tất trên tab Logiscool. Tiện ích sẽ tự quét tiếp."],
  SLEEPING:["Trình duyệt đã cho tab ngủ", "Tiện ích sẽ kiểm tra lại khi trang hoạt động hoặc khi đến lượt làm mới tab nền."],
  UNCERTAIN:["Chưa xác nhận được lượt nhận", "Tiện ích đã dừng gửi trên trang này để tránh nhận trùng. Các tab khác và trang mới tải vẫn được kiểm tra."],
  PARTIAL:["Một số vị trí chưa đọc được", "Các vị trí còn lại vẫn được kiểm tra. Tiện ích sẽ thử đọc lại ở lượt sau."],
  LOADING:["Đang chờ ứng dụng", "Trang chưa cung cấp dữ liệu thưởng. Hãy kiểm tra xem bạn đã đăng nhập Logiscool chưa."],
  UNAVAILABLE:["Chưa đọc được trang", "Tiện ích sẽ thử lại ở lượt quét sau. Kiểm tra quyền truy cập trang nếu trạng thái này kéo dài."],
  COOLDOWN:["Đang chờ lượt tiếp theo", "Vẫn còn vị trí cần kiểm tra lại."],
  CHANGED:["Vị trí vừa thay đổi", "Tiện ích sẽ kiểm tra các vị trí khác trong lượt tiếp theo."],
  OPENING:["Đang mở tab nền", "Tab đang dùng được giữ nguyên."],
  REFRESHING:["Đang làm mới tab nền", "Tiện ích sẽ quét lại khi trang tải xong."]
};
const lastReason = {
  NO_CREDIT_OBSERVED:"Chưa thấy chỉ số thu thập tăng",
  NOT_AVAILABLE:"Vị trí không còn sẵn sàng",
  COLLECT_ERROR:"Ứng dụng chưa trả kết quả",
  CHECK_ERROR:"Không đọc được kết quả",
  SCRIPT_TIMEOUT:"Trang phản hồi quá chậm",
  UNKNOWN_RESULT:"Chưa rõ kết quả"
};
const backgroundEvents = {
  ACTIVE:"Tiện ích giữ chỗ cho tab bạn đang xem và không mở thêm tab.",
  URL:"Tab riêng đã đổi địa chỉ. Tiện ích không làm mới hay mở tab thay thế khi tab này còn mở.",
  PINNED:"Tab riêng đã được ghim. Tiện ích không tự làm mới hoặc mở thêm tab.",
  REPLACED:"Trình duyệt đã thay tab riêng. Tiện ích giữ nguyên tab mới và không mở thêm.",
  CLOSED:"Tab riêng đã đóng.",
  MISSING:"Trình duyệt không còn tab riêng.",
  LOOKUP_ERROR:"Chưa đọc được trạng thái tab riêng. Tiện ích sẽ kiểm tra lại."
};
const verificationBadges = {
  LOAD:"Chưa nạp được tiện ích vào trang. Kiểm tra quyền truy cập MyLogiscool.",
  FRM:"Chưa kết nối được với khung xác minh. Kiểm tra quyền truy cập Cloudflare.",
  BOX:"Chưa tìm thấy một ô có thể bấm an toàn.",
  BUSY:"Một công cụ khác đang kiểm tra tab. Tiện ích sẽ chờ trong thời gian giới hạn.",
  READY:"Trang và ô xác minh chưa sẵn sàng.",
  SCAN:"Đang kiểm tra ô xác minh.",
  WAIT:"Đang trong thời gian chờ hoặc đã thử trên trang này.",
  ERR:"Không thực hiện được thao tác. Bạn có thể xác minh thủ công.",
  "1":"Đã bấm ô một lần. Trang vẫn chưa xác nhận thành công."
};
async function verificationText(owner) {
  const app = chrome.runtime.getManifest().content_scripts[0].matches[0];
  const tabs = await chrome.tabs.query({url:app});
  const pending = tabs.filter(tab => !tab.discarded && !tab.frozen && /^just a moment/i.test(tab.title || ""));
  const tab = pending.find(t => t.id === owner) || pending[0];
  if (!tab) return "";
  const badge = await chrome.action.getBadgeText({tabId:tab.id});
  const detail = verificationBadges[badge];
  if (!detail) return "";
  return (tab.id === owner ? "Tab nền" : "Trang xác minh") + " · " + badge + " — " + detail;
}
const format = value => Number.isFinite(value) ? new Date(value).toLocaleTimeString("vi-VN", {hour12:false}) : "—";
function stamp(value) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString() ? format(value) :
    date.toLocaleDateString("vi-VN") + " " + format(value);
}

let rendering = 0;
let scanning = false;
let switching = false;
byId("version").textContent = "Phiên bản " + chrome.runtime.getManifest().version;

async function render() {
  const request = ++rendering;
  const [saved,session] = await Promise.all([
    chrome.storage.local.get(["enabled", ...Object.values(options), "cookieLastReason", "cookieLastResult",
      "cookieLastCheckedAt","cookieNextBackgroundAt","cookieBackgroundEvent","cookieRetryAt","cookieDaily"]),
    chrome.storage.session.get(["cookieScan","cookieBackgroundTab","cookieHeldTab","cookieProtectedTab"])
  ]);
  if (request !== rendering) return;
  const on = saved.enabled === true;
  const background = saved.cookieBackgroundEnabled !== false;
  const standalone = background && saved.cookieKeepRunning === true;
  const managed = Number.isInteger(session.cookieBackgroundTab);
  const scan = session.cookieScan || {};
  if (!switching) {
    byId("enabled").checked = on;
    byId("enabled").disabled = false;
  }
  byId("power").textContent = on ? "Đang bật" : "Đang tắt";
  byId("pair").checked = saved.cookiePairEnabled !== false;
  byId("background").checked = background;
  byId("awake").disabled = !background;
  byId("awake").checked = saved.cookieKeepAwake !== false;
  byId("standalone").disabled = !background;
  byId("standalone").checked = saved.cookieKeepRunning === true;
  byId("notify").checked = saved.cookieNotifyVerification !== false;
  byId("scan").disabled = !on || scanning;
  byId("scanText").textContent = scanning ? "Đang quét…" : "Quét ngay";

  const state = on ? scan.state || "STARTING" : "OFF";
  const [title,hint] = statuses[state] || statuses.UNAVAILABLE;
  byId("overview").dataset.tone = ["UNAVAILABLE","VERIFY","UNCERTAIN","SLEEPING","NEEDS_APP","PARTIAL"].includes(state)
    ? "attention" : ["OFF","NO_TAB","STARTING"].includes(state) ? "muted" : "normal";
  byId("status").textContent = title;
  byId("hint").textContent = state === "NO_TAB" && standalone
    ? "Đang đợi lịch mở tab nền trong cửa sổ trình duyệt thông thường."
    : on && saved.cookiePairEnabled !== false && scan.pairAt > Date.now()
    ? "Sẽ kiểm tra bánh tiếp theo trong tab này lúc " + format(scan.pairAt) + "."
    : state === "CONFIRMED" && scan.paired
    ? "Ứng dụng đã xác nhận hai vị trí khác nhau trong cùng tab."
    : state === "UNCERTAIN" && scan.proofUntil > Date.now()
    ? "Tiếp tục đối chiếu đến " + format(scan.proofUntil) + ". Tiện ích không gửi lại vị trí vừa thử."
    : state === "COOLDOWN" && saved.cookieRetryAt > Date.now()
    ? (scan.onScreen ? "Đã thấy bánh. " : "") + "Có thể thử nhận tiếp từ " + format(saved.cookieRetryAt) + "." : hint;
  byId("lastScan").textContent = scan.at ? stamp(scan.at) + (scan.total ? " · " + scan.ready + "/" + scan.total + " tab sẵn sàng" : "") : "Chưa quét";
  const last = saved.cookieLastResult === "CONFIRMED" ? "Đã xác nhận" :
    lastReason[saved.cookieLastReason] || "Chưa xác nhận";
  byId("lastClaim").textContent = saved.cookieLastCheckedAt ? last + " · " + stamp(saved.cookieLastCheckedAt) : "Chưa có lượt nhận";
  const now = new Date();
  const day = [now.getFullYear(),now.getMonth()+1,now.getDate()].join("-");
  const today = saved.cookieDaily?.day === day ? saved.cookieDaily : {confirmed:0,uncertain:0};
  byId("today").textContent = today.confirmed + " đã xác nhận · " + today.uncertain + " chưa rõ";
  byId("remaining").textContent = on && scan.ready && Number.isInteger(scan.remaining)
    ? scan.remaining + " chưa thử · " + scan.onScreen + " trong vùng nhìn thấy" : "—";
  const held = session.cookieHeldTab;
  const reuse = on && background && !managed && Number.isInteger(scan.reusable) && (!held || held.id === scan.reusable);
  byId("reuse").hidden = !reuse;
  const next = saved.cookieNextBackgroundAt;
  byId("next").textContent = !on || !background ? "Đang tắt" :
    scan.ownerBlocked ? "Đang chờ xác minh" : state === "NO_TAB" && !standalone ? "Chờ bạn mở Logiscool" :
    !managed && scan.blocked ? "Chờ xác minh trước khi mở" : state === "NEEDS_APP" ? "Tạm dừng" :
    held ? (held.reason === "ACTIVE" ? "Tạm dừng khi bạn đang xem" : "Đã giữ chỗ · Không mở thêm") :
    !managed && scan.existing ? "Đã có tab Dự án · Không mở thêm" :
    (managed ? "Làm mới" : "Mở") + (next > Date.now() ? " sớm nhất lúc " + format(next) : " khi đủ điều kiện");

  const details = [];
  if (on && scan.locations) details.push("Đã xét tối đa " + scan.locations + " vị trí trên mỗi trang sẵn sàng.");
  if (on && scan.partial) details.push(scan.partial + " tab có vị trí chưa đọc được.");
  if (on && scan.unsupported) details.push(scan.unsupported + " tab chưa nhận diện được chức năng nhận thưởng.");
  if (on && scan.late) details.push("Đã xác nhận một lượt phản hồi chậm.");
  if (on && managed && session.cookieProtectedTab === session.cookieBackgroundTab) details.push("Đang hạn chế tab nền ngủ.");
  if (reuse) details.push("Chỉ có một tab Dự án mặc định ở nền. Bạn có thể cho phép tiện ích làm mới tab đó theo lịch.");
  else if (on && background && !managed && scan.existing > 1) details.push("Có " + scan.existing + " tab Dự án. Tiện ích chỉ quét và giữ nguyên các tab này.");
  if (on && scan.blocked) details.push(scan.blocked + " tab chờ xác minh.");
  if (on && scan.suspended) details.push(scan.suspended + " tab đang ngủ.");
  if (on && scan.failed) details.push(scan.failed + " tab không phản hồi.");
  if (on && scan.stopped && state !== "UNCERTAIN") details.push(scan.stopped + " tab đang chờ xác nhận thưởng.");
  const event = saved.cookieBackgroundEvent;
  if (on && background && backgroundEvents[event?.reason]) details.push(backgroundEvents[event.reason] + " (" + stamp(event.at) + ")");
  byId("detail").textContent = details.join(" ");
  const verification = on && scan.blocked ? await verificationText(session.cookieBackgroundTab).catch(() => "") : "";
  if (request !== rendering) return;
  byId("verification").hidden = !verification;
  byId("verification").textContent = verification;
}

async function permissions() {
  const missing = [];
  const origins = chrome.runtime.getManifest().content_scripts[0].matches;
  for (const origin of origins) {
    if (!await chrome.permissions.contains({origins:[origin]})) missing.push(new URL(origin).host);
  }
  const access = byId("access");
  access.hidden = !missing.length;
  access.textContent = missing.length ? "Chưa có quyền truy cập " + missing.join(", ") +
    ". Mở phần Chi tiết của tiện ích và kiểm tra quyền truy cập trang web." : "";
}

async function update(action) {
  byId("issue").hidden = true;
  try {
    if (action) await action();
    await render();
  } catch {
    byId("issue").hidden = false;
    byId("issue").textContent = "Không kết nối được với tiện ích. Hãy mở lại trang cài đặt sau khi nạp phiên bản mới.";
  }
}

async function request(type, data = {}) {
  const result = await chrome.runtime.sendMessage({type:"logiscool-helper:" + type, ...data});
  if (result !== true) throw new Error("No response");
}

for (const [id,key] of Object.entries(options)) {
  byId(id).addEventListener("change", e => {
    const value = e.target.checked;
    void update(() => chrome.storage.local.set({[key]:value}));
  });
}

byId("enabled").addEventListener("change", async e => {
  const value = e.target.checked;
  switching = true;
  byId("enabled").disabled = true;
  await update(() => request("set-enabled", {enabled:value}));
  switching = false;
  byId("enabled").disabled = false;
  await render().catch(()=>{});
});
byId("scan").addEventListener("click", async () => {
  scanning = true;
  byId("scan").disabled = true;
  byId("scanText").textContent = "Đang quét…";
  await update(() => request("scan-now"));
  scanning = false;
  await render().catch(()=>{});
});
byId("reuse").addEventListener("click", async () => {
  byId("reuse").disabled = true;
  await update(async () => {
    const reused = await chrome.runtime.sendMessage({type:"logiscool-helper:reuse-tab"});
    if (!reused) {
      byId("issue").hidden = false;
      byId("issue").textContent = "Tab Dự án đã thay đổi. Hãy quét lại trước khi chọn tab nền.";
    }
  });
  byId("reuse").disabled = false;
});
chrome.storage.onChanged.addListener((changes,area) => {
  if (area === "local" || (area === "session" && (changes.cookieScan || changes.cookieBackgroundTab ||
      changes.cookieHeldTab || changes.cookieProtectedTab))) void update();
});
window.addEventListener("focus", () => void update(() => permissions().catch(()=>{})));
void update(() => permissions().catch(()=>{}));
