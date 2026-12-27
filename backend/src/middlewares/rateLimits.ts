import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const ONE_MINUTE = 60 * 1000;

const tooManyRequests = {
    success: false,
    message: "Too many requests. Please try again in a minute.",
    code: "RATE_LIMITED"
};

// Public pages: counted per IP address
export const publicLimiter = rateLimit({
    windowMs: ONE_MINUTE,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooManyRequests
});

// One page can show many photos, so photos have a higher limit
export const photoLimiter = rateLimit({
    windowMs: ONE_MINUTE,
    limit: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooManyRequests
});

// The same visitor cannot make one listing look popular
export const viewLimiter = rateLimit({
    windowMs: 60 * ONE_MINUTE,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => ipKeyGenerator(req.ip!) + ":" + req.params.id,
    message: { ...tooManyRequests, message: "This view was already counted." }
});

// Signed-in users: counted per account, so an office sharing one
// internet connection is not blocked. Use after authenticate.
const createAccountLimiter = (limit: number) => rateLimit({
    windowMs: ONE_MINUTE,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => String(req.user!.id),
    message: tooManyRequests
});

export const ownerChangeLimiter = createAccountLimiter(60);
export const imageUploadLimiter = createAccountLimiter(12);
// Favorites, saved searches, viewings and messages
export const memberChangeLimiter = createAccountLimiter(60);

// AI requests can cost money. Over the limit, search continues without AI.
export const aiLimiter = rateLimit({
    windowMs: ONE_MINUTE,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res, next) => {
        res.locals.aiLimitReached = true;
        next();
    }
});
