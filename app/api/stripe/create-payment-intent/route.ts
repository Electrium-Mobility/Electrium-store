import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { priceCart, CartError } from "@/app/lib/serverCart";

// Only import Stripe if we're in a runtime environment (not build time)
let Stripe: any = null;
let stripe: any = null;

// Dynamically import Stripe only when needed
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

export async function POST(request: Request) {
  try {
    const stripeInstance = await getStripe();

    if (!process.env.STRIPE_SECRET_KEY || !stripeInstance) {
      console.error("STRIPE_SECRET_KEY is not configured");
      return NextResponse.json(
        { error: "Stripe is not configured" },
        { status: 500 }
      );
    }

    const body = await request.json();
    const supabase = await createClient();

    // The browser only says what's in the cart; the price is computed here
    const priced = await priceCart(supabase, body.cart, body.donation);

    const paymentIntent = await stripeInstance.paymentIntents.create({
      amount: Math.round(priced.total * 100), // Convert to cents
      currency: "cad",
      automatic_payment_methods: {
        enabled: true,
      },
    });

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      total: priced.total,
      items: priced.items,
    });
  } catch (error) {
    if (error instanceof CartError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error creating payment intent:", error);
    return NextResponse.json(
      { error: "Error creating payment intent" },
      { status: 500 }
    );
  }
}