-- Assigning a duration replaces the current period; extensions remain additive.
CREATE OR REPLACE FUNCTION public.admin_assign_subscription(
  _user_id uuid, _plan text, _status text, _duration_days integer, _comment text DEFAULT NULL
)
RETURNS TABLE (starts_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
  v_start timestamptz := now();
  v_expiry timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _duration_days IS NULL OR _duration_days < 1 OR _duration_days > 3650 THEN RAISE EXCEPTION 'invalid duration'; END IF;
  IF _status NOT IN ('active', 'free', 'suspended', 'expired') THEN RAISE EXCEPTION 'invalid status'; END IF;
  v_expiry := v_start + make_interval(days => _duration_days);
  SELECT * INTO v_sub FROM public.subscriptions WHERE user_id = _user_id ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF v_sub.id IS NULL THEN
    INSERT INTO public.subscriptions (user_id, plan, status, starts_at, expires_at, notes)
      VALUES (_user_id, _plan, _status, v_start, v_expiry, _comment);
  ELSE
    UPDATE public.subscriptions SET plan = _plan, status = _status, starts_at = v_start,
      expires_at = v_expiry, notes = _comment WHERE id = v_sub.id;
  END IF;
  INSERT INTO public.subscription_change_history (user_id, administrator_id, action, days_added, previous_expires_at, new_expires_at, comment)
    VALUES (_user_id, auth.uid(), 'assigned', _duration_days, v_sub.expires_at, v_expiry, _comment);
  RETURN QUERY SELECT v_start, v_expiry;
END;
$$;
