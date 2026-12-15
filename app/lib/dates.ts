// All rental dates are "YYYY-MM-DD" strings in the user's local time.
// Don't use toISOString(): it converts to UTC and can shift the date by a day.

export function toDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function parseDateString(s:string): Date {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
}

export function addDays(s: string, days: number): string {
    const date = parseDateString(s);
    date.setDate(date.getDate() + days);
    return toDateString(date);
}

export function countDays(start: string, end: string): number {
    const ms = parseDateString(end).getTime() - parseDateString(start).getTime();
    return Math.round(ms / 86400000) + 1;
}

export function today(): string {
    return toDateString(new Date());
}

export function formatDate(s: string): string {
    return parseDateString(s).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
    });
}