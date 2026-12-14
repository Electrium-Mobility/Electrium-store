"use client";
import { Bike, CheckoutBike } from "@/utils/getBike";
import { useState } from "react";
import Link from "next/link";
import { LoadingButton } from "@/components/ui/LoadingSpinner";
import AvailabilityCalendar, {
  RentalSelection,
} from "@/components/shop/AvailabilityCalendar";
import { formatDate } from "@/app/lib/dates";
import { itemSubtotal } from "@/app/lib/cart";
import { LONG_RENTAL_DISCOUNTS, quoteRental } from "@/app/lib/pricing";

function CartNotification({
  setNotifInfo,
  item,
  subtotal,
  numItems,
}: {
  setNotifInfo: React.SetStateAction<any>;
  item: CheckoutBike;
  subtotal: number;
  numItems: number;
}) {
  return (
    <div className="w-80 absolute mt-24 right-6 rounded-xl bg-[hsl(var(--surface))] space-y-7 flex-col align-center p-6 drop-shadow-lg">
      <div className="flex flex-row justify-between">
        <h1 className="text-base font-bold text-[hsl(var(--text-primary))]">
          Your Shopping Cart
        </h1>
        <button onClick={() => setNotifInfo(undefined)}>
          <i className="fas fa-xmark text-[hsl(var(--text-primary))]"></i>
        </button>
      </div>
      <div className="flex flex-row justify-between">
        <div className="flex flex-row justify-self-start text-sm text-[hsl(var(--text-primary))]">
          Subtotal: &nbsp;
          <div className="font-semibold"> CA${subtotal.toFixed(2)}</div>
        </div>
        <div className="flex flex-row justify-self-end text-sm text-[hsl(var(--text-primary))]">
          <div className="font-semibold">{numItems}</div>&nbsp;item
        </div>
      </div>
      <div className="flex flex-row space-x-4">
        <img
          src={String(item.image)}
          className="w-1/3 border-2 border-[hsl(var(--border))] bg-[hsl(var(--background))] rounded-xl"
        />
        <div className="flex-col">
          <div className="text-sm text-[hsl(var(--text-primary))]">
            {item.name}
          </div>
          <div className="text-sm text-[hsl(var(--text-primary))]">
            {item.orderType === "rent"
              ? `CA$${(item.rental_rate ?? 0).toFixed(2)} per day`
              : `CA$${item.sell_price}`}
          </div>
          {item.rentalStart && item.rentalEnd && (
            <div className="text-sm text-[hsl(var(--text-muted))]">
              {formatDate(item.rentalStart)} – {formatDate(item.rentalEnd)}
            </div>
          )}
          <div className="text-sm text-[hsl(var(--text-muted))]">
            Quantity: {item.quantity}
          </div>
        </div>
      </div>
      <div className="flex flex-col space-y-4">
        <Link
          href="/cart"
          className="w-100 h-100 text-center bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] p-3 text-m rounded-2xl hover:bg-[hsl(var(--btn-primary-hover))]"
        >
          View and Edit Cart
        </Link>
        <Link href="/checkout">
          <button className="w-100 h-100 text-center bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] p-3 text-m rounded-2xl hover:bg-[hsl(var(--btn-primary-hover))]">
            Secure Checkout
          </button>
        </Link>
      </div>
    </div>
  );
}

export default function CartAdd({ bike }: { bike: Bike }) {
  const isRental = bike.for_rent;
  const [amount, setAmount] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selection, setSelection] = useState<RentalSelection>({
    start: null,
    end: null,
    maxQuantity: 0,
    availability: {},
  });
  const [notifInfo, setNotifInfo] = useState<{
    item: CheckoutBike;
    subtotal: number;
    numItems: number;
  }>();

  const datesChosen = selection.start !== null && selection.end !== null;
  const maxAllowed = isRental ? selection.maxQuantity : bike.amount_stocked;
  const canAdd =
    amount > 0 && amount <= maxAllowed && (!isRental || datesChosen);
  // Price shown here is an estimate; the server works out the final price
  const quote = datesChosen
    ? quoteRental({
        dailyRate: bike.rental_rate ?? 0,
        start: selection.start!,
        end: selection.end!,
        quantity: amount,
        availability: selection.availability,
        stock: bike.amount_stocked ?? 0,
      })
    : null;

  function handleSelectionChange(next: RentalSelection) {
    setSelection(next);
    if (next.maxQuantity > 0 && amount > next.maxQuantity) {
      setAmount(next.maxQuantity);
    }
  }

  async function addToCart() {
    if (!canAdd || isLoading) return;

    setIsLoading(true);

    try {
      // Simulate API call delay to show loading state
      await new Promise((resolve) => setTimeout(resolve, 800));

      const val = sessionStorage.getItem("cart");
      const currentCart: CheckoutBike[] = val ? JSON.parse(val) : [];

      const newItem: CheckoutBike = {
        ...bike,
        quantity: amount,
        orderType: isRental ? "rent" : "buy",
      };
      if (isRental) {
        newItem.rentalStart = selection.start!;
        newItem.rentalEnd = selection.end!;
        newItem.rentalQuote = quote ?? undefined;
      }

      const existingIndex = currentCart.findIndex(
        (b) => b.bike_id === bike.bike_id && b.orderType === newItem.orderType
      );
      if (existingIndex !== -1) {
        currentCart[existingIndex] = newItem;
      } else {
        currentCart.push(newItem);
      }

      const cartString = JSON.stringify(currentCart);
      sessionStorage.setItem("cart", cartString);

      // Dispatch custom event for same-window updates
      window.dispatchEvent(
        new CustomEvent("sessionStorageChange", {
          detail: { key: "cart", value: cartString },
        })
      );

      setNotifInfo({
        item: newItem,
        subtotal: currentCart.reduce((acc, cur) => acc + itemSubtotal(cur), 0),
        numItems: currentCart.length,
      });
    } catch (error) {
      console.error("Error adding to cart:", error);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-4 mb-6">
      {isRental && (
        <div className="space-y-2">
          <p className="font-semibold text-[hsl(var(--text-primary))]">
            Choose your rental dates
          </p>
          <p className="text-xs text-[hsl(var(--text-muted))]">
            {[...LONG_RENTAL_DISCOUNTS]
              .reverse()
              .map((t) => `${t.minDays}+ days: ${Math.round(t.rate * 100)}% off`)
              .join(" · ")}
          </p>
          <AvailabilityCalendar
            bikeId={bike.bike_id}
            stock={bike.amount_stocked ?? 0}
            onChange={handleSelectionChange}
          />
          {quote ? (
            <div className="text-sm text-[hsl(var(--text-secondary))] space-y-1">
              <p>
                {formatDate(selection.start!)} – {formatDate(selection.end!)} ·{" "}
                {quote.dayCount} day{quote.dayCount > 1 ? "s" : ""}
              </p>
              <p>Up to {selection.maxQuantity} available for these dates</p>
              <div className="border-t border-[hsl(var(--border))] pt-2 space-y-1">
                <p className="flex justify-between gap-4">
                  <span>
                    CA ${(bike.rental_rate ?? 0).toFixed(2)}/day × {quote.dayCount} day
                    {quote.dayCount > 1 ? "s" : ""} × {amount}
                  </span>
                  <span>CA ${quote.baseTotal.toFixed(2)}</span>
                </p>
                {quote.surcharge > 0 && (
                  <p className="flex justify-between gap-4 text-status-warning-text">
                    <span>
                      High demand +20% ({quote.highDemandDays} day
                      {quote.highDemandDays > 1 ? "s" : ""})
                    </span>
                    <span>+CA ${quote.surcharge.toFixed(2)}</span>
                  </p>
                )}
                {quote.discount > 0 && (
                  <p className="flex justify-between gap-4 text-status-success-text">
                    <span>
                      Long rental discount ({Math.round(quote.discountRate * 100)}%)
                    </span>
                    <span>−CA ${quote.discount.toFixed(2)}</span>
                  </p>
                )}
                <p className="flex justify-between gap-4 font-semibold text-[hsl(var(--text-primary))]">
                  <span>Total</span>
                  <span>CA ${quote.total.toFixed(2)}</span>
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[hsl(var(--text-muted))]">
              {selection.start ? "Now pick your last day." : "Pick your first day."}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center gap-4">
        <input
          id="select_amount"
          type="number"
          value={amount}
          min={0}
          max={maxAllowed}
          className="border border-[hsl(var(--border))] bg-[hsl(var(--surface))] p-2 w-16 text-center text-[hsl(var(--text-primary))] focus:ring-2 focus:ring-[hsl(var(--border-focus))] focus:border-[hsl(var(--border-focus))]"
          onChange={(e) => setAmount(parseInt(e.currentTarget.value) || 0)}
        />
        {notifInfo && (
          <CartNotification
            setNotifInfo={setNotifInfo}
            item={notifInfo.item}
            subtotal={notifInfo.subtotal}
            numItems={notifInfo.numItems}
          />
        )}
        <LoadingButton
          isLoading={isLoading}
          className={`px-6 py-2 rounded transition-colors ${
            !canAdd
              ? "bg-[hsl(var(--surface-secondary))] text-[hsl(var(--text-muted))] cursor-not-allowed"
              : "bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] hover:bg-[hsl(var(--btn-primary-hover))]"
          }`}
          onClick={addToCart}
          disabled={!canAdd}
        >
          {isRental ? "Rent Now" : "Add to Cart"}
        </LoadingButton>
      </div>
    </div>
  );
}