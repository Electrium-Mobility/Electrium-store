import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { priceCart, CartError, PricedCart } from "@/app/lib/serverCart";

export const dynamic = "force-dynamic";

let Stripe: any = null;
let stripe: any = null;

async function getStripe() {
  if (!Stripe) {
    const stripeModule = await import("stripe");
    Stripe = stripeModule.default;
  }
  if (!stripe && process.env.STRIPE_SECRET_KEY) {
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2025-04-30.basil",
    });
  }
  return stripe;
}

async function getPayPalAccessToken() {
  if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_SECRET) return null;
  const base = process.env.PAYPAL_API_BASE || "https://api-m.paypal.com";
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`).toString("base64");
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.access_token as string;
}

async function verifyPayPalOrder(orderId: string, amount: number) {
  const token = await getPayPalAccessToken();
  if (!token) return false;
  const base = process.env.PAYPAL_API_BASE || "https://api-m.paypal.com";
  const res = await fetch(`${base}/v2/checkout/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return false;
  const data = await res.json();
  const statusOk = data.status === "COMPLETED";
  const unit = Array.isArray(data.purchase_units) ? data.purchase_units[0] : null;
  const amt = unit?.amount?.value ? Number(unit.amount.value) : NaN;
  const cur = unit?.amount?.currency_code || "";
  const valueMatch = Math.round(amt * 100) === Math.round(amount * 100);
  const currencyMatch = cur === "CAD";
  return statusOk && valueMatch && currencyMatch;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { orderDetails, shippingInfo, cart } = body;

    if (!orderDetails || !shippingInfo || !Array.isArray(cart) || cart.length === 0) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    // 1. Work out the real price and re-check availability.
    //    If the cart is no longer valid, don't stop yet: the customer may
    //    already have paid, and then we have to refund them.
    let priced: PricedCart | null = null;
    let cartProblem: string | null = null;
    try {
      priced = await priceCart(supabase, cart, orderDetails.donation);
    } catch (err) {
      if (err instanceof CartError) {
        cartProblem = err.message;
      } else {
        throw err;
      }
    }

    // 2. Verify the payment
    if (orderDetails.method === "stripe" && orderDetails.id) {
      const stripeInstance = await getStripe();
      if (!stripeInstance) {
        return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
      }
      const pi = await stripeInstance.paymentIntents.retrieve(String(orderDetails.id));
      if (!pi || pi.status !== "succeeded") {
        return NextResponse.json({ error: "Payment not verified" }, { status: 402 });
      }

      // Paid, but the cart is no longer valid (e.g. someone else just booked
      // the last bike), or the amount charged isn't the real price: refund.
      const amountMatches =
        priced !== null &&
        pi.currency === "cad" &&
        pi.amount === Math.round(priced.total * 100);
      if (cartProblem || !amountMatches) {
        await stripeInstance.refunds.create({ payment_intent: pi.id });
        const reason = cartProblem ?? "The amount charged didn't match your order.";
        return NextResponse.json(
          { error: `${reason} Your payment has been refunded.` },
          { status: 409 }
        );
      }
    } else if (orderDetails.method === "paypal" && orderDetails.id) {
      if (cartProblem) {
        return NextResponse.json(
          { error: `${cartProblem} Please contact us for a refund.` },
          { status: 409 }
        );
      }
      if (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET && priced) {
        const ok = await verifyPayPalOrder(String(orderDetails.id), priced.total);
        if (!ok) {
          return NextResponse.json({ error: "Payment not verified" }, { status: 402 });
        }
      }
    } else {
      return NextResponse.json({ error: "Unsupported payment method" }, { status: 400 });
    }

    if (!priced) {
      return NextResponse.json({ error: "Failed to price order" }, { status: 500 });
    }

    // 3. Don't create a second order for the same payment (double click, retry)
    const { data: existingOrder } = await supabase
      .from("orders")
      .select("order_id")
      .eq("payment_id", String(orderDetails.id))
      .maybeSingle();
    if (existingOrder) {
      return NextResponse.json({ success: true, orderId: existingOrder.order_id });
    }

    // 4. Create the order with server-computed amounts
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_id: user.id,
        order_date: new Date().toISOString(),
        is_complete: false,
        total_amount: priced.total,
        shipping_address: shippingInfo,
        payment_id: String(orderDetails.id),
        status: "paid",
        donation: priced.donation,
      })
      .select()
      .single();

    if (orderError) {
      console.error("Error creating order:", orderError);
      return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
    }

    // 5. Order items, with server prices and booked rental dates
    const { error: itemsError } = await supabase.from("order_items").insert(
      priced.items.map((item) => ({
        order_id: order.order_id,
        bike_id: item.bikeId,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        order_type: item.orderType,
        rental_start: item.rentalStart,
        rental_end: item.rentalEnd,
      }))
    );
    if (itemsError) {
      console.error("Error creating order items:", itemsError);
    }

    // 6. Payment record
    const { error: paymentError } = await supabase.from("payments").insert({
      order_id: order.order_id,
      payment_amount: priced.total,
      payment_date: new Date().toISOString(),
      payment_method: orderDetails.method,
      status: "completed",
    });
    if (paymentError) {
      console.error("Error creating payment record:", paymentError);
    }

    // 7. Only bought items leave stock; rented bikes come back
    for (const item of priced.items) {
      if (item.orderType !== "buy") continue;

      const { data: bike, error: fetchError } = await supabase
        .from("bikes")
        .select("amount_stocked")
        .eq("bike_id", item.bikeId)
        .single();
      if (fetchError) {
        console.error("Error fetching bike stock:", fetchError);
        continue;
      }
      const newStock = Math.max((bike?.amount_stocked || 0) - item.quantity, 0);
      const { error: updateError } = await supabase
        .from("bikes")
        .update({ amount_stocked: newStock })
        .eq("bike_id", item.bikeId);
      if (updateError) {
        console.error("Error updating inventory:", updateError);
      }
    }

    return NextResponse.json({ success: true, orderId: order.order_id });
  } catch (error) {
    console.error("Payment processing error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}