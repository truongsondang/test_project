# WorkPulse

Web chạy offline: đọc CSV nhật ký công việc, kiểm tra, tổng hợp, cảnh báo, cho người quản lý duyệt. Mọi con số phải đúng và truy được về bản ghi gốc.

## Cách làm việc (bắt buộc)

- Trả lời bằng tiếng Việt.
- Làm từng tác vụ một. Trước khi viết code, nói ngắn gọn kế hoạch. Xong thì dừng để tôi kiểm tra.
- Không tự gọi subagent.
- Không ghi Pass khi chưa chạy test. Không tạo log hay kết quả giả.
- Kết quả mong đợi của test do tôi cung cấp. Bạn được đề xuất thêm tình huống, nhưng không tự chốt kết quả mong đợi.
- Không sửa test chỉ để cho qua. Test fail thì tìm nguyên nhân trong code.
- Gặp chỗ quy tắc chưa nói tới thì hỏi tôi, không tự quyết.
- Không viết các phần phân tích trong `BAO_CAO.md`: tính tay, requirement check, prediction, error analysis, AI success/failure, walkthrough, reflection.
- Không dùng dữ liệu cá nhân, khách hàng hay doanh nghiệp thật.

## Giới hạn kỹ thuật

- HTML, CSS, JavaScript thuần. Mở `index.html` là chạy.
- Không backend, không gọi API ngoài, không cài package.
- Node 20+. Lệnh test: `node --test test.cjs review.test.cjs`.
- Không dùng ES module. `core.js` và `review.js` phải dùng được cả bằng `require` lẫn thẻ `<script>` qua `file://`.
- Không `fetch` file cục bộ. Dữ liệu mẫu nhúng trong JS.
- Nội dung CSV luôn hiển thị dạng văn bản (`textContent`), không đưa vào `innerHTML`.
- Không lưu dữ liệu sau khi đóng hoặc tải lại trang.
- Không cần biểu đồ, hiệu ứng.

## Cấu trúc

```
workpulse/
├── index.html
├── sample.csv
├── src/core.js      # chỉ xuất analyze(csv)
├── src/review.js    # tính tổng đã duyệt, không đụng DOM
├── src/app.js       # giao diện
├── test.cjs         # tối thiểu 13 test
├── review.test.cjs
└── BAO_CAO.md
```

## Dữ liệu đầu vào

Một dòng header và sáu cột: `date, owner, task, minutes, status, project`.

## Quy tắc nghiệp vụ

1. **CSV:** trường trong ngoặc kép được chứa dấu phẩy, xuống dòng và `""`. Nhận LF và CRLF. Bỏ qua dòng trống. Ngoặc kép không đóng là lỗi cấu trúc.
2. **Header:** đúng sáu cột; trim, không phân biệt hoa/thường, được đổi thứ tự. Thiếu, thừa hoặc trùng cột là lỗi cấu trúc: không phân tích, báo rõ lý do.
3. **ERROR** (loại khỏi mọi phép tính, kể cả xét quá tải; vẫn hiển thị kèm số thứ tự và lý do):
   - ngày không có thật (định dạng `YYYY-MM-DD`);
   - `owner`, `task` hoặc `project` rỗng;
   - `minutes` sai, hoặc `status` ngoài danh sách;
   - dòng thiếu hoặc thừa trường.
4. **Minutes:** sau trim chỉ gồm chữ số. `0` hợp lệ. `-5`, `15.5`, `30.0`, `+30`, `1e2` là ERROR.
5. **Status:** `Todo`, `In Progress`, `Done`, `Blocked`; không phân biệt hoa/thường sau khi chuẩn hóa khoảng trắng.
6. **Gộp nhóm owner, project:** trim, gộp nhiều khoảng trắng thành một, không phân biệt hoa/thường. Nhãn hiển thị là cách viết trong bản ghi hợp lệ đầu tiên, sau khi chuẩn hóa khoảng trắng.
7. **DUPLICATE** (WARNING): giống nhau cả sáu trường sau chuẩn hóa; `task` so sánh theo cách của quy tắc 6. Không xóa, vẫn tính. Đánh dấu từ bản ghi thứ hai trở đi.
8. **OVERLOAD** (WARNING): tổng phút hợp lệ của một người trong một ngày **lớn hơn** ngưỡng. Vẫn tính. Ngưỡng mặc định 480, chỉnh được trên trang (số nguyên từ 1 đến 1440).
9. **CONFLICT** (WARNING): các bản ghi hợp lệ cùng `date, owner, task, project` sau chuẩn hóa nhưng có từ hai giá trị `minutes` khác nhau, không xét `status`. Đánh dấu mọi bản ghi trong nhóm. Vẫn tính.
10. **Đếm cảnh báo theo nhóm:** mỗi nhóm trùng, mỗi nhóm xung đột, mỗi cặp người-ngày quá tải là 1. Một bản ghi có thể có nhiều lý do.
11. **Tổng bỏ bản trùng:** mỗi nhóm trùng chỉ giữ bản ghi đầu tiên. Tính cho tổng chung, từng người, từng dự án; hiển thị cạnh tổng gốc. Quá tải vẫn xét trên tổng gốc.
12. **Số thứ tự bản ghi:** từ 1, không tính header và dòng trống.

## Hợp đồng `analyze(csv)`

Ban tổ chức chấm bằng script, tên trường phải đúng tuyệt đối. Được thêm trường khác nếu cần.

```js
{
  ok: true,              // false khi lỗi cấu trúc
  structureError: null,  // hoặc chuỗi mô tả lý do
  summary:  { minutes, minutesNoDup, valid, errors, warnings },
  owners:   [ { label, count, minutes, minutesNoDup } ],
  projects: [ { label, count, minutes, minutesNoDup } ],
  warnings: [ { type, records: [/* số thứ tự */] } ], // "DUPLICATE" | "CONFLICT" | "OVERLOAD"
  records:  [ { no, date, owner, task, minutes, status, project,
                result, reasons: [/* chuỗi */] } ]    // result: "VALID" | "WARNING" | "ERROR"
}
```

- `summary.valid` gồm cả bản ghi WARNING.
- Khi `ok` là `false`: các mảng rỗng, các số bằng 0.
- Tham số thứ hai tùy chọn là ngưỡng quá tải: `analyze(csv, maxDailyMinutes)`. Gọi `analyze(csv)` thì dùng 480.

## Giao diện

1. Nhập: dán CSV, mở file từ máy, nạp dữ liệu mẫu, xóa dữ liệu.
2. Tổng quan: tổng gốc cạnh tổng bỏ bản trùng; số bản ghi hợp lệ, lỗi; số cảnh báo; bảng theo người và theo dự án.
3. Chi tiết: mọi bản ghi với số thứ tự, kết quả, lý do; phân biệt rõ ERROR và WARNING.
4. Truy vết: bấm vào người, dự án hoặc cảnh báo thì thấy đúng các bản ghi tạo ra con số đó.
5. Xuất danh sách lỗi và cảnh báo ra CSV, mở lại được, không lệch cột.
6. Dùng được trên màn hình điện thoại; thông báo rõ khi chưa có dữ liệu hoặc CSV sai cấu trúc.

## Duyệt cảnh báo

- Công cụ không tự xóa. Mỗi bản ghi WARNING bắt đầu ở **Chưa duyệt** (vẫn tính), rồi chọn **Giữ** (không cần lý do) hoặc **Loại + lý do**.
- Chỉ WARNING được loại. Loại bắt buộc nhập lý do. Mọi quyết định đều hoàn tác được.
- Lý do loại: ít nhất 10 ký tự và 2 từ khác nhau có nghĩa; chặn toàn số, lặp ký tự, gõ bừa. Chỉ xét theo hình dạng chữ, không hiểu nghĩa.
- ERROR được đánh dấu **Đã duyệt** để lưu trạng thái, không cần lý do.
- Hiển thị tổng đã duyệt cho tổng chung, từng người, từng dự án.
- Tổng gốc và danh sách cảnh báo không đổi.
- ERROR không bao giờ được tính, kể cả sau khi duyệt.
- Xuất được nhật ký quyết định: mọi bản ghi đã duyệt (Giữ, Loại, ERROR đã duyệt), số phút, quyết định, lý do.
- Phân tích dữ liệu mới thì xóa mọi quyết định cũ.
- Đổi ngưỡng quá tải thì chỉ xóa quyết định của bản ghi không còn cảnh báo, và báo số quyết định bị xóa.
- Phần tính toán nằm trong `src/review.js`, test trong `review.test.cjs`.

## Test

- `test.cjs` chỉ kiểm tra kết quả của `analyze` theo tên trường ở trên.
- Không so sánh nguyên văn câu trong `reasons` hay `structureError`.
- Test phải fail khi `core.js` bị làm hỏng: so giá trị cụ thể, không chỉ kiểm tra `ok` hay độ dài mảng.

## Tác vụ (làm theo thứ tự)

- [x] T1. `core.js`: parser CSV, kiểm tra header, lỗi cấu trúc.
- [x] T2. `core.js`: kiểm tra từng bản ghi, chuẩn hóa.
- [x] T3. `core.js`: DUPLICATE, CONFLICT, OVERLOAD, tổng hợp.
- [x] T4. `test.cjs`: tối thiểu 13 test theo tình huống tôi đưa.
- [x] T5. `index.html`, `app.js`: nhập, tổng quan, chi tiết.
- [x] T6. Truy vết, xuất CSV, giao diện điện thoại.
- [x] T7. `review.js`, `review.test.cjs`.
- [x] T8. Giao diện duyệt, hoàn tác, xuất nhật ký.
- [x] T9. Chạy lại toàn bộ test, báo số Pass/Fail thật và phần chưa xong.

Thiếu giờ thì ưu tiên: xử lý dữ liệu (T1–T4), giao diện (T5–T6), duyệt (T7–T8).
