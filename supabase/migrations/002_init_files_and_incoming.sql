-- 002_init_files_and_incoming.sql
-- Cụm 2 & 3: Kho tệp riêng tư, công văn đến, kết quả đọc AI/OCR, phiếu chỉ đạo & giao việc

-- 7. Kho tệp riêng tư
CREATE TABLE IF NOT EXISTS public.document_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_path TEXT NOT NULL UNIQUE,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0),
  sha256_hash TEXT NOT NULL,
  page_count INT,
  confidentiality_level TEXT NOT NULL DEFAULT 'THUONG'
    CHECK (confidentiality_level IN ('THUONG', 'MAT', 'TOI_MAT', 'TUYET_MAT')),
  is_scanned BOOLEAN NOT NULL DEFAULT FALSE,
  scan_quality_flag TEXT,
  owner_entity_type TEXT,
  owner_entity_id UUID,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_document_files_updated_at ON public.document_files;
CREATE TRIGGER trg_document_files_updated_at
  BEFORE UPDATE ON public.document_files
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Hồ sơ công văn đến
CREATE TABLE IF NOT EXISTS public.incoming_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registry_year INT NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INT,
  incoming_number INT,
  official_symbol TEXT,
  issuing_agency TEXT NOT NULL,
  issued_date DATE,
  doc_type TEXT NOT NULL DEFAULT 'CONG_VAN',
  summary TEXT NOT NULL,
  urgency_level TEXT NOT NULL DEFAULT 'THUONG'
    CHECK (urgency_level IN ('THUONG', 'KHAN', 'THUONG_KHAN', 'HOA_TOC')),
  confidentiality_level TEXT NOT NULL DEFAULT 'THUONG'
    CHECK (confidentiality_level IN ('THUONG', 'MAT', 'TOI_MAT', 'TUYET_MAT')),
  is_ai_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  receive_channel TEXT NOT NULL DEFAULT 'GIAY'
    CHECK (receive_channel IN ('GIAY', 'EMAIL', 'TRUC_LIEN_THONG_THU_CONG')),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sender_verification_status TEXT NOT NULL DEFAULT 'DA_KIEM_TRA'
    CHECK (sender_verification_status IN ('CHO_KIEM_TRA', 'DA_KIEM_TRA', 'DA_XAC_NHAN_NOI_GUI')),
  duplicate_suspected_of_id UUID REFERENCES public.incoming_documents(id) ON DELETE SET NULL,
  duplicate_resolution_reason TEXT,
  missing_appendix_flag BOOLEAN NOT NULL DEFAULT FALSE,
  source_deadline_text TEXT,
  source_deadline_date DATE,
  primary_file_id UUID REFERENCES public.document_files(id) ON DELETE SET NULL,
  appendix_file_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  workflow_status TEXT NOT NULL DEFAULT 'HANG_DOI'
    CHECK (
      workflow_status IN (
        'HANG_DOI',
        'DA_DANG_KY',
        'CHO_DUYET',
        'YEU_CAU_BO_SUNG',
        'DA_DUYET',
        'DA_CHUYEN_GIAO',
        'DANG_THUC_HIEN',
        'HOAN_THANH',
        'CHI_DE_BIET_KET_THUC'
      )
    ),
  registered_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_incoming_year_number
  ON public.incoming_documents (registry_year, incoming_number)
  WHERE incoming_number IS NOT NULL;

DROP TRIGGER IF EXISTS trg_incoming_documents_updated_at ON public.incoming_documents;
CREATE TRIGGER trg_incoming_documents_updated_at
  BEFORE UPDATE ON public.incoming_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Kết quả trích xuất OCR / Trợ lý AI / Thủ công
CREATE TABLE IF NOT EXISTS public.document_extractions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incoming_document_id UUID NOT NULL REFERENCES public.incoming_documents(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('GEMINI', 'MOCK', 'MANUAL')),
  raw_text_by_page JSONB NOT NULL DEFAULT '[]'::JSONB,
  structured_payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  has_unverified_flags BOOLEAN NOT NULL DEFAULT TRUE,
  is_confirmed_by_clerk BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_document_extractions_updated_at ON public.document_extractions;
CREATE TRIGGER trg_document_extractions_updated_at
  BEFORE UPDATE ON public.document_extractions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. Phiếu trình & Chỉ đạo duyệt xử lý
CREATE TABLE IF NOT EXISTS public.approval_directives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incoming_document_id UUID NOT NULL REFERENCES public.incoming_documents(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_present_at TIMESTAMPTZ,
  is_late_presentation BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  delegation_id UUID REFERENCES public.delegations(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  directive_content TEXT,
  is_for_info_only BOOLEAN NOT NULL DEFAULT FALSE,
  return_reason TEXT,
  dispatched_at TIMESTAMPTZ,
  dispatched_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_approval_directives_updated_at ON public.approval_directives;
CREATE TRIGGER trg_approval_directives_updated_at
  BEFORE UPDATE ON public.approval_directives
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Nhiệm vụ giao cho bộ phận (chỉ mở quyền đọc sau lệnh Chuyển giao)
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incoming_document_id UUID NOT NULL REFERENCES public.incoming_documents(id) ON DELETE CASCADE,
  directive_id UUID NOT NULL REFERENCES public.approval_directives(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  assignment_reason TEXT,
  lead_department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  coordinating_department_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  cc_user_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  verifier_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  external_deadline_date DATE,
  internal_deadline_date DATE NOT NULL,
  required_deliverable TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DA_CHUYEN'
    CHECK (
      status IN (
        'DA_CHUYEN',
        'DA_XAC_NHAN_NHAN',
        'DANG_LAM',
        'DE_NGHI_GIA_HAN',
        'DA_NOP',
        'YEU_CAU_BO_SUNG',
        'HOAN_THANH'
      )
    ),
  acknowledged_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Lịch sử nộp sản phẩm, gia hạn, yêu cầu bổ sung
CREATE TABLE IF NOT EXISTS public.task_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (
    action_type IN (
      'NOP_KET_QUA',
      'DE_NGHI_GIA_HAN',
      'DUYET_GIA_HAN',
      'TU_CHOI_GIA_HAN',
      'YEU_CAU_BO_SUNG',
      'XAC_NHAN_HOAN_THANH'
    )
  ),
  note TEXT,
  requested_new_deadline DATE,
  attachment_file_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  actor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_task_submissions_updated_at ON public.task_submissions;
CREATE TRIGGER trg_task_submissions_updated_at
  BEFORE UPDATE ON public.task_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
