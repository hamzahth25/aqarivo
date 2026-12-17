import type { AuthUser } from "../middlewares/auth";

declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Express {
        interface Request {
            /** Set by the `authenticate` middleware. */
            user?: AuthUser;
        }
    }
}

export {};
