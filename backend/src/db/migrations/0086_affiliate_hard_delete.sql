-- Permanent affiliate deletion (2026-11-16), the Affiliates tab's bulk delete.
--
-- The affiliate counterpart of 0068's hard_delete_founder, exposed the same
-- way: one narrowly-scoped SECURITY DEFINER function that can only start from
-- an affiliate prospect UUID, checks a typed confirmation under a row lock, and
-- removes foreign-key descendants before their parents in one transaction. It
-- reuses 0068's proovd_delete_record_tree for the walk.
--
-- What goes: the prospect, every campaign relationship they have (and all
-- that hangs below each: proposals, agreements, tracking links, posts, match
-- decisions, evidence, the signup profile), their invitation tokens, the
-- deliveries and audit rows about them, and their affiliate login account.
-- What stays: Founders and campaigns, which are parents of a relationship and
-- never its children, and backers' reservations, which only carry an
-- attribution id without a foreign key.
--
-- Protected history (earnings state history, enforcement actions and appeals,
-- disclosures, support escalations, digest-preference history) refuses DELETE
-- in its own trigger, so a record that has any aborts the whole transaction and
-- nothing is deleted.

CREATE OR REPLACE FUNCTION hard_delete_affiliate(
  p_prospect_id uuid,
  p_confirmation text,
  p_reason text,
  p_actor text
) RETURNS TABLE (
  legal_name text,
  email text,
  association_count integer,
  deleted_account boolean,
  deleted_rows bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  affiliate_row record;
  expected text;
  typed text;
  association_ids uuid[];
  related_ids text[];
  v_claimed_user_id text;
  removed bigint := 0;
  removed_here bigint := 0;
  removed_user bigint := 0;
BEGIN
  IF length(trim(coalesce(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'A deletion reason is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT ap.legal_name, ap.public_handle, ap.email, ap.claimed_user_id
    INTO affiliate_row
  FROM affiliate_prospects ap
  WHERE ap.id = p_prospect_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Affiliate not found' USING ERRCODE = 'P0002';
  END IF;

  -- An affiliate's email is optional, so the confirmation is the email when
  -- one is on file, else the handle (with or without its @), else the id.
  typed := lower(trim(coalesce(p_confirmation, '')));
  IF nullif(trim(affiliate_row.email), '') IS NOT NULL THEN
    expected := lower(trim(affiliate_row.email));
  ELSIF nullif(trim(affiliate_row.public_handle), '') IS NOT NULL THEN
    expected := ltrim(lower(trim(affiliate_row.public_handle)), '@');
    typed := ltrim(typed, '@');
  ELSE
    expected := p_prospect_id::text;
  END IF;

  IF typed = '' OR typed <> expected THEN
    RAISE EXCEPTION 'Type the affiliate email exactly to confirm permanent deletion'
      USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(array_agg(caa.id), ARRAY[]::uuid[])
    INTO association_ids
  FROM campaign_affiliate_associations caa
  WHERE caa.prospect_id = p_prospect_id;

  v_claimed_user_id := affiliate_row.claimed_user_id;
  related_ids := ARRAY[p_prospect_id::text]
    || ARRAY(SELECT value::text FROM unnest(association_ids) value)
    || ARRAY(SELECT asp.id::text FROM affiliate_signup_profiles asp WHERE asp.prospect_id = p_prospect_id)
    || ARRAY(SELECT ais.id::text FROM affiliate_invitation_sends ais WHERE ais.prospect_id = p_prospect_id)
    || CASE WHEN v_claimed_user_id IS NULL THEN ARRAY[]::text[] ELSE ARRAY[v_claimed_user_id] END;

  -- These tables intentionally have no foreign keys because they are generic
  -- infrastructure ledgers. Remove rows explicitly before deleting the graph.
  DELETE FROM secure_tokens
  WHERE association_id = ANY(association_ids);
  GET DIAGNOSTICS removed_here = ROW_COUNT;
  removed := removed + removed_here;

  DELETE FROM notification_deliveries
  WHERE entity_id = ANY(related_ids)
     OR (affiliate_row.email IS NOT NULL AND lower(target) = lower(affiliate_row.email));
  GET DIAGNOSTICS removed_here = ROW_COUNT;
  removed := removed + removed_here;

  DELETE FROM audit_events
  WHERE target_id = ANY(related_ids)
     OR (v_claimed_user_id IS NOT NULL AND actor = 'user:' || v_claimed_user_id);
  GET DIAGNOSTICS removed_here = ROW_COUNT;
  removed := removed + removed_here;

  IF affiliate_row.email IS NOT NULL THEN
    DELETE FROM verification
    WHERE lower(identifier) = lower(affiliate_row.email);
    GET DIAGNOSTICS removed_here = ROW_COUNT;
    removed := removed + removed_here;
  END IF;

  -- The signup's completion key is `affiliate_signup_complete:<association id>`
  -- and its result names the account (affiliates/signup.ts).
  DELETE FROM idempotency_keys
  WHERE key = ANY(ARRAY(SELECT 'affiliate_signup_complete:' || value::text FROM unnest(association_ids) value));
  GET DIAGNOSTICS removed_here = ROW_COUNT;
  removed := removed + removed_here;

  removed := removed + proovd_delete_record_tree(
    'affiliate_prospects'::regclass,
    format('t.id = %L::uuid', p_prospect_id),
    0
  );

  IF v_claimed_user_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM "user" u WHERE u.id = v_claimed_user_id AND u.role = 'affiliate')
     AND NOT EXISTS (SELECT 1 FROM affiliate_prospects ap WHERE ap.claimed_user_id = v_claimed_user_id) THEN
    removed_user := proovd_delete_record_tree(
      '"user"'::regclass,
      format('t.id = %L', v_claimed_user_id),
      0
    );
    removed := removed + removed_user;
  ELSE
    removed_user := 0;
  END IF;

  -- Keep proof that an Admin used the destructive control without retaining
  -- the deleted affiliate's UUID, email, name, handle, or account id.
  INSERT INTO audit_events (
    actor,
    target_type,
    target_id,
    action,
    internal_reason,
    new_value
  ) VALUES (
    coalesce(nullif(trim(p_actor), ''), 'system:admin'),
    'affiliate_record',
    'permanently_deleted',
    'affiliate.hard_deleted',
    trim(p_reason),
    jsonb_build_object('deleted_rows', removed)
  );

  RETURN QUERY SELECT
    affiliate_row.legal_name::text,
    affiliate_row.email::text,
    cardinality(association_ids),
    removed_user > 0,
    removed;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION hard_delete_affiliate(uuid, text, text, text) FROM PUBLIC;
--> statement-breakpoint

GRANT EXECUTE ON FUNCTION hard_delete_affiliate(uuid, text, text, text) TO proovd_app;
