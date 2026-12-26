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

### Email đặt lại mật khẩu

`supabase db push` chỉ mang theo cấu trúc database. Bốn phần dưới đây phải tự đặt trong trang dự án Supabase, mục Authentication:

1. **URL Configuration:** Site URL là địa chỉ web, ví dụ `https://ten-mien-cua-ban`, không có dấu `/` ở cuối. Link trong email dựng từ đây. Redirect URLs để trống, vì web không dùng chuyển hướng.
2. **SMTP Settings:** bật Custom SMTP rồi dán máy chủ, cổng, tên và khóa của dịch vụ gửi email (Resend, Postmark, Amazon SES đều được). Địa chỉ gửi phải thuộc tên miền **đã xác minh** ở dịch vụ đó. Khóa SMTP chỉ nằm trong Supabase, không đặt trong repo hay `.env`. Email mặc định của Supabase chỉ để thử, không gửi được cho mọi địa chỉ. **Tắt theo dõi lượt bấm** (click tracking) ở dịch vụ gửi: bật thì link bị viết lại, và mã đặt mật khẩu đi qua máy chủ của họ.
3. **Email Templates, Reset Password:** tiêu đề `Đặt lại mật khẩu Bàn soi phim`, nội dung chép nguyên `supabase/templates/dat-lai-mat-khau.html`. Đừng đổi sang `{{ .ConfirmationURL }}`: bộ quét email mở link đó trước là mất mã.
4. **Email OTP Expiration** để 3600 giây cho khớp câu "trong một giờ", và mật khẩu tối thiểu 8 ký tự.

Đừng chạy `npx supabase config push` lên dự án thật: `supabase/config.jsonc` dành cho máy cá nhân, địa chỉ web trong đó là `localhost`.

Ở máy, email không ra ngoài mà vào hộp thư giả; `npm run local` in địa chỉ hộp thư đó. Đang chạy bản cũ thì `npm run local:stop` rồi `npm run local` để bật. Database trên máy đã có dữ liệu thì chạy thêm `npx supabase migration up --local` để áp migration mới; lệnh này không xóa dữ liệu. Đừng dùng `db reset`, lệnh đó xóa trắng.

Đổi mật khẩu hoặc đăng xuất mọi thiết bị thì phiên cũ bị chặn ngay. Riêng link ảnh đã cấp trước đó còn mở được tới khi hết hạn, lâu nhất 24 giờ.

Nên đặt thêm quy tắc vòng đời trong R2: hủy multipart upload dở dang sau 7 ngày.

Tùy chọn: đặt `STORAGE_LIMIT_GB` trong `.env` cho đúng dung lượng bạn mua. Mặc định 200. Trang Cài đặt cảnh báo khi dùng tới 80%.

## Sao lưu

```sh
npm run backup -- /duong/dan/o-cung-khac            # chép tệp mới, đối chiếu mã băm từng tệp
npm run backup -- /duong/dan/o-cung-khac --verify   # đọc lại cả bản sao, tìm tệp hỏng hoặc thiếu
```

Đặt lịch chạy hằng tuần, và chạy `--verify` mỗi tháng. Lệnh báo lỗi (mã thoát 1) khi có tệp không khớp. Bản sao chỉ thêm, không xóa. Bản sao làm từ trước khi có bản hiển thị thì `--verify` chỉ nhắc là thiếu; chạy lại lệnh sao lưu một lần để chép thêm.

Bản sao gồm tệp gốc và bản hiển thị trong `tep/`, sổ mã băm của bản hiển thị và thư ghi âm, video `hien-thi.json`, và toàn bộ dữ liệu dạng JSON trong `du-lieu/`, **kể cả nội dung thư chưa tới ngày mở**, nên hãy cất ở ổ đã mã hóa. Tấm đang xóa hẳn không được chép tệp. Link chia sẻ và lời mời không nằm trong bản sao.

Tài khoản đăng nhập cũng không nằm trong bản sao này, phải xuất riêng sau mỗi lần sao lưu (cần đã chạy `npx supabase link`):

```sh
npx supabase db dump --remote --data-only --schema auth -f /duong/dan/o-cung-khac/tai-khoan-2026-12-25.sql   # đổi ngày trong tên tệp
```

Đừng bỏ cờ nào: thiếu `--remote` thì lệnh đọc database trên máy, thiếu `--data-only` thì chỉ có cấu trúc, không có tài khoản. Mở tệp ra phải thấy `INSERT INTO "auth"."users"`. Tệp chứa email, mã băm mật khẩu và phiên đăng nhập, nên cất cùng ổ đã mã hóa và không commit.

## Khôi phục

Chỉ khôi phục được vào một nơi trống: dự án Supabase mới và bucket mới. Lệnh từ chối ghi đè lên kho đang có dữ liệu. **Đừng bật web cho tới khi xong.**

1. Tạo dự án Supabase và bucket mới, đẩy cấu trúc database, điền `.env` như phần [Chạy thật](#chạy-thật).
2. Nạp tài khoản trước, vì dữ liệu hai người gắn với mã tài khoản cũ. Lấy chuỗi kết nối ở nút Connect trong trang dự án Supabase:

   ```sh
   psql "chuỗi-kết-nối" -v ON_ERROR_STOP=1 -f /duong/dan/o-cung-khac/tai-khoan-2026-12-25.sql
   ```

3. Chạy thử. Bước này đọc và đối chiếu mọi tệp, báo sẽ nạp gì và thiếu gì, không ghi gì:

   ```sh
   npm run restore -- /duong/dan/o-cung-khac
   ```

4. Khôi phục thật, rồi bật web và đăng nhập bằng mật khẩu cũ:

   ```sh
   npm run restore -- /duong/dan/o-cung-khac --apply
   npm run restore -- /duong/dan/o-cung-khac --continue   # nếu lần trước bị đứt giữa chừng
   ```

- Mặc định lấy tệp mới nhất trong `du-lieu/`. Thêm `--data <tệp.json>` để chọn bản cũ hơn.
- Có tệp gốc thiếu hoặc hỏng thì lệnh dừng. Thêm `--skip-bad` để bỏ qua những tấm đó và khôi phục phần còn lại.
- Bản sao cũ chưa có bản hiển thị thì ảnh được tạo lại từ tệp gốc. Video vẫn phát được nhưng dải phim là khung trống.
- Tấm nằm trong thùng rác quá 30 ngày sẽ bị web xóa hẳn khoảng một phút sau khi bật. Bước chạy thử có báo số lượng.

Bước nạp tài khoản mới được thử với Supabase chạy trên máy, chưa thử với dự án Supabase trên mạng. Hãy thử trước với một dự án trống, đừng đợi tới lúc có sự cố.

Nên diễn tập mỗi năm một lần. `tests/khoi-phuc.mjs` tự dựng một Supabase riêng trên máy, sao lưu, xóa trắng, khôi phục rồi mở web kiểm tra.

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
node tests/chuyen-di.mjs                                 # Chuyến đi, bình luận, dấu bút sáp
node tests/chuyen-di-2.mjs                               # Chuyến sắp tới, tấm của chuyến, hai phía, trở lại nơi cũ
node --env-file=.env.local tests/nhieu.mjs                # kho lớn: chuyển hàng nghìn tấm, tấm chờ tráng, ZIP nhiều tệp
node tests/moi-tu.mjs                                    # Báo tin mới từ người kia
node tests/video.mjs                                     # thêm và phát video
node --env-file=.env.local tests/thu.mjs                   # thư hẹn ngày
node --env-file=.env.local tests/cho.mjs   # cuộn phim chờ tráng, hai người
node --env-file=.env.local tests/them.mjs                  # Takeout, chia sẻ, tải kho, ngoại tuyến
node --env-file=.env.local tests/mat-khau.mjs              # quên, đổi mật khẩu, đăng xuất mọi thiết bị; đọc email ở hộp thư giả
node --env-file=.env.local tests/kho-loi.mjs               # kho tệp hoặc database lỗi giữa chừng, tự bật máy chủ riêng
node --env-file=.env.local tests/khoi-phuc.mjs             # sao lưu và khôi phục, tự dựng Supabase riêng, mất vài phút
URL=http://localhost:4311/demo node tests/e2e.mjs        # bàn sáng và kính lúp
node --env-file=.env.local tests/soat.mjs                  # soát tốc độ với 20.000 ảnh giả và khả năng tiếp cận, chạy riêng
```

## Nguồn

Ảnh mẫu từ Unsplash (tên tác giả hiện trong trang). Danh sách thành phố từ [GeoNames](https://www.geonames.org), giấy phép CC BY 4.0. Âm thanh tự tổng hợp trong `app/utils/sounds.ts`, không dùng tệp ngoài. Phông Archivo và Shantell Sans, giấy phép OFL.
