BEGIN;
-- Explicit, service-only reconciliation; no automatic balance mutation on install.
CREATE OR REPLACE FUNCTION public.plenium_meta_refund_failed(p_operation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 op public.nexus_chatbot_outbound_operations%ROWTYPE;
 w public.nexus_chatbot_message_wallets%ROWTYPE;
 r public.plenium_meta_billing_reconciliation%ROWTYPE;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 SELECT * INTO op FROM public.nexus_chatbot_outbound_operations WHERE id=p_operation_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','operation_missing'); END IF;
 SELECT * INTO w FROM public.nexus_chatbot_message_wallets WHERE organization_id=op.organization_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','wallet_missing'); END IF;
 SELECT * INTO op FROM public.nexus_chatbot_outbound_operations WHERE id=p_operation_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','operation_missing'); END IF;
 IF EXISTS (SELECT 1 FROM public.nexus_chatbot_message_ledger WHERE organization_id=op.organization_id AND event_kind='refund' AND (reference=op.id::text OR idempotency_key='refund:'||op.id::text)) THEN
 RETURN jsonb_build_object('ok',true,'duplicate',true); END IF;
 SELECT * INTO r FROM public.plenium_meta_billing_reconciliation WHERE operation_id=op.id;
 IF NOT FOUND OR op.status IS DISTINCT FROM 'accepted' OR r.delivery_status IS DISTINCT FROM 'failed' OR r.billing_status IS DISTINCT FROM 'failed_review' OR r.payment_error IS DISTINCT FROM true THEN
 RETURN jsonb_build_object('ok',false,'reason','not_eligible'); END IF;
 -- Restrict first release to observed 131042 and no positive delivery or billable evidence.
 IF EXISTS (SELECT 1 FROM public.nexus_whatsapp_webhook_events e
 CROSS JOIN LATERAL jsonb_path_query(e.event_payload,'$.entry[*].changes[*].value.statuses[*]') s(value)
 WHERE e.organization_id=op.organization_id AND s.value->>'id'=op.meta_message_id
 AND (s.value->>'status' IN ('delivered','read') OR s.value#>>'{pricing,billable}'='true')) THEN
 RETURN jsonb_build_object('ok',false,'reason','conflicting_evidence'); END IF;
 IF NOT EXISTS (SELECT 1 FROM public.nexus_chatbot_message_ledger WHERE organization_id=op.organization_id AND wallet_source=op.wallet_source AND event_kind='debit' AND quantity=1 AND reference=op.id::text AND idempotency_key='reserve:'||op.idempotency_key) THEN
 RETURN jsonb_build_object('ok',false,'reason','debit_missing'); END IF;
 -- Prepaid expiry provenance is not present in the supplied functions: manual review.
 IF op.wallet_source IS DISTINCT FROM 'included' THEN RETURN jsonb_build_object('ok',false,'reason','manual_prepaid_review'); END IF;
 IF op.reserved_cycle_start IS NULL OR op.reserved_cycle_end IS NULL OR w.cycle_start IS DISTINCT FROM op.reserved_cycle_start OR w.cycle_end IS DISTINCT FROM op.reserved_cycle_end OR CURRENT_DATE < w.cycle_start OR CURRENT_DATE >= w.cycle_end THEN
 RETURN jsonb_build_object('ok',false,'reason','manual_cycle_review'); END IF;
 INSERT INTO public.nexus_chatbot_message_ledger(organization_id,wallet_source,event_kind,quantity,idempotency_key,reference)
 VALUES(op.organization_id,op.wallet_source,'refund',1,'refund:'||op.id::text,op.id::text);
 UPDATE public.nexus_chatbot_message_wallets SET included_remaining=included_remaining+1,updated_at=now() WHERE organization_id=op.organization_id;
 RETURN jsonb_build_object('ok',true,'duplicate',false,'reason','meta_131042','operation_id',op.id,'quantity',1);
END; $$;
REVOKE ALL ON FUNCTION public.plenium_meta_refund_failed(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.plenium_meta_refund_failed(uuid) TO service_role;
COMMIT;
