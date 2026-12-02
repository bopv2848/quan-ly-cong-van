-- 003_init_outgoing_and_rpc.sql
-- Cụm 4: Công văn đi, quản lý phiên bản, bộ đếm số, phát hành & RPC cấp số nguyên tử

-- 13. Hồ sơ công văn đi
CREATE TABLE IF NOT EXISTS public.outgoing_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registry_year INT NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INT,
  linked_incoming_id UUID REFERENCES public.incoming_documents(id) ON DELETE SET NULL,
  doc_type TEXT NOT NULL CHECK (
    doc_type IN ('CONG_VAN', 'QUYET_DINH', 'BAO_CAO', 'KE_HOACH', 'THONG_BAO', 'TO_TRINH')
  ),
  template_id UUID REFERENCES public.document_templates(id) ON DELETE SET NULL,
  title_summary TEXT NOT NULL,
  intended_recipients JSONB NOT NULL DEFAULT '[]'::JSONB,
  delivery_mode TEXT NOT NULL DEFAULT 'GIAY' CHECK (delivery_mode IN ('GIAY', 'DIEN_TU')),
  content_reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  format_reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approver_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  current_version_id UUID,
  approved_version_id UUID,
  workflow_status TEXT NOT NULL DEFAULT 'NHAP'
    CHECK (
      workflow_status IN (
        'NHAP',
        'CHO_RA_SOAT',
        'TRA_LAI',
        'CHO_DUYET',
        'DA_DUYET_BAN_THAO',
        'DA_KY',
        'DA_CAP_SO',
        'DA_PHAT_HANH',
        'GUI_THAT_BAI',
        'DA_LUU'
      )
    ),
  official_number INT,
  official_symbol TEXT,
  official_symbol_normalized TEXT,
  issued_date DATE,
  amendment_type TEXT NOT NULL DEFAULT 'BINH_THUONG'
    CHECK (amendment_type IN ('BINH_THUONG', 'DINH_CHINH', 'THAY_THE', 'THU_HOI')),
  related_outgoing_id UUID REFERENCES public.outgoing_documents(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_outgoing_year_symbol
  ON public.outgoing_documents (registry_year, official_symbol_normalized)
  WHERE official_symbol_normalized IS NOT NULL;

DROP TRIGGER IF EXISTS trg_outgoing_documents_updated_at ON public.outgoing_documents;
CREATE TRIGGER trg_outgoing_documents_updated_at
  BEFORE UPDATE ON public.outgoing_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. Phiên bản dự thảo công văn đi
CREATE TABLE IF NOT EXISTS public.outgoing_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outgoing_document_id UUID NOT NULL REFERENCES public.outgoing_documents(id) ON DELETE CASCADE,
  version_number INT NOT NULL CHECK (version_number >= 1),
  content_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  draft_file_id UUID REFERENCES public.document_files(id) ON DELETE SET NULL,
  appendix_file_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  recipients_snapshot JSONB NOT NULL DEFAULT '[]'::JSONB,
  content_review_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (content_review_status IN ('PENDING', 'PASSED', 'ISSUES_FOUND')),
  format_review_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (format_review_status IN ('PENDING', 'PASSED', 'ISSUES_FOUND')),
  review_findings JSONB NOT NULL DEFAULT '[]'::JSONB,
  approval_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (approval_status IN ('PENDING', 'APPROVED', 'RETURNED', 'SUPERSEDED_LOCKED')),
  approval_reason TEXT,
  approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (outgoing_document_id, version_number)
);

DROP TRIGGER IF EXISTS trg_outgoing_versions_updated_at ON public.outgoing_versions;
CREATE TRIGGER trg_outgoing_versions_updated_at
  BEFORE UPDATE ON public.outgoing_versions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.outgoing_documents
  DROP CONSTRAINT IF EXISTS fk_outgoing_current_version;
ALTER TABLE public.outgoing_documents
  ADD CONSTRAINT fk_outgoing_current_version
  FOREIGN KEY (current_version_id) REFERENCES public.outgoing_versions(id) ON DELETE SET NULL;

ALTER TABLE public.outgoing_documents
  DROP CONSTRAINT IF EXISTS fk_outgoing_approved_version;
ALTER TABLE public.outgoing_documents
  ADD CONSTRAINT fk_outgoing_approved_version
  FOREIGN KEY (approved_version_id) REFERENCES public.outgoing_versions(id) ON DELETE SET NULL;

-- 15. Bộ đếm cấp số theo năm & quy tắc trường cấu hình
CREATE TABLE IF NOT EXISTS public.document_number_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registry_year INT NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INT,
  counter_group_key TEXT NOT NULL,
  doc_type_label TEXT NOT NULL,
  symbol_pattern TEXT NOT NULL,
  last_number INT NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  external_numbering_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registry_year, counter_group_key)
);

DROP TRIGGER IF EXISTS trg_document_number_counters_updated_at ON public.document_number_counters;
CREATE TRIGGER trg_document_number_counters_updated_at
  BEFORE UPDATE ON public.document_number_counters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Khởi tạo 6 bộ đếm mặc định cho năm hiện tại (chế độ RIENG_THEO_LOAI, chuẩn NĐ 30)
INSERT INTO public.document_number_counters (registry_year, counter_group_key, doc_type_label, symbol_pattern, last_number)
VALUES
  (EXTRACT(YEAR FROM CURRENT_DATE)::INT, 'CONG_VAN', 'Công văn', '{num}/{school}', 0),
  (EXTRACT(YEAR FROM CURRENT_DATE)::INT, 'QUYET_DINH', 'Quyết định', '{num}/QĐ-{school}', 0),
  (EXTRACT(YEAR FROM CURRENT_DATE)::INT, 'BAO_CAO', 'Báo cáo', '{num}/BC-{school}', 0),
  (EXTRACT(YEAR FROM CURRENT_DATE)::INT, 'KE_HOACH', 'Kế hoạch', '{num}/KH-{school}', 0),
  (EXTRACT(YEAR FROM CURRENT_DATE)::INT, 'THONG_BAO', 'Thông báo', '{num}/TB-{school}', 0),
  (EXTRACT(YEAR FROM CURRENT_DATE)::INT, 'TO_TRINH', 'Tờ trình', '{num}/TTr-{school}', 0)
ON CONFLICT (registry_year, counter_group_key) DO NOTHING;

-- 16. Chi tiết ký, đóng dấu, phát hành & gửi lỗi
CREATE TABLE IF NOT EXISTS public.outgoing_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outgoing_document_id UUID NOT NULL REFERENCES public.outgoing_documents(id) ON DELETE CASCADE,
  approved_version_id UUID NOT NULL REFERENCES public.outgoing_versions(id) ON DELETE RESTRICT,
  signing_method TEXT NOT NULL CHECK (signing_method IN ('KY_GIAY', 'KY_SO_NGOAI_HE_THONG')),
  signed_verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  signed_at TIMESTAMPTZ,
  sealed_at TIMESTAMPTZ,
  dispatch_channel TEXT,
  dispatch_status TEXT NOT NULL DEFAULT 'CHUA_GUI'
    CHECK (dispatch_status IN ('CHUA_GUI', 'DA_GUI', 'GUI_THAT_BAI')),
  failure_reason TEXT,
  evidence_file_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  dispatched_at TIMESTAMPTZ,
  dispatched_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_outgoing_dispatches_updated_at ON public.outgoing_dispatches;
CREATE TRIGGER trg_outgoing_dispatches_updated_at
  BEFORE UPDATE ON public.outgoing_dispatches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Hàm RPC cấp số nguyên tử (chống bấm đúp, chống race condition, đệm số 0 cho 01-09)
CREATE OR REPLACE FUNCTION public.issue_outgoing_document_number(
  p_outgoing_id UUID,
  p_actor_id UUID,
  p_idempotency_key TEXT,
  p_manual_number INT DEFAULT NULL,
  p_manual_symbol TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc public.outgoing_documents%ROWTYPE;
  v_ver public.outgoing_versions%ROWTYPE;
  v_disp public.outgoing_dispatches%ROWTYPE;
  v_settings public.school_settings%ROWTYPE;
  v_counter public.document_number_counters%ROWTYPE;
  v_group_key TEXT;
  v_next_number INT;
  v_padded_num TEXT;
  v_symbol TEXT;
  v_norm_symbol TEXT;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE;
BEGIN
  -- 1. Chống lặp theo idempotency_key
  SELECT * INTO v_disp
  FROM public.outgoing_dispatches
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    SELECT * INTO v_doc FROM public.outgoing_documents WHERE id = v_disp.outgoing_document_id;
    IF v_doc.official_number IS NOT NULL THEN
      RETURN jsonb_build_object(
        'already_processed', TRUE,
        'official_number', v_doc.official_number,
        'official_symbol', v_doc.official_symbol,
        'issued_date', v_doc.issued_date
      );
    END IF;
  END IF;

  -- 2. Khóa bản ghi công văn đi
  SELECT * INTO v_doc
  FROM public.outgoing_documents
  WHERE id = p_outgoing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy hồ sơ công văn đi';
  END IF;

  IF v_doc.official_number IS NOT NULL THEN
    RETURN jsonb_build_object(
      'already_processed', TRUE,
      'official_number', v_doc.official_number,
      'official_symbol', v_doc.official_symbol,
      'issued_date', v_doc.issued_date
    );
  END IF;

  -- 3. Kiểm tra phiên bản đã duyệt hợp lệ và chưa bị khóa
  IF v_doc.approved_version_id IS NULL OR v_doc.approved_version_id <> v_doc.current_version_id THEN
    RAISE EXCEPTION 'Chỉ được cấp số cho phiên bản bản thảo mới nhất đã được duyệt';
  END IF;

  SELECT * INTO v_ver
  FROM public.outgoing_versions
  WHERE id = v_doc.approved_version_id
  FOR UPDATE;

  IF NOT FOUND OR v_ver.approval_status <> 'APPROVED' THEN
    RAISE EXCEPTION 'Phiên bản dự thảo đã bị khóa hoặc chưa được duyệt hợp lệ';
  END IF;

  -- 4. Nếu là bản giấy, bắt buộc đã xác nhận chữ ký trước khi cấp số (Điều 15 NĐ 30)
  SELECT * INTO v_disp
  FROM public.outgoing_dispatches
  WHERE outgoing_document_id = v_doc.id
    AND approved_version_id = v_doc.approved_version_id
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_doc.delivery_mode = 'GIAY' THEN
    IF NOT FOUND OR v_disp.signed_verified_by IS NULL OR v_disp.signed_at IS NULL THEN
      RAISE EXCEPTION 'Văn bản giấy chỉ được cấp số sau khi đã có chữ ký của người có thẩm quyền (Điều 15 NĐ 30)';
    END IF;
  END IF;

  -- 5. Xác định nhóm bộ đếm theo cấu hình trường
  SELECT * INTO v_settings FROM public.school_settings LIMIT 1;

  IF v_settings.outgoing_numbering_mode = 'CHUNG_HANH_CHINH_RIENG_QD' THEN
    IF v_doc.doc_type = 'QUYET_DINH' THEN
      v_group_key := 'QUYET_DINH';
    ELSE
      v_group_key := 'HANH_CHINH_CHUNG';
    END IF;
  ELSE
    v_group_key := v_doc.doc_type;
  END IF;

  -- 6. Khóa hàng bộ đếm và cấp số kế tiếp
  SELECT * INTO v_counter
  FROM public.document_number_counters
  WHERE registry_year = v_doc.registry_year
    AND counter_group_key = v_group_key
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.document_number_counters (registry_year, counter_group_key, doc_type_label, symbol_pattern, last_number)
    VALUES (
      v_doc.registry_year,
      v_group_key,
      v_group_key,
      CASE WHEN v_doc.doc_type = 'CONG_VAN' THEN '{num}/{school}' ELSE '{num}/' || v_group_key || '-{school}' END,
      0
    )
    RETURNING * INTO v_counter;
  END IF;

  IF p_manual_number IS NOT NULL THEN
    v_next_number := p_manual_number;
  ELSE
    v_next_number := v_counter.last_number + 1;
    UPDATE public.document_number_counters
    SET last_number = v_next_number
    WHERE id = v_counter.id;
  END IF;

  v_padded_num := CASE WHEN v_next_number < 10 THEN LPAD(v_next_number::TEXT, 2, '0') ELSE v_next_number::TEXT END;

  IF p_manual_symbol IS NOT NULL AND LENGTH(TRIM(p_manual_symbol)) > 0 THEN
    v_symbol := TRIM(p_manual_symbol);
  ELSE
    v_symbol := REPLACE(REPLACE(v_counter.symbol_pattern, '{num}', v_padded_num), '{school}', v_settings.school_symbol_code);
  END IF;

  v_norm_symbol := UPPER(REGEXP_REPLACE(v_symbol, '\s+', '', 'g'));

  -- 7. Cập nhật hồ sơ công văn đi
  UPDATE public.outgoing_documents
  SET
    official_number = v_next_number,
    official_symbol = v_symbol,
    official_symbol_normalized = v_norm_symbol,
    issued_date = v_today,
    workflow_status = 'DA_CAP_SO'
  WHERE id = v_doc.id;

  -- 8. Ghi nhật ký truy vết
  INSERT INTO public.audit_logs (
    actor_id,
    actor_role_snapshot,
    action_code,
    entity_type,
    entity_id,
    version_number,
    metadata
  )
  VALUES (
    p_actor_id,
    'VAN_THU',
    'ISSUE_OUTGOING_NUMBER',
    'outgoing_documents',
    v_doc.id,
    v_ver.version_number,
    jsonb_build_object(
      'official_number', v_next_number,
      'official_symbol', v_symbol,
      'issued_date', v_today,
      'counter_group_key', v_group_key
    )
  );

  RETURN jsonb_build_object(
    'already_processed', FALSE,
    'official_number', v_next_number,
    'official_symbol', v_symbol,
    'issued_date', v_today
  );
END;
$$;
