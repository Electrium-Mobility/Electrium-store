"use client";
import Image from "next/image";
import PayPalLogo from "@/public/img/PayPal.svg";
import React, { useEffect, useRef, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { LoadingButton } from "@/components/ui/LoadingSpinner";
import { CheckoutBike } from "@/utils/getBike";
import type { PricedItem } from "@/app/lib/serverCart";

import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";

// Initialize Stripe
const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ""
);

// Add debugging
console.log(
  "Stripe publishable key:",
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ? "Present" : "Missing"
);

interface PaymentOptionsProps {
  total: number;
  onPaymentSuccess: (details: any) => void;
  onPaymentError: (error: string) => void;
  email: string;
}

interface PaymentOptionsWithCartProps extends PaymentOptionsProps {
  cart: CheckoutBike[];
  donation: number;
  // Called when the server's prices differ from the ones in the cart
  onPricesChanged?: (items: PricedItem[]) => void;
}

function CheckoutForm({
  total,
  onPaymentSuccess,
  onPaymentError,
  email,
}: PaymentOptionsProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) {
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const { error: submitError, paymentIntent } = await stripe.confirmPayment(
        {
          elements,
          confirmParams: {
            // Do NOT provide return_url here for manual handling
          },
          redirect: "if_required", // or "never" for full manual
        }
      );

      if (submitError) {
        setErrorMessage(submitError.message || "An error occurred");
        onPaymentError(submitError.message || "Payment failed");
      } else if (paymentIntent && paymentIntent.status === "succeeded") {
        console.log("Calling onPaymentSuccess from CheckoutForm");
        onPaymentSuccess({
          status: "succeeded",
          id: paymentIntent.id,
          method: "stripe",
        });
      }
    } catch (err) {
      setErrorMessage("An unexpected error occurred");
      onPaymentError("Payment failed");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <PaymentElement />
      {errorMessage && (
        <div className="text-[hsl(var(--status-error-text))] mt-4 text-sm">
          {errorMessage}
        </div>
      )}
      <LoadingButton
        type="submit"
        disabled={!stripe}
        isLoading={isProcessing}
        className={`w-full mt-4 py-2 px-4 rounded-lg text-[hsl(var(--text-inverse))] font-bold ${
          !stripe
            ? "bg-[hsl(var(--btn-disabled))] cursor-not-allowed"
            : "bg-green-600 hover:bg-[hsl(var(--status-success))]"
        }`}
      >
        {`Pay CA $${total.toFixed(2)}`}
      </LoadingButton>
    </form>
  );
}

export function PaymentOptions({
  total,
  onPaymentSuccess,
  onPaymentError,
  email,
  cart,
  donation,
  onPricesChanged,
}: PaymentOptionsWithCartProps) {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"stripe" | "paypal">(
    "stripe"
  );

  // Only update the cart from the server's prices once, so a bug can't loop
  const pricesSynced = useRef(false);

  useEffect(() => {
    // Ignore the answer if the total changed again while waiting for it
    let cancelled = false;

    // Create PaymentIntent as soon as the page loads.
    // Send what's in the cart; the server works out the price.
    fetch("/api/stripe/create-payment-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cart, donation }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.error) {
          throw new Error(data.error);
        }
        if (Math.round(data.total * 100) !== Math.round(total * 100)) {
          // Prices changed since the item was added (e.g. a day became high
          // demand). Update the cart to the server's prices once; the new
          // total then creates a new PaymentIntent.
          if (onPricesChanged && !pricesSynced.current) {
            pricesSynced.current = true;
            onPricesChanged(data.items);
            return;
          }
          throw new Error(
            "Your cart total has changed. Please refresh the page."
          );
        }
        setClientSecret(data.clientSecret);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Payment intent error:", err);
        onPaymentError(`Failed to initialize payment system: ${err.message}`);
      });

    return () => {
      cancelled = true;
    };
  }, [total, onPaymentError, onPricesChanged]);

  const appearance = {
    theme: "stripe" as const,
    variables: {
      colorPrimary: "#059669",
    },
  };

  return (
    <>
      <p className="font-bold text-xl pb-2 text-[hsl(var(--text-primary))]">
        Payment Options
      </p>

      <div className="mb-4">
        <div className="flex gap-4 mb-4">
          <button
            onClick={() => setPaymentMethod("stripe")}
            className={`flex-1 py-2 px-4 rounded-lg border ${
              paymentMethod === "stripe"
                ? "border-[hsl(var(--border-accent))] bg-[hsl(var(--surface-secondary))] text-[hsl(var(--text-primary))]"
                : "border-[hsl(var(--border))] bg-[hsl(var(--surface))] text-[hsl(var(--text-primary))]"
            }`}
          >
            Credit Card
          </button>
          <button
            onClick={() => setPaymentMethod("paypal")}
            className={`flex-1 py-2 px-4 rounded-lg border ${
              paymentMethod === "paypal"
                ? "border-[hsl(var(--border-accent))] bg-[hsl(var(--surface-secondary))] text-[hsl(var(--text-primary))]"
                : "border-[hsl(var(--border))] bg-[hsl(var(--surface))] text-[hsl(var(--text-primary))]"
            }`}
          >
            <Image
              src={PayPalLogo}
              alt="PayPal"
              width={90}
              height={20}
              className="mx-auto"
            />
          </button>
        </div>

        {paymentMethod === "stripe" &&
          clientSecret &&
          process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY && (
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret,
                appearance,
              }}
            >
              <CheckoutForm
                total={total}
                onPaymentSuccess={onPaymentSuccess}
                onPaymentError={onPaymentError}
                email={email}
              />
            </Elements>
          )}

        {paymentMethod === "stripe" &&
          (!clientSecret ||
            !process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) && (
            <div className="text-center py-8">
              <p className="text-[hsl(var(--status-error-text))] mb-4">
                {!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
                  ? "Stripe is not configured. Please check your environment variables."
                  : "Loading payment system..."}
              </p>
              {!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY && (
                <p className="text-sm text-[hsl(var(--text-secondary))]">
                  Missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY in environment
                  variables
                </p>
              )}
            </div>
          )}

        {paymentMethod === "paypal" && (
          <div className="text-center py-4">
            <PayPalScriptProvider
              options={{
                clientId: process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "",
                currency: "CAD",
              }}
            >
              <PayPalButtons
                style={{ layout: "vertical" }}
                createOrder={(data, actions) => {
                  if (!actions.order) {
                    return Promise.reject(
                      new Error("PayPal actions.order is undefined")
                    );
                  }
                  return actions.order.create({
                    intent: "CAPTURE",
                    purchase_units: [
                      {
                        amount: {
                          value: total.toFixed(2),
                          currency_code: "CAD",
                        },
                      },
                    ],
                  });
                }}
                onApprove={async (data, actions) => {
                  if (!actions.order) return;
                  const details = await actions.order.capture();
                  onPaymentSuccess({
                    ...details,
                    method: "paypal",
                  });
                }}
                onError={(err) => {
                  onPaymentError("PayPal payment failed");
                }}
              />
            </PayPalScriptProvider>
          </div>
        )}
      </div>

      <div className="mt-4 text-sm text-[hsl(var(--text-secondary))]">
        <p>Secure payment powered by Stripe</p>
        <p>Your payment information is encrypted and secure</p>
      </div>
    </>
  );
}
