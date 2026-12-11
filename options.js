const background = document.getElementById("background");
const status = document.getElementById("status");
async function render() {
  const saved = await chrome.storage.local.get(["enabled","cookieBackgroundEnabled","cookieLastResult","cookieLastCheckedAt"]);
  background.checked = saved.cookieBackgroundEnabled !== false;
  const state = saved.cookieLastResult === "CONFIRMED" ? "Lần gần nhất đã xác nhận thu thập cookie." :
    saved.cookieLastResult === "WAITING" ? "Đang chờ; lần trước chưa xác nhận được thưởng." : "Chưa có kết quả thu thập.";
  status.textContent = (saved.enabled === true ? "Đang bật. " : "Đang tắt. ") + state +
    (Number.isFinite(saved.cookieLastCheckedAt) ? " " + new Date(saved.cookieLastCheckedAt).toLocaleString("vi-VN") : "");
}
background.addEventListener("change",async()=>{await chrome.storage.local.set({cookieBackgroundEnabled:background.checked});await render();});
chrome.storage.onChanged.addListener(()=>void render());
void render();
