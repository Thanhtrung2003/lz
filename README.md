# Crestfall Dungeon — Demo 2D Pixel (Solo & Co-op 4 người)

Game hành động nhập vai (Roguelite Dungeon Crawler) phong cách Pixel 2D trung cổ lấy cảm hứng từ *Soul Knight*, tối ưu nhẹ cho máy yếu (chỉ dùng HTML5 Canvas 2D độ phân giải nội bộ thấp `480×270`, không phụ thuộc thư viện nặng).

## Cách chạy local

1. **Cách nhanh nhất (Windows):** Double-click file `start.bat`.
2. **Bằng dòng lệnh:**
   ```bash
   cd d:\medieval-dungeon-pixel
   node server.js
   ```
3. Mở trình duyệt vào `http://localhost:3000`.
   - **Chơi nhiều người (tối đa 4 người):** Trong phòng chờ (Lobby), chọn **Tạo Phòng Co-op**, lấy **mã phòng 4 ký tự** gửi cho bạn bè cùng mạng LAN (dùng IP máy chủ hiển thị trên console, ví dụ `http://192.168.x.x:3000`) hoặc mở thêm các tab trình duyệt khác để test 2–4 người chơi ngay trên 1 máy!
   - **Chơi 1 mình:** Có thể chọn **Chơi Đơn (Solo)** hoặc thêm tối đa 3 **Bot đồng đội** ngay trong Lobby.

## Điều khiển

| Phím | Chức năng |
| --- | --- |
| `W A S D` / Phím mũi tên | Di chuyển |
| Chuột | Ngắm hướng đánh |
| `Chuột trái` (giữ) | Đánh thường theo vũ khí |
| `Q` hoặc `Chuột phải` | Chiêu thức 1 (biến đổi theo nguyên tố trang bị) |
| `Space` hoặc `Shift` | Chiêu thức 2 (biến đổi theo nguyên tố trang bị) |
| `E` | Nhặt trang bị / Mở rương / Vào cổng qua màn |
| `Tab` hoặc `I` | Mở/đóng Kho đồ (trong Lobby hoặc tạm xem) |
| `M` | Bật/tắt âm thanh |
| `B` | Bật/tắt bản đồ nhỏ |

## Tính năng chính

- **4 Class trung cổ:** Kỵ Sĩ (Kiếm), Chiến Binh (Rìu), Cung Thủ (Cung), Pháp Sư (Trượng).
- **Chỉ số gốc:** Mọi người chơi khởi đầu với **100 Máu & 100 Mana**, trang bị sẽ cộng thêm HP, Mana, Công, Thủ, Tốc chạy, Chí mạng và **Thưởng riêng theo Class**.
- **4 loại trang bị chính:** Vũ khí, Giáp, Mũ, Giày.
- **5 phẩm chất & rương tương ứng màu:**
  - Trắng (Thường) — Rương Trắng
  - Xanh lá (Khá) — Rương Xanh Lá
  - Xanh dương (Hiếm) — Rương Xanh Dương
  - Tím (Sử Thi) — Rương Tím
  - Đỏ (Huyền Thoại) — Rương Đỏ
- **Giới hạn Level trong Lobby:** Vật phẩm rớt từ Boss/Rương có yêu cầu cấp độ (`Cần Lv.X`), người chơi chỉ có thể mặc trang bị phù hợp với Level hiện tại.
- **Biến đổi chiêu thức theo 4 thuộc tính:** Lửa, Nước, Đất, Cây. Khi mặc trang bị có thuộc tính (từ phẩm chất Khá trở lên), cả 2 chiêu khởi đầu sẽ đổi tên, màu sắc, hiệu ứng (đốt cháy, đóng băng/làm chậm, choáng/khiên đá, độc/trói chân).
- **Hầm ngục ngẫu nhiên & độ khó động:** Mỗi màn sinh 1 dungeon mới theo 4 chủ đề (Hầm Mộ Đá Cổ, Rừng Độc Cổ Đại, Lò Rèn Dung Nham, Tháp Hắc Ám), quái và trùm thay đổi, độ khó điều chỉnh theo Level, sức mạnh trang bị và số người chơi.
