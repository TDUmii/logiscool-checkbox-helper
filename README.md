# Logiscool Checkbox Helper

Extension cho Microsoft Edge và Google Chrome 118 trở lên, hỗ trợ tick ô **Verify you are human** và tự thu thập phần thưởng cookie trên `my.logiscool.com`. Cookie ở đây là phần thưởng trong ứng dụng.

Không cần build, tài khoản dịch vụ hay thư viện ngoài. Mặc định tiện ích đang **OFF**; bấm biểu tượng extension để bật hoặc tắt cả hai chức năng.

## Cài đặt

1. Tải ZIP từ [bản phát hành mới nhất](https://github.com/TDUmii/logiscool-checkbox-helper/releases/latest) và giải nén.
2. Mở `edge://extensions` hoặc `chrome://extensions`, bật **Developer mode**.
3. Chọn **Load unpacked** và chọn thư mục có `manifest.json`.
4. Ghim biểu tượng extension, bấm để chuyển **OFF → ON**.
5. Giữ tab Logiscool mở. Khi ON, bản này tự nạp hỗ trợ vào các tab đã mở, không cần F5. Trạng thái ON được lưu cho các lần mở trang tiếp theo.

Nếu đang dùng một bản cũ từ thư mục khác, tắt bản đó trước khi bật bản mới để tránh hai bản cùng thao tác.

## Thông báo cập nhật

Extension kiểm tra bản phát hành ổn định mới trên GitHub khi cài đặt, khi khởi động trình duyệt và theo lịch mỗi 24 giờ, với tối đa một yêu cầu kiểm tra trong mỗi khoảng 24 giờ. Máy ngủ, mất mạng hoặc trình duyệt đóng có thể làm lần kiểm tra đến muộn.

Khi phiên bản mới hơn bản đang cài xuất hiện, extension gửi thông báo một lần cho phiên bản đó. Bấm thông báo để mở trang Releases chính thức. Thông báo cần được trình duyệt và hệ điều hành cho phép hiển thị.

Bản cài bằng **Load unpacked** cập nhật thủ công: tải và giải nén bản mới, thay các tệp trong đúng thư mục đã nạp, rồi bấm **Reload** ở trang quản lý extension. Nếu trình duyệt yêu cầu chấp nhận quyền mới, xem và xác nhận trước khi bật lại. Các bản không tương thích về cấu trúc thư mục cần được nạp lại bằng **Load unpacked**.

Thông báo này báo có bản mới; extension không tải hay chạy mã từ xa và không tự thay tệp đã cài.

## Tự thu thập cookie

Khi ON, tiện ích kiểm tra phiên Logiscool đang mở mỗi phút. Mỗi lần worker khởi động, tiện ích kiểm tra và khôi phục lịch nếu lịch bị mất; lịch còn tồn tại được giữ nguyên. Nó đọc danh sách vị trí được phiên ứng dụng chọn, kể cả vị trí thuộc mục khác hoặc ngoài màn hình, và gọi hàm thu thập sẵn có của ứng dụng. Không chuyển mục, cuộn trang hoặc dùng chuột/phím hệ thống.

Lịch kiểm tra tab nền được đặt ngay khi bật tiện ích, độc lập với thời gian chờ thu thập. Khi các tài liệu đã dừng, hết vị trí hoặc không phản hồi, thời gian chờ gửi không giữ lại việc mở tab nền đến hạn; các khoảng chờ không bị cộng dồn thành 60 phút.

Một tab không phản hồi không khóa việc kiểm tra các tab khác hoặc lịch phục hồi tab nền. Kết quả của lượt nhận chưa rõ vẫn được giữ lại để tránh gửi trùng.

Mỗi phút thử tối đa một cookie, tuần tự giữa các tab. Một lần nhận chỉ được xác nhận khi chỉ số cookie đã thu thập tăng qua trạng thái ứng dụng do server cập nhật. Số dư tăng riêng lẻ không đủ để xác nhận, vì ứng dụng còn có cơ chế hồi cookie. Lần thử được lưu trước khi gửi, gắn với đúng tài liệu; nếu kết quả không rõ, dừng nhận trong tài liệu đó. Trạng thái lần đã thử và giới hạn một phút được giữ cả khi Reload tiện ích; đóng tab sẽ xóa dấu lần thử của tab đó.

Logiscool tạo lượt chọn vị trí ngẫu nhiên khi ứng dụng khởi động. Tiện ích không sửa lượt chọn, quyền tài khoản hay cờ đã thu thập. Để kiểm tra lượt tiếp theo mà không F5 tab bạn dùng, mặc định tiện ích có thể mở một tab nền riêng sau khi hết các vị trí đang có, rồi khởi động lại riêng tab đó tối đa mỗi 30 phút. Đây là lịch của tiện ích, không phải cam kết về thời điểm server có thưởng mới. Cần giữ ít nhất một tab Logiscool của bạn mở. Tham số tìm kiếm rỗng mặc định do ứng dụng thêm không làm mất quyền quản lý tab nền. Nếu bạn chuyển sang dùng tab nền hoặc đưa nó sang địa chỉ khác, tiện ích ngừng quản lý tab đó.

Mở **Extension options / Cài đặt tiện ích** trong trang quản lý extension để tắt kiểm tra bằng tab nền hoặc xem kết quả thu thập gần nhất kèm lý do khi đang chờ. Khi tắt kiểm tra nền, tính năng tự nhận vẫn chạy trong các phiên Logiscool bạn tự mở. Khi tắt tiện ích bằng biểu tượng, cả nhận cookie và hỗ trợ xác minh đều dừng.

## Hỗ trợ xác minh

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
| OFF / ON | Tiện ích đang tắt / bật |
| LOAD | Chưa nạp được hỗ trợ; kiểm tra quyền website và Reload tiện ích |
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
| `storage` | Lưu ON/OFF, tùy chọn tab nền, trạng thái kết quả, thời gian chờ và trạng thái cập nhật cục bộ. |
| `alarms` | Lên lịch kiểm tra cookie và phiên bản mới. |
| `notifications` | Hiện thông báo khi có bản phát hành mới. |
| `scripting` | Đọc danh sách vị trí cookie và gọi hàm thu thập của ứng dụng; nạp mã hỗ trợ vào tab đã mở mà không F5. |
| `my.logiscool.com`, `challenges.cloudflare.com` | Nhận diện trang và widget xác minh. |
| `api.github.com` | Đọc thông tin phiên bản tại endpoint GitHub Releases công khai của repo này. Không inject content script lên GitHub. |

Không đọc, sao chép hay xuất cookie trình duyệt hoặc token; không gửi địa chỉ tab, nội dung dự án, số dư, chỉ số thưởng, trạng thái xác minh hay dữ liệu chẩn đoán ra ngoài. Không đọc toàn bộ trạng thái tài khoản; chỉ dùng quyền truy cập phần cộng đồng, trạng thái sẵn sàng, danh sách vị trí và hai chỉ số thưởng để kiểm tra kết quả. Không lưu số dư hoặc chỉ số thưởng lâu dài. Yêu cầu kiểm tra phiên bản dùng URL cố định, không kèm thông tin đăng nhập. Không có máy chủ phân tích hoặc dịch vụ giải CAPTCHA bên ngoài.

## Giới hạn

Cấu trúc nội bộ của Logiscool có thể thay đổi; khi không nhận diện được ứng dụng hoặc không xác nhận được thưởng, tiện ích dừng thay vì gửi lặp. Tiện ích không bảo đảm server cấp thưởng cho mọi lượt chọn vị trí. Máy ngủ, trình duyệt đóng hoặc tab bị đóng băng có thể làm lịch kiểm tra trễ.

Cloudflare và website quyết định kết quả xác minh. Widget có thể thay đổi hoặc từ chối thao tác tự động; extension không bảo đảm mọi lần truy cập đều được chấp nhận và không kéo dài hiệu lực xác minh. Iframe lồng nhau, pinch zoom hoặc cấu trúc không được nhận diện sẽ cần thao tác thủ công.

Một công cụ khác đang giữ debugger của tab có thể làm thao tác phải chờ. Extension tự thử lại trong giới hạn 90 giây. Nếu vẫn chưa có kết quả sau thời gian này, kết thúc phiên kiểm tra đó và thao tác thủ công hoặc thử ở lần truy cập sau.

## Phát hành phiên bản mới

Tăng `version` trong `manifest.json`, tạo ZIP chứa các tệp chạy và README, rồi xuất bản một GitHub Release ổn định có tag `vX.Y.Z` khớp phiên bản. Chỉ tạo commit hoặc tag mà không xuất bản Release sẽ không kích hoạt thông báo phiên bản mới.
