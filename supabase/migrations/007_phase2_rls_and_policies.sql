-- 007_phase2_rls_and_policies.sql
-- Bổ sung RLS policies cho thao tác INSERT/UPDATE ở Cụm 2 & 3 (kho tệp, trích xuất AI, phiếu trình, lịch sử nhiệm vụ)

DROP POLICY IF EXISTS document_files_update ON public.document_files;
CREATE POLICY document_files_update ON public.document_files
  FOR UPDATE TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      uploaded_by = auth.uid()
      OR public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG'])
    )
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
  );

DROP POLICY IF EXISTS extractions_modify ON public.document_extractions;
CREATE POLICY extractions_modify ON public.document_extractions
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
  );

DROP POLICY IF EXISTS directives_modify ON public.approval_directives;
CREATE POLICY directives_modify ON public.approval_directives
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
  );

DROP POLICY IF EXISTS task_submissions_insert ON public.task_submissions;
CREATE POLICY task_submissions_insert ON public.task_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND actor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_submissions.task_id
        AND (
          public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
          OR t.verifier_user_id = auth.uid()
          OR t.lead_department_id = ANY(public.user_department_ids(auth.uid()))
        )
    )
  );
