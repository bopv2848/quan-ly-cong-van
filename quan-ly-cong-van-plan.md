# Kế hoạch thiết kế & phát triển ứng dụng: Điều hành công văn trường học

> **Loại dự án (Project Type):** WEB — Ứng dụng Web nội bộ đa thiết bị (Responsive Web App)  
> **Đơn vị áp dụng mặc định:** Trường THCS Tân Hải — Xã Tân Hải, Tỉnh Lâm Đồng (thành lập 1975; sử dụng logo gốc [logo.jpg](./logo.jpg), linh hoạt bật/tắt bộ phận theo cơ cấu trường)  
> **Căn cứ nghiệp vụ:** Nghị định số 30/2020/NĐ-CP ngày 05/3/2020 của Chính phủ về công tác văn thư  
> **Trạng thái tích hợp ngoài:** Ký số (`USB Token` / `Remote Signing`) và Trục liên thông văn bản quốc gia → **Chưa tích hợp** (vận hành qua quy trình tác nghiệp thủ công và đính kèm bằng chứng xác thực)

---

## 1. Tổng quan & Phạm vi (Overview)

### 1.1. Mục tiêu cốt lõi
Xây dựng ứng dụng web nội bộ **Điều hành công văn trường học** làm một đầu mối tập trung giúp:
- **Hiệu trưởng** nắm toàn bộ công văn đến, xem phiếu trình đã tóm tắt và dẫn chiếu nguồn, sửa/duyệt chỉ đạo đúng người – đúng hạn, theo dõi tiến độ và kiểm soát chặt công văn đi trước khi phát hành.
- **Phó Hiệu trưởng** tham mưu phân công, theo dõi lĩnh vực phụ trách, rà soát dự thảo và thực hiện quyền duyệt/ký thay khi có văn bản ủy quyền hợp lệ theo phạm vi và thời hạn.
- **Văn thư** vận hành toàn bộ nghiệp vụ tiếp nhận, đăng ký, trình văn bản (ưu tiên luồng Khẩn, kiểm soát luồng Mật), kiểm tra thể thức, cấp số, đóng dấu/phát hành và lưu trữ hồ sơ.
- **Liên đội (Đội TNTP), Đoàn Thanh niên (nếu bật), các Tổ chuyên môn** chỉ nhìn thấy các hồ sơ và tệp đã được chuyển giao đúng thẩm quyền; thực hiện xác nhận nhận việc, đề nghị gia hạn, nộp kết quả và báo cáo tổng hợp.
- **Quản trị kỹ thuật (`IT Admin`)** quản lý tài khoản, cơ cấu tổ chức, sao lưu phục hồi — **tách biệt hoàn toàn** với quyền xem nội dung công văn nghiệp vụ (chỉ xem được khi được cấp quyền tường minh).

### 1.2. Phạm vi phiên bản đầu & Định chuẩn hiển thị
- **Ngôn ngữ & Thời gian:** 100% giao diện tiếng Việt; múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, UTC+7); hiển thị ngày chuẩn `dd/mm/yyyy` và ngày giờ `dd/mm/yyyy HH:mm`.
- **Tối ưu đa thiết bị (`Responsive`):**
  - *Máy tính:* Tối ưu màn hình rà soát 2 cột (trái xem bản gốc PDF/ảnh scan, phải thao tác Phiếu trình hoặc kiểm tra Thể thức) phục vụ Văn thư và Tổ trưởng.
  - *Điện thoại:* Tối ưu thẻ duyệt nhanh 1 chạm, lọc hồ sơ khẩn/quá hạn phục vụ Hiệu trưởng khi đang họp hoặc công tác.
- **Đặc thù cơ cấu Trường THCS Tân Hải:**
  - Mặc định **bật (`is_active = true`)**: Ban Giám hiệu (Hiệu trưởng, Phó Hiệu trưởng), Văn thư, **Liên đội (Đội TNTP)**, **5 Tổ chuyên môn** và **1 Tổ hành chính** (`Tổ Văn Phòng` — tách riêng loại `VAN_PHONG` để không lẫn vào thống kê chuyên môn), với bảng phân công môn học/nghiệp vụ (`subject_scope`) chuẩn làm cơ sở cho dữ liệu mẫu và Trợ lý AI gợi ý phân công:

  | Mã tổ | Tên tổ | Loại | Phạm vi môn học / nghiệp vụ (`subject_scope`) |
  | :--- | :--- | :--- | :--- |
  | `TO_TOAN_TIN` | **Tổ Toán - Tin** | `TO_CHUYEN_MON` | Toán học, Tin học |
  | `TO_KHTN_CN` | **Tổ KHTN - Công Nghệ** | `TO_CHUYEN_MON` | Khoa học Tự nhiên (Vật lý, Hóa học, Sinh học), Công nghệ |
  | `TO_NGU_VAN` | **Tổ Ngữ Văn** | `TO_CHUYEN_MON` | Ngữ văn, GDCD *(Giáo dục công dân)* |
  | `TO_SU_DIA_NT` | **Tổ Sử - Địa - Nghệ Thuật** | `TO_CHUYEN_MON` | Lịch sử và Địa lý, Nghệ thuật (Âm nhạc, Mỹ thuật) |
  | `TO_TA_TD` | **Tổ Tiếng Anh - Thể Dục** | `TO_CHUYEN_MON` | Tiếng Anh, Giáo dục thể chất (Thể dục) |
  | `TO_VAN_PHONG` | **Tổ Văn Phòng** | `VAN_PHONG` | Hành chính, Kế toán/Tài vụ, Thư viện, Thiết bị, Y tế học đường, Bảo vệ/Phục vụ |

  - Mặc định **ẩn (`is_active = false`)**: **Đoàn Thanh niên** (Chi đoàn giáo viên / Đoàn trường). Vẫn khởi tạo sẵn bản ghi trong bảng `departments` để trong mục **Quản trị** chỉ cần gạt công tắc bật lên là có thể chạy trọn vẹn kịch bản kiểm thử luồng Đoàn Thanh niên theo bản đặc tả.
  - **Nhận diện & Địa danh chuẩn NĐ 30:** Cơ quan chủ quản mặc định in ở góc trên bên trái công văn đi là **`UBND XÃ TÂN HẢI`** (dòng dưới **`TRƯỜNG THCS TÂN HẢI`**); địa danh mặc định `Tân Hải, ngày ... tháng ... năm ...`; mã ký hiệu trường mặc định `THCSTH`; quy tắc đánh số công văn đi mặc định là **mỗi loại văn bản 1 dãy số riêng bắt đầu từ `01` trong năm** (`RIENG_THEO_LOAI`, vẫn thay đổi được trong **Quản trị**), và các số nhỏ hơn 10 **bắt buộc thêm số `0` đứng trước** (`01` đến `09`, từ `10` trở đi giữ nguyên) theo Nghị định 30/2020/NĐ-CP.
- **Căn cứ Nghị định 30/2020/NĐ-CP áp dụng trực tiếp vào luồng phần mềm:**
  - *Điều 10–13:* Soạn thảo, duyệt bản thảo, kiểm tra nội dung – thể thức và ký ban hành (tách rời các thao tác).
  - *Điều 14–19:* Quy trình văn bản đi, cấp số và thời gian ban hành **sau khi có chữ ký** của người có thẩm quyền (với bản giấy), kiểm soát phát hành, lưu văn bản và xử lý đính chính/thay thế/thu hồi.
  - *Điều 20–24:* Quy trình tiếp nhận, đăng ký, trình (theo dõi mốc trình trong ngày hoặc chậm nhất ngày làm việc tiếp theo với văn bản thường tại Điều 23), chuyển giao và theo dõi giải quyết văn bản đến.
  - *Phụ lục I, III, IV, VI:* Quy chuẩn thể thức, mẫu văn bản hành chính, sổ đăng ký văn bản đến/đi và yêu cầu quản lý tài liệu điện tử.

---

## 2. Tiêu chí thành công & 4 Tiêu chí Nghiệm thu (Success Criteria)

Ứng dụng chỉ được công nhận hoàn thành khi vượt qua toàn bộ 4 tiêu chí nghiệm thu đo lường được sau đây:

| Tiêu chí | Điều kiện kiểm thử bắt buộc (Phải đạt 100%) | Cách kiểm chứng |
| :--- | :--- | :--- |
| **Nghiệm thu 1: Bảo mật & Phân quyền máy chủ** | 1. Trước khi Hiệu trưởng duyệt và bấm lệnh **Chuyển giao**, các bộ phận (Tổ chuyên môn, Đội, Đoàn) hoàn toàn không thấy hồ sơ hay tệp đính kèm.<br>2. Sau khi chuyển giao, bộ phận A chỉ xem được hồ sơ/tệp được giao hoặc cấp quyền xem cho A; bộ phận B bị chặn.<br>3. Truy cập trực tiếp bằng đường dẫn URL hoặc gọi `API` (giao diện lập trình ứng dụng) trái quyền trả về mã lỗi `403 Forbidden` hoặc `404`.<br>4. Tài khoản Quản trị kỹ thuật không xem được nội dung công văn nếu chưa được cấp quyền nghiệp vụ. | Kiểm thử API tự động + kiểm thử thực tế trên trình duyệt bằng nhiều tài khoản khác vai trò. |
| **Nghiệm thu 2: Công văn đến, OCR/AI & An toàn thông tin** | 1. Tải lên PDF scan mờ, hồ sơ nhắc phụ lục nhưng thiếu phụ lục, hoặc văn bản không ghi rõ hạn → hệ thống gắn cờ cảnh báo (`Cần đối chiếu`, thiếu phụ lục, `Văn bản chưa nêu hạn`).<br>2. Văn bản **Khẩn / Hỏa tốc** hiển thị ở khu vực ưu tiên riêng, cho phép Văn thư đăng ký, trình và chuyển giao ngay **không phải chờ AI chạy xong**.<br>3. Văn bản có độ **Mật** bị khóa cổng gửi ra AI bởi chốt chặn 2 lớp, hiển thị hướng dẫn xử lý chuyên trách.<br>4. Khi tắt/ngắt khóa AI (`Mock` hoặc không có mạng), Văn thư vẫn lập và gửi Phiếu trình thủ công bình thường.<br>5. Mọi yêu cầu do AI trích xuất đều hiển thị kèm **dẫn chiếu trang/mục/đoạn nguồn** và tách biệt rõ dữ liệu gốc vs gợi ý AI. | Kiểm thử upload PDF mờ, file khẩn, file chứa từ khóa Mật, và kịch bản ngắt Gemini API Key. |
| **Nghiệm thu 3: Công văn đi, Phiên bản & Cấp số chuẩn NĐ 30** | 1. Người duyệt có thể **Trả lại** dự thảo kèm lý do bắt buộc.<br>2. Nếu chỉnh sửa nội dung, thay tệp, đổi phụ lục hoặc đổi nơi nhận trên bản **Đã duyệt bản thảo** → hệ thống tự sinh **phiên bản mới (`v2`, `v3`...)**, đặt lại trạng thái trình duyệt và **khóa cứng đường phát hành của phiên bản duyệt cũ**.<br>3. Duyệt bản thảo, ký ban hành và phát hành là 3 hành động độc lập.<br>4. Phân luồng rõ: **Bản giấy** chỉ cấp số/ngày sau khi xác nhận đã ký (Điều 15) và đóng dấu; **Bản điện tử** chỉ cho phát hành khi đối chiếu đủ chữ ký số hợp lệ (hoặc bằng chứng tác nghiệp kênh trường hiện có).<br>5. Bấm cấp số 2 lần liên tiếp hoặc 2 tab bấm cùng lúc không tạo ra 2 số trùng nhau trong năm.<br>6. Ghi nhận **Gửi thất bại** riêng biệt, cho phép gửi lại mà không tạo hồ sơ mới hay cấp lại số văn bản. | Kiểm thử đổi nội dung sau khi duyệt, kiểm thử bấm đúp / chạy song song API cấp số, kiểm thử luồng gửi lỗi. |
| **Nghiệm thu 4: Giao việc, Xuất Excel & Nhật ký truy vết** | 1. Bộ phận nhận việc thực hiện trọn vẹn vòng đời: `Đã chuyển` → `Đã xác nhận nhận` → `Đang làm` → `Đề nghị gia hạn` (chỉ đổi hạn khi người giao duyệt) → `Đã nộp` → `Yêu cầu bổ sung` → `Hoàn thành`.<br>2. Liên kết trực tiếp hồ sơ công văn đến với dự thảo báo cáo/công văn đi trả lời.<br>3. Xuất **Sổ công văn đến**, **Sổ công văn đi**, và **Bảng theo dõi nhiệm vụ** ra file `.xlsx` đầy đủ cột theo Phụ lục IV NĐ 30, có phần **in sổ và khung ký nhận**.<br>4. `Audit Log` (nhật ký hệ thống) ghi nhận đầy đủ: ai duyệt phiên bản nào, giao việc lúc mấy giờ, bộ phận nào nhận, và công văn đi phát hành qua kênh nào, kèm bằng chứng. | Thực hiện trọn vẹn 1 luồng công văn cấp trên + 1 luồng Đoàn (sau khi bật) + tải và mở file `.xlsx`. |

---

## 3. Ngăn xếp công nghệ & Quyết định Kiến trúc (Tech Stack & Architecture Decisions)

### 3.1. Bảng công nghệ lựa chọn

| Thành phần | Công nghệ sử dụng | Lý do lựa chọn & Đánh đổi |
| :--- | :--- | :--- |
| **Framework chính** | **Next.js (App Router, TypeScript)** | Gộp `Frontend` (giao diện) và `Backend API` (máy chủ) trên cùng dự án, kiểm soát quyền chặt ở `Server Components` và `Route Handlers`, triển khai nhanh lên Vercel hoặc máy chủ nội bộ trường. |
| **Giao diện & Thiết kế** | **Tailwind CSS v4 + shadcn/ui + Lucide Icons** | Dựng nhanh bảng biểu hành chính, bộ lọc đa điều kiện, `Split View` (chia 2 cột), phản hồi bằng `Toast` (thông báo nổi, không dùng `alert()`). |
| **CSDL, Auth & Kho tệp** | **Supabase (PostgreSQL + Auth + Storage)** | Hỗ trợ `Row Level Security` (bảo mật từng dòng dữ liệu), `Transaction RPC` (hàm giao dịch nguyên tử cấp số chống trùng), `Private Bucket` (kho tệp riêng tư chỉ mở qua `Signed URL`). Dùng `@supabase/ssr` để xác thực an toàn bằng `HTTP-only Cookie`. |
| **Trợ lý AI & Đọc tệp** | **Google Gemini API (`@google/genai`) + Mock Provider + Manual Fallback** | Gemini đọc trực tiếp PDF scan nhiều trang và ảnh PNG/JPG tiếng Việt, hỗ trợ trả về `Structured JSON` (dữ liệu có cấu trúc kèm số trang dẫn chiếu). Kèm sẵn **Mock AI** (chạy thử 0 đồng khi chưa gắn `GEMINI_API_KEY`) và **Thủ công** (khi mất mạng hoặc văn bản Mật). |
| **Xem & Xuất tài liệu** | **`pdfjs-dist` + `docx` + `exceljs`** | `pdfjs-dist` hiển thị bản gốc ngay trên trình duyệt để dẫn chiếu trang; `docx` xuất bản dự thảo chuẩn lề, phông chữ `Times New Roman` theo Phụ lục I NĐ 30; `exceljs` xuất sổ văn bản `.xlsx` có định dạng bảng in và khung ký nhận. |
| **Kiểm tra dữ liệu & Ngày giờ** | **`zod` + `date-fns` + `date-fns-tz`** | `zod` xác thực dữ liệu 2 lớp (giao diện & máy chủ); `date-fns-tz` tính toán hạn nội bộ, hạn làm việc theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`) và định dạng `dd/mm/yyyy`. |

### 3.2. Kiến trúc Bảo mật 2 lớp (Defense in Depth — Phòng thủ nhiều tầng)
1. **Tầng 1 — Policy Guard tại Next.js Server:** Mọi API Route và Server Action đều gọi hàm `authorize(userId, action, resourceContext)` trước khi xử lý. Kiểm tra tổ hợp: **Vai trò đang kích hoạt (`user_role_assignments`) + Văn bản ủy quyền còn hạn (`delegations`) + Phạm vi bộ phận (`departments`) + Trạng thái hồ sơ hiện tại**.
2. **Tầng 2 — PostgreSQL RLS (`Row Level Security`):** Ngay cả khi truy vấn trực tiếp qua Supabase Client, các bảng hồ sơ đến, tệp đính kèm, nhiệm vụ và văn bản đi đều bật `RLS` để từ chối bản ghi ngoài phạm vi quyền xem.
3. **Bảo mật tệp riêng tư (`Private Storage`):** Bucket `private-documents` tắt hoàn toàn quyền truy cập công khai (`public = false`). Mọi yêu cầu xem hoặc tải tệp phải đi qua `/api/files/[id]/signed-url`, kiểm tra quyền trên máy chủ, ghi nhật ký `audit_logs` hành động `VIEW_FILE` / `DOWNLOAD_FILE`, rồi mới cấp `Signed URL` hết hạn sau **120 giây**.

### 3.3. Chốt chặn 2 lớp văn bản Mật & Chống Prompt Injection (tiêm lệnh vào AI)
- **Lớp 1 (Xác nhận nghiệp vụ):** Khi tải tệp lên hàng đợi, Văn thư bắt buộc chọn mức độ mật (`THUONG`, `MAT`, `TOI_MAT`, `TUYET_MAT`). Nếu khác `THUONG`, hệ thống gắn cờ `is_ai_blocked = true` ngay lập tức.
- **Lớp 2 (Quét cục bộ trước khi gửi AI):** Trước khi gọi Gemini API, máy chủ chạy bộ quét siêu dữ liệu và trích xuất văn bản thô cục bộ tìm dấu hiệu từ khóa nhạy cảm (`"TỐI MẬT"`, `"TUYỆT MẬT"`, `"MẬT / BÍ MẬT NHÀ NƯỚC"`). Nếu phát hiện nghi vấn, **ngắt hoàn toàn lệnh gọi AI**, đánh dấu hồ sơ cần quy trình văn thư mật chuyên trách và hướng dẫn Văn thư xử lý ngoại tuyến.
- **Chống `Prompt Injection` (tệp chứa câu lệnh lừa AI):** Nội dung trích xuất từ văn bản luôn được đặt trong thẻ dữ liệu nguồn cô lập (`<untrusted_document_source>`) kèm chỉ dẫn hệ thống ép AI chỉ đọc dữ liệu, không thực thi bất kỳ mệnh lệnh nào nằm trong văn bản, không tự bịa số văn bản/căn cứ pháp lý/hạn bên ngoài (chưa rõ phải gắn nhãn `Cần xác minh`).

### 3.4. Định hướng Giao diện UI/UX (Đồng bộ nhận diện Trường THCS Tân Hải — `logo.jpg`)
- **Bảng màu chủ đạo (đồng bộ theo `logo.jpg` — TUYỆT ĐỐI KHÔNG DÙNG MÀU TÍM / VIOLET — Purple Ban):**
  - Chính (Primary): **Xanh hải quân đậm `#0C2D6B`** (màu viền & dòng chữ `TRƯỜNG THCS TÂN HẢI` trên logo — trang nghiêm, tin cậy).
  - Điểm nhấn & Bổ trợ: **Xanh biển `#0284C7`** (màu sóng biển trên logo — liên kết, nút thao tác phụ) và **Xanh ngọc lục bảo `#0F766E`** (trạng thái hoàn thành, xác nhận).
  - Nền (Surface): **Trắng xám dịu `#F8FAFC`** và thẻ **Trắng tinh `#FFFFFF`** viền mảnh `#E2E8F0` giúp đọc công văn lâu không mỏi mắt.
  - Cảnh báo nghiệp vụ: **Vàng ánh kim / Hổ phách `#D97706`** (màu ngôi sao/mặt trời trên logo — sắp đến hạn, cần đối chiếu), **Đỏ ngọn đuốc `#DC2626`** (màu ngọn đuốc trên logo — khẩn / hỏa tốc, quá hạn, bị trả lại).
- **Tích hợp nhận diện & Kiểu chữ:** Tích hợp `logo.jpg` (chép vào `public/images/logo-thcs-tan-hai.jpg` ở Task 1.1) tại trang đăng nhập, thanh bên (`Sidebar`) và tiêu đề sổ văn bản in. Font `Inter` / `Be Vietnam Pro` cho giao diện điều hành tiếng Việt rõ dấu; bản xem trước văn bản chuẩn NĐ 30 dùng `Times New Roman`. Mọi thao tác xóa/trả lại/chuyển giao dùng `Dialog` xác nhận kèm lý do và phản hồi bằng `Toast`.

---

## 4. Thiết kế Cơ sở dữ liệu Supabase PostgreSQL (Database Blueprint)

Hệ thống gồm **18 bảng** (`snake_case`, số nhiều, đầy đủ `id`, `created_at`, `updated_at`) chia thành 5 cụm nghiệp vụ + **1 hàm giao dịch PostgreSQL (`RPC`)** cấp số nguyên tử.

### 4.1. Cụm 1 — Tổ chức, Phân quyền & Mẫu văn bản (6 bảng)
1. `school_settings`: Lưu `school_name` (mặc định `Trường THCS Tân Hải`), `governing_body` (mặc định `'UBND XÃ TÂN HẢI'`, cấu hình được trong Quản trị), `locality_name` (mặc định `Tân Hải`), `school_symbol_code` (mặc định `THCSTH`), `logo_path`, **`outgoing_numbering_mode`** (mặc định `'RIENG_THEO_LOAI'` — mỗi loại văn bản 1 dãy số riêng từ `01` trong năm; vẫn hỗ trợ chuyển sang `CHUNG_HANH_CHINH_RIENG_QD` — Quyết định đánh riêng, các loại hành chính khác dùng chung 1 dãy số; hoặc `HE_THONG_NGOAI` — nhập số từ hệ thống chính thức của ngành), lịch làm việc trong tuần (Thứ 2–6 hoặc Thứ 2–7), ngày nghỉ lễ cấu hình, ngưỡng cảnh báo sắp đến hạn (mặc định 2 ngày), cấu hình cho phép/không cho phép gửi dữ liệu nội bộ qua AI.
2. `departments`: Danh mục bộ phận (`code`, `name`, `type`: `BGH`, `VAN_THU`, `DOAN_TN`, `DOI_TNTP`, `TO_CHUYEN_MON`, `VAN_PHONG`), `subject_scope` *(phạm vi môn học/nghiệp vụ phụ trách khớp chuẩn 6 tổ: Tin học → Tổ Toán - Tin; Công nghệ → Tổ KHTN - Công Nghệ; GDCD → Tổ Ngữ Văn; Nghệ thuật gồm Âm nhạc & Mỹ thuật → Tổ Sử - Địa - Nghệ Thuật; Tiếng Anh & Thể dục → Tổ Tiếng Anh - Thể Dục; Tài vụ, Thư viện, Thiết bị, Y tế → Tổ Văn Phòng)* để Trợ lý AI gợi ý phân công chính xác giữa 6 tổ, `is_active` (mặc định `DOAN_TN` là `false` cho Trường THCS Tân Hải, bật được từ Quản trị), `sort_order`.
3. `users`: Hồ sơ người dùng liên kết `auth.users(id)` (`full_name`, `email`, `phone`, `position_title`, `is_active`).
4. `user_role_assignments`: Gán **đa vai trò** cho 1 người (`user_id`, `role_code`: `HIEU_TRUONG`, `PHO_HIEU_TRUONG`, `VAN_THU`, `DAU_MOI_DOAN`, `DAU_MOI_DOI`, `TO_TRUONG`, `ADMIN_KY_THUAT`, `QUAN_TRI_NGHIEP_VU`), `department_id` (nullable), `assigned_domain` (lĩnh vực phụ trách: Chuyên môn, Cơ sở vật chất, Phong trào...), `can_view_business_docs` (mặc định `false` với `ADMIN_KY_THUAT`).
5. `delegations`: Quản lý **ủy quyền có thời hạn** (`grantor_id`, `grantee_id`, `scope_type`: `DUYET_CHI_DAO` | `KY_THAY_VAN_BAN`, `domain_filter`, `basis_document_number` — số quyết định/thông báo phân công, `valid_from`, `valid_until`, `is_revoked`).
6. `document_templates`: Cấu hình 6 mẫu chuẩn NĐ 30 (`CONG_VAN`, `BAO_CAO`, `KE_HOACH`, `THONG_BAO`, `TO_TRINH`, `QUYET_DINH`), lưu cấu trúc JSON các trường bắt buộc (ví dụ Công văn bắt buộc `V/v ...` và `Kính gửi`), thông số khổ giấy A4, lề chuẩn (Trên 20–25mm, Dưới 20–25mm, Trái 30–35mm, Phải 15–20mm), phông `Times New Roman`.

### 4.2. Cụm 2 — Kho tệp riêng tư (1 bảng)
7. `document_files`: Quản lý mọi tệp tải lên (`bucket_path`, `original_filename`, `mime_type`, `file_size`, `sha256_hash` — dùng phát hiện trùng lặp chính xác, `page_count`, `confidentiality_level`, `is_scanned`, `scan_quality_flag`, `uploaded_by`, liên kết `owner_entity_type`, `owner_entity_id`).

### 4.3. Cụm 3 — Công văn đến, Trợ lý AI & Giao việc (5 bảng)
8. `incoming_documents`: Lưu thông tin đăng ký công văn đến (`registry_year`, `incoming_number` — số đến tăng theo năm, `official_symbol` — số/ký hiệu bản gốc, `issuing_agency`, `issued_date`, `doc_type`, `summary` — trích yếu, `urgency_level`: `THUONG` | `KHAN` | `THUONG_KHAN` | `HOA_TOC`, `confidentiality_level`, `receive_channel`: `GIAY` | `EMAIL` | `TRUC_LIEN_THONG_THU_CONG`, `received_at`, `sender_verification_status`, `duplicate_suspected_of_id`, `duplicate_resolution_reason`, `missing_appendix_flag`, `source_deadline_text`, `source_deadline_date`, `workflow_status`: `HANG_DOI` | `DA_DANG_KY` | `CHO_DUYET` | `YEU_CAU_BO_SUNG` | `DA_DUYET` | `DA_CHUYEN_GIAO` | `DANG_THUC_HIEN` | `HOAN_THANH` | `CHI_DE_BIET_KET_THUC`).
9. `document_extractions`: Kết quả đọc OCR/AI theo từng lần chạy (`incoming_document_id`, `provider`: `GEMINI` | `MOCK` | `MANUAL`, `raw_text_by_page` JSONB, `structured_payload` JSONB — tóm tắt, phạm vi trường thực hiện, bảng yêu cầu kèm `page_ref`/`section_ref`, mốc hạn nguyên văn & chuẩn hóa, gợi ý đơn vị chủ trì/phối hợp kèm lý do, các cờ cảnh báo `Cần đối chiếu`, `Cần xác minh`, `is_confirmed_by_clerk`).
10. `approval_directives`: Phiếu trình & Chỉ đạo đã duyệt (`incoming_document_id`, `submitted_by`, `submitted_at`, `due_present_at` — mốc theo Điều 23, `is_late_presentation`, `approved_by`, `delegation_id` nếu ký/duyệt theo ủy quyền, `approved_at`, `directive_content`, `is_for_info_only`, `return_reason`, `dispatched_at`, `dispatched_by`).
11. `tasks`: Đầu việc sinh ra sau lệnh **Chuyển giao** (`incoming_document_id`, `directive_id`, `title`, `description`, `lead_department_id` — 1 đầu mối chủ trì, `coordinating_department_ids` UUID[], `cc_user_ids` UUID[], `verifier_user_id` — người nhận kết quả, `external_deadline_date`, `internal_deadline_date`, `required_deliverable`, `status`: `DA_CHUYEN` | `DA_XAC_NHAN_NHAN` | `DANG_LAM` | `DE_NGHI_GIA_HAN` | `DA_NOP` | `YEU_CAU_BO_SUNG` | `HOAN_THANH`, `acknowledged_at`, `completed_at`).
12. `task_submissions`: Lịch sử nộp sản phẩm, đề nghị gia hạn và yêu cầu bổ sung (`task_id`, `action_type`: `NOP_KET_QUA` | `DE_NGHI_GIA_HAN` | `DUYET_GIA_HAN` | `TU_CHOI_GIA_HAN` | `YEU_CAU_BO_SUNG` | `XAC_NHAN_HOAN_THANH`, `note`, `requested_new_deadline`, `attachment_file_ids` UUID[], `actor_id`).

### 4.4. Cụm 4 — Công văn đi, Phiên bản & Cấp số nguyên tử (4 bảng + 1 RPC)
13. `outgoing_documents`: Hồ sơ công văn đi (`linked_incoming_id` nullable — liên kết hồ sơ đến, `doc_type`, `template_id`, `title_summary`, `intended_recipients` JSONB, `delivery_mode`: `GIAY` | `DIEN_TU`, `content_reviewer_id`, `format_reviewer_id`, `approver_id`, `current_version_id`, `approved_version_id`, `workflow_status`: `NHAP` | `CHO_RA_SOAT` | `TRA_LAI` | `CHO_DUYET` | `DA_DUYET_BAN_THAO` | `DA_KY` | `DA_CAP_SO` | `DA_PHAT_HANH` | `GUI_THAT_BAI` | `DA_LUU`, `official_number`, `official_symbol`, `official_symbol_normalized`, `issued_date`, `amendment_type`: `BINH_THUONG` | `DINH_CHINH` | `THAY_THE` | `THU_HOI`, `related_outgoing_id`).
    - *Ràng buộc duy nhất:* `UNIQUE(registry_year, official_symbol_normalized)` đảm bảo không bao giờ trùng số/ký hiệu trong năm.
14. `outgoing_versions`: Quản lý chặt phiên bản dự thảo (`outgoing_document_id`, `version_number` — 1, 2, 3..., `content_json` JSONB, `draft_file_id`, `appendix_file_ids` UUID[], `recipients_snapshot` JSONB, `content_review_status`, `format_review_status`, `review_findings` JSONB — từng lỗi kèm vị trí/lý do/cách sửa, `approval_status`: `PENDING` | `APPROVED` | `RETURNED` | `SUPERSEDED_LOCKED`, `approval_reason`, `approved_by`, `approved_at`, `created_by`).
15. `document_number_counters`: Bộ đếm cấp số theo năm và quy tắc trường cấu hình (`registry_year`, `counter_group_key` — nhóm đếm theo `outgoing_numbering_mode`, `symbol_pattern`, `last_number`, `external_numbering_mode` — dùng bộ đếm nội bộ hoặc nhập số từ hệ thống chính thức nếu trường có). Mặc định với chế độ `'RIENG_THEO_LOAI'` khởi tạo **6 bộ đếm riêng bắt đầu từ `01` mỗi năm** chuẩn Phụ lục I NĐ 30/2020/NĐ-CP (áp dụng quy tắc thêm số `0` đứng trước với số `< 10`: `01`–`09`, Công văn không dùng `CV-`):
    - Công văn: `01/THCSTH` (hoặc `01/THCSTH-<mã tổ>` nếu cấu hình)
    - Quyết định: `01/QĐ-THCSTH`
    - Báo cáo: `01/BC-THCSTH`
    - Kế hoạch: `01/KH-THCSTH`
    - Thông báo: `01/TB-THCSTH`
    - Tờ trình: `01/TTr-THCSTH`
16. `outgoing_dispatches`: Chi tiết ký, đóng dấu, phát hành & gửi lỗi (`outgoing_document_id`, `approved_version_id` — liên kết cứng với đúng phiên bản đã duyệt, `signing_method`: `KY_GIAY` | `KY_SO_NGOAI_HE_THONG`, `signed_verified_by`, `signed_at`, `sealed_at`, `dispatch_channel`, `dispatch_status`: `CHUA_GUI` | `DA_GUI` | `GUI_THAT_BAI`, `failure_reason`, `evidence_file_ids` UUID[], `dispatched_at`, `dispatched_by`, `idempotency_key` UNIQUE).
- **Hàm PostgreSQL RPC `issue_outgoing_document_number`:** Dùng `SELECT ... FOR UPDATE` khóa hàng trên `document_number_counters`, kiểm tra `idempotency_key` chống bấm đúp, kiểm tra trạng thái hợp lệ (bản giấy phải có `signed_verified_by` và `signed_at` theo Điều 15; bản điện tử phải khớp `approved_version_id` chưa bị khóa), tự tăng `last_number + 1`, định dạng số có 2 chữ số (`LPAD(new_number::text, 2, '0')` cho `01`–`09`) để sinh `official_symbol`, cập nhật `outgoing_documents` và ghi `audit_logs` trong **cùng 1 giao dịch nguyên tử**.

### 4.5. Cụm 5 — Thông báo & Nhật ký truy vết (2 bảng)
17. `notifications`: Nhắc việc trong ứng dụng (`user_id`, `type`: `HO_SO_KHAN` | `VIEC_MOI` | `SAP_DEN_HAN` | `QUA_HAN` | `BI_TRA_LAI`, `title`, `body`, `target_url`, `is_read`, `channel_adapter`: `IN_APP` — chừa sẵn cấu trúc mở cho `EMAIL`/`ZALO_OA` sau này).
18. `audit_logs`: Bảng **chỉ thêm (`INSERT-only`)**, không cho phép sửa/xóa từ giao diện hay API (`actor_id`, `actor_role_snapshot`, `action_code`, `entity_type`, `entity_id`, `version_number`, `reason`, `metadata` JSONB, `ip_address`, `created_at`).

### 4.6. Danh sách 5 file SQL Migration dự kiến (`supabase/migrations/`)
- `001_init_org_and_users.sql`: Tạo Cụm 1 (`school_settings`, `departments`, `users`, `user_role_assignments`, `delegations`, `document_templates`).
- `002_init_files_and_incoming.sql`: Tạo Cụm 2 & 3 (`document_files`, `incoming_documents`, `document_extractions`, `approval_directives`, `tasks`, `task_submissions`).
- `003_init_outgoing_and_rpc.sql`: Tạo Cụm 4 (`outgoing_documents`, `outgoing_versions`, `document_number_counters`, `outgoing_dispatches`) + hàm `issue_outgoing_document_number`.
- `004_init_notifications_and_audit.sql`: Tạo Cụm 5 (`notifications`, `audit_logs`) + các chỉ mục (`INDEX`) phục vụ lọc/tìm kiếm nhanh.
- `005_rls_policies_and_storage.sql`: Bật `RLS` cho toàn bộ 18 bảng và tạo chính sách cho private bucket `private-documents`.

---

## 5. Cấu trúc thư mục dự án (File Structure)

Tuân thủ nghiêm **14 nguyên tắc tổ chức code** trong `.agent/rules/code-architecture.md`: tách theo **tính năng (`features/`)**, phụ thuộc chảy 1 chiều (`Pages -> Features -> Services -> Utils`), giới hạn mỗi file **dưới 300 dòng** (tối đa 500 dòng).

```text
quan-li-cong-van/
├── Dac_ta_va_prompt_tao_app_quan_ly_cong_van.md
├── logo.jpg                                 ← Logo gốc Trường THCS Tân Hải
├── quan-ly-cong-van-plan.md                 ← File kế hoạch này
├── package.json
├── .env.example                             ← Mẫu biến môi trường (Supabase URL/Key, Gemini Key)
├── public/
│   └── images/
│       └── logo-thcs-tan-hai.jpg            ← Bản sao logo phục vụ giao diện web & sổ in
├── supabase/
│   ├── migrations/
│   │   ├── 001_init_org_and_users.sql
│   │   ├── 002_init_files_and_incoming.sql
│   │   ├── 003_init_outgoing_and_rpc.sql
│   │   ├── 004_init_notifications_and_audit.sql
│   │   └── 005_rls_policies_and_storage.sql
│   └── seed/
│       └── seed_thcs_tan_hai.ts             ← Dữ liệu mẫu Trường THCS Tân Hải + 6 tổ + tài khoản thử + kịch bản nghiệm thu
└── src/
    ├── app/                                 ← Next.js App Router (7 nhóm màn hình + API Routes)
    │   ├── (auth)/dang-nhap/page.tsx
    │   ├── (dashboard)/
    │   │   ├── layout.tsx                   ← Shell Sidebar 7 menu + Thanh nhắc việc
    │   │   ├── tong-quan/page.tsx           ← Trang chủ theo vai trò (Hiệu trưởng / Văn thư / Bộ phận)
    │   │   ├── cong-van-den/                ← Danh sách, Tiếp nhận hàng đợi, Chi tiết 2 cột
    │   │   ├── cong-van-di/                 ← Danh sách, Soạn thảo, Rà soát, Phát hành
    │   │   ├── ho-so-cho-duyet/page.tsx     ← Hàng chờ duyệt nhanh cho Hiệu trưởng / Phó Hiệu trưởng
    │   │   ├── viec-duoc-giao/              ← Danh sách việc, Xác nhận, Gia hạn, Nộp minh chứng
    │   │   ├── so-van-ban/page.tsx          ← Sổ đến, Sổ đi, Bảng theo dõi, Thống kê & Xuất Excel
    │   │   └── quan-tri/page.tsx            ← Cấu hình trường, Bộ phận (bật/tắt Đoàn), Ủy quyền, Sao lưu
    │   └── api/                             ← API phân quyền máy chủ (incoming, outgoing, tasks, files, ai, export, admin)
    ├── features/                            ← Mỗi tính năng 1 thư mục độc lập
    │   ├── auth/
    │   ├── dashboard/
    │   ├── incoming-docs/                   ← Queue upload, SHA-256 check, SplitView 2 cột, Điều 23 tracker
    │   ├── outgoing-docs/                   ← Template editor, NĐ30 rule checker, Version lock, Dispatch/Numbering
    │   ├── approvals/                       ← Phiếu chỉ đạo, Duyệt/Trả/Chuyển giao, Ủy quyền
    │   ├── tasks/                           ← Vòng đời nhiệm vụ, Gia hạn, Nộp bài, Liên kết công văn đi
    │   ├── ai-assistant/                    ← Gemini adapter, Mock adapter, Mật 2-layer guard, Prompt isolation
    │   ├── reports-books/                   ← Sổ đăng ký, Thống kê đúng hạn, Xuất Excel có khung ký nhận
    │   └── admin/                           ← Bật/tắt bộ phận, Phân vai trò, Quản lý sao lưu & kiểm tra phục hồi
    ├── components/
    │   ├── common/                          ← DataTable, FilePreviewer, StatusBadge, ConfirmDialog, Toast
    │   └── layout/                          ← AppSidebar, TopBar, NotificationBell
    ├── services/
    │   ├── supabase/                        ← client.ts, server.ts, admin.ts, storageService.ts
    │   ├── security/                        ← policyGuard.ts, confidentialityScanner.ts, auditLogService.ts
    │   └── export/                          ← docxExportService.ts, pdfExportService.ts, excelBookService.ts
    ├── hooks/                               ← useCurrentUser.ts, useNotifications.ts
    ├── utils/                               ← dateVietnam.ts, fileHash.ts, nd30FormatRules.ts
    ├── constants/                           ← roles.ts, statuses.ts, nd30Templates.ts
    └── types/                               ← database.types.ts, domain.types.ts
```

---

## 6. Lộ trình triển khai 4 Giai đoạn cuốn chiếu (Task Breakdown)

### Giai đoạn 1: Nền tảng, CSDL, Phân quyền 2 lớp & Kho tệp riêng tư

| ID | Đầu việc | Agent phụ trách | Skills áp dụng | Ưu tiên | Phụ thuộc | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1.1** | Khởi tạo dự án Next.js + Tailwind v4 + shadcn/ui + cấu trúc `features/` & tích hợp logo | `frontend-specialist` | `app-builder`, `tailwind-patterns`, `clean-code` | P0 | - | **IN:** Thư mục gốc + `logo.jpg` → **OUT:** `package.json`, `tsconfig.json`, cấu trúc thư mục chuẩn, chép `logo.jpg` vào `public/images/logo-thcs-tan-hai.jpg`, biến `.env.example` → **VERIFY:** `npm run dev` lên trang gốc không lỗi TypeScript. |
| **1.2** | Thiết kế & tạo 5 file SQL migration (18 bảng + RLS + RPC cấp số) | `database-architect` | `database-design` | P0 | 1.1 | **IN:** Schema mục 4 → **OUT:** `supabase/migrations/001..005.sql` → **VERIFY:** Chạy migration lên Supabase thành công, `schema_validator.py` đạt chuẩn. |
| **1.3** | Xây dựng Auth cá nhân, `Policy Guard` đa vai trò/ủy quyền & `Audit Log` | `security-auditor` & `backend-specialist` | `vulnerability-scanner`, `api-patterns` | P0 | 1.2 | **IN:** Supabase Auth + bảng phân quyền → **OUT:** `policyGuard.ts`, `auditLogService.ts`, trang `/dang-nhap` → **VERIFY:** Quản trị kỹ thuật không đọc được công văn; API trái quyền trả `403`. |
| **1.4** | Dựng Layout 7 menu tiếng Việt + Quản trị cơ cấu trường, quy tắc đánh số & Ủy quyền | `frontend-specialist` | `frontend-design`, `react-best-practices` | P1 | 1.3 | **IN:** Danh sách 7 menu + bảng `school_settings`, `departments`, `delegations` → **OUT:** Sidebar responsive (kèm logo trường) + `/quan-tri` (cấu hình cơ quan chủ quản, `outgoing_numbering_mode`, mẫu ký hiệu công văn đi, bật/tắt Đoàn TN, đổi tên 6 Tổ, gán ủy quyền có thời hạn) → **VERIFY:** Gạt công tắc bật/tắt Đoàn TN và đổi quy tắc đánh số cập nhật đúng hệ thống. |
| **1.5** | API lưu & truy xuất tệp riêng tư (`Signed URL` 120s + SHA-256) | `backend-specialist` | `api-patterns`, `vulnerability-scanner` | P0 | 1.2, 1.3 | **IN:** Private bucket `private-documents` → **OUT:** `/api/files/upload`, `/api/files/[id]/signed-url` → **VERIFY:** Mở link tải khi chưa chuyển giao bị `403`; mở hợp lệ ghi nhận `audit_logs`. |

### Giai đoạn 2: Quy trình Công văn đến, Trợ lý AI & Quản lý Giao việc

| ID | Đầu việc | Agent phụ trách | Skills áp dụng | Ưu tiên | Phụ thuộc | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **2.1** | Hàng đợi tiếp nhận nhiều tệp, phát hiện nghi trùng, luồng Khẩn & Mật | `backend-specialist` & `frontend-specialist` | `api-patterns`, `frontend-design` | P0 | 1.5 | **IN:** PDF/DOCX/PNG/JPG → **OUT:** Màn hình tiếp nhận nhiều tệp, kiểm tra trùng theo `sha256_hash` + số/ký hiệu/cơ quan, tách riêng danh sách Khẩn → **VERIFY:** Upload file trùng bật cảnh báo và lưu lý do; file Khẩn trình được ngay không chờ AI. |
| **2.2** | Trợ lý AI (Gemini thật + Mock AI + Thủ công) & Chốt chặn độ Mật 2 lớp | `backend-specialist` | `api-patterns`, `clean-code` | P0 | 2.1 | **IN:** Tệp đến + cấu hình `GEMINI_API_KEY` → **OUT:** `geminiAdapter.ts`, `mockAiAdapter.ts`, `confidentialityScanner.ts` → **VERIFY:** Văn bản Mật bị chặn gửi AI 100%; tắt Key vẫn dùng được Mock/Thủ công; kết quả có dẫn chiếu trang và cờ `Cần đối chiếu`. |
| **2.3** | Màn hình rà soát 2 cột (Bản gốc ↔ Phiếu trình) & theo dõi mốc Điều 23 | `frontend-specialist` | `frontend-design`, `web-design-guidelines` | P1 | 2.2 | **IN:** `document_files` + `document_extractions` → **OUT:** Giao diện chia 2 cột (`pdfjs-dist` + Form phiếu trình sửa tay + cảnh báo quá hạn trình Điều 23) → **VERIFY:** Sửa dữ liệu AI trích xuất, đánh dấu thiếu phụ lục, trình lên Hiệu trưởng thành công. |
| **2.4** | Hiệu trưởng duyệt chỉ đạo, gợi ý bộ phận theo cấu hình & lệnh Chuyển giao | `backend-specialist` & `frontend-specialist` | `api-patterns`, `frontend-design` | P0 | 2.3 | **IN:** Phiếu trình chờ duyệt → **OUT:** Màn hình `/ho-so-cho-duyet`, kiểm tra hạn nội bộ vs hạn nguồn, nút `Chuyển giao` mở quyền đọc cho bên nhận → **VERIFY:** Trước khi bấm `Chuyển giao`, bộ phận nhận thấy danh sách rỗng; sau khi bấm mới thấy việc và tệp. |
| **2.5** | Quản lý Việc được giao (nhận, tiến độ, gia hạn, nộp, bổ sung, liên kết trả lời) | `frontend-specialist` & `backend-specialist` | `frontend-design`, `api-patterns` | P0 | 2.4 | **IN:** `tasks`, `task_submissions` → **OUT:** Màn hình `/viec-duoc-giao`, luồng duyệt gia hạn, trả lại bổ sung, nút "Tạo công văn/báo cáo trả lời" liên kết hồ sơ đến → **VERIFY:** Đề nghị gia hạn chỉ đổi ngày hạn sau khi Hiệu trưởng/người giao bấm Duyệt. |

### Giai đoạn 3: Quy trình Công văn đi chuẩn Nghị định 30/2020/NĐ-CP

| ID | Đầu việc | Agent phụ trách | Skills áp dụng | Ưu tiên | Phụ thuộc | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **3.1** | Bộ 6 mẫu văn bản NĐ 30, trình soạn dự thảo & xuất DOCX/PDF | `frontend-specialist` & `backend-specialist` | `frontend-design`, `clean-code` | P1 | 1.4, 2.5 | **IN:** `document_templates` → **OUT:** Trình soạn thảo công văn đi (độc lập hoặc từ hồ sơ đến), tự định dạng `"V/v ..."`, `"Kính gửi"`, xuất DOCX (`docx`) chuẩn lề NĐ 30 → **VERIFY:** Tải file DOCX mở trong Word đúng font Times New Roman, đúng lề và quốc hiệu tiêu ngữ. |
| **3.2** | Màn hình Rà soát Nội dung & Thể thức (Luật cứng NĐ 30 + Trợ lý AI) | `backend-specialist` & `frontend-specialist` | `api-patterns`, `frontend-design` | P1 | 3.1 | **IN:** Dự thảo `outgoing_versions` → **OUT:** Bộ kiểm tra `nd30FormatRules.ts` + tách vai trò người rà nội dung và người rà thể thức, liệt kê lỗi kèm vị trí – lý do – cách sửa → **VERIFY:** Thiếu `"Kính gửi"` hoặc sai định dạng trích yếu bị chặn chuyển bước và hiện gợi ý sửa. |
| **3.3** | Quản lý phiên bản chặt (Duyệt gắn phiên bản, sửa bản duyệt tự sinh `v+1` & khóa cũ) | `backend-specialist` | `api-patterns`, `vulnerability-scanner` | P0 | 3.2 | **IN:** `outgoing_versions` trạng thái `DA_DUYET_BAN_THAO` → **OUT:** API sửa dự thảo/thay tệp/đổi phụ lục/đổi nơi nhận tự khóa phiên bản cũ (`SUPERSEDED_LOCKED`) và tạo phiên bản mới trình duyệt lại → **VERIFY:** Gọi API phát hành gắn với `version_id` cũ bị từ chối `409/403`. |
| **3.4** | Phân luồng Giấy vs Điện tử, RPC cấp số nguyên tử, Gửi lỗi & Đính chính/Thu hồi | `backend-specialist` & `database-architect` | `database-design`, `api-patterns` | P0 | 3.3 | **IN:** Bản thảo đã duyệt + RPC `issue_outgoing_document_number` → **OUT:** Màn hình tác nghiệp Văn thư tách bước Duyệt – Ký – Cấp số/Đóng dấu – Phát hành, ghi nhận gửi lỗi để gửi lại, theo dõi Đính chính/Thay thế/Thu hồi → **VERIFY:** Bấm đúp cấp số hoặc 2 tab bấm cùng lúc chỉ ra 1 số duy nhất; gửi lỗi và gửi lại không tăng số văn bản. |

### Giai đoạn 4: Tổng quan, Sổ văn bản Excel, Dữ liệu mẫu & Kiểm thử toàn diện

| ID | Đầu việc | Agent phụ trách | Skills áp dụng | Ưu tiên | Phụ thuộc | INPUT → OUTPUT → VERIFY |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **4.1** | Trang Tổng quan theo vai trò, Tìm kiếm phân quyền & Nhắc việc tùy chỉnh | `frontend-specialist` & `backend-specialist` | `frontend-design`, `react-best-practices` | P1 | 2.5, 3.4 | **IN:** Dữ liệu đến/đi/nhiệm vụ → **OUT:** `/tong-quan` (Hiệu trưởng thấy Khẩn/Chờ duyệt/Quá hạn; Bộ phận thấy Việc mới/Chờ bổ sung), tìm kiếm toàn văn lọc theo quyền, cài đặt mốc nhắc việc → **VERIFY:** Tìm kiếm bằng tài khoản Tổ chuyên môn không lộ công văn của Liên đội. |
| **4.2** | Sổ văn bản, Thống kê tỷ lệ đúng hạn & Xuất Excel có khung ký nhận | `backend-specialist` & `frontend-specialist` | `clean-code`, `frontend-design` | P1 | 4.1 | **IN:** `incoming_documents`, `outgoing_documents`, `tasks` → **OUT:** `/so-van-ban`, `excelBookService.ts` xuất Sổ đến, Sổ đi, Bảng theo dõi có chế độ in và khung ký nhận → **VERIFY:** Xuất file `.xlsx` mở bằng Excel không lỗi font tiếng Việt, đủ cột nghiệp vụ. |
| **4.3** | Bộ dữ liệu mẫu giả lập (Trường THCS Tân Hải + 6 tổ + Liên đội + kịch bản bật Đoàn TN) & Sao lưu | `database-architect` & `backend-specialist` | `database-design`, `clean-code` | P1 | 4.2 | **IN:** `seed_thcs_tan_hai.ts` → **OUT:** Tài khoản thử cho 6 vai trò, cấu hình Trường THCS Tân Hải (6 tổ + Liên đội), 1 công văn cấp trên + phụ lục mẫu giao PHT Chuyên môn + các Tổ + Liên đội, 1 công văn thử luồng Đoàn TN, 1 báo cáo trả lời đi hết quy trình, chức năng sao lưu JSON/SQL + kiểm tra phục hồi → **VERIFY:** Chạy `seed` sạch 100%, đủ kịch bản cho 4 tiêu chí nghiệm thu. |
| **4.4** | Tài liệu hướng dẫn cấu hình + Chạy bộ kiểm thử 4 Tiêu chí Nghiệm thu & Phase X | `test-engineer` & `qa-automation-engineer` | `testing-patterns`, `webapp-testing`, `security-auditor` | P0 | 4.3 | **IN:** Toàn bộ hệ thống → **OUT:** Bộ test E2E Playwright + báo cáo kết quả 4 Tiêu chí Nghiệm thu + tài liệu bàn giao tài khoản thử & giới hạn tích hợp → **VERIFY:** Toàn bộ kịch bản Nghiệm thu 1–4 và script `Phase X` đều đạt (`Pass`). |

---

## 7. Quản trị Rủi ro & Kế hoạch Dự phòng (Risks & Mitigations)

| Rủi ro | Mức độ | Biện pháp phòng ngừa & Dự phòng |
| :--- | :---: | :--- |
| **Trùng số công văn đi khi bấm đúp hoặc 2 người thao tác cùng lúc** | Cao | Khóa bản ghi bộ đếm bằng `SELECT ... FOR UPDATE` trong RPC PostgreSQL + `idempotency_key` + ràng buộc `UNIQUE(registry_year, official_symbol_normalized)`. |
| **Văn bản có dấu Mật bị gửi nhầm sang AI đám mây** | Rất cao | Chốt chặn 2 lớp: Văn thư bắt buộc chọn độ mật + máy chủ quét từ khóa/siêu dữ liệu cục bộ trước khi gửi. Chặn cứng cổng AI và hiện hướng dẫn xử lý văn thư mật. |
| **AI bóc tách sai, bịa căn cứ hoặc mất kết nối Gemini API** | Trung bình | Bọc nội dung tệp như dữ liệu nguồn cô lập, bắt buộc kèm dẫn chiếu trang/mục và nhãn `Cần đối chiếu`. Hỗ trợ chuyển ngay sang **Mock AI** hoặc **Phiếu trình thủ công** không gián đoạn công việc. |
| **Lệch cấu trúc tổ chức giữa các trường (Trường THCS Tân Hải vs trường khác)** | Thấp | Bảng `departments` cho phép bật/tắt/đổi tên linh hoạt trong Quản trị; ẩn mặc định Đoàn Thanh niên cho Trường THCS Tân Hải nhưng bật lại được ngay bằng 1 thao tác để nghiệm thu. |

---

## 8. Phase X: Danh sách kiểm tra nghiệm thu cuối cùng (Final Verification Checklist)

Sau khi hoàn thành Giai đoạn 4, bắt buộc chạy lần lượt toàn bộ các lệnh kiểm tra sau và xác nhận đạt 100% trước khi bàn giao:

```bash
# 1. Kiểm tra cú pháp, kiểu dữ liệu TypeScript và build đóng gói
npm run lint && npx tsc --noEmit && npm run build

# 2. Quét lỗ hổng bảo mật & rò rỉ khóa bí mật
python .agent/skills/vulnerability-scanner/scripts/security_scan.py .

# 3. Kiểm tra tính toàn vẹn thiết kế CSDL
python .agent/skills/database-design/scripts/schema_validator.py .

# 4. Kiểm tra trải nghiệm người dùng & khả năng tiếp cận (WCAG AA)
python .agent/skills/frontend-design/scripts/ux_audit.py .
python .agent/skills/frontend-design/scripts/accessibility_checker.py .

# 5. Chạy kiểm thử E2E trên trình duyệt thật (khi server đang chạy)
python .agent/skills/webapp-testing/scripts/playwright_runner.py http://localhost:3000 --screenshot
```

**Kiểm tra thủ công bắt buộc:**
- [ ] Không chứa mã màu tím/violet (tuân thủ `Purple Ban`).
- [ ] Toàn bộ ngày giờ hiển thị theo múi giờ Việt Nam và định dạng `dd/mm/yyyy`.
- [ ] Các tích hợp chưa có kết nối thực tế (Ký số, Trục liên thông) hiển thị rõ `"Chưa tích hợp"` kèm quy trình thủ công.
- [ ] Vượt qua trọn vẹn **Nghiệm thu 1, 2, 3, 4** trong bản đặc tả.

## ⏳ PHASE X PENDING
- Trạng thái hiện tại: **Chờ thầy phê duyệt bản kế hoạch** trước khi triển khai Giai đoạn 1.
