BEGIN;
-- Read-only reconciliation; raw webhook remains the source of truth.
CREATE OR REPLACE VIEW public.plenium_meta_billing_reconciliation WITH (security_invoker=true) AS
WITH events AS (
 SELECT e.organization_id,e.phone_number_id,e.waba_id,e.received_at,s.value AS status
 FROM public.nexus_whatsapp_webhook_events e
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(e.event_payload->'entry')='array' THEN e.event_payload->'entry' ELSE '[]'::jsonb END) en(value)
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(en.value->'changes')='array' THEN en.value->'changes' ELSE '[]'::jsonb END) ch(value)
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(ch.value#>'{value,statuses}')='array' THEN ch.value#>'{value,statuses}' ELSE '[]'::jsonb END) s(value)
 WHERE ch.value->>'field'='messages' AND en.value->>'id'=e.waba_id
 AND ch.value#>>'{value,metadata,phone_number_id}'=e.phone_number_id
 AND s.value->>'status' IN ('sent','delivered','read','failed') AND coalesce(s.value->>'id','')<>''
), grouped AS (
 SELECT organization_id,status->>'id' AS meta_id,
 count(DISTINCT (phone_number_id,waba_id)) AS channels,
 bool_or(status->>'status'='read') AS was_read,
 bool_or(status->>'status'='delivered') AS was_delivered,
 bool_or(status->>'status'='sent') AS was_sent,
 bool_or(status->>'status'='failed') AS was_failed,
 bool_or(status->'pricing'->'billable'='true'::jsonb) AS billed_flag,
 bool_or(status->'pricing'->'billable'='false'::jsonb) AS free_flag,
 count(DISTINCT status#>>'{pricing,category}') AS categories,
 min(status#>>'{pricing,category}') AS category,
 count(DISTINCT status#>>'{pricing,pricing_model}') AS models,
 min(status#>>'{pricing,pricing_model}') AS pricing_model,
 bool_or(status->>'status'='failed' AND coalesce(status->'errors','[]'::jsonb) @> '[{"code":131042}]'::jsonb) AS payment_error,
 min(received_at) AS first_event_at,max(received_at) AS last_event_at
 FROM events GROUP BY organization_id,status->>'id'
), ops AS (
 SELECT organization_id,meta_message_id,count(*) AS operation_count
 FROM public.nexus_chatbot_outbound_operations WHERE meta_message_id IS NOT NULL GROUP BY organization_id,meta_message_id
)
SELECT o.id AS operation_id,o.organization_id,o.meta_message_id,o.wallet_source,o.status AS api_status,
 CASE WHEN k.operation_count>1 OR g.channels>1 OR (g.was_failed AND (g.was_read OR g.was_delivered)) THEN 'review'
 WHEN g.was_read THEN 'read' WHEN g.was_delivered THEN 'delivered' WHEN g.was_failed THEN 'failed' WHEN g.was_sent THEN 'sent' ELSE 'unconfirmed' END AS delivery_status,
 CASE WHEN k.operation_count>1 OR g.channels>1 OR (g.billed_flag AND g.free_flag) OR g.categories>1 OR g.models>1 OR (g.was_failed AND (g.was_read OR g.was_delivered)) THEN 'review'
 WHEN g.was_failed THEN 'failed_review' WHEN g.billed_flag THEN 'billable' WHEN g.free_flag THEN 'free' ELSE 'unknown' END AS billing_status,
 CASE WHEN g.categories=1 THEN g.category END AS category,
 CASE WHEN g.models=1 THEN g.pricing_model END AS pricing_model,
 coalesce(g.payment_error,false) AS payment_error,
 g.first_event_at,g.last_event_at,o.created_at,
 'unverified'::text AS settlement_status
FROM public.nexus_chatbot_outbound_operations o
LEFT JOIN grouped g ON g.organization_id=o.organization_id AND g.meta_id=o.meta_message_id
LEFT JOIN ops k ON k.organization_id=o.organization_id AND k.meta_message_id=o.meta_message_id;
REVOKE ALL ON public.plenium_meta_billing_reconciliation FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_billing_reconciliation TO service_role;
COMMIT;
