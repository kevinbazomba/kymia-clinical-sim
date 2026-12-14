-- Claim one of the two free consultations atomically.
-- An UPDATE row lock ensures concurrent requests cannot claim the same slot.
CREATE OR REPLACE FUNCTION public.claim_free_trial_consultation()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_used integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  UPDATE public.profiles
  SET free_trial_used = COALESCE(free_trial_used, 0) + 1
  WHERE id = auth.uid()
    AND COALESCE(free_trial_used, 0) < 2
  RETURNING free_trial_used INTO v_used;

  RETURN COALESCE(v_used, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_free_trial_consultation() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_free_trial_consultation() TO authenticated;
