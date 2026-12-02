-- Rental availability setup
-- Already applied to the production Supabase project.
-- Kept here so the database changes are reviewable and reproducible.

-- 1. Booked rental dates on order items (inclusive: start..end)
--    Separate from rentout_date / return_date, which record actual pickup/return.
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS rental_start DATE,
  ADD COLUMN IF NOT EXISTS rental_end DATE;

ALTER TABLE public.order_items
  DROP CONSTRAINT IF EXISTS rental_dates_valid;
ALTER TABLE public.order_items
  ADD CONSTRAINT rental_dates_valid CHECK (
    (rental_start IS NULL AND rental_end IS NULL)
    OR (rental_start IS NOT NULL AND rental_end IS NOT NULL AND rental_end >= rental_start)
  );

ALTER TABLE public.order_items
  DROP CONSTRAINT IF EXISTS rental_dates_only_for_rent;
ALTER TABLE public.order_items
  ADD CONSTRAINT rental_dates_only_for_rent CHECK (
    order_type = 'rent'
    OR (rental_start IS NULL AND rental_end IS NULL)
  );

-- 2. Per-day availability for one bike (max 180 days per query)
--    SECURITY DEFINER so it can count all customers' bookings;
--    it only returns counts, no customer data.
CREATE OR REPLACE FUNCTION public.get_bike_availability(
  p_bike_id INTEGER,
  p_start DATE,
  p_end DATE
)
RETURNS TABLE (day DATE, booked INTEGER, available INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH days AS (
    SELECT generate_series(
      p_start::timestamp,
      LEAST(p_end, p_start + 180)::timestamp,
      INTERVAL '1 day'
    )::date AS day
  ),
  rentals AS (
    SELECT oi.quantity, oi.rental_start, oi.rental_end
    FROM order_items oi
    JOIN orders o ON o.order_id = oi.order_id
    WHERE oi.bike_id = p_bike_id
      AND oi.order_type = 'rent'
      AND oi.rental_start IS NOT NULL
      AND COALESCE(o.status, '') NOT IN ('cancelled', 'refunded')
  ),
  stock AS (
    SELECT COALESCE(amount_stocked, 0) AS total
    FROM bikes
    WHERE bike_id = p_bike_id
  )
  SELECT
    d.day,
    COALESCE(SUM(r.quantity), 0)::int AS booked,
    GREATEST((SELECT total FROM stock) - COALESCE(SUM(r.quantity), 0), 0)::int AS available
  FROM days d
  LEFT JOIN rentals r
    ON r.rental_start <= d.day AND r.rental_end >= d.day
  GROUP BY d.day
  ORDER BY d.day;
$$;