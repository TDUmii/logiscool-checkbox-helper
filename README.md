# Logiscool Checkbox Helper

Tiện ích cho Microsoft Edge và Google Chrome từ phiên bản 118. Hỗ trợ thao tác với ô xác minh trên `my.logiscool.com` và thu thập phần thưởng cookie trong ứng dụng. Mặc định tiện ích ở trạng thái **OFF**.

## Cài đặt hoặc cập nhật

1. Tải tệp ZIP của [bản phát hành mới nhất](https://github.com/TDUmii/logiscool-checkbox-helper/releases/latest) và giải nén vào một thư mục cố định.
2. Mở `chrome://extensions` trên Chrome hoặc `edge://extensions` trên Edge. Bật **Chế độ dành cho nhà phát triển** (Developer mode).
3. Chọn **Tải tiện ích đã giải nén** (Load unpacked) và chọn đúng thư mục có `manifest.json`. Nếu đã cài, thay các tệp trong thư mục cũ và bấm **Tải lại** (Reload) ở thẻ tiện ích.
4. Ghim biểu tượng dấu tích. Bấm biểu tượng để bật hoặc tắt. Có thể dùng công tắc ở trang **Tùy chọn tiện ích** (Extension options).
5. Đăng nhập MyLogiscool. Tiện ích nhận diện các trang đang mở khi được bật, không yêu cầu F5.

Cài riêng trên từng trình duyệt và từng hồ sơ muốn dùng. Chrome và Edge có thể cùng nạp một thư mục, nhưng lưu công tắc, lịch kiểm tra và phiên đăng nhập riêng. Tránh bật nhiều bản cùng lúc cho một tài khoản vì các lịch này không đồng bộ với nhau.

## Khi bạn làm việc ở tab khác

Nhấp chuột phải vào biểu tượng tiện ích, mở **Tùy chọn tiện ích**.

- **Dùng tab nền riêng** được bật sẵn. Khi hết vị trí có thể nhận, tiện ích có thể mở một tab riêng ở nền. Chỉ tab do tiện ích tạo và vẫn ở địa chỉ dự kiến mới được làm mới, tối đa mỗi 30 phút. Nếu bạn chuyển sang dùng tab đó, tiện ích ngừng quản lý nó.
- **Tiếp tục khi đã đóng các tab Logiscool** mặc định tắt. Bật nếu muốn kiểm tra mà không cần tự giữ một tab MyLogiscool. Cần có cửa sổ trình duyệt thông thường đang mở. Khi mới bật mà chưa có tab ứng dụng hoặc lịch hoạt động trước đó, tiện ích có thể mở một tab nền ngay. Nếu vừa đóng tab riêng, tiện ích đợi ít nhất 30 phút trước khi tạo lại.
- **Nhắc khi cần xác minh** mặc định bật. Nếu còn trang chờ xác minh sau 90 giây, tiện ích nhắc ở lượt kiểm tra tiếp theo, tối đa một lần cho đợt chờ đó và cách lần nhắc trước ít nhất 30 phút. Thông báo không tự chuyển tab.
- **Quét ngay** yêu cầu kiểm tra các trang hiện có. Nút này vẫn tôn trọng thời gian chờ thu thập, lịch tab nền và các lượt chưa rõ kết quả.

Khi tắt **Dùng tab nền riêng**, tiện ích chỉ quét các phiên do bạn mở. Khi tắt công tắc chính, hỗ trợ xác minh và thu thập đều dừng. Tiện ích không đóng các tab của bạn.

## Đọc trạng thái

Phần trên cùng của trang tùy chọn cho biết kết quả **lượt quét** hiện tại. Dòng **Lần thử nhận gần nhất** được ghi riêng. Ví dụ, nếu lần trước nhận thành công nhưng trang mới đang chờ Cloudflare, bạn sẽ thấy cả hai thông tin cùng thời điểm tương ứng.

| Hiển thị | Ý nghĩa |
| --- | --- |
| Đã quét xong | Những trang sẵn sàng vừa được kiểm tra chưa có thêm vị trí phù hợp. |
| Đang chờ xác minh | Trang chưa vào được ứng dụng. Nếu vẫn thấy ô xác minh, hãy hoàn tất trên tab đó. Tiện ích sẽ kiểm tra lại sau khi ứng dụng tải xong. |
| Trình duyệt đã cho tab ngủ | Trang đang ngủ hoặc đã bị trình duyệt giải phóng. Tiện ích ưu tiên những tab còn phản hồi. |
| Đang chờ lượt tiếp theo | Có vị trí có thể nhận, nhưng chưa qua thời gian chờ. |
| Chưa xác nhận được lượt nhận | Ứng dụng chưa báo tăng chỉ số thu thập. Tiện ích tạm dừng trong tài liệu đó để tránh gửi trùng. |
| Cần mở lại MyLogiscool | Tab riêng đã chuyển hướng. Kiểm tra đăng nhập trên trang MyLogiscool trước khi tiếp tục. |

Khi có nhiều tab, tiện ích dành một chỗ cho tab riêng và luân phiên các trang còn lại. Mỗi lượt đọc tối đa bốn trang, theo thứ tự, và có thể dừng sớm sau khi thử nhận một phần thưởng. Tiện ích bỏ qua các trang đang tải, bị đóng băng hoặc bị trình duyệt giải phóng. Trang không phản hồi có giới hạn thời gian đọc.

Mỗi trang sẵn sàng được xét theo 26 vị trí đã biết, kể cả các mục khác hoặc ngoài màn hình. Số vị trí được xét không cho biết có bao nhiêu phần thưởng. Ứng dụng chọn vị trí khi khởi động và quyết định điều kiện thu thập. Khoảng 30 phút là lịch của tiện ích. Logiscool không nhất thiết cấp thưởng mới sau mỗi khoảng đó.

## Hỗ trợ xác minh

Tiện ích chỉ hỗ trợ một ô xác minh đang hiển thị, không bị che, trên trang MyLogiscool có khung xác minh trực tiếp của Cloudflare. Mỗi tài liệu được thử tối đa một lần. Khi một trang mới xuất hiện ngay sau lần thử trước trong cùng tab, tiện ích đợi hết khoảng cách 60 giây trong giới hạn khởi động 90 giây. Nếu chưa xác định được đúng ô hoặc website yêu cầu tương tác khác, cần hoàn tất thủ công.

Không tự chuyển tab, đưa cửa sổ ra trước, cuộn trang, di chuyển con trỏ hay gõ phím hệ thống. Việc bấm ô không bảo đảm trang được chấp nhận. Tiện ích không thay đổi thời hạn xác minh và không tải lại trang đang chờ xác minh để thử liên tục. [Hướng dẫn của Cloudflare](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/resolve-challenge/) nêu các điều kiện trình duyệt cần có, gồm JavaScript và cookie của trang web.

Đưa chuột lên biểu tượng hoặc xem trang tùy chọn để đọc trạng thái.

| Nhãn | Ý nghĩa |
| --- | --- |
| OFF / ON | Đã tắt / bật. ON chỉ cho biết công tắc đang bật. |
| LOAD / FRM | Chưa kết nối được với trang / khung xác minh. Kiểm tra quyền truy cập trang web của tiện ích trong đúng hồ sơ đang dùng. |
| READY / SCAN | Đang chờ trang sẵn sàng / kiểm tra ô. |
| BUSY | Một công cụ khác đang kiểm tra tab. |
| BOX | Chưa tìm thấy đúng một ô có thể bấm an toàn. |
| 1 | Đã gửi một lần bấm. Website quyết định kết quả. |
| WAIT / ERR | Đang chờ hoặc đã thử / có lỗi. |

## Xác nhận thưởng và chống gửi trùng

Tiện ích kiểm tra khoảng mỗi phút và kiểm tra thêm khi trang tải xong. Sau mỗi lần thử, lịch được căn lại theo mốc chờ tiếp theo. Tiện ích khôi phục lịch bị mất khi tiến trình nền khởi động. Máy ngủ, tab bị tạm dừng hoặc trình duyệt đã đóng có thể làm lịch trễ.

Trong một hồ sơ, chỉ thử tối đa một lần mỗi phút trên tất cả các tab. Lượt thử được lưu trước khi gọi chức năng thu thập sẵn có của ứng dụng. Chỉ xác nhận khi chỉ số thu thập tăng. Số dư tăng riêng lẻ chưa đủ để xác nhận vì có thể bao gồm phần hồi tự nhiên. Nếu một vị trí vừa biến mất trước khi gọi chức năng thu thập, tiện ích bỏ qua vị trí đó và có thể xét các vị trí khác ở lượt sau. Nếu đã gửi nhưng chưa rõ kết quả, tài liệu đó sẽ không gửi lần nữa, kể cả sau khi nạp lại tiện ích.

## Cập nhật và quyền riêng tư

Tiện ích kiểm tra [GitHub Releases](https://github.com/TDUmii/logiscool-checkbox-helper/releases/latest) khi cài đặt, lúc trình duyệt khởi động và theo lịch hằng ngày, tối đa một yêu cầu mỗi 24 giờ. Có thông báo cho mỗi bản ổn định mới hơn. Bấm thông báo cập nhật để mở trang tải. Bản cài bằng **Load unpacked** cần cập nhật thủ công. Tiện ích không tải hoặc chạy mã từ xa.

| Quyền | Cách sử dụng |
| --- | --- |
| `debugger` | Gửi thao tác tới đúng tab đã kiểm tra. Quyền này rộng hơn danh sách trang web. Trình duyệt có thể hiển thị thanh thông báo gỡ lỗi ngắn. |
| `storage` | Lưu công tắc, lịch, trạng thái nhận, dấu chống gửi trùng, lần cập nhật và sự kiện gần nhất của tab nền. |
| `alarms` | Kiểm tra phần thưởng và bản cập nhật. |
| `notifications` | Nhắc xác minh và báo phiên bản mới khi được trình duyệt và hệ điều hành cho phép. |
| `scripting` | Nạp hỗ trợ vào trang đã mở, kiểm tra vị trí và gọi chức năng nhận thưởng của ứng dụng. |
| `my.logiscool.com`, `challenges.cloudflare.com` | Nhận diện ứng dụng và khung xác minh. |
| `api.github.com` | Kiểm tra phiên bản tại địa chỉ cố định, không kèm thông tin đăng nhập. |

Dữ liệu chẩn đoán được lưu trên máy. Sự kiện gần nhất của tab nền chỉ gồm thời điểm, bước xử lý và mã lý do. Tiện ích không đọc cookie trình duyệt hay mã đăng nhập, không xuất nội dung dự án, tài khoản, địa chỉ tab hoặc chẩn đoán lên GitHub và không lưu lâu dài số dư hay chỉ số thưởng. Không thay đổi vị trí do ứng dụng chọn, quyền tài khoản hoặc số thưởng. Cấu trúc ứng dụng có thể thay đổi khiến việc nhận diện tạm thời không hoạt động.

## Phát hành

Tăng `version` trong `manifest.json`, tạo ZIP gồm các tệp chạy và README rồi phát hành một GitHub Release ổn định có tag `vX.Y.Z` khớp phiên bản. Chỉ tạo commit hoặc tag sẽ chưa kích hoạt thông báo.
