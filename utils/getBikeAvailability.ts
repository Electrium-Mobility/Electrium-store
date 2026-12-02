import { createClient } from "@/utils/supabase/client";

export interface DayAvailability {
    day: string;
    booked: number;
    available: number;
}

export async function getBikeAvailability(
    bikeId: number,
    start: string,
    end: string
) : Promise<DayAvailability[]> {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("get_bike_availability", {
        p_bike_id: bikeId,
        p_start: start,
        p_end: end,
    });

    if(error) {
        throw new Error(error.message);
    }
    return data ?? [];
}