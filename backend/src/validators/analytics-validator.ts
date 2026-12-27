import { z } from "zod";

/** The periods the charts offer. */
export const PERIOD_DAYS = [7, 30, 90] as const;

export const ownerAnalyticsQuery = z.object({
    days: z.coerce.number().int().refine((d) => (PERIOD_DAYS as readonly number[]).includes(d), "Use 7, 30 or 90").default(30),
    // snake_case, as agreed for new query names
    property_id: z.coerce.number().int().positive().max(2_147_483_647).optional(),
});

/** Longest range the statistics screen can ask for. */
export const MAX_RANGE_DAYS = 366;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine(
    (value) => {
        const date = new Date(`${value}T00:00:00Z`);
        return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    },
    "Not a real date"
);

const DAY_MS = 86_400_000;
const utcToday = () => new Date().toISOString().slice(0, 10);

/** Dates are UTC days. Without them the range is the last 30 days, ending today. */
export const platformStatsQuery = z.object({ from: isoDay.optional(), to: isoDay.optional() }).transform((q, ctx) => {
    const to = q.to ?? utcToday();
    const from = q.from ?? new Date(new Date(`${to}T00:00:00Z`).getTime() - 29 * DAY_MS).toISOString().slice(0, 10);
    const days = Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS) + 1;
    if (days < 1) {
        ctx.addIssue({ code: "custom", message: "`from` must not be after `to`", path: ["from"] });
        return z.NEVER;
    }
    if (days > MAX_RANGE_DAYS) {
        ctx.addIssue({ code: "custom", message: `The range can be at most ${MAX_RANGE_DAYS} days`, path: ["from"] });
        return z.NEVER;
    }
    return { from, to, days };
});
