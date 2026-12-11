const background = document.getElementById("background");
const status = document.getElementById("status");
async function render() {
  const saved = await chrome.storage.local.get(["enabled","cookieBackgroundEnabled","cookieLastResult","cookieLastReason","cookieLastCheckedAt"]);
  background.checked = saved.cookieBackgroundEnabled !== false;
  const state = saved.cookieLastResult === "CONFIRMED" ? "Lần gần nhất đã xác nhận thu thập cookie." :
    saved.cookieLastResult === "WAITING" ? "Đang chờ; lần trước chưa xác nhận được thưởng." : "Chưa có kết quả thu thập.";
  const reasons = {NO_CREDIT_OBSERVED:" Chưa thấy server tăng chỉ số thu thập trong 10 giây.",NOT_AVAILABLE:" Vị trí không còn đủ điều kiện thu thập.",COLLECT_ERROR:" Hàm thu thập của ứng dụng gặp lỗi.",CHECK_ERROR:" Không đọc hoặc chạy được hỗ trợ trong tab.",SCRIPT_TIMEOUT:" Tab không phản hồi trong thời gian chờ; lượt chưa rõ kết quả được giữ lại để tránh gửi trùng.",UNKNOWN_RESULT:" Chưa xác định được kết quả phản hồi."};
  status.textContent = (saved.enabled === true ? "Đang bật. " : "Đang tắt. ") + state + (saved.cookieLastResult==="WAITING" ? reasons[saved.cookieLastReason] || "" : "") +
    (Number.isFinite(saved.cookieLastCheckedAt) ? " " + new Date(saved.cookieLastCheckedAt).toLocaleString("vi-VN") : "");
}
background.addEventListener("change",async()=>{await chrome.storage.local.set({cookieBackgroundEnabled:background.checked});await render();});
chrome.storage.onChanged.addListener(()=>void render());
void render();
