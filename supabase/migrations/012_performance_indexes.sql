-- 012_performance_indexes.sql
-- Bổ sung chỉ mục (Database Indexes) tăng tốc truy vấn SSR và API trên bảng công văn, nhiệm vụ, trích xuất AI

CREATE INDEX IF NOT EXISTS idx_incoming_docs_year_received
  ON public.incoming_documents(registry_year, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_tasks_incoming_doc
  ON public.tasks(incoming_document_id, created_at);

CREATE INDEX IF NOT EXISTS idx_document_extractions_doc_created
  ON public.document_extractions(incoming_document_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_approval_directives_doc_created
  ON public.approval_directives(incoming_document_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_outgoing_docs_updated_at
  ON public.outgoing_documents(updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_task_submissions_task_created
  ON public.task_submissions(task_id, created_at DESC);
