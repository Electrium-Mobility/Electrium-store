-- Notifications feature setup
-- Already applied to the production Supabase project.
-- Kept here so the database changes are reviewable and reproducible.

-- 1. Notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  notification_id SERIAL PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_read BOOLEAN NOT NULL DEFAULT FALSE
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = customer_id);

-- 2. Per-user notification preference (default on)
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. Create a notification when an order's status changes,
--    only if the customer has notifications enabled
CREATE OR REPLACE FUNCTION notify_on_order_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF EXISTS (
      SELECT 1 FROM public.customers
      WHERE id = NEW.customer_id
        AND notifications_enabled = TRUE
    ) THEN
      INSERT INTO public.notifications (customer_id, message)
      VALUES (
        NEW.customer_id,
        'Your order #' || NEW.order_id || ' is now ' || NEW.status || '.'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS order_status_notification ON public.orders;
CREATE TRIGGER order_status_notification
  AFTER UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION notify_on_order_status_change();