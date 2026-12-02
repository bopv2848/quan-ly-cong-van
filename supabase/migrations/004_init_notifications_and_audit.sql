-- 004_init_notifications_and_audit.sql
-- Cụm 5: Thông báo nhắc việc, nhật ký truy vết (INSERT-only) & chỉ mục tối ưu truy vấn

-- 17. Thông báo nhắc việc trong ứng dụng
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (
    type IN ('HO_SO_KHAN', 'VIEC_MOI', 'SAP_DEN_HAN', 'QUA_HAN', 'BI_TRA_LAI')
  ),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  channel_adapter TEXT NOT NULL DEFAULT 'IN_APP' CHECK (channel_adapter IN ('IN_APP', 'EMAIL', 'ZALO_OA')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_notifications_updated_at ON public.notifications;
CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 18. Nhật ký hệ thống bất biến (INSERT-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role_snapshot TEXT NOT NULL DEFAULT 'SYSTEM',
  action_code TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  version_number INT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Nhật ký hệ thống (audit_logs) chỉ cho phép thêm mới, không được phép sửa hoặc xóa';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Chỉ mục (Indexes) tối ưu hiệu năng truy vấn
CREATE INDEX IF NOT EXISTS idx_user_role_assignments_user ON public.user_role_assignments(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_delegations_grantee_active ON public.delegations(grantee_id, is_revoked, valid_from, valid_until);
CREATE INDEX IF NOT EXISTS idx_document_files_sha256 ON public.document_files(sha256_hash);
CREATE INDEX IF NOT EXISTS idx_document_files_owner ON public.document_files(owner_entity_type, owner_entity_id);
CREATE INDEX IF NOT EXISTS idx_incoming_docs_year_status ON public.incoming_documents(registry_year, workflow_status);
CREATE INDEX IF NOT EXISTS idx_incoming_docs_urgency ON public.incoming_documents(urgency_level, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_lead_dept_status ON public.tasks(lead_department_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_deadlines ON public.tasks(internal_deadline_date, status);
CREATE INDEX IF NOT EXISTS idx_outgoing_docs_year_status ON public.outgoing_documents(registry_year, workflow_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id, created_at DESC);
