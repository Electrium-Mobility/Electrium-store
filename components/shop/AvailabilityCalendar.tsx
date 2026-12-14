"use client"
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getBikeAvailability } from "@/utils/getBikeAvailability";
import { addDays, parseDateString, toDateString, today } from "@/app/lib/dates";
import { isHighDemand } from "@/app/lib/pricing";

const WINDOW_DAYS = 90;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface RentalSelection {
    start: string | null;
    end: string | null;
    maxQuantity: number;
    availability: Record<string, number>; // bikes left per day in the chosen range
}

interface AvailabilityCalendarProps {
    bikeId: number;
    stock: number;
    onChange: (selection: RentalSelection) => void;
}

export default function AvailabilityCalendar({
    bikeId,
    stock,
    onChange,
}: AvailabilityCalendarProps) {
    const firstDay = today();
    const lastDay = addDays(firstDay, WINDOW_DAYS - 1);

    const [availability, setAvailability] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [start, setStart] = useState<string | null>(null);
    const [end, setEnd] = useState<string | null>(null);
    const [viewMonth, setViewMonth] = useState(() => {
        const d = parseDateString(firstDay);
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });

    //load availability for the whole booking window once
    useEffect(() => {
        async function load() {
            setLoading(true);
            setError(null);
            try {
                const days = await getBikeAvailability(bikeId, firstDay, lastDay);
                const map: Record<string, number> = {};
                for (const d of days) {
                    map[d.day] = d.available;
                }
                setAvailability(map);
            } catch(err) {
                setError("Couldn't load availability. Please try again.");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [bikeId, firstDay, lastDay]);

    const isSelectable = (day: string) =>
        day >= firstDay && day <= lastDay && (availability[day] ?? 0) > 0;

    const rangeIsFree = (from: string, to: string) => {
        for(let d = from; d <= to; d = addDays(d, 1)) {
            if (!isSelectable(d)) return false;
        }
        return true;
    };
    
    const minAvailable = (from: string, to: string) => {
        let min = Infinity;
        for(let d = from; d <= to; d = addDays(d, 1)) {
            min = Math.min(min, availability[d] ?? 0);
        }
        return min == Infinity ? 0 : min;
    };

    const rangeAvailability = (from: string, to: string) => {
        const result: Record<string, number> = {};
        for (let d = from; d <= to; d = addDays(d, 1)) {
            result[d] = availability[d] ?? 0;
        }
        return result;
    };

    const handleDayClick = (day: string) => {
        if(!isSelectable(day)) return;

    //start a new selection
    if(!start || end || day < start || !rangeIsFree(start, day)) {
        setStart(day);
        setEnd(null);
        onChange({ start: day, end: null, maxQuantity: 0, availability: {} });
        return;
    }

    //finish the selection
    setEnd(day);
    onChange({
        start,
        end: day,
        maxQuantity: minAvailable(start, day),
        availability: rangeAvailability(start, day),
    });
};

    //month grid
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leadingBlanks = new Date(year, month, 1).getDay();
    const monthLabel = viewMonth.toLocaleDateString("en-CA", {
        month: "long",
        year: "numeric",
    });

    const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth();
    const canGoPrev = monthIndex(viewMonth) > monthIndex(parseDateString(firstDay));
    const canGoNext = monthIndex(viewMonth) < monthIndex(parseDateString(lastDay));

    const cells: JSX.Element[] = [];
    for(let i = 0; i < leadingBlanks; i++) {
        cells.push(<div key={`blank-${i}`} />);
    }
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
        const day = toDateString(new Date(year, month, dayNum));
        const selectable = isSelectable(day);
        const isEdge = day === start || day === end;
        const inRange = start !== null && end !== null && day > start && day < end;
        const outsideWindow = day < firstDay || day > lastDay;

        let cls = "h-10 rounded-lg text-sm transition-colors ";
        if(isEdge) {
            cls += "bg-btn-primary text-btn-primary-text font-semibold";
        } else if (inRange) {
            cls += "bg-status-success-bg text-text-primary";
        } else if (selectable && isHighDemand(availability[day] ?? 0, stock)) {
            cls += "text-status-warning-text font-semibold hover:bg-surface-hover";
        } else if (selectable) {
            cls += "text-text-primary hover:bg-surface-hover";
        } else if(outsideWindow) {
            cls += "text-text-muted opacity-40 cursor-not-allowed";
        } else {
            cls += "text-status-error-text line-through cursor-not-allowed";
        }

        cells.push(
            <button
            key={day}
            type="button"
            disabled={!selectable}
            title={selectable ? `${availability[day]} left` : undefined}
            onClick={() => handleDayClick(day)}
            className={cls}
            >
                {dayNum}
            </button>
        );
    }
    return (
        <div className="border border-border rounded-xl p-4 bg-background">
            <div className="flex items-center justify-between mb-3">
                <button
                type="button"
                onClick={() => setViewMonth(new Date(year, month - 1, 1))}
                disabled={!canGoPrev}
                className="p-1 rounded hover:bg-surface-hover disabled:opacity-30"
                aria-label="Previous month"
            >
                <ChevronLeft className="h-5 w-5 text-text-primary" />
            </button>
            <span className="font-semibold text-text-primary">{monthLabel}</span>
            <button
                type="button"
                onClick={() => setViewMonth(new Date(year, month + 1, 1))}
                disabled={!canGoNext}
                className="p-1 rounded hover:bg-surface-hover disabled:opacity-30"
                aria-label="Next month"
                >
                <ChevronRight className="h-5 w-5 text-text-primary" />
                </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs text-text-muted mb-1">
                {WEEKDAYS.map((w) => (
                    <div key={w}>{w}</div>
                ))}
            </div>

            {loading ? (
                <p className="text-sm text-text-muted py-8 text-center">
                    Loading availability...
                </p>
            ) : error ? (
                <p className="text-sm text-status-error-text py-8 text-center">{error}</p>
            ) : (
                <div className="grid grid-cols-7 gap-1">{cells}</div>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-text-muted">
                <span className="flex items-center gap-1" >
                    <span className="w-3 h-3 rounded bg-btn-primary inline-block" />
                    Selected
                </span>
                <span className="flex items-center gap-1">
                    <span className="font-semibold text-status-warning-text">12</span>
                    High demand +20%
                </span>
                <span className="flex items-center gap-1">
                    <span className="line-through text-status-error-text">12</span>
                    Fully booked
                </span>
            </div>
        </div>
    );
}