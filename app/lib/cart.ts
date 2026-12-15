import type { CheckoutBike } from "@/utils/getBike";
import { countDays } from "./dates";

export function itemSubtotal(item: CheckoutBike): number {
    if(item.orderType === "rent") {
        if(!item.rentalStart || !item.rentalEnd) return 0;
        const days = countDays(item.rentalStart, item.rentalEnd);
        return (item.rental_rate ?? 0) * days * item.quantity;
    }
    return (item.sell_price ?? 0) * item.quantity;
}