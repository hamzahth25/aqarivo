
import { Router } from "express";
import { loginRateLimiter } from "../middlewares/login-rate-limit";

// Import authentication middleware
import { authenticate } from "../middlewares/auth";

// Import CSRF protection middleware
import { csrfProtection } from "../middlewares/csrf-protection";

// Import authentication controllers
import {
    registerController,
    loginController,
    logoutController,
    meController,
} from "../controllers/auth-controller";

// Import validation middleware
import { validate } from "../middlewares/validate";

// Import validation schemas
import {
    registerSchema,
    loginSchema,
} from "../validators/auth-validator";

// Create an Express router
const router = Router();

// Register a new user
router.post(
    "/register",
    validate(registerSchema),
    registerController
);

// Login an existing user
router.post(
    "/login",
    loginRateLimiter,
    validate(loginSchema),
    loginController
);
// Get the currently authenticated user
router.get(
    "/me",
    authenticate,
    meController
);

// Logout the current user
// Protect logout requests against CSRF attacks
router.post(
    "/logout",
    csrfProtection,
    logoutController
);

// Export the router
export default router;
