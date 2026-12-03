# Hệ thống Quản lý Công văn — Trường THCS Tân Hải

Ứng dụng web quản lý công văn đến, phiếu trình, chỉ đạo điều hành, giao việc theo bộ phận, công văn đi và sổ văn bản theo chuẩn **Nghị định 30/2020/NĐ-CP** dành cho Trường THCS Tân Hải.

## Công nghệ sử dụng

- **Frontend & Backend API:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Xác thực, CSDL & Kho tệp riêng tư:** Supabase (PostgreSQL, Row Level Security, Private Storage Bucket)
- **Trợ lý AI (tùy chọn):** Google Gemini API (có chế độ Mock AI và nhập thủ công, kèm chốt chặn khóa văn bản Mật 2 lớp)

---

## 1. Yêu cầu môi trường & chạy cục bộ

- **Node.js:** `20.x` trở lên (khuyến nghị Node.js 22 LTS hoặc 24)
- **Tài khoản Supabase:** đã tạo project mới trên Supabase

### Các bước chạy trên máy cá nhân (`localhost`)

```bash
# 1. Cài đặt thư viện
npm install

# 2. Tạo tệp biến môi trường từ mẫu
cp .env.example .env.local
# Sau đó điền các khóa Supabase vào .env.local

# 3. Khởi động máy chủ phát triển
npm run dev
```

Mở trình duyệt truy cập `http://localhost:3000`.

---

## 2. Biến môi trường triển khai (Vercel / Hosting & `.env.local`)

| Biến môi trường | Bắt buộc | Công dụng |
| --- | :---: | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Bắt buộc | URL dự án Supabase (`https://<project-id>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Bắt buộc | Khóa công khai `anon` của Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Bắt buộc | Khóa máy chủ `service_role` (chỉ dùng phía server/API, tuyệt đối không lộ ra trình duyệt) |
| `GEMINI_API_KEY` | Tùy chọn | Khóa Google Gemini AI; để trống sẽ tự dùng chế độ Mock AI hoặc nhập thủ công |
| `NEXT_PUBLIC_APP_URL` | Bắt buộc | URL ứng dụng (`http://localhost:3000` khi dev, hoặc `https://ten-mien-cua-ban.vercel.app` khi deploy) |

---

## 3. Thiết lập Cơ sở dữ liệu & Bảo mật trên Supabase

### 3.1. Thứ tự chạy SQL Migrations

Trên **Supabase Dashboard → SQL Editor**, chạy lần lượt 8 tệp trong thư mục `supabase/migrations/` theo đúng thứ tự:

1. `001_init_org_and_users.sql` — Cấu hình nhà trường, cơ cấu bộ phận, người dùng, đa vai trò, ủy quyền & mẫu văn bản NĐ 30
2. `002_init_files_and_incoming.sql` — Kho tệp riêng tư, công văn đến, trích xuất AI/thủ công, phiếu trình & nhiệm vụ
3. `003_init_outgoing_and_rpc.sql` — Công văn đi, phiên bản dự thảo, bộ đếm số & hàm RPC cấp số phát hành nguyên tử
4. `004_init_notifications_and_audit.sql` — Thông báo nhắc việc, nhật ký hệ thống bất biến (`INSERT-only`) & chỉ mục
5. `005_rls_policies_and_storage.sql` — Bật Row Level Security (RLS) trên toàn bộ 18 bảng và khởi tạo bucket `private-documents`
6. `006_password_policy_and_logo.sql` — Chính sách bắt buộc đổi mật khẩu lần đầu và cập nhật logo PNG
7. `007_phase2_rls_and_policies.sql` — Bổ sung RLS cho kho tệp, trích xuất, phiếu trình & lịch sử nộp nhiệm vụ
8. `008_harden_rls_and_incoming_rpc.sql` — Vá bảo mật RLS chống vượt quyền qua `ANON_KEY`, mở quyền xem tệp minh chứng cho bộ phận/người kiểm tra và thêm hàm RPC `allocate_incoming_number` cấp Số đến nguyên tử

### 3.2. Kiểm tra Private Storage Bucket

Vào **Supabase Dashboard → Storage**, xác nhận bucket `private-documents`:
- Trạng thái công khai: **Tắt (`Public = false`)** — chỉ truy cập qua Signed URL 120 giây do API cấp sau khi kiểm tra quyền.
- Giới hạn dung lượng: `25 MB`, chỉ cho phép PDF, DOCX, PNG, JPEG.

### 3.3. Cấu hình Authentication URLs

Vào **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** đặt đúng URL production (ví dụ `https://quan-ly-cong-van.vercel.app`) hoặc `http://localhost:3000` khi thử nghiệm.
- **Redirect URLs:** thêm đầy đủ:
  - `http://localhost:3000/**`
  - `https://<ten-mien-production>/**`
  - Cụ thể các trang `/dang-nhap`, `/doi-mat-khau`, `/quen-mat-khau`, `/auth/callback`.

---

## 4. Kiểm tra chất lượng mã nguồn

```bash
# Kiểm tra kiểu TypeScript
npm run typecheck

# Kiểm tra quy chuẩn ESLint
npm run lint

# Chạy bộ kiểm thử tự động các chốt chặn bảo mật
npm test

# Biên dịch bản phát hành (Production build)
npm run build
```

---

## 5. Khuyến nghị bảo mật khi đưa lên GitHub & vận hành thật

- **Đặt kho GitHub ở chế độ Private (riêng tư)** để bảo vệ quy trình nghiệp vụ nội bộ và cấu trúc phân quyền nhà trường.
- **Không commit `.env` hoặc `.env.local`** lên Git (đã được chặn sẵn trong `.gitignore`).
- **Chốt chặn văn bản Mật 2 lớp:** Hệ thống tự động giải nén kiểm tra nội dung PDF/DOCX và khóa cứng cổng AI đám mây nếu phát hiện mức độ Mật hoặc từ khóa nhạy cảm (`TUYỆT MẬT`, `TỐI MẬT`, `BÍ MẬT NHÀ NƯỚC`...). Trong cấu hình nhà trường, giữ `allow_ai_for_internal_docs = false` khi không cần gửi tài liệu nội bộ ra dịch vụ AI bên ngoài.
