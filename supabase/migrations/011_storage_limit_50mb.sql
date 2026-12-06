-- 011_storage_limit_50mb.sql
-- Nâng giới hạn dung lượng mỗi tệp trên Private Bucket 'private-documents' từ 25MB lên 50MB
-- để đồng bộ xuyên suốt với API /api/files/upload và Gemini Files API

UPDATE storage.buckets
SET file_size_limit = 52428800
WHERE id = 'private-documents';
