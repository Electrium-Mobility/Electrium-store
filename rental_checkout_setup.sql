-- Rental checkout: require booked dates on new rental order items.
--
-- RUN THIS ONLY AFTER the rental checkout PR is merged AND deployed.
-- Before that, the live checkout doesn't send rental dates, and this rule
-- would make its rental order items fail to save.
--
-- NOT VALID: existing old rental rows without dates are left alone;
-- the rule applies to every new or updated row from now on.

ALTER TABLE public.order_items
  DROP CONSTRAINT IF EXISTS rental_requires_dates;
ALTER TABLE public.order_items
  ADD CONSTRAINT rental_requires_dates CHECK (
    order_type <> 'rent' OR rental_start IS NOT NULL
  ) NOT VALID;
