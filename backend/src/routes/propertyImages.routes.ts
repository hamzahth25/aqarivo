import { Router } from "express";

import * as controller from "../controllers/propertyImages.controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";
import { imageUploadLimiter, ownerChangeLimiter } from "../middlewares/rateLimits";
import { uploadPropertyImage } from "../middlewares/upload";

const router = Router();
const ownerOnly = [authenticate, requireRole("owner")];
const ownerChange = [...ownerOnly, csrfProtection, ownerChangeLimiter];

router.post(
    "/:id/images",
    ownerOnly,
    csrfProtection,
    imageUploadLimiter,
    uploadPropertyImage,
    controller.uploadImage
);

router.patch("/:id/images/order", ownerChange, controller.reorderImages);
router.patch("/:id/images/:imageId/cover", ownerChange, controller.changeCover);
router.delete("/:id/images/:imageId", ownerChange, controller.deleteImage);
router.post("/:id/submit", ownerChange, controller.submitProperty);

export default router;
