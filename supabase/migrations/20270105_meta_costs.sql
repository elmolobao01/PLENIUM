BEGIN;
CREATE TABLE public.plenium_meta_rate_cards (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 market text NOT NULL CHECK (market ~ '^[A-Z]{2}$'),
 category text NOT NULL CHECK(category IN ('utility','marketing','authentication','authentication_international')),
 pricing_model text NOT NULL CHECK(pricing_model='PMP'),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 valid_from timestamptz NOT NULL,
 valid_until timestamptz,
 unit_cost numeric(18,8) NOT NULL CHECK(unit_cost>=0),
 source_reference text NOT NULL CHECK(length(trim(source_reference))>0),
 CHECK(valid_until IS NULL OR valid_until>valid_from)
);
CREATE TABLE public.plenium_meta_cost_context (
 operation_id uuid PRIMARY KEY REFERENCES public.nexus_chatbot_outbound_operations(id),
 market text NOT NULL CHECK(market ~ '^[A-Z]{2}$'),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 pricing_at timestamptz NOT NULL,
 evidence_reference text NOT NULL CHECK(length(trim(evidence_reference))>0)
);
ALTER TABLE public.plenium_meta_rate_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plenium_meta_cost_context ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plenium_meta_rate_cards,public.plenium_meta_cost_context FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_rate_cards,public.plenium_meta_cost_context TO service_role;
CREATE VIEW public.plenium_meta_message_costs WITH (security_invoker=true) AS
SELECT v.operation_id,v.organization_id,v.created_at,v.delivery_status,v.billing_status,v.category,v.pricing_model,c.market,c.currency,c.pricing_at,
 CASE WHEN v.delivery_status NOT IN ('read','delivered') THEN 'delivery_pending_or_review'
 WHEN v.billing_status='free' THEN 'free'
 WHEN v.billing_status<>'billable' THEN 'billing_review'
 WHEN c.operation_id IS NULL THEN 'context_missing'
 WHEN r.matches=0 THEN 'rate_missing'
 WHEN r.matches>1 THEN 'rate_conflict'
 ELSE 'estimated' END AS cost_status,
 CASE WHEN v.delivery_status IN ('read','delivered') AND v.billing_status='free' THEN 0::numeric
 WHEN v.delivery_status IN ('read','delivered') AND v.billing_status='billable' AND r.matches=1 THEN r.unit_cost END AS estimated_cost,
 CASE WHEN r.matches=1 THEN r.rate_id END AS rate_id,
 v.settlement_status
FROM public.plenium_meta_billing_reconciliation v
LEFT JOIN public.plenium_meta_cost_context c ON c.operation_id=v.operation_id
LEFT JOIN LATERAL (SELECT count(*) AS matches,min(t.unit_cost) AS unit_cost,min(t.id) AS rate_id FROM public.plenium_meta_rate_cards t WHERE t.market=c.market AND t.currency=c.currency AND t.category=v.category AND t.pricing_model=v.pricing_model AND c.pricing_at>=t.valid_from AND (t.valid_until IS NULL OR c.pricing_at<t.valid_until)) r ON true;
CREATE VIEW public.plenium_meta_cost_summary WITH (security_invoker=true) AS
SELECT organization_id,date_trunc('month',created_at AT TIME ZONE 'UTC')::date AS month_utc,currency,count(*) AS operations,
 count(*) FILTER(WHERE cost_status='free') AS free_messages,
 count(*) FILTER(WHERE cost_status='estimated') AS estimated_messages,
 count(*) FILTER(WHERE cost_status NOT IN ('free','estimated')) AS unresolved_operations,
 sum(estimated_cost) FILTER(WHERE cost_status='estimated') AS estimated_total
FROM public.plenium_meta_message_costs GROUP BY 1,2,3;
REVOKE ALL ON public.plenium_meta_message_costs,public.plenium_meta_cost_summary FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_message_costs,public.plenium_meta_cost_summary TO service_role;
COMMIT;
