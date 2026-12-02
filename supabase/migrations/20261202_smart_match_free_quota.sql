-- ============================================================
-- Smart Match Free-Tier Quota (2 Full Matches)
-- Free accounts receive 2 full Smart Match runs (full 20-issue ranked queue)
-- instead of truncated 2-issue previews. Supporters are unlimited.
-- Writes happen exclusively via the `smart-match` Edge Function (service_role);
-- clients can read their own row to display remaining free full runs.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.smart_match_usage (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    runs_used integer NOT NULL DEFAULT 0,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.smart_match_usage ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'smart_match_usage'
          AND policyname = 'Users can select own smart match usage'
    ) THEN
        CREATE POLICY "Users can select own smart match usage"
            ON public.smart_match_usage
            FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
END $$;

-- Atomic quota consumption (row-locked for concurrency safety)
CREATE OR REPLACE FUNCTION public.consume_smart_match_quota(
    p_user_id uuid,
    p_limit integer
)
RETURNS TABLE (allowed boolean, used integer, run_limit integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_used integer;
BEGIN
    INSERT INTO public.smart_match_usage (user_id, runs_used)
    VALUES (p_user_id, 0)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT runs_used INTO v_used
    FROM public.smart_match_usage
    WHERE user_id = p_user_id
    FOR UPDATE;

    IF v_used >= p_limit THEN
        RETURN QUERY SELECT false, v_used, p_limit;
        RETURN;
    END IF;

    UPDATE public.smart_match_usage
    SET runs_used = runs_used + 1,
        updated_at = timezone('utc'::text, now())
    WHERE user_id = p_user_id
    RETURNING runs_used INTO v_used;

    RETURN QUERY SELECT true, v_used, p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_smart_match_quota(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.consume_smart_match_quota(uuid, integer) FROM anon;
REVOKE ALL ON FUNCTION public.consume_smart_match_quota(uuid, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.consume_smart_match_quota(uuid, integer) TO service_role;

-- Refund 1 run if xAI fails after metering so free users never lose a credit
CREATE OR REPLACE FUNCTION public.refund_smart_match_quota(
    p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.smart_match_usage
    SET runs_used = GREATEST(runs_used - 1, 0),
        updated_at = timezone('utc'::text, now())
    WHERE user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.refund_smart_match_quota(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.refund_smart_match_quota(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.refund_smart_match_quota(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.refund_smart_match_quota(uuid) TO service_role;
