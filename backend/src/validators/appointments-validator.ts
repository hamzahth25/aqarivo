import { z } from "zod";

import { idSchema } from "./common.validator";

const SIX_MONTHS = 180 * 24 * 60 * 60 * 1000;

export const appointmentSchema = z.strictObject({
    property_id: idSchema,
    starts_at: z.iso.datetime({ offset: true })
        .refine((value) => Date.parse(value) > Date.now(), "Choose a future time")
        .refine((value) => Date.parse(value) < Date.now() + SIX_MONTHS, "Choose a time within six months"),
    note: z.string().trim().max(500).optional(),
});

export const appointmentStatusSchema = z.strictObject({
    status: z.enum(["confirmed", "rejected", "cancelled", "completed"]),
});

export type AppointmentInput = z.infer<typeof appointmentSchema>;
export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>["status"];
