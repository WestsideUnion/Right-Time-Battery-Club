-- Backfill marketing_opt_in = true for customers who have already uploaded at least one receipt
UPDATE public.customers c
SET marketing_opt_in = TRUE
WHERE marketing_opt_in = FALSE
  AND EXISTS (
    SELECT 1
    FROM public.receipts r
    WHERE r.customer_id = c.id
  );
