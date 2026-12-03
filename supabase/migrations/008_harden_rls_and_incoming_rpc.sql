-- 008_harden_rls_and_incoming_rpc.sql
-- Vá bảo mật RLS trên Supabase, sửa lỗi 403 xem tệp minh chứng của bộ phận/người kiểm tra,
-- và bổ sung hàm RPC cấp Số đến nguyên tử chống tranh chấp đồng thời (race condition).

-- 1. Cho phép người kiểm tra (verifier_user_id) xem công văn đến đã chuyển giao
DROP POLICY IF EXISTS incoming_docs_select ON public.incoming_documents;
CREATE POLICY incoming_docs_select ON public.incoming_documents
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
      OR (
        workflow_status IN ('DA_CHUYEN_GIAO', 'DANG_THUC_HIEN', 'HOAN_THANH')
        AND EXISTS (
          SELECT 1 FROM public.tasks t
          WHERE t.incoming_document_id = incoming_documents.id
            AND (
              t.lead_department_id = ANY(public.user_department_ids(auth.uid()))
              OR t.coordinating_department_ids && public.user_department_ids(auth.uid())
              OR auth.uid() = ANY(t.cc_user_ids)
              OR t.verifier_user_id = auth.uid()
            )
        )
      )
    )
  );

-- 2. Siết incoming_docs_modify với điều kiện user_can_view_business_docs và đồng bộ QUAN_TRI_NGHIEP_VU
DROP POLICY IF EXISTS incoming_docs_modify ON public.incoming_documents;
CREATE POLICY incoming_docs_modify ON public.incoming_documents
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'QUAN_TRI_NGHIEP_VU'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'QUAN_TRI_NGHIEP_VU'])
  );

-- 3. Mở quyền đọc approval_directives sau khi đã chuyển giao (dispatched_at IS NOT NULL)
-- cho bộ phận chủ trì, phối hợp, CC và người kiểm tra liên quan
DROP POLICY IF EXISTS directives_select ON public.approval_directives;
CREATE POLICY directives_select ON public.approval_directives
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
      OR (
        dispatched_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.tasks t
          WHERE t.directive_id = approval_directives.id
            AND (
              t.lead_department_id = ANY(public.user_department_ids(auth.uid()))
              OR t.coordinating_department_ids && public.user_department_ids(auth.uid())
              OR auth.uid() = ANY(t.cc_user_ids)
              OR t.verifier_user_id = auth.uid()
            )
        )
      )
    )
  );

-- 4. Tách quyền sửa/xóa phiếu chỉ đạo: chỉ Hiệu trưởng / Phó Hiệu trưởng;
-- Văn thư / Quản trị nghiệp vụ chỉ được tạo phiếu trình chưa duyệt
DROP POLICY IF EXISTS directives_modify ON public.approval_directives;
CREATE POLICY directives_modify ON public.approval_directives
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG'])
  );

DROP POLICY IF EXISTS directives_insert_clerk ON public.approval_directives;
CREATE POLICY directives_insert_clerk ON public.approval_directives
  FOR INSERT TO authenticated
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
    AND submitted_by = auth.uid()
    AND approved_by IS NULL
    AND approved_at IS NULL
    AND dispatched_at IS NULL
  );

-- 5. Sửa document_files_select: thêm verifier_user_id cho công văn đến và thêm nhánh owner_entity_type = 'tasks'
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
    )
  );

-- 6. Siết chặt document_files_update: không cho người tải lên tự sửa owner_entity_id hoặc hạ độ mật
DROP POLICY IF EXISTS document_files_update ON public.document_files;
CREATE POLICY document_files_update ON public.document_files
  FOR UPDATE TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'QUAN_TRI_NGHIEP_VU'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'QUAN_TRI_NGHIEP_VU'])
  );

-- 7. Siết users_modify_admin: chặn người dùng tự xóa bản ghi public.users hoặc tự sửa cờ must_change_password
DROP POLICY IF EXISTS users_modify_admin ON public.users;
CREATE POLICY users_modify_admin ON public.users
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']));

-- 8. Siết tasks_modify: chỉ Hiệu trưởng, Phó Hiệu trưởng, Văn thư được sửa/xóa trực tiếp qua RLS
-- (Thao tác cập nhật của Tổ trưởng/đầu mối đi qua API Route với SERVICE_ROLE_KEY sau khi kiểm tra quyền)
DROP POLICY IF EXISTS tasks_modify ON public.tasks;
CREATE POLICY tasks_modify ON public.tasks
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
  );

-- 9. Hàm RPC cấp Số đến nguyên tử theo năm (chống race condition khi tiếp nhận/trình đồng thời)
CREATE OR REPLACE FUNCTION public.allocate_incoming_number(
  p_year INT DEFAULT EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::INT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last INT;
  v_max_existing INT;
  v_next INT;
BEGIN
  SELECT COALESCE(MAX(incoming_number), 0)
  INTO v_max_existing
  FROM public.incoming_documents
  WHERE registry_year = p_year
    AND incoming_number IS NOT NULL;

  INSERT INTO public.document_number_counters (
    registry_year,
    counter_group_key,
    doc_type_label,
    symbol_pattern,
    last_number
  )
  VALUES (
    p_year,
    'SO_DEN',
    'Sổ công văn đến',
    '{num}',
    v_max_existing
  )
  ON CONFLICT (registry_year, counter_group_key) DO NOTHING;

  SELECT last_number
  INTO v_last
  FROM public.document_number_counters
  WHERE registry_year = p_year
    AND counter_group_key = 'SO_DEN'
  FOR UPDATE;

  SELECT COALESCE(MAX(incoming_number), 0)
  INTO v_max_existing
  FROM public.incoming_documents
  WHERE registry_year = p_year
    AND incoming_number IS NOT NULL;

  v_next := GREATEST(COALESCE(v_last, 0), v_max_existing) + 1;

  UPDATE public.document_number_counters
  SET last_number = v_next
  WHERE registry_year = p_year
    AND counter_group_key = 'SO_DEN';

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.allocate_incoming_number(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.allocate_incoming_number(INT) TO service_role;
