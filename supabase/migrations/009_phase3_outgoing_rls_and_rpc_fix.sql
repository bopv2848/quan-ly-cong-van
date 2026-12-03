-- 009_phase3_outgoing_rls_and_rpc_fix.sql
-- Bổ sung liên kết nhiệm vụ & khóa idempotency cho công văn đi,
-- vá hàm RPC cấp số nguyên tử (REVOKE PUBLIC, sửa ký hiệu CHUNG_HANH_CHINH_RIENG_QD, kiểm tra HE_THONG_NGOAI),
-- và bổ sung RLS đầy đủ cho Cụm 4 + document_files_select nhánh outgoing_documents.

-- 1. Bổ sung cột liên kết nhiệm vụ và khóa chống bấm đúp cấp số
ALTER TABLE public.outgoing_documents
  ADD COLUMN IF NOT EXISTS linked_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS numbering_idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_outgoing_numbering_idempotency
  ON public.outgoing_documents (numbering_idempotency_key)
  WHERE numbering_idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_outgoing_linked_task
  ON public.outgoing_documents (linked_task_id);

-- 2. Vá và thay thế hàm RPC cấp số nguyên tử công văn đi
DROP FUNCTION IF EXISTS public.issue_outgoing_document_number(UUID, UUID, TEXT, INT, TEXT);
DROP FUNCTION IF EXISTS public.issue_outgoing_document_number(UUID, UUID, TEXT, INT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.issue_outgoing_document_number(
  p_outgoing_id UUID,
  p_actor_id UUID,
  p_idempotency_key TEXT,
  p_manual_number INT DEFAULT NULL,
  p_manual_symbol TEXT DEFAULT NULL,
  p_actor_role_snapshot TEXT DEFAULT 'VAN_THU'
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
  v_symbol_pattern TEXT;
  v_next_number INT;
  v_padded_num TEXT;
  v_symbol TEXT;
  v_norm_symbol TEXT;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE;
  v_role_snapshot TEXT := COALESCE(NULLIF(TRIM(p_actor_role_snapshot), ''), 'VAN_THU');
BEGIN
  IF p_idempotency_key IS NULL OR LENGTH(TRIM(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Thiếu khóa idempotency chống bấm đúp khi cấp số';
  END IF;

  -- 1. Chống lặp theo numbering_idempotency_key trên outgoing_documents
  SELECT * INTO v_doc
  FROM public.outgoing_documents
  WHERE numbering_idempotency_key = p_idempotency_key;

  IF FOUND AND v_doc.official_number IS NOT NULL THEN
    RETURN jsonb_build_object(
      'already_processed', TRUE,
      'official_number', v_doc.official_number,
      'official_symbol', v_doc.official_symbol,
      'issued_date', v_doc.issued_date
    );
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

  -- 4. Kiểm tra chữ ký theo luồng Giấy vs Điện tử
  SELECT * INTO v_disp
  FROM public.outgoing_dispatches
  WHERE outgoing_document_id = v_doc.id
    AND approved_version_id = v_doc.approved_version_id
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_doc.delivery_mode = 'GIAY' THEN
    IF v_doc.workflow_status <> 'DA_KY' OR NOT FOUND OR v_disp.signed_verified_by IS NULL OR v_disp.signed_at IS NULL THEN
      RAISE EXCEPTION 'Văn bản giấy chỉ được cấp số sau khi đã có chữ ký của người có thẩm quyền (Điều 15 NĐ 30)';
    END IF;
  ELSE
    IF v_doc.workflow_status NOT IN ('DA_DUYET_BAN_THAO', 'DA_KY') THEN
      RAISE EXCEPTION 'Văn bản điện tử chỉ được cấp số sau khi đã duyệt bản thảo hoặc đã ký ban hành';
    END IF;
  END IF;

  -- 5. Xác định nhóm bộ đếm & mẫu ký hiệu chuẩn NĐ 30 theo cấu hình trường
  SELECT * INTO v_settings FROM public.school_settings LIMIT 1;

  v_symbol_pattern := CASE v_doc.doc_type
    WHEN 'CONG_VAN' THEN '{num}/{school}'
    WHEN 'QUYET_DINH' THEN '{num}/QĐ-{school}'
    WHEN 'BAO_CAO' THEN '{num}/BC-{school}'
    WHEN 'KE_HOACH' THEN '{num}/KH-{school}'
    WHEN 'THONG_BAO' THEN '{num}/TB-{school}'
    WHEN 'TO_TRINH' THEN '{num}/TTr-{school}'
    ELSE '{num}/{school}'
  END;

  IF v_settings.outgoing_numbering_mode = 'CHUNG_HANH_CHINH_RIENG_QD' THEN
    IF v_doc.doc_type = 'QUYET_DINH' THEN
      v_group_key := 'QUYET_DINH';
    ELSE
      v_group_key := 'HANH_CHINH_CHUNG';
    END IF;
  ELSE
    v_group_key := v_doc.doc_type;
  END IF;

  -- 6. Khóa hàng bộ đếm theo năm và nhóm
  INSERT INTO public.document_number_counters (
    registry_year,
    counter_group_key,
    doc_type_label,
    symbol_pattern,
    last_number
  )
  VALUES (
    v_doc.registry_year,
    v_group_key,
    CASE WHEN v_group_key = 'HANH_CHINH_CHUNG' THEN 'Hành chính chung' ELSE v_group_key END,
    v_symbol_pattern,
    0
  )
  ON CONFLICT (registry_year, counter_group_key) DO NOTHING;

  SELECT * INTO v_counter
  FROM public.document_number_counters
  WHERE registry_year = v_doc.registry_year
    AND counter_group_key = v_group_key
  FOR UPDATE;

  IF v_settings.outgoing_numbering_mode = 'HE_THONG_NGOAI' OR v_counter.external_numbering_mode = TRUE THEN
    IF p_manual_number IS NULL OR p_manual_number < 1 THEN
      RAISE EXCEPTION 'Trường đang bật chế độ nhập số từ hệ thống ngoài; vui lòng nhập số văn bản hợp lệ';
    END IF;
    v_next_number := p_manual_number;
  ELSIF p_manual_number IS NOT NULL THEN
    IF p_manual_number < 1 THEN
      RAISE EXCEPTION 'Số văn bản phải lớn hơn hoặc bằng 1';
    END IF;
    v_next_number := p_manual_number;
  ELSE
    v_next_number := v_counter.last_number + 1;
    UPDATE public.document_number_counters
    SET last_number = v_next_number
    WHERE id = v_counter.id;
  END IF;

  -- Chuẩn NĐ 30: số nhỏ hơn 10 đệm số 0 đứng trước (01-09)
  v_padded_num := CASE WHEN v_next_number < 10 THEN LPAD(v_next_number::TEXT, 2, '0') ELSE v_next_number::TEXT END;

  IF p_manual_symbol IS NOT NULL AND LENGTH(TRIM(p_manual_symbol)) > 0 THEN
    v_symbol := TRIM(p_manual_symbol);
  ELSIF v_settings.outgoing_numbering_mode = 'CHUNG_HANH_CHINH_RIENG_QD' THEN
    -- Dùng chung dãy số nhưng ký hiệu vẫn đúng viết tắt của từng loại văn bản
    v_symbol := REPLACE(REPLACE(v_symbol_pattern, '{num}', v_padded_num), '{school}', v_settings.school_symbol_code);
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
    workflow_status = 'DA_CAP_SO',
    numbering_idempotency_key = p_idempotency_key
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
    v_role_snapshot,
    'ISSUE_OUTGOING_NUMBER',
    'outgoing_documents',
    v_doc.id,
    v_ver.version_number,
    jsonb_build_object(
      'official_number', v_next_number,
      'official_symbol', v_symbol,
      'issued_date', v_today,
      'counter_group_key', v_group_key,
      'numbering_mode', v_settings.outgoing_numbering_mode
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

REVOKE ALL ON FUNCTION public.issue_outgoing_document_number(UUID, UUID, TEXT, INT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_outgoing_document_number(UUID, UUID, TEXT, INT, TEXT, TEXT) TO service_role;

-- 3. Bổ sung RLS cho Cụm 4 (outgoing_documents, outgoing_versions, outgoing_dispatches)
DROP POLICY IF EXISTS outgoing_docs_insert ON public.outgoing_documents;
CREATE POLICY outgoing_docs_insert ON public.outgoing_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS outgoing_docs_update ON public.outgoing_documents;
CREATE POLICY outgoing_docs_update ON public.outgoing_documents
  FOR UPDATE TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      created_by = auth.uid()
      OR content_reviewer_id = auth.uid()
      OR format_reviewer_id = auth.uid()
      OR approver_id = auth.uid()
      OR public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
    )
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
  );

DROP POLICY IF EXISTS outgoing_versions_insert ON public.outgoing_versions;
CREATE POLICY outgoing_versions_insert ON public.outgoing_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.outgoing_documents od
      WHERE od.id = outgoing_versions.outgoing_document_id
        AND (
          od.created_by = auth.uid()
          OR public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
        )
    )
  );

DROP POLICY IF EXISTS outgoing_versions_update ON public.outgoing_versions;
CREATE POLICY outgoing_versions_update ON public.outgoing_versions
  FOR UPDATE TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.outgoing_documents od
      WHERE od.id = outgoing_versions.outgoing_document_id
        AND (
          od.created_by = auth.uid()
          OR od.content_reviewer_id = auth.uid()
          OR od.format_reviewer_id = auth.uid()
          OR od.approver_id = auth.uid()
          OR public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
        )
    )
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
  );

DROP POLICY IF EXISTS dispatches_select ON public.outgoing_dispatches;
CREATE POLICY dispatches_select ON public.outgoing_dispatches
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
      OR EXISTS (
        SELECT 1 FROM public.outgoing_documents od
        WHERE od.id = outgoing_dispatches.outgoing_document_id
          AND (
            od.created_by = auth.uid()
            OR od.content_reviewer_id = auth.uid()
            OR od.format_reviewer_id = auth.uid()
            OR od.approver_id = auth.uid()
          )
      )
    )
  );

DROP POLICY IF EXISTS dispatches_modify ON public.outgoing_dispatches;
CREATE POLICY dispatches_modify ON public.outgoing_dispatches
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
  );

-- 4. Cập nhật document_files_select bổ sung nhánh owner_entity_type = 'outgoing_documents'
DROP POLICY IF EXISTS document_files_select ON public.document_files;
CREATE POLICY document_files_select ON public.document_files
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      uploaded_by = auth.uid()
      OR public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
      OR (
        owner_entity_type = 'incoming_documents'
        AND EXISTS (
          SELECT 1 FROM public.incoming_documents inc
          WHERE inc.id = document_files.owner_entity_id
            AND inc.workflow_status IN ('DA_CHUYEN_GIAO', 'DANG_THUC_HIEN', 'HOAN_THANH')
            AND EXISTS (
              SELECT 1 FROM public.tasks t
              WHERE t.incoming_document_id = inc.id
                AND (
                  t.lead_department_id = ANY(public.user_department_ids(auth.uid()))
                  OR t.coordinating_department_ids && public.user_department_ids(auth.uid())
                  OR auth.uid() = ANY(t.cc_user_ids)
                  OR t.verifier_user_id = auth.uid()
                )
            )
        )
      )
      OR (
        owner_entity_type = 'tasks'
        AND EXISTS (
          SELECT 1 FROM public.tasks t
          JOIN public.approval_directives ad ON ad.id = t.directive_id
          WHERE t.id = document_files.owner_entity_id
            AND ad.dispatched_at IS NOT NULL
            AND (
              t.lead_department_id = ANY(public.user_department_ids(auth.uid()))
              OR t.coordinating_department_ids && public.user_department_ids(auth.uid())
              OR auth.uid() = ANY(t.cc_user_ids)
              OR t.verifier_user_id = auth.uid()
            )
        )
      )
      OR (
        owner_entity_type = 'outgoing_documents'
        AND EXISTS (
          SELECT 1 FROM public.outgoing_documents od
          WHERE od.id = document_files.owner_entity_id
            AND (
              od.created_by = auth.uid()
              OR od.content_reviewer_id = auth.uid()
              OR od.format_reviewer_id = auth.uid()
              OR od.approver_id = auth.uid()
            )
        )
      )
    )
  );
