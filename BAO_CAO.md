# BÁO CÁO WorkPulse

## 6. Calculation Exercise 1: Tổng hợp

- Tổng phút hợp lệ: 720
- Bản ghi hợp lệ: 1, 2, 3, 4, 5, 6, 7, 12
- Bản ghi lỗi: 8, 9, 10, 11

Những bản ghi nào là ERROR, và theo quy tắc nào?

 - Bản 8 lỗi do không tồn tại ngày, bản 9 do có trường rỗng, bản 10 do lỗi thời gian


## 7. Calculation Exercise 2: Bản trùng

- Bản trùng: 1 và 12
- Nếu mỗi nhóm trùng chỉ giữ bản ghi đầu tiên, tổng phút còn: 690

## 8. Requirement Check

| Chỗ trong email | Vấn đề | Quy tắc giải quyết |
|---|---|---|
| Có dòng phút bị âm | Không đưa ra quy tắc xóa hay xử lý thế nào | Đưa vào dạng dữ liệu lỗi |
| Trùng thì bỏ đi giúp anh | Nhưng lại yêu cầu không tự xóa | Loại bỏ phần tính toán nhưng vẫn đưa vào phần errol |
| Có dòng cùng người, cùng việc, cùng ngày mà số phút lại khác nhau | Không nói rõ giữ hay xóa dựa trên quy tắc nào | Đánh dấu và vẫn tính vào tổng |

**Tình huống chưa nhắc tới:** 
- Trường hợp các dữ liệu số giờ của một người ở từng dữ liệu đều chuẩn nhưng khi cộng số giờ làm một ngày lại có thể lớn hơn quy tắc là 481 (chưa có quy tắc để xử lý). 
- Quy định về số giờ làm là bất thường có thể thay đổi

**Sản phẩm xử lý thế nào và lý do:** 
- Cho ra cảnh báo, cho phép duyệt hay không duyệt một dữ liệu để chuẩn theo quy tắc.
- Cho phép chỉnh sửa số giờ làm bất thường.

## 9. Prediction Before Building

### Dự đoán 1
- Đầu vào cụ thể:
- Kết quả đúng:
- Vì sao AI dễ làm sai:
- Kết quả thử thật:

### Dự đoán 2
- Đầu vào cụ thể:
- Kết quả đúng:
- Vì sao AI dễ làm sai:
- Kết quả thử thật:

### Dự đoán 3
- Đầu vào cụ thể:
- Kết quả đúng:
- Vì sao AI dễ làm sai:
- Kết quả thử thật:
- Phải giữ 

###### AI success và AI failure

- phần 12 erroll yêu cầu cần duyệt nhưng AI làm thiếu   
![alt text](image.png) ![alt text](image-1.png)
- phần yêu cầu nhận xét AI chưa phân biệt được một nhận xét chuẩn nên chấp nhận mọi lý do ( kể cả không hợp lý) ![](image-2.png)
- chưa thể lường trước các trường hợp thực tế.
- AI làm tốt phần hiểu các tác vụ cơ bản, tính toán, tạo thuật toán, code.
- AI phát hiện được các mâu thuẫn trong yêu cầu ban đầu với yêu cầu trong lúc làm.
- tồn tại các vấn đề sau: có trường hợp tổng số giờ trong một ngày vượt quá 481 nhưng số liệu trong từng dữ liệu đều dưới 481 và nếu tổng số giờ làm bị quá thì cần phải duyệt xem loại hay giữ kèm lý do, cần cho phép điều chỉnh "ngưỡng giờ làm nhiều" để linh hoạt, phần errol vẫn cần duyệt ( chỉ là dù duyệt hay không vẫn không tính ) để lưu trạng thái, phần ghi lý do không cho phép ghi quá ít ký tự hoặc các ký tự không hợp lý như không ghép lại thành từ có ý nghĩa hay toàn số.


#### tôi đã làm gì ?

Claude Code có thể viết mã rất nhanh, nhưng một ứng dụng chạy được chưa chắc đã là một ứng dụng đúng. Theo tôi, phần giá trị nhất mình đóng góp là hiểu người dùng cần làm gì và quyết định sản phẩm nên hoạt động ra sao.

Tôi xác định các tác vụ chính, quyết định phần giao diện, sau đó kiểm thử và điều chỉnh theo tình huống thực tế. Một quyết định quan trọng của tôi là thay đổi ngưỡng giờ làm. Quy tắc mẫu đã định sẵn một ngưỡng, nhưng thực tế mỗi nơi, mỗi ca hay mỗi người có thể làm việc khác nhau. Vì vậy, tôi chọn cách cho điều chỉnh ngưỡng này thay vì mặc định theo mẫu. Nhờ đó, ứng dụng linh hoạt hơn, kết quả sát với công việc thật hơn và người dùng dễ áp dụng vào hoàn cảnh của mình.

Qua quá trình này, tôi nhận ra AI giúp biến ý tưởng thành sản phẩm nhanh chóng, nhưng không tự biết hết điều gì phù hợp với người dùng. Đặt câu hỏi, phát hiện chỗ chưa hợp lý và chịu trách nhiệm cho lựa chọn cuối cùng vẫn là phần việc của tôi.
