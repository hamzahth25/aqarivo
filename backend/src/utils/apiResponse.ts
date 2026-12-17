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
