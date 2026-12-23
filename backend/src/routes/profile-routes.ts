import { Router } from "express";
import multer from "multer";

import { authenticate } from "../middlewares/auth";
import { csrfProtection } from "../middlewares/csrf-protection";
import { validate } from "../middlewares/validate";
import { passwordSchema, profileSchema } from "../validators/profile-validator";
import {
    changePasswordController,
    getProfileController,
    updateProfileController,
    uploadAvatarController,
} from "../controllers/profile-controller";

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 2 * 1024 * 1024,
        files: 1,
    },
});

const router = Router();

router.get("/", authenticate, getProfileController);
router.patch("/", authenticate, csrfProtection, validate(profileSchema), updateProfileController);
router.patch("/password", authenticate, csrfProtection, validate(passwordSchema), changePasswordController);
router.post("/avatar", authenticate, csrfProtection, upload.single("avatar"), uploadAvatarController);

export default router;
