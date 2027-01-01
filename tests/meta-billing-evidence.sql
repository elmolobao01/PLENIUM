-- Read-only assertions against the two existing production test operations.
-- Run after migration; no fixture inserts or updates.
BEGIN;
-- Validate production evidence without mutation; raises on mismatch if both operations exist.
DO $$
DECLARE a record; b record;
BEGIN
 SELECT * INTO a FROM public.plenium_meta_billing_reconciliation WHERE operation_id='33ec37f1-a443-4456-b3a5-0a945c47da86';
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing failed test evidence'; END IF;
 SELECT * INTO b FROM public.plenium_meta_billing_reconciliation WHERE operation_id='65498d41-dedb-47d2-9f4a-31d44e3f5787';
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing successful test evidence'; END IF;
 IF a.delivery_status IS DISTINCT FROM 'failed' OR a.payment_error IS DISTINCT FROM true OR b.delivery_status IS DISTINCT FROM 'read' OR b.billing_status IS DISTINCT FROM 'billable' OR b.category IS DISTINCT FROM 'utility' THEN RAISE EXCEPTION 'Reconciliation mismatch'; END IF;
END $$;
ROLLBACK;
