BEGIN;
CREATE TABLE public.plenium_meta_cost_snapshots (
 operation_id uuid PRIMARY KEY REFERENCES public.nexus_chatbot_outbound_operations(id),
 rate_id bigint NOT NULL REFERENCES public.plenium_meta_rate_cards(id),
 market text NOT NULL, currency text NOT NULL, category text NOT NULL,
 pricing_at timestamptz NOT NULL, estimated_cost numeric(18,8) NOT NULL,
 source_reference text NOT NULL, captured_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plenium_meta_cost_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plenium_meta_cost_snapshots FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_cost_snapshots TO service_role;
CREATE FUNCTION public.plenium_meta_add_rate(p_market text,p_category text,p_currency text,p_from timestamptz,p_until timestamptz,p_cost numeric,p_source text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rid bigint;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 LOCK TABLE public.plenium_meta_rate_cards IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM public.plenium_meta_rate_cards r WHERE r.market=p_market AND r.category=p_category AND r.currency=p_currency AND r.pricing_model='PMP' AND tstzrange(r.valid_from,r.valid_until,'[)') && tstzrange(p_from,p_until,'[)')) THEN RAISE EXCEPTION 'overlapping rate'; END IF;
 INSERT INTO public.plenium_meta_rate_cards(market,category,currency,pricing_model,valid_from,valid_until,unit_cost,source_reference) VALUES(p_market,p_category,p_currency,'PMP',p_from,p_until,p_cost,p_source) RETURNING id INTO rid;
 RETURN rid;
END $$;
CREATE FUNCTION public.plenium_meta_set_cost_context(p_operation uuid,p_market text,p_currency text,p_at timestamptz,p_source text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.plenium_meta_billing_reconciliation WHERE operation_id=p_operation AND delivery_status IN ('read','delivered') AND billing_status='billable') THEN RETURN false; END IF;
 INSERT INTO public.plenium_meta_cost_context(operation_id,market,currency,pricing_at,evidence_reference) VALUES(p_operation,p_market,p_currency,p_at,p_source) ON CONFLICT(operation_id) DO NOTHING;
 RETURN FOUND;
END $$;
CREATE FUNCTION public.plenium_meta_capture_costs() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 INSERT INTO public.plenium_meta_cost_snapshots(operation_id,rate_id,market,currency,category,pricing_at,estimated_cost,source_reference)
 SELECT c.operation_id,c.rate_id,c.market,c.currency,c.category,c.pricing_at,c.estimated_cost,r.source_reference FROM public.plenium_meta_message_costs c JOIN public.plenium_meta_rate_cards r ON r.id=c.rate_id WHERE c.cost_status='estimated' ON CONFLICT(operation_id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.plenium_meta_add_rate(text,text,text,timestamptz,timestamptz,numeric,text),public.plenium_meta_set_cost_context(uuid,text,text,timestamptz,text),public.plenium_meta_capture_costs() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.plenium_meta_add_rate(text,text,text,timestamptz,timestamptz,numeric,text),public.plenium_meta_set_cost_context(uuid,text,text,timestamptz,text),public.plenium_meta_capture_costs() TO service_role;
CREATE VIEW public.plenium_meta_historical_costs WITH (security_invoker=true) AS
SELECT c.*,s.estimated_cost AS frozen_cost,s.captured_at,CASE WHEN s.operation_id IS NOT NULL AND (c.delivery_status NOT IN ('read','delivered') OR c.billing_status IS DISTINCT FROM 'billable' OR c.category IS DISTINCT FROM s.category) THEN 'review' WHEN s.operation_id IS NOT NULL THEN 'frozen' ELSE c.cost_status END AS historical_status FROM public.plenium_meta_message_costs c LEFT JOIN public.plenium_meta_cost_snapshots s USING(operation_id);
REVOKE ALL ON public.plenium_meta_historical_costs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.plenium_meta_historical_costs TO service_role;
COMMIT;
