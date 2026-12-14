// Server-side cart pricing. Never trust prices sent by the browser:
// look up real prices in the database, check rental availability,
// and compute the total here.
import { createClient } from "@/utils/supabase/server";
import { itemSubtotal, SHIPPING_FEE } from "@/app/lib/cart";
import { addDays, today } from "@/app/lib/dates";
import { quoteRental, RentalQuote } from "@/app/lib/pricing";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

const BOOKING_WINDOW_DAYS = 90;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// A problem with the cart that the customer can fix (shown to them as-is)
export class CartError extends Error {}

export interface PricedItem {
  bikeId: number;
  name: string;
  quantity: number;
  orderType: "rent" | "buy";
  listPrice: number; // daily rate (rent) or sale price (buy) from the database
  unitPrice: number; // for rentals: average price per bike per day after adjustments
  rentalStart: string | null;
  rentalEnd: string | null;
  subtotal: number;
  rentalQuote: RentalQuote | null;
}

export interface PricedCart {
  items: PricedItem[];
  subtotal: number;
  shipping: number;
  donation: number;
  total: number;
}

const roundMoney = (n: number) => Math.round(n * 100) / 100;

export async function priceCart(
  supabase: ServerSupabase,
  cart: unknown,
  donationInput: unknown
): Promise<PricedCart> {
  if (!Array.isArray(cart) || cart.length === 0) {
    throw new CartError("Your cart is empty.");
  }

  const donation = Number(donationInput ?? 0);
  if (!Number.isFinite(donation) || donation < 0) {
    throw new CartError("Invalid donation amount.");
  }

  // Real prices and stock from the database
  const bikeIds = Array.from(new Set(cart.map((item: any) => Number(item?.bike_id))));
  const { data: bikes, error } = await supabase
    .from("bikes")
    .select("bike_id, name, rental_rate, sell_price, amount_stocked")
    .in("bike_id", bikeIds);
  if (error || !bikes) {
    throw new Error("Failed to load products");
  }

  // The server's clock may be in UTC, up to a day ahead of the customer.
  // Allow one day of slack on the earliest start date.
  const earliestStart = addDays(today(), -1);
  const latestEnd = addDays(today(), BOOKING_WINDOW_DAYS);

  const items: PricedItem[] = [];
  const seen = new Set<string>();

  for (const raw of cart as any[]) {
    const bike = bikes.find((b) => b.bike_id === Number(raw?.bike_id));
    if (!bike) {
      throw new CartError("An item in your cart is no longer available.");
    }

    const key = `${bike.bike_id}-${raw.orderType}`;
    if (seen.has(key)) {
      throw new CartError("Your cart has a duplicate item. Please remove it and try again.");
    }
    seen.add(key);

    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new CartError(`Invalid quantity for ${bike.name}.`);
    }

    if (raw.orderType === "rent") {
      const start = raw.rentalStart;
      const end = raw.rentalEnd;
      if (
        typeof start !== "string" ||
        typeof end !== "string" ||
        !DATE_PATTERN.test(start) ||
        !DATE_PATTERN.test(end)
      ) {
        throw new CartError(`Please choose rental dates for ${bike.name}.`);
      }
      if (start < earliestStart || end < start || end > latestEnd) {
        throw new CartError(
          `The rental dates for ${bike.name} are no longer valid. Please choose new dates.`
        );
      }
      if (bike.rental_rate == null) {
        throw new CartError(`${bike.name} can't be rented right now.`);
      }

      const { data: days, error: availError } = await supabase.rpc(
        "get_bike_availability",
        { p_bike_id: bike.bike_id, p_start: start, p_end: end }
      );
      if (availError || !days) {
        throw new Error("Failed to check availability");
      }
      const minAvailable = days.length
        ? Math.min(...days.map((d: { available: number }) => d.available))
        : 0;
      if (minAvailable < quantity) {
        throw new CartError(
          `Sorry, ${bike.name} is no longer available for those dates.`
        );
      }

      // Dynamic price: long-rental discount + high-demand days
      const availability: Record<string, number> = {};
      for (const d of days as { day: string; available: number }[]) {
        availability[d.day] = d.available;
      }
      const quote = quoteRental({
        dailyRate: bike.rental_rate,
        start,
        end,
        quantity,
        availability,
        stock: bike.amount_stocked ?? 0,
      });

      items.push({
        bikeId: bike.bike_id,
        name: bike.name,
        quantity,
        orderType: "rent",
        listPrice: bike.rental_rate,
        unitPrice: roundMoney(quote.total / (quote.dayCount * quantity)),
        rentalStart: start,
        rentalEnd: end,
        subtotal: quote.total,
        rentalQuote: quote,
      });
    } else if (raw.orderType === "buy") {
      if (bike.sell_price == null) {
        throw new CartError(`${bike.name} isn't for sale.`);
      }
      if ((bike.amount_stocked ?? 0) < quantity) {
        throw new CartError(
          `Only ${bike.amount_stocked ?? 0} of ${bike.name} left in stock.`
        );
      }

      items.push({
        bikeId: bike.bike_id,
        name: bike.name,
        quantity,
        orderType: "buy",
        listPrice: bike.sell_price,
        unitPrice: bike.sell_price,
        rentalStart: null,
        rentalEnd: null,
        rentalQuote: null,
        subtotal: roundMoney(
          itemSubtotal({ orderType: "buy", quantity, sell_price: bike.sell_price })
        ),
      });
    } else {
      throw new CartError("Your cart has an invalid item.");
    }
  }

  const subtotal = roundMoney(items.reduce((sum, i) => sum + i.subtotal, 0));
  const roundedDonation = roundMoney(donation);
  const total = roundMoney(subtotal + SHIPPING_FEE + roundedDonation);

  return {
    items,
    subtotal,
    shipping: SHIPPING_FEE,
    donation: roundedDonation,
    total,
  };
}
