-- 005_rls_policies_and_storage.sql
-- Kích hoạt Row Level Security (RLS) trên toàn bộ 18 bảng và tạo Private Storage Bucket

-- Các hàm hỗ trợ kiểm tra quyền trong RLS
CREATE OR REPLACE FUNCTION public.user_has_role(p_user_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_role_assignments ura
    WHERE ura.user_id = p_user_id
      AND ura.is_active = TRUE
      AND ura.role_code = ANY(p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.user_can_view_business_docs(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_role_assignments ura
    WHERE ura.user_id = p_user_id
      AND ura.is_active = TRUE
      AND (
        ura.role_code <> 'ADMIN_KY_THUAT'
        OR ura.can_view_business_docs = TRUE
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.user_department_ids(p_user_id UUID)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(ARRAY_AGG(DISTINCT ura.department_id), ARRAY[]::UUID[])
  FROM public.user_role_assignments ura
  WHERE ura.user_id = p_user_id
    AND ura.is_active = TRUE
    AND ura.department_id IS NOT NULL;
$$;

-- Bật RLS cho cả 18 bảng
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incoming_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_directives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outgoing_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outgoing_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_number_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outgoing_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Cụm 1: Người dùng đã đăng nhập được đọc danh mục cơ cấu; chỉ Quản trị / Hiệu trưởng được chỉnh sửa
DROP POLICY IF EXISTS school_settings_select ON public.school_settings;
CREATE POLICY school_settings_select ON public.school_settings
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS school_settings_modify ON public.school_settings;
CREATE POLICY school_settings_modify ON public.school_settings
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']));

DROP POLICY IF EXISTS departments_select ON public.departments;
CREATE POLICY departments_select ON public.departments
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS departments_modify ON public.departments;
CREATE POLICY departments_modify ON public.departments
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']));

DROP POLICY IF EXISTS users_select ON public.users;
CREATE POLICY users_select ON public.users
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS users_modify_admin ON public.users;
CREATE POLICY users_modify_admin ON public.users
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']) OR id = auth.uid())
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']) OR id = auth.uid());

DROP POLICY IF EXISTS role_assignments_select ON public.user_role_assignments;
CREATE POLICY role_assignments_select ON public.user_role_assignments
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG'])
  );

DROP POLICY IF EXISTS role_assignments_modify ON public.user_role_assignments;
CREATE POLICY role_assignments_modify ON public.user_role_assignments
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU', 'HIEU_TRUONG']));

DROP POLICY IF EXISTS delegations_select ON public.delegations;
CREATE POLICY delegations_select ON public.delegations
  FOR SELECT TO authenticated
  USING (
    grantor_id = auth.uid()
    OR grantee_id = auth.uid()
    OR public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'VAN_THU', 'ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU'])
  );

DROP POLICY IF EXISTS delegations_modify ON public.delegations;
CREATE POLICY delegations_modify ON public.delegations
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU']));

DROP POLICY IF EXISTS templates_select ON public.document_templates;
CREATE POLICY templates_select ON public.document_templates
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS templates_modify ON public.document_templates;
CREATE POLICY templates_modify ON public.document_templates
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'QUAN_TRI_NGHIEP_VU']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'QUAN_TRI_NGHIEP_VU']));

-- Cụm 2 & 3: Nghiệm thu 1 — Khóa quyền xem hồ sơ đến & tệp nếu chưa Chuyển giao hoặc là IT Admin chưa cấp quyền nghiệp vụ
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
            )
        )
      )
    )
  );

DROP POLICY IF EXISTS incoming_docs_modify ON public.incoming_documents;
CREATE POLICY incoming_docs_modify ON public.incoming_documents
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'PHO_HIEU_TRUONG']));

DROP POLICY IF EXISTS tasks_select ON public.tasks;
CREATE POLICY tasks_select ON public.tasks
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
      OR (
        EXISTS (
          SELECT 1 FROM public.approval_directives ad
          WHERE ad.id = tasks.directive_id AND ad.dispatched_at IS NOT NULL
        )
        AND (
          lead_department_id = ANY(public.user_department_ids(auth.uid()))
          OR coordinating_department_ids && public.user_department_ids(auth.uid())
          OR auth.uid() = ANY(cc_user_ids)
          OR verifier_user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS tasks_modify ON public.tasks;
CREATE POLICY tasks_modify ON public.tasks
  FOR ALL TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU'])
      OR lead_department_id = ANY(public.user_department_ids(auth.uid()))
    )
  )
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
  );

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
                )
            )
        )
      )
    )
  );

DROP POLICY IF EXISTS document_files_insert ON public.document_files;
CREATE POLICY document_files_insert ON public.document_files
  FOR INSERT TO authenticated
  WITH CHECK (
    public.user_can_view_business_docs(auth.uid())
    AND uploaded_by = auth.uid()
  );

DROP POLICY IF EXISTS extractions_select ON public.document_extractions;
CREATE POLICY extractions_select ON public.document_extractions
  FOR SELECT TO authenticated
  USING (public.user_can_view_business_docs(auth.uid()) AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU']));

DROP POLICY IF EXISTS directives_select ON public.approval_directives;
CREATE POLICY directives_select ON public.approval_directives
  FOR SELECT TO authenticated
  USING (public.user_can_view_business_docs(auth.uid()) AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU']));

DROP POLICY IF EXISTS task_submissions_select ON public.task_submissions;
CREATE POLICY task_submissions_select ON public.task_submissions
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_submissions.task_id)
  );

-- Cụm 4: Công văn đi
DROP POLICY IF EXISTS outgoing_docs_select ON public.outgoing_documents;
CREATE POLICY outgoing_docs_select ON public.outgoing_documents
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND (
      created_by = auth.uid()
      OR content_reviewer_id = auth.uid()
      OR format_reviewer_id = auth.uid()
      OR approver_id = auth.uid()
      OR public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
    )
  );

DROP POLICY IF EXISTS outgoing_versions_select ON public.outgoing_versions;
CREATE POLICY outgoing_versions_select ON public.outgoing_versions
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND EXISTS (SELECT 1 FROM public.outgoing_documents od WHERE od.id = outgoing_versions.outgoing_document_id)
  );

DROP POLICY IF EXISTS counters_select ON public.document_number_counters;
CREATE POLICY counters_select ON public.document_number_counters
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS counters_modify ON public.document_number_counters;
CREATE POLICY counters_modify ON public.document_number_counters
  FOR ALL TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU']))
  WITH CHECK (public.user_has_role(auth.uid(), ARRAY['VAN_THU', 'HIEU_TRUONG', 'ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU']));

DROP POLICY IF EXISTS dispatches_select ON public.outgoing_dispatches;
CREATE POLICY dispatches_select ON public.outgoing_dispatches
  FOR SELECT TO authenticated
  USING (
    public.user_can_view_business_docs(auth.uid())
    AND public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'PHO_HIEU_TRUONG', 'VAN_THU', 'QUAN_TRI_NGHIEP_VU'])
  );

-- Cụm 5: Thông báo & Nhật ký
DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.user_has_role(auth.uid(), ARRAY['HIEU_TRUONG', 'VAN_THU', 'ADMIN_KY_THUAT', 'QUAN_TRI_NGHIEP_VU']));

DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- Tạo Private Bucket lưu tệp công văn riêng tư (public = false)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'private-documents',
  'private-documents',
  FALSE,
  26214400,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg'
  ]
)
ON CONFLICT (id) DO NOTHING;
