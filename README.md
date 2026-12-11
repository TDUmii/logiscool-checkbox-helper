# Logiscool Checkbox Helper

Extension cho Microsoft Edge và Google Chrome 118 trở lên, hỗ trợ tick ô **Verify you are human** trên trang xác minh Cloudflare trước `my.logiscool.com`.

Không cần build, tài khoản dịch vụ hay thư viện ngoài. Mặc định hỗ trợ tick đang **OFF**; bấm biểu tượng extension để bật hoặc tắt.

## Cài đặt

1. Tải ZIP từ [bản phát hành mới nhất](https://github.com/TDUmii/logiscool-checkbox-helper/releases/latest) và giải nén.
2. Mở `edge://extensions` hoặc `chrome://extensions`, bật **Developer mode**.
3. Chọn **Load unpacked** và chọn thư mục có `manifest.json`.
4. Ghim biểu tượng extension, bấm để chuyển **OFF → ON**.
5. Tải lại tab Logiscool một lần để nạp mã hỗ trợ sau khi cài. Trạng thái ON được lưu cho các lần mở trang tiếp theo.

Nếu đang dùng một bản cũ từ thư mục khác, tắt bản đó trước khi bật bản mới để tránh hai bản cùng thao tác.

## Thông báo cập nhật

Extension kiểm tra bản phát hành ổn định mới trên GitHub khi cài đặt, khi khởi động trình duyệt và theo lịch mỗi 24 giờ, với tối đa một yêu cầu kiểm tra trong mỗi khoảng 24 giờ. Máy ngủ, mất mạng hoặc trình duyệt đóng có thể làm lần kiểm tra đến muộn.

Khi phiên bản mới hơn bản đang cài xuất hiện, extension gửi thông báo một lần cho phiên bản đó. Bấm thông báo để mở trang Releases chính thức. Thông báo cần được trình duyệt và hệ điều hành cho phép hiển thị.

Bản cài bằng **Load unpacked** cập nhật thủ công: đóng các tab Logiscool đang mở, tải và giải nén bản mới, thay các tệp trong đúng thư mục đã nạp, rồi bấm **Reload** ở trang quản lý extension. Nếu trình duyệt yêu cầu chấp nhận quyền mới, xem và xác nhận trước khi bật lại. Các bản không tương thích về cấu trúc thư mục cần được nạp lại bằng **Load unpacked**.

Thông báo này báo có bản mới; extension không tải hay chạy mã từ xa và không tự thay tệp đã cài.

## Cách hoạt động

- Chỉ hỗ trợ trang xác minh tại `https://my.logiscool.com` với widget Cloudflare trong iframe trực tiếp của trang.
- Tìm đúng một checkbox chưa được chọn và vùng bấm đang hiển thị. Input ẩn được hỗ trợ khi có label liên kết đúng và không bị che.
- Gửi thao tác riêng tới tab Logiscool đã được kiểm tra. Không chuyển tab, không đưa cửa sổ lên trước và không di chuyển con trỏ hay gửi phím hệ thống.
- Khi ON đã được lưu, tự bắt đầu kiểm tra ở lần mở trang. Lỗi nạp script hoặc debugger đang bận được thử lại trong cửa sổ tối đa 90 giây.
- Tối đa một lần thử mỗi tài liệu; có thời gian chờ 60 giây giữa các lần thử trong cùng tab. Không tự tải lại trang.
- Nếu không xác định chắc chắn vị trí hoặc cấu trúc widget không được hỗ trợ, dừng để người dùng thao tác.

## Trạng thái

Đưa chuột lên biểu tượng để đọc thông báo chi tiết.

| Nhãn | Ý nghĩa |
| --- | --- |
| OFF / ON | Hỗ trợ tick đang tắt / bật |
| LOAD | Cần tải lại trang để nạp mã hỗ trợ |
| FRM | Chưa nhận phản hồi từ iframe xác minh |
| READY | Đang chờ nội dung trang và ô tick sẵn sàng |
| BUSY | Debugger đang bận; đang chờ thử lại trong giới hạn thời gian |
| BOX | Chưa tìm được vùng bấm phù hợp |
| SCAN | Đã nhận diện widget và đang kiểm tra |
| 1 | Đã gửi một lần tick, đang chờ kết quả từ website |
| WAIT | Đã thử hoặc còn trong thời gian chờ |
| ERR | Gặp lỗi; đọc tooltip để biết chi tiết |

## Quyền và dữ liệu

| Quyền | Mục đích |
| --- | --- |
| `debugger` | Gửi sự kiện chuột ở cấp trình duyệt. Đây là quyền mạnh, rộng hơn danh sách host; mã kiểm tra origin, tab và frame trước khi thao tác. Trình duyệt có thể hiện thanh thông báo gỡ lỗi trong thời gian ngắn. |
| `storage` | Lưu ON/OFF, thời gian chờ và trạng thái cập nhật cục bộ. |
| `alarms` | Lên lịch kiểm tra phiên bản mới. |
| `notifications` | Hiện thông báo khi có bản phát hành mới. |
| `my.logiscool.com`, `challenges.cloudflare.com` | Nhận diện trang và widget xác minh. |
| `api.github.com` | Đọc thông tin phiên bản tại endpoint GitHub Releases công khai của repo này. Không inject content script lên GitHub. |

Không đọc, sao chép hay xuất cookie hoặc token; không gửi địa chỉ tab, nội dung dự án, trạng thái xác minh hay dữ liệu chẩn đoán ra ngoài. Yêu cầu kiểm tra phiên bản dùng URL cố định, không kèm thông tin đăng nhập. Không có máy chủ phân tích hoặc dịch vụ giải CAPTCHA bên ngoài.

## Giới hạn

Cloudflare và website quyết định kết quả xác minh. Widget có thể thay đổi hoặc từ chối thao tác tự động; extension không bảo đảm mọi lần truy cập đều được chấp nhận và không kéo dài hiệu lực xác minh. Iframe lồng nhau, pinch zoom hoặc cấu trúc không được nhận diện sẽ cần thao tác thủ công.

Một công cụ khác đang giữ debugger của tab có thể làm thao tác phải chờ. Extension tự thử lại trong giới hạn 90 giây. Nếu vẫn chưa có kết quả sau thời gian này, kết thúc phiên kiểm tra đó và thao tác thủ công hoặc thử ở lần truy cập sau.

## Phát hành phiên bản mới

Tăng `version` trong `manifest.json`, tạo ZIP chứa các tệp chạy và README, rồi xuất bản một GitHub Release ổn định có tag `vX.Y.Z` khớp phiên bản. Chỉ tạo commit hoặc tag mà không xuất bản Release sẽ không kích hoạt thông báo phiên bản mới.
