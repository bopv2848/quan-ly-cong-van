-- 001_init_org_and_users.sql
-- Cụm 1: Cấu hình nhà trường, cơ cấu bộ phận, người dùng, phân quyền đa vai trò, ủy quyền & mẫu văn bản NĐ 30

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. Cấu hình nhà trường
CREATE TABLE IF NOT EXISTS public.school_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_name TEXT NOT NULL DEFAULT 'Trường THCS Tân Hải',
  governing_body TEXT NOT NULL DEFAULT 'UBND XÃ TÂN HẢI',
  locality_name TEXT NOT NULL DEFAULT 'Tân Hải',
  school_symbol_code TEXT NOT NULL DEFAULT 'THCSTH',
  logo_path TEXT NOT NULL DEFAULT '/images/logo-thcs-tan-hai.jpg',
  outgoing_numbering_mode TEXT NOT NULL DEFAULT 'RIENG_THEO_LOAI'
    CHECK (outgoing_numbering_mode IN ('RIENG_THEO_LOAI', 'CHUNG_HANH_CHINH_RIENG_QD', 'HE_THONG_NGOAI')),
  working_days INT[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4, 5],
  holidays DATE[] NOT NULL DEFAULT ARRAY[]::DATE[],
  deadline_warning_days INT NOT NULL DEFAULT 2 CHECK (deadline_warning_days BETWEEN 1 AND 30),
  allow_ai_for_internal_docs BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_school_settings_updated_at ON public.school_settings;
CREATE TRIGGER trg_school_settings_updated_at
  BEFORE UPDATE ON public.school_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Danh mục bộ phận / tổ chuyên môn
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('BGH', 'VAN_THU', 'DOAN_TN', 'DOI_TNTP', 'TO_CHUYEN_MON', 'VAN_PHONG')),
  subject_scope TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_departments_updated_at ON public.departments;
CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Hồ sơ người dùng (liên kết 1-1 với auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  position_title TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Gán đa vai trò cho người dùng
CREATE TABLE IF NOT EXISTS public.user_role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role_code TEXT NOT NULL CHECK (
    role_code IN (
      'HIEU_TRUONG',
      'PHO_HIEU_TRUONG',
      'VAN_THU',
      'DAU_MOI_DOAN',
      'DAU_MOI_DOI',
      'TO_TRUONG',
      'ADMIN_KY_THUAT',
      'QUAN_TRI_NGHIEP_VU'
    )
  ),
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  assigned_domain TEXT,
  can_view_business_docs BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_role_dept
  ON public.user_role_assignments (user_id, role_code, COALESCE(department_id, '00000000-0000-0000-0000-000000000000'::UUID));

DROP TRIGGER IF EXISTS trg_user_role_assignments_updated_at ON public.user_role_assignments;
CREATE TRIGGER trg_user_role_assignments_updated_at
  BEFORE UPDATE ON public.user_role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Ủy quyền có thời hạn & căn cứ phân công
CREATE TABLE IF NOT EXISTS public.delegations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grantor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  grantee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('DUYET_CHI_DAO', 'KY_THAY_VAN_BAN')),
  domain_filter TEXT,
  basis_document_number TEXT NOT NULL,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (valid_until > valid_from),
  CHECK (grantor_id <> grantee_id)
);

DROP TRIGGER IF EXISTS trg_delegations_updated_at ON public.delegations;
CREATE TRIGGER trg_delegations_updated_at
  BEFORE UPDATE ON public.delegations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Mẫu văn bản hành chính chuẩn Nghị định 30/2020/NĐ-CP
CREATE TABLE IF NOT EXISTS public.document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type TEXT NOT NULL UNIQUE CHECK (
    doc_type IN ('CONG_VAN', 'QUYET_DINH', 'BAO_CAO', 'KE_HOACH', 'THONG_BAO', 'TO_TRINH')
  ),
  display_name TEXT NOT NULL,
  symbol_prefix TEXT NOT NULL DEFAULT '',
  required_fields JSONB NOT NULL DEFAULT '[]'::JSONB,
  page_spec JSONB NOT NULL DEFAULT '{"paper":"A4","font":"Times New Roman","fontSizePt":13,"marginMm":{"top":20,"bottom":20,"left":30,"right":15}}'::JSONB,
  body_template TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_document_templates_updated_at ON public.document_templates;
CREATE TRIGGER trg_document_templates_updated_at
  BEFORE UPDATE ON public.document_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Dữ liệu khởi tạo mặc định cho Trường THCS Tân Hải
INSERT INTO public.school_settings (
  id,
  school_name,
  governing_body,
  locality_name,
  school_symbol_code,
  logo_path,
  outgoing_numbering_mode
)
VALUES (
  '00000000-0000-0000-0000-000000000001'::UUID,
  'Trường THCS Tân Hải',
  'UBND XÃ TÂN HẢI',
  'Tân Hải',
  'THCSTH',
  '/images/logo-thcs-tan-hai.jpg',
  'RIENG_THEO_LOAI'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.departments (code, name, type, subject_scope, is_active, sort_order)
VALUES
  ('BGH', 'Ban Giám hiệu', 'BGH', 'Chỉ đạo chung, điều hành toàn trường', TRUE, 1),
  ('VAN_THU', 'Văn thư', 'VAN_THU', 'Tiếp nhận, đăng ký, trình, phát hành và lưu trữ văn bản', TRUE, 2),
  ('DOI_TNTP', 'Liên đội (Đội TNTP)', 'DOI_TNTP', 'Công tác Đội, phong trào thiếu nhi, sinh hoạt dưới cờ', TRUE, 3),
  ('DOAN_TN', 'Đoàn Thanh niên', 'DOAN_TN', 'Công tác Đoàn, Chi đoàn giáo viên, hoạt động thanh niên', FALSE, 4),
  ('TO_TOAN_TIN', 'Tổ Toán - Tin', 'TO_CHUYEN_MON', 'Toán học, Tin học', TRUE, 5),
  ('TO_KHTN_CN', 'Tổ KHTN - Công Nghệ', 'TO_CHUYEN_MON', 'Khoa học Tự nhiên (Vật lý, Hóa học, Sinh học), Công nghệ', TRUE, 6),
  ('TO_NGU_VAN', 'Tổ Ngữ Văn', 'TO_CHUYEN_MON', 'Ngữ văn, GDCD (Giáo dục công dân)', TRUE, 7),
  ('TO_SU_DIA_NT', 'Tổ Sử - Địa - Nghệ Thuật', 'TO_CHUYEN_MON', 'Lịch sử và Địa lý, Nghệ thuật (Âm nhạc, Mỹ thuật)', TRUE, 8),
  ('TO_TA_TD', 'Tổ Tiếng Anh - Thể Dục', 'TO_CHUYEN_MON', 'Tiếng Anh, Giáo dục thể chất (Thể dục)', TRUE, 9),
  ('TO_VAN_PHONG', 'Tổ Văn Phòng', 'VAN_PHONG', 'Hành chính, Kế toán/Tài vụ, Thư viện, Thiết bị, Y tế học đường, Bảo vệ/Phục vụ', TRUE, 10)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.document_templates (doc_type, display_name, symbol_prefix, required_fields, body_template)
VALUES
  (
    'CONG_VAN',
    'Công văn',
    '',
    '["governing_body","school_name","locality_name","title_summary_vv","kinh_gui","body","signer_block","recipients"]'::JSONB,
    'V/v ...\n\nKính gửi: ...\n\nThực hiện ...'
  ),
  (
    'QUYET_DINH',
    'Quyết định',
    'QĐ',
    '["governing_body","school_name","locality_name","doc_title","legal_bases","articles","signer_block","recipients"]'::JSONB,
    'QUYẾT ĐỊNH\nVề việc ...\n\nHIỆU TRƯỞNG TRƯỜNG THCS TÂN HẢI\n\nCăn cứ ...\n\nQUYẾT ĐỊNH:\nĐiều 1. ...'
  ),
  (
    'BAO_CAO',
    'Báo cáo',
    'BC',
    '["governing_body","school_name","locality_name","doc_title","kinh_gui","body","signer_block","recipients"]'::JSONB,
    'BÁO CÁO\n...\n\nKính gửi: ...\n\nI. ĐẶC ĐIỂM TÌNH HÌNH\nII. KẾT QUẢ THỰC HIỆN'
  ),
  (
    'KE_HOACH',
    'Kế hoạch',
    'KH',
    '["governing_body","school_name","locality_name","doc_title","purpose","timeline","assignments","signer_block","recipients"]'::JSONB,
    'KẾ HOẠCH\n...\n\nI. MỤC ĐÍCH, YÊU CẦU\nII. NỘI DUNG VÀ THỜI GIAN THỰC HIỆN\nIII. TỔ CHỨC THỰC HIỆN'
  ),
  (
    'THONG_BAO',
    'Thông báo',
    'TB',
    '["governing_body","school_name","locality_name","doc_title","body","signer_block","recipients"]'::JSONB,
    'THÔNG BÁO\nVề việc ...\n\n...'
  ),
  (
    'TO_TRINH',
    'Tờ trình',
    'TTr',
    '["governing_body","school_name","locality_name","doc_title","kinh_gui","body","proposal","signer_block","recipients"]'::JSONB,
    'TỜ TRÌNH\nVề việc ...\n\nKính gửi: ...\n\nI. SỰ CẦN THIẾT\nII. NỘI DUNG ĐỀ XUẤT'
  )
ON CONFLICT (doc_type) DO NOTHING;
