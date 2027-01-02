BEGIN;
CREATE TABLE IF NOT EXISTS public.plenium_meta_financial_onboarding (
 connection_id uuid PRIMARY KEY, organization_id uuid NOT NULL, waba_id text NOT NULL, phone_number_id text NOT NULL,
 payment_checked boolean NOT NULL, permissions_checked boolean NOT NULL, note text NOT NULL,
 reviewed_by uuid NOT NULL, reviewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plenium_meta_financial_onboarding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plenium_meta_financial_onboarding FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_financial_onboarding TO service_role;
CREATE OR REPLACE FUNCTION public.plenium_meta_review_financial_onboarding(p_connection uuid,p_payment boolean,p_permissions boolean,p_note text,p_actor uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.nexus_meta_whatsapp_connections%ROWTYPE;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT EXISTS(SELECT 1 FROM public.nexus_user_profiles p WHERE p.user_id=p_actor AND p.active AND p.profile='NEXUS_ROOT' AND p.organization_id='7ca2ee92-6b12-4f54-ba7b-986bab2f9434'::uuid) THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF p_payment IS NULL OR p_permissions IS NULL OR length(trim(coalesce(p_note,''))) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid review'; END IF;
 SELECT * INTO c FROM public.nexus_meta_whatsapp_connections WHERE id=p_connection FOR UPDATE;
 IF NOT FOUND OR c.connection_status IS DISTINCT FROM 'active' OR c.waba_id IS NULL OR c.phone_number_id IS NULL THEN RETURN false; END IF;
 INSERT INTO public.plenium_meta_financial_onboarding(connection_id,organization_id,waba_id,phone_number_id,payment_checked,permissions_checked,note,reviewed_by,reviewed_at)
 VALUES(c.id,c.organization_id,c.waba_id,c.phone_number_id,p_payment,p_permissions,trim(p_note),p_actor,now())
 ON CONFLICT(connection_id) DO UPDATE SET organization_id=excluded.organization_id,waba_id=excluded.waba_id,phone_number_id=excluded.phone_number_id,payment_checked=excluded.payment_checked,permissions_checked=excluded.permissions_checked,note=excluded.note,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.plenium_meta_review_financial_onboarding(uuid,boolean,boolean,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.plenium_meta_review_financial_onboarding(uuid,boolean,boolean,text,uuid) TO service_role;
CREATE OR REPLACE VIEW public.plenium_meta_financial_onboarding_status WITH (security_invoker=true) AS
SELECT c.id AS connection_id,c.organization_id,c.waba_id,c.phone_number_id,c.connection_status,
 c.credential_reference IS NOT NULL AS credential_linked,c.webhook_verified_at,
 r.payment_checked,r.permissions_checked,r.note,r.reviewed_by,r.reviewed_at,
 EXISTS(SELECT 1 FROM public.nexus_whatsapp_webhook_events e CROSS JOIN LATERAL jsonb_path_query(e.event_payload,'$.entry[*].changes[*].value.statuses[*]') st(value) JOIN public.plenium_meta_billing_reconciliation v ON v.organization_id=e.organization_id AND v.meta_message_id=st.value->>'id' WHERE e.organization_id=c.organization_id AND e.waba_id=c.waba_id AND e.phone_number_id=c.phone_number_id AND v.delivery_status IN ('read','delivered') AND v.billing_status='billable') AS billable_delivery_evidence,
 EXISTS(SELECT 1 FROM public.plenium_meta_payment_incidents i WHERE i.organization_id=c.organization_id AND i.waba_id=c.waba_id AND i.resolved_at IS NULL) AS financial_block,
 CASE WHEN c.connection_status IS DISTINCT FROM 'active' OR c.credential_reference IS NULL OR c.webhook_verified_at IS NULL THEN 'technical_pending'
 WHEN EXISTS(SELECT 1 FROM public.plenium_meta_payment_incidents i WHERE i.organization_id=c.organization_id AND i.waba_id=c.waba_id AND i.resolved_at IS NULL) THEN 'financial_block'
 WHEN r.payment_checked IS TRUE AND r.permissions_checked IS TRUE THEN 'administratively_reviewed' ELSE 'financial_review_pending' END AS review_state
FROM public.nexus_meta_whatsapp_connections c LEFT JOIN public.plenium_meta_financial_onboarding r ON r.connection_id=c.id AND r.organization_id=c.organization_id AND r.waba_id=c.waba_id AND r.phone_number_id=c.phone_number_id;
REVOKE ALL ON public.plenium_meta_financial_onboarding_status FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_financial_onboarding_status TO service_role;
COMMIT;
