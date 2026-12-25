# Bàn soi phim

Web riêng tư để hai người giữ ảnh và ghi chú chung. Ảnh là phim dương bản nằm trên bàn soi, ghi chú là nét bút sáp.

## Chạy thử trên máy

Cần Docker và Node từ 22.12. Trên Windows hãy dùng Node từ 24.16: bản 24.15 có lỗi làm máy chủ tự tắt khi mở nhiều kết nối.

```sh
npm install
npm run local       # dựng Supabase và kho S3 trên máy, ghi khóa vào .env.local
npm run dev:local   # mở http://localhost:4300
npm run local:stop  # tắt các container
```

Trang `/demo` chạy được ngay với ảnh mẫu, không cần cấu hình gì.

## Chạy thật

1. Tạo dự án Supabase, rồi đẩy cấu trúc database: `npx supabase link`, `npx supabase db push`.
2. Tạo bucket R2 **riêng tư** và một token chỉ đọc ghi bucket đó.
3. Dán quy tắc CORS dưới đây vào bucket, đổi tên miền thành tên miền của web. Thiếu bước này thì trình duyệt không gửi được ảnh lên.
4. Chép `.env.example` thành `.env` rồi điền. Không commit tệp này.
5. `npm run build`, rồi `npm start`. Web phải chạy qua HTTPS.

```json
[
  {
    "AllowedOrigins": ["https://ten-mien-cua-ban"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

Nên đặt thêm quy tắc vòng đời trong R2: hủy multipart upload dở dang sau 7 ngày.

Tùy chọn: đặt `STORAGE_LIMIT_GB` trong `.env` cho đúng dung lượng bạn mua. Mặc định 200. Trang Cài đặt cảnh báo khi dùng tới 80%.

## Sao lưu

```sh
npm run backup -- /duong/dan/o-cung-khac            # chép tệp mới, đối chiếu mã băm từng tệp
npm run backup -- /duong/dan/o-cung-khac --verify   # đọc lại cả bản sao, tìm tệp hỏng hoặc thiếu
```

Đặt lịch chạy hằng tuần, và chạy `--verify` mỗi tháng. Lệnh báo lỗi (mã thoát 1) khi có tệp không khớp. Bản sao chỉ thêm, không xóa.

Bản sao gồm tệp gốc trong `tep/` và toàn bộ dữ liệu dạng JSON trong `du-lieu/`, **kể cả nội dung thư chưa tới ngày mở**, nên hãy cất ở ổ đã mã hóa. Khôi phục phải làm tay: chép `tep/` ngược lên bucket với đúng tên, rồi nạp JSON vào database. Tài khoản đăng nhập không nằm trong bản sao này, phải xuất riêng sau mỗi lần sao lưu (cần đã chạy `npx supabase link`):

```sh
npx supabase db dump --remote --data-only --schema auth -f /duong/dan/o-cung-khac/tai-khoan-2026-12-25.sql   # đổi ngày trong tên tệp
```

Đừng bỏ cờ nào: thiếu `--remote` thì lệnh đọc database trên máy, thiếu `--data-only` thì chỉ có cấu trúc, không có tài khoản. Mở tệp ra phải thấy `INSERT INTO "auth"."users"`. Tệp chứa email, mã băm mật khẩu và phiên đăng nhập, nên cất cùng ổ đã mã hóa và không commit. Khi khôi phục, nạp tài khoản trước rồi mới nạp JSON, vì dữ liệu hai người gắn với mã tài khoản cũ.

## Dữ liệu đi đâu

- Trình duyệt gửi ảnh thẳng tới kho, từng phần 5MB, bằng link ký có hạn. Mất mạng hay đóng tab thì lần sau gửi tiếp phần còn thiếu.
- Máy chủ đọc ngày và GPS từ ảnh gốc, tạo hai bản hiển thị đã bỏ hết EXIF. Bản gốc giữ nguyên.
- Tên nơi chụp tra từ danh sách thành phố có sẵn trong `server/data`, không gửi vị trí cho bên thứ ba.
- Ảnh cách nhau dưới 36 giờ và 100km vào cùng một cuộn. Cuộn nhiều hơn 60 tấm (20 trên điện thoại) thì bàn chỉ bày tấm tiêu biểu, chọn từng ngày để xem đủ.
- Cuộn chờ tráng: tệp gốc nằm trong kho ngay từ đầu, nhưng tới lúc mở thì database không trả ra cho ai. Bản tải toàn bộ kho và bản sao lưu vẫn có đủ.
- Mỗi cặp chỉ thấy dữ liệu của mình, do Row Level Security của Postgres chặn.

## Kiểm tra

```sh
npm run typecheck
npm test
# Trước đó: npm run build && npm run start:local
npm run test:api                                         # API, phân quyền, tải tiếp
node tests/app.mjs                                       # các việc chính trên trình duyệt
node tests/kho.mjs                                       # Kho phim
node tests/video.mjs                                     # thêm và phát video
node --env-file=.env.local tests/thu.mjs                   # thư hẹn ngày
node --env-file=.env.local tests/cho.mjs   # cuộn phim chờ tráng, hai người
node --env-file=.env.local tests/them.mjs                  # Takeout, chia sẻ, tải kho, sao lưu, ngoại tuyến
URL=http://localhost:4311/demo node tests/e2e.mjs        # bàn sáng và kính lúp
node --env-file=.env.local tests/soat.mjs                  # soát tốc độ với 20.000 ảnh giả và khả năng tiếp cận, chạy riêng
```

## Nguồn

Ảnh mẫu từ Unsplash (tên tác giả hiện trong trang). Danh sách thành phố từ [GeoNames](https://www.geonames.org), giấy phép CC BY 4.0. Âm thanh tự tổng hợp trong `app/utils/sounds.ts`, không dùng tệp ngoài. Phông Archivo và Shantell Sans, giấy phép OFL.
