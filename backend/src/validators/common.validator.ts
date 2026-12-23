import { z } from "zod";

// PostgreSQL INTEGER cannot store a larger number
export const idSchema = z.number()
    .int()
    .positive()
    .max(2147483647);

const wholeNumberText = z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number);

// IDs in URLs arrive as text
export const idParamSchema = wholeNumberText.pipe(idSchema);

export const paginationFields = {
    page: wholeNumberText.pipe(z.number().max(1000000)).default(1),
    limit: wholeNumberText.pipe(z.number().max(100)).default(20)
};

export const paginationSchema = z.object(paginationFields);

// Decimals stay as text because JavaScript numbers can lose precision.
// Accepts the forms a number input allows, such as "5", "05" and ".5".
export const decimalText = (wholeDigits: number, decimalPlaces: number) =>
    z.string().regex(
        new RegExp(`^(?=\\.?\\d)\\d{0,${wholeDigits}}(\\.\\d{1,${decimalPlaces}})?$`),
        `Use a plain number with up to ${decimalPlaces} decimal places`
    );

// These limits match the NUMERIC columns in the properties table
export const priceText = decimalText(13, 3);
export const areaText = decimalText(10, 2);
