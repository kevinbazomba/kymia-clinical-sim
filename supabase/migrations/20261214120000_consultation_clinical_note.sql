ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS clinical_note jsonb;
