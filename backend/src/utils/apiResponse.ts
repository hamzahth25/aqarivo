/** An error whose message is safe to show to the API client. */
export class AppError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        public readonly code?: string
    ) {
        super(message);
        this.name = "AppError";
    }
}

/**
 * Turns the two database errors that mean "someone else got there first" into API errors.
 * Anything else is rethrown so it is logged as a 500.
 */
export function translateDbError(error: unknown, duplicate: string, inUse: string): never {
    const code = (error as { code?: string }).code;
    if (code === "23505") throw new AppError(409, duplicate, "DUPLICATE");
    if (code === "23503") throw new AppError(409, inUse, "IN_USE");
    throw error;
}
