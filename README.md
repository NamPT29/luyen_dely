# Luyện Lý – luyện đề Vật lí 10, 11, 12

Next.js (App Router, TypeScript) · PostgreSQL · Drizzle · Tailwind v4 · KaTeX.

## Chạy thử

```bash
cp .env.example .env        # điền DATABASE_URL, SESSION_SECRET (>=32 ký tự), ADMIN_PASSWORD
npm install
npm run db:migrate          # áp dụng ./drizzle (đọc .env như Next.js)
npm run db:seed             # 7 chương Lý 10 + tạo admin từ ADMIN_EMAIL/ADMIN_PASSWORD
npm run dev
npm test                    # chấm điểm, luồng làm bài, nhập Excel (PGlite trong bộ nhớ, không cần Postgres)
npm run typecheck
```

Trên Windows, tạo `.env` bằng PowerShell để tránh Notepad lưu thành `.env.txt` hoặc thêm BOM:
`Copy-Item .env.example .env` rồi sửa bằng VS Code. Next.js đọc được file thì lúc `npm run dev` sẽ in dòng `- Environments: .env`.

Đổi schema: sửa `src/db/schema.ts` rồi `npm run db:generate`.
Đăng ký công khai chỉ tạo tài khoản học sinh; admin chỉ tạo bằng `db:seed`.

## Cấu trúc

- `src/lib/grading.ts` – chấm điểm thuần (không đụng DB): trắc nghiệm, đúng/sai lũy tiến, đáp án số có dung sai.
- `src/services/*` – nghiệp vụ nhận `Ctx {db, now, rng}` (test điều khiển được đồng hồ). Route/page chỉ gọi service.
- `src/app/api/*` – route handler mỏng; `src/app/*` – giao diện tối thiểu.
- `src/lib/import/*` – đọc Excel và kiểm tra từng dòng. Mẫu: `/api/admin/questions/template`.

## Quy tắc không lộ đáp án

1. DB tách `content` (phần hiển thị) khỏi `answer_key` + `explanation`.
2. Học sinh chỉ nhận `AttemptView` từ `src/services/attempts.ts`; `reveal` (đáp án, lời giải, kết quả) chỉ có khi `canReveal()`:
   bài đã nộp, hoặc bài luyện tập và câu đó đã bấm "Kiểm tra" (khi đó câu bị khóa, không sửa lại được).
   **Đề thi thử đang làm không bao giờ có `reveal`**, `/check` trả 403.
3. Lúc bắt đầu bài, mỗi câu được chốt theo phiên bản (`attempt_items.version` → `question_versions`); sửa/ẩn câu hỏi
   sau đó không làm lệch bài đang làm hay đã làm.
4. Test `tests/attempts.test.ts` quét JSON trả về ở mọi bước để chắc không có đáp án/lời giải.

## Dung lượng cơ sở dữ liệu

- Nội dung + đáp án + lời giải của mỗi phiên bản câu hỏi lưu **một lần** trong `question_versions`; dòng bài làm chỉ giữ
  câu nào / phiên bản nào / câu trả lời / kết quả (~130 byte thay vì ~600 byte+).
- Ảnh đề lưu một lần (trùng theo mã băm), xoá câu thì dọn ảnh không còn dùng.
- Lượt luyện tập bỏ dở > 7 ngày chưa trả lời câu nào bị xoá (khi học sinh bắt đầu lượt mới, và trong job cron bên dưới).
- Deploy Vercel: script `vercel-build` chạy `db:migrate` trước `next build`, nên migration mới tự áp dụng khi push.
  Chỗ trống của cột đã xoá được Postgres thu hồi dần; muốn thu ngay: `VACUUM FULL attempt_items;`.

## Thi thử

Đồng hồ do server giữ (`deadline_at`). Lưu tự động từng câu; vào lại thì tiếp tục đúng bài. Hết giờ: nộp tự động khi đọc/lưu
(ân hạn 5 giây cho độ trễ mạng); thêm job `POST /api/internal/finalize-expired` (header `x-cron-secret` = `CRON_SECRET`) để
nộp bài của người đã đóng trình duyệt.

## Điểm

Mặc định theo đề tốt nghiệp THPT môn Vật lí từ 2025 (18 TN + 4 Đ/S + 6 trả lời ngắn = 10 điểm): trắc nghiệm 0,25;
đúng/sai 1,0 với tỉ lệ theo số ý đúng `[0, 0.1, 0.25, 0.5, 1]`; trả lời ngắn 0,25. Sửa ở `settings`
(`PUT /api/admin/settings/scoring`) hoặc riêng từng đề. Cấu hình được chốt vào bài lúc bắt đầu.

## Giao diện

- Phòng thi chia 3 phần như đề thi thật (Phần I trắc nghiệm, Phần II đúng/sai, Phần III trả lời ngắn), bảng số câu
  có trạng thái, đánh dấu xem lại, đồng hồ, báo trạng thái lưu, hộp xác nhận nộp nêu số câu còn trống.
  Trên điện thoại bảng câu hỏi nằm trong thanh dưới.
- Trang kết quả: điểm thang 10, số câu đúng/sai theo từng phần, lọc câu sai/đúng/bỏ trống.
- Trang quản trị: tạo đề theo ma trận có nút điền sẵn cấu trúc đề TN 2025 và hiện số câu có sẵn từng dòng.

## Tài liệu chuyên đề (Word)

Quản trị > Nhập câu hỏi > Tài liệu chuyên đề (Word). File `.docx` dạng tài liệu chuyên đề:

- Heading 1 `Dạng 1. …` / `BÀI 2. …` là một chuyên đề; Heading 2 `6.1. …` là chuyên đề con `Dạng 6.1. …`.
  Heading 2 khác (`A. LÝ THUYẾT`, `B. CÂU HỎI ĐỊNH TÍNH`) không tạo chuyên đề; phần lý thuyết bị bỏ qua.
- Kiểu 1, đề là ảnh chụp: một ảnh (đề + 4 phương án) ngay trên dòng `Câu N. Lời giải (đáp án trong PDF: B)`
  hoặc `Lời giải (đáp án trong PDF: B)` (khi đó số câu đánh theo thứ tự trong chuyên đề).
- Câu Đúng/Sai: `Lời giải (đáp án: a Đ; b S; c S; d Đ)` dưới ảnh đề → câu đúng/sai 4 ý (chấm lũy tiến).
  Đề bị tách thành nhiều ảnh PNG liền nhau thì được ghép dọc thành 1 ảnh.
- Tiêu đề tài liệu kiểu Title `Chương 1 – Bài 2: …` → mọi chuyên đề trong file có tiền tố `Bài 2. … – ` (không trùng giữa các bài).
- Kiểu 2, đề gõ chữ: `Câu N. <lời dẫn>` (có thể kèm hình), `A. …` đến `D. …` (mỗi dòng một phương án hoặc chung dòng),
  `Đáp án: B`, rồi `Giải: …`.
- Các đoạn sau đó là lời giải; dòng `Lưu ý: câu này mình tự giải…` / `…chưa chụp được bảng…` được bỏ. Câu tự luận bị bỏ qua.

Khi nhập chọn loại câu hỏi: định tính hoặc định lượng; trang chương chia chuyên đề theo hai nhóm này.
Có bước xem trước. Nhập lại cùng file chỉ thêm câu mới (nhận biết qua mã băm ảnh đề, hoặc nội dung chữ với đề gõ chữ). Ảnh lưu trong bảng `images`
của Postgres. Học sinh mở trang chương để luyện từng chuyên đề theo đúng thứ tự và số câu trong tài liệu.

## Đề thi (Word)

Quản trị → Nhập câu hỏi → **Đề thi (Word)**. Một file có thể chứa nhiều đề:

- Heading 1 `ĐỀ GIỮA HỌC KÌ 1 – SỐ 01` → một đề (tên hiện cho học sinh: `Vật lí 11 – Đề giữa học kì 1 – Số 01`).
- Heading 2 `Phần I / Phần II / Phần III` → trắc nghiệm / Đúng–Sai / trả lời ngắn.
  Mỗi câu: ảnh đề rồi dòng `Lời giải (đáp án: C)` / `(đáp án: Đ – S – Đ – Đ)` / `(đáp án: −8 cm)`.
- Heading 2 `Bảng đáp án nhanh` dùng để đối chiếu; lệch với lời giải thì báo.
- Trả lời ngắn: học sinh nhập số làm tròn ra đúng đáp án là được điểm (đáp án `57` nhận 56,5–57,5;
  `0,195` nhận đến phần nghìn); đáp án viết theo π (`π/3 rad`) sai số 1%. Đáp án có `±`, `√`, `—` → bỏ câu khỏi đề.
- Câu của đề nằm trong nhóm **Đề thi** của chương (cây quản trị), không hiện ở luyện chuyên đề
  và không bị bốc khi luyện ngẫu nhiên theo chương. Nhập lại file thì bỏ qua đề trùng tên.
- File trên ~4MB không gửi được qua Vercel: tách file theo đề hoặc nhập bằng script với `DATABASE_URL` của Neon.

## Excel

Hàng 1 là tiêu đề: `type, chapter, level, statement, a, b, c, d, answer, tolerance, tolerance_type, unit, explanation`.
`answer`: `A-D` / `ĐSĐS` / số. Xem trước báo lỗi từng dòng-cột; nhập mặc định tất-cả-hoặc-không, hoặc bỏ qua dòng lỗi.

Câu hỏi mẫu để thử: `data/cau-hoi-mau-ly10.xlsx` (20 câu: 10 trắc nghiệm, 5 đúng/sai, 5 đáp án số, đủ 7 chương, mức 1-4).
Nhập ở trang Admin > Nhập Excel. Nội dung nằm ở `scripts/sample-questions.ts`; sửa xong chạy `npm run sample:xlsx` để tạo lại file.

## Chưa làm (cố ý)

Giới hạn tần suất đăng nhập, đặt lại mật khẩu, phân trang UI, thống kê, xáo trộn thứ tự câu/đáp án, upload ảnh trong câu hỏi.
`npm audit` báo `uuid` cũ do `exceljs` (mức moderate, chỉ dùng ở server khi admin nhập file).
