# Crestfall Dungeon — Demo 2D Pixel (Solo & Co-op 4 người)

Game hành động nhập vai (Roguelite Dungeon Crawler) phong cách Pixel 2D trung cổ lấy cảm hứng từ *Soul Knight*, tối ưu nhẹ cho máy yếu (chỉ dùng HTML5 Canvas 2D độ phân giải nội bộ thấp `1920×1080 hoặc 960×540`, không phụ thuộc thư viện nặng).

## Cách đơn giản nhất để chơi online qua GitHub và Cloudflare

1. Tạo repository trên GitHub, chọn **Add file → Upload files** rồi tải nội dung dự án lên. Nếu dùng bản ZIP, giải nén trước. Kiểm tra thư mục gốc có `wrangler.jsonc`, `worker.mjs`, `rooms.cjs`, `package.json`, `package-lock.json` và `public/`. Không tải lên `node_modules`, `.wrangler` hay `.env`.
2. Trong [Cloudflare Workers & Pages](https://dash.cloudflare.com/), chọn **Create application → GitHub**, cấp quyền cho repository vừa tạo rồi chọn triển khai **Worker**.
3. Đặt tên Worker là `lz` như trong `wrangler.jsonc`. Giữ thư mục gốc của repository, để trống Build command, dùng Deploy command `npx wrangler deploy`. Chọn **Deploy**. Nếu được hỏi, đăng ký tên miền phụ workers.dev cho tài khoản.
4. Mở địa chỉ workers.dev mà Cloudflare cung cấp. Tạo phòng và bấm **Copy Link Mời**. Bạn bè mở liên kết trước khi bắt đầu ván. Các lần đẩy mã lên nhánh chính sau đó sẽ tự triển khai lại.

Cloudflare phục vụ giao diện từ `public/`. Durable Object quản lý phòng riêng tối đa 4 người, dùng mã 8 ký tự và WebSocket cùng tên miền. Không cần cấu hình VPS, tên miền, biến môi trường hoặc cơ sở dữ liệu riêng. Phòng lưu tạm, có thể bị ngắt khi triển khai lại. Người tạo phòng cần giữ tab mở. Dữ liệu nhân vật thuộc trình duyệt và địa chỉ trang đang chơi.

Thử trên máy bằng Node.js 22, chạy `npm ci` rồi `npm run dev`. Xem [hướng dẫn Git của Cloudflare](https://developers.cloudflare.com/workers/ci-cd/builds/).

### Khi mất kết nối trong trận

Giữ nguyên tab game để tự kết nối lại. Phòng giữ chỗ tối đa 25 giây kể từ khi máy chủ nhận biết mất kết nối. Khi một người mất mạng, cả đội tạm dừng và sẽ tiếp tục cùng màn sau khi kết nối lại. Nếu chủ phòng không quay lại kịp, những người còn lại trở về sảnh. Tải lại trang hoặc triển khai Worker mới có thể làm mất ván đang chơi.

### Kiểm thử đồng bộ

Chạy `npm test` để kiểm tra phòng, nhiệm vụ và vật phẩm. Khi máy chủ đã chạy, dùng `npm run test:coop -- http://127.0.0.1:3000` với địa chỉ máy chủ cần thử. Bài kiểm thử dùng Chrome trên máy để tạo hai phiên độc lập, điều khiển hai nhân vật, dùng kỹ năng và thử mất kết nối ở từng bên lẫn cả đội.

## Tùy chọn khác cho VPS riêng

Máy chủ chạy một tiến trình Node.js cho toàn bộ phòng. Mỗi phòng tối đa 4 người. Người tạo phòng điều khiển mô phỏng quái và trùm. Hãy giữ tab chủ phòng mở khi chơi.

### VPS có Docker Compose và cổng 80, 443 còn trống

1. Trỏ bản ghi A của tên miền con, ví dụ `game.example.com`, về IPv4 công cộng của VPS. Nếu có bản ghi AAAA, kiểm tra IPv6 cũng trỏ đúng VPS. Cho phép TCP 80 và 443 qua tường lửa. Cổng 3000 chỉ dùng trong mạng Docker.
2. Chép `server.js`, `rooms.cjs`, thư mục `public`, `compose.yaml`, `Caddyfile` và `.env.example` vào cùng thư mục trên VPS.
3. Trong thư mục đó, chạy `cp .env.example .env`. Sửa `DOMAIN=game.example.com` thành tên miền thật, bỏ phần `https://` và đường dẫn.
4. Chạy các lệnh sau, thay tên miền trong lệnh kiểm tra.

   ```sh
   docker compose config
   docker compose up -d
   docker compose ps
   docker compose logs --tail=50 caddy game
   curl -fsS https://game.example.com/api/health
   ```

5. Mở `https://game.example.com`, tạo phòng Co-op và sao chép link mời. Bạn bè mở link trước khi chủ phòng bắt đầu ván. Caddy cấp chứng chỉ HTTPS và chuyển tiếp WebSocket tại `/ws`. Xem [HTTPS của Caddy](https://caddyserver.com/docs/automatic-https) và [reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).

Với `INVITE_ONLY=true`, phòng ẩn khỏi danh sách và dùng mã 8 ký tự. Ai có mã đều có thể tham gia khi phòng còn chỗ. Trang game vẫn công khai và người khác có thể tạo phòng. Đặt `INVITE_ONLY=false` nếu muốn hiện phòng chờ công khai với mã 4 ký tự.

Sau khi cập nhật mã hoặc cấu hình, chạy `docker compose up -d --force-recreate` khi không có ván đang chơi. Dùng `docker compose down` để dừng. Phòng nằm trong RAM và mất khi khởi động lại. Nhân vật lưu trong trình duyệt theo địa chỉ trang, nên dữ liệu ở localhost sẽ không tự chuyển sang tên miền mới.

### VPS đã có reverse proxy

Nếu Nginx hoặc Caddy đã dùng cổng 80 và 443, chạy Node.js trực tiếp trên VPS và cấu hình proxy hiện có cho toàn bộ tên miền con, gồm cả WebSocket `/ws`. Ví dụ với Node.js 22 và proxy cùng máy trên Linux

```sh
HOST=127.0.0.1 PORT=3000 PUBLIC_URL=https://game.example.com INVITE_ONLY=true node server.js
```

Đặt các biến trên trong dịch vụ quản lý tiến trình nếu cần chạy lâu dài. Với Caddy trên máy chủ, dùng `reverse_proxy 127.0.0.1:3000` trong khối tên miền. `PUBLIC_URL` phải khớp địa chỉ trình duyệt gồm giao thức và cổng nếu có. Node.js phục vụ HTTP nội bộ, proxy xử lý TLS.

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

## Ván chơi và chiến lợi phẩm

Chọn độ khó ở sảnh trước khi bắt đầu. Trong co-op, chủ phòng chọn cho cả đội. Mỗi ván có bốn màn. Game xáo trộn bốn nhiệm vụ gọi trùm, mỗi nhiệm vụ xuất hiện một lần.

- Hạ số quái ghi trên HUD.
- Mở một hoặc hai rương tùy bản đồ.
- Kích hoạt tất cả ấn ký.
- Kích hoạt một ấn ký và hạ năm quái.

Mũi tên chỉ mục tiêu chưa hoàn thành. Ấn ký vẫn cấp thưởng khi làm nhiệm vụ khác. Hạ trùm rồi nhấn E ở cổng màn cuối để kết thúc ván.

| Độ khó | Thường | Khá | Hiếm | Siêu Hiếm | Huyền Thoại |
|---|---:|---:|---:|---:|---:|
| Dễ | 60% | 30% | 10% | 0% | 0% |
| Trung bình | 25% | 35% | 32% | 8% | 0% |
| Khó | 0% | 0% | 70% | 25% | 5% |
| Địa ngục | 0% | 0% | 35% | 45% | 20% |

Tỉ lệ tính cho từng món từ rương và trùm. Mỗi rương cho một món đúng màu rương. Mỗi trùm cho hai hoặc ba món.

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
  - Tím (Siêu Hiếm) — Rương Tím
  - Đỏ (Huyền Thoại) — Rương Đỏ
- **Phát triển bằng trang bị.** Nhân vật có chỉ số gốc cố định. Vũ khí thiên về Công, giáp thiên về HP và Thủ, mũ tăng Mana và Chí mạng, giày tăng Tốc. Mỗi món đều tăng cả HP và Công. Có thể xem trước mức thay đổi khi chọn một món trong kho, bao gồm thưởng lớp và bộ.
- **Biến đổi chiêu thức theo 4 thuộc tính:** Lửa, Nước, Đất, Cây. Khi mặc trang bị có thuộc tính (từ phẩm chất Khá trở lên), cả 2 chiêu khởi đầu sẽ đổi tên, màu sắc, hiệu ứng (đốt cháy, đóng băng/làm chậm, choáng/khiên đá, độc/trói chân).
- **Hầm ngục ngẫu nhiên.** Sức mạnh quái và trùm phụ thuộc độ khó, màn và số thành viên. Độ khó quyết định tỉ lệ rơi. Chỉ số cơ bản của cùng một loại đồ và phẩm chất được giữ nguyên giữa các màn.

### Lực chiến và chỉ số trang bị

| Phẩm chất | Lực chiến mỗi món | Tổng 4 món | HP cộng từ 4 món | Công cộng từ 4 món |
|---|---:|---:|---:|---:|
| Thường | 10 | 40 | 52 | 14 |
| Khá | 16 | 64 | 83 | 22 |
| Hiếm | 25 | 100 | 130 | 35 |
| Siêu Hiếm | 38 | 152 | 197 | 54 |
| Huyền Thoại | 55 | 220 | 286 | 77 |

Các cột HP và Công chỉ tính chỉ số cơ bản của bốn món cùng phẩm chất. Chỉ số thực tế còn có thưởng lớp, bộ khởi đầu, bộ nguyên tố và hiệu ứng trong trận. Đồ đã lưu được tính lại khi mở game, giữ tên, phẩm chất, nguyên tố và vị trí trong kho. Vàng và tiến độ màn được giữ nguyên.
