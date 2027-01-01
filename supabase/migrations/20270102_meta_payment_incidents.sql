BEGIN;
CREATE TABLE IF NOT EXISTS public.plenium_meta_payment_incidents (
 operation_id uuid PRIMARY KEY, organization_id uuid NOT NULL, phone_number_id text NOT NULL, waba_id text NOT NULL,
 detected_at timestamptz NOT NULL DEFAULT now(), evidence_at timestamptz NOT NULL,
 refund_result jsonb, resolved_at timestamptz, resolution_note text
);
ALTER TABLE public.plenium_meta_payment_incidents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plenium_meta_payment_incidents FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_payment_incidents TO service_role;
CREATE OR REPLACE FUNCTION public.plenium_meta_reconcile_payments() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r record; result jsonb; n integer:=0;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 FOR r IN SELECT v.operation_id,v.organization_id,min(e.phone_number_id) phone_number_id,min(e.waba_id) waba_id,max(e.received_at) evidence_at
 FROM public.plenium_meta_billing_reconciliation v JOIN public.nexus_whatsapp_webhook_events e ON e.organization_id=v.organization_id
 CROSS JOIN LATERAL jsonb_path_query(e.event_payload,'$.entry[*].changes[*].value.statuses[*]') s(value)
 WHERE v.api_status='accepted' AND v.payment_error AND v.delivery_status='failed' AND v.billing_status='failed_review'
 AND s.value->>'id'=v.meta_message_id AND s.value->>'status'='failed' AND s.value->'errors' @> '[{"code":131042}]'::jsonb
 AND NOT EXISTS (SELECT 1 FROM public.plenium_meta_payment_incidents i WHERE i.operation_id=v.operation_id)
 GROUP BY v.operation_id,v.organization_id HAVING count(DISTINCT (e.phone_number_id,e.waba_id))=1
 ORDER BY max(e.received_at),v.operation_id LIMIT 20
 LOOP
 INSERT INTO public.plenium_meta_payment_incidents(operation_id,organization_id,phone_number_id,waba_id,evidence_at)
 VALUES(r.operation_id,r.organization_id,r.phone_number_id,r.waba_id,r.evidence_at) ON CONFLICT DO NOTHING;
 IF FOUND THEN
 result:=public.plenium_meta_refund_failed(r.operation_id);
 UPDATE public.plenium_meta_payment_incidents SET refund_result=result WHERE operation_id=r.operation_id;
 n:=n+1;
 END IF;
 END LOOP;
 RETURN jsonb_build_object('processed',n);
END; $$;
CREATE OR REPLACE FUNCTION public.plenium_meta_payment_blocked(p_org uuid,p_phone text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN auth.role() IS DISTINCT FROM 'service_role' THEN true ELSE EXISTS(SELECT 1 FROM public.plenium_meta_payment_incidents i WHERE i.organization_id=p_org AND i.phone_number_id=p_phone AND i.resolved_at IS NULL) END;
$$;
CREATE OR REPLACE FUNCTION public.plenium_meta_resolve_payment(p_operation uuid,p_note text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF length(trim(coalesce(p_note,'')))<10 THEN RAISE EXCEPTION 'resolution evidence required'; END IF;
 UPDATE public.plenium_meta_payment_incidents SET resolved_at=now(),resolution_note=left(p_note,1000) WHERE operation_id=p_operation AND resolved_at IS NULL;
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.plenium_meta_reconcile_payments(),public.plenium_meta_payment_blocked(uuid,text),public.plenium_meta_resolve_payment(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.plenium_meta_reconcile_payments(),public.plenium_meta_payment_blocked(uuid,text),public.plenium_meta_resolve_payment(uuid,text) TO service_role;
COMMIT;
