# Tiến độ WorkPulse

Cập nhật: 2026-12-26

**Tóm tắt:** trang web đã chạy đủ chức năng, 29/29 test pass. Còn lại là viết báo cáo và thử tay trên thiết bị thật.

## Đã làm

| Tác vụ | Nội dung | Trạng thái |
|---|---|---|
| T1 | Đọc CSV, kiểm tra header, lỗi cấu trúc | Xong, đã duyệt |
| T2 | Kiểm tra từng bản ghi, chuẩn hóa | Xong, đã duyệt |
| T3 | Cảnh báo trùng, xung đột, quá tải; tổng hợp | Xong, đã duyệt |
| T4 | `test.cjs`: 18 test; test 18 (ngưỡng) đã duyệt kết quả mong đợi | Xong, đã duyệt |
| T5 | Giao diện nhập, tổng quan, chi tiết | Xong, đã duyệt |
| T6 | Truy vết, xuất CSV, giao diện điện thoại | Xong phần code, còn thử tay |
| T7 | `review.js` và `review.test.cjs`: 11 test; test 7–11 đã duyệt kết quả mong đợi | Xong, đã duyệt |
| T8 | Duyệt cảnh báo, hoàn tác, xuất nhật ký | Xong, đã duyệt |
| T9 | Chạy lại toàn bộ test, báo phần chưa xong | Đã chạy: 29 pass, 0 fail; chạy lại trước khi nộp |

Kiểm tra thêm ngoài bộ test:
- 21 thao tác trên giao diện chạy đúng trong Edge (chạy tự động, không phải thử tay).
- Cố ý làm hỏng code theo 10 cách, lần nào cũng có test fail.

## Quyết định đã chốt

- Chữ ngay sau ngoặc kép đóng thì ghép vào: `"abc"x` thành `abcx`.
- Khoảng trắng trước ngoặc kép mở thì bỏ qua.
- CSV rỗng là lỗi cấu trúc; chỉ có header là hợp lệ với 0 bản ghi.
- Cảnh báo trùng ghi cả nhóm (ví dụ 1 và 12), nhưng chỉ đánh dấu WARNING từ bản ghi thứ hai.
- `date`, `owner`, `task`, `project` hiển thị nguyên văn; chỉ chuẩn hóa khi so sánh và làm nhãn.
- Mẫu 12 bản ghi của đề: tổng 720, bỏ bản trùng 690, lỗi 8–11, trùng 1 và 12, quá tải bản ghi 6.
- WARNING bắt đầu ở "Chưa duyệt" (vẫn tính vào tổng). Giữ không cần lý do; Loại cần lý do ít nhất 10 ký tự, 2 từ có nghĩa.
- ERROR được đánh dấu "Đã duyệt", không cần lý do, không bao giờ tính vào tổng.
- Ngưỡng quá tải chỉnh được trên trang, mặc định 480. Đổi ngưỡng chỉ xóa quyết định của bản ghi không còn cảnh báo.

## Việc tiếp theo

1. [ ] Sửa mục 6 và 7 trong `BAO_CAO.md` theo đáp án đã chốt (tự viết).
2. [ ] Viết các phần còn trống trong `BAO_CAO.md` (tự viết).
3. [ ] Mở trang trên điện thoại thật, thử nhập, truy vết và duyệt.
4. [ ] Mở hai file CSV xuất ra bằng Excel, kiểm tra tiếng Việt và không lệch cột.
5. [x] Duyệt lại T1–T9 rồi đánh dấu trong `CLAUDE.md`.
6. [ ] Chạy lại toàn bộ test trước khi nộp.

## Cách chạy

- Mở trang: mở `index.html` bằng trình duyệt.
- Chạy test: `node --test test.cjs review.test.cjs`
