// Dynamic rental pricing, shared by the browser (to show prices) and the
// server (to charge them). The server's result is the one that counts.
import { addDays, countDays } from "./dates";

// Longer rentals get a discount on the whole rental, checked from the top down.
export const LONG_RENTAL_DISCOUNTS = [
  { minDays: 7, rate: 0.2 },
  { minDays: 3, rate: 0.1 },
];

// A day is "high demand" when few bikes are left that day: at most 25% of the
// fleet, or only one bike. Each high-demand day costs 20% more.
export const HIGH_DEMAND_SHARE = 0.25;
export const HIGH_DEMAND_SURCHARGE = 0.2;

const roundMoney = (n: number) => Math.round(n * 100) / 100;

export function isHighDemand(available: number, stock: number): boolean {
  return available <= 1 || available <= stock * HIGH_DEMAND_SHARE;
}

export function longRentalDiscount(dayCount: number): number {
  const tier = LONG_RENTAL_DISCOUNTS.find((t) => dayCount >= t.minDays);
  return tier ? tier.rate : 0;
}

export interface RentalQuote {
  dayCount: number;
  highDemandDays: number;
  baseTotal: number; // daily rate × days × quantity, before any adjustment
  surcharge: number; // extra for high-demand days
  discountRate: number; // 0, 0.1 or 0.2
  discount: number; // amount taken off for a long rental
  total: number; // what the customer pays for this item
}

export function quoteRental(input: {
  dailyRate: number;
  start: string;
  end: string;
  quantity: number;
  availability: Record<string, number>; // bikes left per day, before this booking
  stock: number;
}): RentalQuote {
  const { dailyRate, start, end, quantity, availability, stock } = input;
  const dayCount = countDays(start, end);

  let highDemandDays = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (isHighDemand(availability[d] ?? 0, stock)) highDemandDays++;
  }

  // Round each part so the breakdown shown to the customer adds up exactly
  const baseTotal = roundMoney(dailyRate * dayCount * quantity);
  const surcharge = roundMoney(
    dailyRate * HIGH_DEMAND_SURCHARGE * highDemandDays * quantity
  );
  const discountRate = longRentalDiscount(dayCount);
  const discount = roundMoney((baseTotal + surcharge) * discountRate);
  const total = roundMoney(baseTotal + surcharge - discount);

  return {
    dayCount,
    highDemandDays,
    baseTotal,
    surcharge,
    discountRate,
    discount,
    total,
  };
}
