# Social Network App

Website mạng xã hội full-stack: đăng bài, kết bạn, nhắn tin realtime, story, nhóm, trang (fanpage), reels, thông báo, gợi ý nội dung theo sở thích và trang quản trị.

Repo: https://github.com/Hoangtran135/social-network-app_mini.git

> Danh sách đầy đủ chức năng hiện có: [FEATURES.md](FEATURES.md) · Ý tưởng phát triển tiếp: [FEATURE_IDEAS.md](FEATURE_IDEAS.md)
>
> Đọc code: [docs/CAU-TRUC-FRONTEND.md](docs/CAU-TRUC-FRONTEND.md) (cấu trúc giao diện, luồng dữ liệu) · [docs/THUAT-TOAN.md](docs/THUAT-TOAN.md) (các thuật toán xếp hạng, công thức)

## Công nghệ sử dụng

- **Frontend:** React 19, TypeScript, React Router 7, Tailwind CSS 4, Socket.IO Client
- **Backend:** Node.js, Express, MongoDB (Mongoose), Socket.IO
- **Xác thực & bảo mật:** JWT, bcryptjs, Zod, express-rate-limit, express-mongo-sanitize
- **Khác:** Multer (upload media), Nodemailer (email)

## Yêu cầu môi trường

- Node.js 22+ (bản LTS)
- MongoDB (local hoặc remote)

## Chạy dự án ở local

1. Clone repo:
   ```bash
   git clone https://github.com/Hoangtran135/social-network-app_mini.git
   cd social-network-app_mini
   ```

2. Cài dependencies:
   ```bash
   npm install
   ```

3. Tạo file `.env` ở thư mục gốc bằng cách sao chép `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Các biến chính:
   | Biến | Ý nghĩa |
   |---|---|
   | `PORT` | Cổng chạy server (mặc định `3000`) |
   | `MONGODB_URI` | Địa chỉ MongoDB |
   | `JWT_SECRET` | Chuỗi bí mật để ký token đăng nhập — **bắt buộc khi chạy production** (thiếu thì server không khởi động) |
   | `CORS_ORIGIN` | Các địa chỉ giao diện được phép gọi API khi chạy production (cách nhau bằng dấu phẩy) |
   | `SMTP_*` | (Tuỳ chọn) gửi email quên mật khẩu / xác minh email. Chưa cấu hình thì khi chạy dev, liên kết được in ra terminal |

4. Đảm bảo MongoDB đang chạy ở local (hoặc trỏ `MONGODB_URI` tới cụm MongoDB khác).

5. Chạy dev server:
   ```bash
   npm run dev
   ```
   Mặc định chạy tại `http://localhost:3000` (hoặc cổng đặt trong `PORT`).

## Các lệnh chính

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy server dev (Vite HMR + Express + Socket.IO) |
| `npm run build` | Build frontend (Vite) + bundle backend (esbuild) ra `dist/` |
| `npm run start` | Chạy bản production đã build (`dist/server.cjs`) |
| `npm run lint` | Kiểm tra code bằng ESLint |
| `npm run typecheck` | Kiểm tra kiểu TypeScript (cả server và giao diện) |
| `npm test` / `npm run test:coverage` | Chạy toàn bộ test / chạy kèm đo độ phủ |

## Quản lý dữ liệu demo (thư mục `db/`)

| Script | Mô tả |
|---|---|
| `npx tsx db/seed-demo.ts` | **Xoá sạch** dữ liệu hiện có và tạo lại bộ data demo mẫu (users, bài viết, nhóm, story, tin nhắn...) |
| `npm run db:seed-bulk` | **Thêm** (không xoá gì) 500 tài khoản + 10.000 bài viết cùng bạn bè, theo dõi, 30 nhóm, 20 trang, 400 reel, ~15.000 bình luận để thử hiệu năng / tìm kiếm. Tài khoản `bulk0001@seed.local` … `bulk0500@seed.local`, mật khẩu `123456`. Đã có dữ liệu thì dừng (không tạo trùng) |
| `npm run db:seed-bulk -- --reset` | Xoá đúng dữ liệu do `db:seed-bulk` tạo (không đụng dữ liệu khác) |
| `npm run make-admin -- email@vd.vn` | Cấp quyền quản trị hệ thống cho tài khoản (thêm `--revoke` để thu hồi) |
| `npx tsx db/export-json.ts` | Export toàn bộ dữ liệu MongoDB hiện tại ra JSON (thư mục `db/export/`) |
| `npx tsx db/import-json.ts` | Import dữ liệu từ `db/export/` vào MongoDB (mặc định xoá dữ liệu cũ trước; đặt `DROP_EXISTING=false` để chỉ chèn thêm) |
| `npx tsx db/backfill-topics.ts` | Gán nhãn chủ đề cho bài / nhóm / trang cũ (chỉ thêm, chạy lại an toàn) |
| `npx tsx db/backfill-follows.ts` | Bổ sung "theo dõi 2 chiều" cho các cặp bạn bè cũ (chỉ thêm, chạy lại an toàn) |
| `npx tsx db/backfill-notifications.ts` | Bổ sung liên kết tới bình luận cho thông báo cũ |

Tài khoản demo có sẵn trong `db/export/` (mật khẩu chung: `123456`):
- Admin: `minhanh@demo.vn` (bộ `db/export/`); trên DB dev hiện tại `xuanhoang@demo.vn` cũng là admin. Cấp quyền cho tài khoản khác: `npm run make-admin -- email@vd.vn` (`--revoke` để thu hồi)
- User thường: `quocbao@demo.vn`, `camle@demo.vn`, `ducduy@demo.vn`, `thuha@demo.vn`, `anhkhoa@demo.vn`, `ngoclinh@demo.vn`, `giaphuc@demo.vn`

## Kiểm thử (thư mục `tests/`)

Bộ test dùng **Vitest** (hơn 4300 test; độ phủ: câu lệnh / dòng ~99,9%, nhánh ≥ 98%, hàm ≥ 95% của `server/` và `src/`), gồm:

- `tests/server/` — test API + realtime của server (supertest, socket.io-client): tài khoản, người dùng, bạn bè, bài viết, bình luận, tin nhắn, story, thông báo, bảo mật, upload, tình huống đồng thời và quyền riêng tư của sự kiện realtime.
- `tests/client/` — test giao diện bằng Testing Library + jsdom. Ngoài test từng mảnh nhỏ, còn có test **tích hợp toàn ứng dụng**: render trang thật với Context thật trước một backend giả trong bộ nhớ (`fakeServer.ts`) — đăng nhập, bảng tin, bài viết, bình luận, chat, story, hồ sơ, bạn bè, thông báo, cài đặt, realtime…
- Các file `matrix-*.test.*` thử mọi tổ hợp (quyền riêng tư × quan hệ × thao tác, giá trị biên của mọi schema, id sai, unicode, phân trang…).

```bash
npm test              # chạy toàn bộ
npm run test:server   # chỉ server
npm run test:client   # chỉ giao diện
npm run test:coverage # chạy + đo độ phủ (có ngưỡng tối thiểu, thấp hơn thì thất bại)
npm run test:watch    # chạy lại khi sửa code
npm run typecheck     # kiểm tra kiểu TypeScript (cả server và giao diện)
```

Test server cần MongoDB đang chạy (mặc định `mongodb://127.0.0.1:27017`, đổi bằng biến môi trường `TEST_MONGODB_URI`).
**An toàn:** mỗi file test tự tạo một database riêng tên `social-network-test-<mã>` rồi xoá khi xong, không đụng tới dữ liệu thật.
GitHub Actions (`.github/workflows/test.yml`) tự chạy typecheck + lint + test cho mọi pull request.

## Triển khai lên VPS (Windows Server)

Toàn bộ script nằm trong thư mục `deploy/`. Mọi lệnh chạy trong **PowerShell "Run as Administrator"** trên VPS (kết nối bằng Remote Desktop).

1. Cài **Node.js 22 LTS** từ https://nodejs.org/ và **Git** từ https://git-scm.com/ (chọn mặc định khi cài), rồi mở PowerShell mới.

2. Lấy code về VPS:
   ```powershell
   git clone https://github.com/Hoangtran135/social-network-app_mini.git C:\www\social-network-app-mini
   cd C:\www\social-network-app-mini
   ```

3. Cài đặt một lần — MongoDB, PM2, Nginx, tường lửa, file `.env` production (JWT_SECRET ngẫu nhiên), tự khởi động lại khi reboot, build và chạy app:
   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass
   .\deploy\setup-vps-windows.ps1 -Domain a2t.io.vn
   ```
   Script sẽ hỏi mật khẩu tài khoản Windows đang dùng (để app tự chạy lại khi VPS khởi động lại).

4. Trỏ DNS: tạo bản ghi **A** cho `a2t.io.vn` và `www.a2t.io.vn` về IP của VPS, đợi mở được `http://a2t.io.vn`.

5. Bật HTTPS miễn phí (Let's Encrypt, tự gia hạn):
   ```powershell
   .\deploy\enable-https-windows.ps1 -Domain a2t.io.vn -Email you@example.com
   ```

6. (Tuỳ chọn) Nạp dữ liệu demo: `npx tsx db/import-json.ts`

7. (Tuỳ chọn) Muốn gửi email "Quên mật khẩu" thật thì điền các biến `SMTP_*` trong `.env` rồi chạy lại bước deploy.

**Các lần cập nhật sau:** `.\deploy\deploy-windows.ps1` (tự `git pull` → cài thư viện → build → khởi động lại → kiểm tra `/api/health`).
Hoặc tự động mỗi khi merge vào `main`: xem [deploy/setup-github-runner.md](deploy/setup-github-runner.md).

**Lệnh hay dùng:** `pm2 status` · `pm2 logs social-network-app` · `pm2 restart social-network-app`

## Tính năng chính

- Đăng bài (ảnh / video / thăm dò ý kiến, gắn thẻ, quyền riêng tư), 6 loại cảm xúc, bình luận 2 cấp (ghim, sắp xếp), chia sẻ, lưu, bản nháp tự lưu
- Kết bạn, theo dõi, chặn; gợi ý bạn bè theo điểm chung
- Bảng tin "Dành cho bạn" xếp theo sở thích và độ thân thiết (xem [docs/THUAT-TOAN.md](docs/THUAT-TOAN.md))
- Nhắn tin realtime 1-1 và nhóm (Socket.IO): ảnh, tệp, cảm xúc, thu hồi, đã xem, đang gõ
- Story 24 giờ, Reels (video ngắn)
- Nhóm cộng đồng, Trang (fanpage) có đánh giá, sự kiện nhóm
- Thông báo realtime, tìm kiếm tổng hợp, hashtag, kỷ niệm, sinh nhật
- Báo cáo vi phạm & kiểm duyệt nội dung
- Trang quản trị (người dùng, nội dung, báo cáo, thông báo hệ thống, nhật ký)
- Chế độ sáng / tối, giao diện điện thoại

Danh sách chi tiết: [FEATURES.md](FEATURES.md).
