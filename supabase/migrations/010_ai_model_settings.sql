-- 010_ai_model_settings.sql
-- Bổ sung cấu hình chọn model Google Gemini và mức độ suy luận (thinking level) trong trang Quản trị

ALTER TABLE public.school_settings
  ADD COLUMN IF NOT EXISTS ai_gemini_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  ADD COLUMN IF NOT EXISTS ai_thinking_level TEXT NOT NULL DEFAULT 'medium';

ALTER TABLE public.school_settings
  DROP CONSTRAINT IF EXISTS chk_school_settings_ai_gemini_model;
ALTER TABLE public.school_settings
  ADD CONSTRAINT chk_school_settings_ai_gemini_model
  CHECK (
    ai_gemini_model IN (
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash'
    )
  );

ALTER TABLE public.school_settings
  DROP CONSTRAINT IF EXISTS chk_school_settings_ai_thinking_level;
ALTER TABLE public.school_settings
  ADD CONSTRAINT chk_school_settings_ai_thinking_level
  CHECK (ai_thinking_level IN ('low', 'medium', 'high'));
