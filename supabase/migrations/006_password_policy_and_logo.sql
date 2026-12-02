-- 006_password_policy_and_logo.sql
-- Bổ sung trạng thái bắt buộc đổi mật khẩu lần đầu và cập nhật đường dẫn logo PNG trong suốt

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

ALTER TABLE public.school_settings
  ALTER COLUMN logo_path SET DEFAULT '/images/logo-thcs-tan-hai.png';

UPDATE public.school_settings
SET logo_path = '/images/logo-thcs-tan-hai.png'
WHERE logo_path = '/images/logo-thcs-tan-hai.jpg';
