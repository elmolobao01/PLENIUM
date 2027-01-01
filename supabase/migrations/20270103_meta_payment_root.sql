BEGIN;
ALTER TABLE public.plenium_meta_payment_incidents ADD COLUMN IF NOT EXISTS resolved_by uuid;
-- Synchronous rejection is a separate incident: no second refund is performed.
CREATE OR REPLACE FUNCTION public.plenium_meta_record_sync_payment(p_org uuid,p_phone text,p_job uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE op uuid; waba text;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 SELECT j.operation_id INTO op FROM public.plenium_booking_jobs j WHERE j.id=p_job AND j.organization_id=p_org;
 IF op IS NULL OR NOT EXISTS(SELECT 1 FROM public.nexus_chatbot_outbound_operations o WHERE o.id=op AND o.organization_id=p_org) THEN RAISE EXCEPTION 'operation missing'; END IF;
 SELECT min(c.waba_id) INTO waba FROM public.nexus_meta_whatsapp_connections c WHERE c.organization_id=p_org AND c.phone_number_id=p_phone AND c.connection_status='active' HAVING count(*)=1;
 IF waba IS NULL THEN RAISE EXCEPTION 'channel missing'; END IF;
 INSERT INTO public.plenium_meta_payment_incidents(operation_id,organization_id,phone_number_id,waba_id,evidence_at,refund_result)
 VALUES(op,p_org,p_phone,waba,now(),jsonb_build_object('reason','sync_131042_finalize_existing')) ON CONFLICT DO NOTHING;
 RETURN true;
END; $$;
CREATE OR REPLACE FUNCTION public.plenium_meta_resolve_payment_root(p_operation uuid,p_note text,p_actor uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT EXISTS(SELECT 1 FROM public.nexus_user_profiles p WHERE p.user_id=p_actor AND p.active AND p.profile='NEXUS_ROOT' AND p.organization_id='7ca2ee92-6b12-4f54-ba7b-986bab2f9434'::uuid) THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF length(trim(coalesce(p_note,''))) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'resolution evidence required'; END IF;
 UPDATE public.plenium_meta_payment_incidents SET resolved_at=now(),resolution_note=trim(p_note),resolved_by=p_actor WHERE operation_id=p_operation AND resolved_at IS NULL;
 RETURN FOUND;
END; $$;
CREATE OR REPLACE VIEW public.plenium_meta_incident_review WITH (security_invoker=true) AS
SELECT i.*,v.delivery_status,v.billing_status,coalesce(v.delivery_status='review' OR v.billing_status='review' OR v.delivery_status IN ('read','delivered') OR v.billing_status='billable',false) AS conflicting_evidence
FROM public.plenium_meta_payment_incidents i LEFT JOIN public.plenium_meta_billing_reconciliation v ON v.operation_id=i.operation_id AND v.organization_id=i.organization_id;
REVOKE ALL ON public.plenium_meta_incident_review FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_incident_review TO service_role;
REVOKE ALL ON FUNCTION public.plenium_meta_record_sync_payment(uuid,text,uuid),public.plenium_meta_resolve_payment_root(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.plenium_meta_record_sync_payment(uuid,text,uuid),public.plenium_meta_resolve_payment_root(uuid,text,uuid) TO service_role;
COMMIT;
