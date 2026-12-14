import { countDays } from "./dates";
import type { RentalQuote } from "./pricing";

export const SHIPPING_FEE = 10;

// Only the fields needed to price an item.
// A CheckoutBike from the cart fits this, and so does a plain object built on the server.
export interface PriceableItem {
  orderType: string;
  quantity: number;
  rental_rate?: number | null;
  sell_price?: number | null;
  rentalStart?: string;
  rentalEnd?: string;
  // Dynamic price worked out when the rental was added to the cart
  rentalQuote?: RentalQuote | null;
}

export function itemSubtotal(item: PriceableItem): number {
  if (item.orderType === "rent") {
    if (item.rentalQuote) return item.rentalQuote.total;
    if (!item.rentalStart || !item.rentalEnd) return 0;
    const days = countDays(item.rentalStart, item.rentalEnd);
    return (item.rental_rate ?? 0) * days * item.quantity;
  }
  return (item.sell_price ?? 0) * item.quantity;
}