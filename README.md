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

- **Nhận tiếp bánh thứ hai đang hiện** mặc định bật. Sau khi ứng dụng xác nhận bánh đầu, tiện ích đợi ít nhất 5 giây. Nếu chuyển mục trong cùng tab, ví dụ từ Dự án sang Hồ sơ, tiện ích kiểm tra lại khi nút nhận bánh hiện ra sau màn hình tải. Tiện ích chỉ nhận thêm một bánh khác khi vị trí đầu đã biến mất và chỉ số vẫn khớp. Tắt tùy chọn nếu muốn giữ khoảng cách ít nhất một phút giữa mọi lần thử.
- **Dùng một tab nền** được bật sẵn. Mỗi hồ sơ chỉ có một chỗ cho tab nền. Tiện ích có thể mở tab này khi hết vị trí có thể nhận. Lịch làm mới cách nhau ít nhất 30 phút.
- **Hạn chế tab nền ngủ khi đang nhận** được bật sẵn. Khi còn lượt nhận trên tab riêng, tiện ích đề nghị trình duyệt giữ nội dung tab đó trong bộ nhớ. Khi quét hết, tắt công tắc hoặc chuyển sang dùng tab này, tiện ích trả lại cài đặt trước đó. Các tab khác vẫn theo chế độ tiết kiệm bộ nhớ của trình duyệt.
- **Tiếp tục khi đã đóng các tab Logiscool** mặc định tắt. Bật nếu muốn kiểm tra mà không cần tự giữ một tab MyLogiscool. Cần có cửa sổ trình duyệt thông thường đang mở. Khi mới bật mà chưa có tab ứng dụng hoặc lịch hoạt động trước đó, tiện ích có thể mở một tab nền ngay. Nếu vừa đóng tab riêng, tiện ích đợi ít nhất 30 phút trước khi tạo lại.
- **Nhắc khi cần xác minh** mặc định bật. Nếu còn trang chờ xác minh sau 90 giây, tiện ích nhắc ở lượt kiểm tra tiếp theo, tối đa một lần cho đợt chờ đó và cách lần nhắc trước ít nhất 30 phút. Thông báo không tự chuyển tab.
- **Quét ngay** yêu cầu kiểm tra các trang hiện có. Nút này vẫn tôn trọng thời gian chờ thu thập, lịch tab nền và các lượt chưa rõ kết quả.

Khi tắt **Dùng một tab nền**, tiện ích chỉ quét các phiên do bạn mở. Khi tắt công tắc chính, hỗ trợ xác minh và thu thập đều dừng. Tiện ích không đóng các tab của bạn.

### Nếu bạn đã thấy nhiều tab Dự án

Tiện ích giữ nguyên các tab còn lại từ lần chạy trước. Bạn có thể đóng các bản trùng sau khi kiểm tra công việc đang mở. Nếu dùng cùng một tài khoản trên cả Edge và Chrome, hãy bật tiện ích ở một trình duyệt để tránh hai lịch độc lập.

- Khi bạn xem tab riêng, tiện ích giữ chỗ và tạm dừng làm mới. Khi bạn rời đi, nếu tab vẫn ở trang **Dự án của tôi** mặc định và chưa ghim, tiện ích tiếp tục dùng chính tab đó. Việc chuyển sang xem tab riêng không mở thêm tab khác.
- Khi bạn ghim tab riêng, tìm kiếm hoặc đổi trang, tiện ích dừng làm mới và giữ chỗ đến khi bạn đóng tab. Nếu trình duyệt giải phóng bộ nhớ và đổi mã tab, tiện ích theo dõi sự kiện thay thế để tiếp tục đúng tab đã tạo.
- Sau khi trình duyệt khôi phục phiên hoặc bạn nạp lại tiện ích, quyền quản lý tab cũ có thể bị mất. Tiện ích vẫn quét các tab sẵn sàng. Nếu còn một tab Dự án mặc định ở nền mà tiện ích không thể tự quản lý, bạn có thể chọn **Dùng lại tab Dự án làm tab nền** trong Tùy chọn. Nút chỉ xuất hiện khi xác định được một tab phù hợp và chế độ chạy nền cho phép tiếp tục. Khi chọn, bạn cho phép làm mới tab đó theo lịch sau ít nhất 30 phút.

## Đọc trạng thái

Phần trên cùng của trang tùy chọn cho biết kết quả **lượt quét** hiện tại. Dòng **Lần thử nhận gần nhất** được ghi riêng. **Lượt nhận hôm nay** đếm số lần ứng dụng đã xác nhận và số lần chưa rõ kết quả trong hồ sơ hiện tại, theo ngày trên máy. Bộ đếm bắt đầu từ khi nạp phiên bản 0.5.0, không cộng ngược lịch sử hoặc quy đổi thành số dư ví.

**Vị trí còn lại khi quét** cho biết có bao nhiêu vị trí chưa thử trên các trang vừa đọc và bao nhiêu trong số đó nằm trong vùng nhìn thấy của từng trang. Một vị trí xuất hiện nhiều lần trên cùng trang chỉ tính một lần. Các tab khác nhau có thể có cùng vị trí. Con số này có thể thay đổi khi trang cập nhật và không bảo đảm số bánh sẽ được cộng.

| Hiển thị | Ý nghĩa |
| --- | --- |
| Đã quét xong | Những trang sẵn sàng vừa được kiểm tra chưa có thêm vị trí phù hợp. |
| Đang chờ xác minh | Trang chưa vào được ứng dụng. Nếu vẫn thấy ô xác minh, hãy hoàn tất trên tab đó. Tiện ích sẽ kiểm tra lại sau khi ứng dụng tải xong. |
| Trình duyệt đã cho tab ngủ | Trang đang ngủ hoặc đã bị trình duyệt giải phóng. Tiện ích ưu tiên những tab còn phản hồi. |
| Đang chờ lượt tiếp theo | Có vị trí có thể nhận, nhưng chưa qua thời gian chờ. |
| Chưa xác nhận được lượt nhận | Tiện ích tạm dừng gửi ở trang này để tránh nhận trùng và đối chiếu phản hồi chậm khi có thể. |
| Một số vị trí chưa đọc được | Tiện ích tiếp tục xét những vị trí khác và kiểm tra lại ở lượt sau. |
| Cần mở lại MyLogiscool | Tab riêng đã chuyển hướng. Kiểm tra đăng nhập trên trang MyLogiscool trước khi tiếp tục. |

Khi có nhiều tab, tiện ích luân phiên từ trang đã đọc gần nhất, kể cả khi dừng sớm sau một lần thử nhận. Mỗi lượt đọc tối đa bốn trang và dành một chỗ cho tab riêng nếu tab đó sẵn sàng. Mỗi trang có tối đa 5 giây để phản hồi. Nếu hết thời gian đọc mà chưa có trang nào sẵn sàng, tiện ích có thể đọc lại sau 3 giây, tối đa một lần mỗi phút. Việc đọc lại này không gửi lại một lượt nhận đã thử.

Tiện ích bỏ qua tab cá nhân đang tải, bị đóng băng hoặc đã bị trình duyệt giải phóng. Nếu tab riêng vẫn báo đang tải sau 90 giây, tiện ích có thể kiểm tra xem ứng dụng đã sẵn sàng chưa. Tiện ích luôn chờ khi có chuyển hướng chưa hoàn tất hoặc yêu cầu xác minh.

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

Tiện ích kiểm tra khoảng mỗi phút, khi trang tải xong và khi chuyển mục trong ứng dụng. Sau mỗi lần thử, lịch được căn lại theo mốc chờ tiếp theo. Tiện ích khôi phục lịch bị mất khi tiến trình nền khởi động. Máy ngủ, tab bị tạm dừng hoặc trình duyệt đã đóng có thể làm lịch trễ.

Tiện ích ưu tiên nút nhận bánh trong vùng nhìn thấy, kể cả nút chỉ hiện một phần ở mép khung. Sau đó đến các nút đã tải ngoài vùng nhìn thấy và những vị trí khác được ứng dụng báo còn bánh. Tiện ích kiểm tra 26 vị trí bánh thường đã biết và có thể nhận diện thêm nút bánh thường do ứng dụng hiển thị. Hai vị trí khác nhau vẫn được xét riêng dù ở sát nhau. Hình trang trí, số dư và phần thưởng loại khác không được tính.

Mọi tab trong một hồ sơ dùng chung khoảng chờ ít nhất một phút, trừ lượt thứ hai đang hiện nếu bật tùy chọn trên. Sau lượt thứ hai, tiện ích chờ ít nhất một phút trước lần thử mới. Lúc này, nếu còn bánh đang hiện, trang tùy chọn sẽ báo thời điểm có thể thử tiếp.

Khi nút có hình dạng phù hợp xuất hiện, trang chỉ báo cho tiện ích biết cần kiểm tra lại. Trong tab bị ẩn, tiện ích có thể kiểm tra từ lúc nút được thêm vào trang, kể cả khi trình duyệt chưa cập nhật vùng nhìn thấy. Tín hiệu này không chứa tên, địa chỉ trang hoặc nội dung hồ sơ. Tiện ích xác nhận lại vị trí, vùng hiển thị và quyền nhận trong ứng dụng, kể cả khi MyLogiscool tải lại toàn bộ trang. Lượt nhận nhanh chỉ áp dụng trong cùng tab. Mốc đối chiếu nằm trong bộ nhớ phiên và hết hiệu lực sau tối đa một phút. Không chuyển lượt giữa các tab hoặc khi mở lại trình duyệt.

Lượt thử được lưu trước khi gọi chức năng thu thập sẵn có của ứng dụng. Chỉ xác nhận khi chỉ số thu thập tăng. Số dư tăng riêng lẻ chưa đủ để xác nhận vì có thể bao gồm phần hồi tự nhiên. Nếu một vị trí biến mất trước khi gọi chức năng thu thập, tiện ích ưu tiên vị trí khác và có thể xét lại vị trí chưa gửi sau hai phút.

Nếu trang phản hồi quá chậm, tiện ích có thể đối chiếu lại lần thử gần nhất trong 5 phút. Tiện ích chỉ tiếp tục với các vị trí khác nếu vẫn ở cùng tài liệu, chỉ số thu thập tăng đúng một, vị trí đã thử biến mất, đọc được đầy đủ các vị trí và chưa có lần thử mới hơn. Vị trí cũ không được gửi lại. Nếu chưa đủ căn cứ, trang đó vẫn dừng gửi kể cả sau khi nạp lại tiện ích. Các tab sẵn sàng khác vẫn được kiểm tra.

## Cập nhật và quyền riêng tư

Tiện ích kiểm tra [GitHub Releases](https://github.com/TDUmii/logiscool-checkbox-helper/releases/latest) khi cài đặt, lúc trình duyệt khởi động và theo lịch hằng ngày, tối đa một yêu cầu mỗi 24 giờ. Có thông báo cho mỗi bản ổn định mới hơn. Bấm thông báo cập nhật để mở trang tải. Bản cài bằng **Load unpacked** cần cập nhật thủ công. Tiện ích không tải hoặc chạy mã từ xa.

| Quyền | Cách sử dụng |
| --- | --- |
| `debugger` | Gửi thao tác tới đúng tab đã kiểm tra. Quyền này rộng hơn danh sách trang web. Trình duyệt có thể hiển thị thanh thông báo gỡ lỗi ngắn. |
| `storage` | Lưu công tắc, lịch, bộ đếm trong ngày, dấu chống gửi trùng, lần cập nhật và sự kiện gần nhất của tab nền. Một mốc chỉ số tạm thời trong bộ nhớ phiên giúp đối chiếu phản hồi chậm. |
| `alarms` | Kiểm tra phần thưởng và bản cập nhật. |
| `notifications` | Nhắc xác minh và báo phiên bản mới khi được trình duyệt và hệ điều hành cho phép. |
| `scripting` | Nạp hỗ trợ vào trang đã mở, kiểm tra vị trí và gọi chức năng nhận thưởng của ứng dụng. |
| `my.logiscool.com`, `challenges.cloudflare.com` | Nhận diện ứng dụng và khung xác minh. |
| `api.github.com` | Kiểm tra phiên bản tại địa chỉ cố định, không kèm thông tin đăng nhập. |

Dữ liệu chẩn đoán được lưu trên máy. Sự kiện gần nhất của tab nền chỉ gồm thời điểm, bước xử lý và mã lý do. Tiện ích không đọc cookie trình duyệt hay mã đăng nhập, không xuất nội dung dự án, tài khoản, địa chỉ tab hoặc chẩn đoán lên GitHub và không lưu lâu dài số dư hay chỉ số thưởng. Không thay đổi vị trí do ứng dụng chọn, quyền tài khoản hoặc số thưởng. Cấu trúc ứng dụng có thể thay đổi khiến việc nhận diện tạm thời không hoạt động.

## Phát hành

Tăng `version` trong `manifest.json`, tạo ZIP gồm các tệp chạy và README rồi phát hành một GitHub Release ổn định có tag `vX.Y.Z` khớp phiên bản. Chỉ tạo commit hoặc tag sẽ chưa kích hoạt thông báo.
