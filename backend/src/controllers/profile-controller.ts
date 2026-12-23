import type { NextFunction, Request, Response } from "express";

import { AppError } from "../utils/apiResponse";
import {
    changePassword,
    getProfile,
    saveAvatar,
    updateProfile,
    type ProfileInput,
} from "../services/profile-service";

export async function getProfileController(req: Request, res: Response, next: NextFunction) {
    try {
        const profile = await getProfile(req.user!.id);
        res.status(200).json({ success: true, data: profile });
    } catch (error) {
        next(error);
    }
}

export async function updateProfileController(req: Request, res: Response, next: NextFunction) {
    try {
        const profile = await updateProfile(req.user!.id, req.body as ProfileInput);
        res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            data: profile,
        });
    } catch (error) {
        next(error);
    }
}

export async function changePasswordController(req: Request, res: Response, next: NextFunction) {
    try {
        await changePassword(
            req.user!.id,
            req.body.current_password,
            req.body.new_password
        );
        res.status(200).json({
            success: true,
            message: "Password changed successfully",
        });
    } catch (error) {
        next(error);
    }
}

export async function uploadAvatarController(req: Request, res: Response, next: NextFunction) {
    try {
        if (!req.file) {
            throw new AppError(400, "An avatar image is required", "AVATAR_REQUIRED");
        }
        const profile = await saveAvatar(req.user!.id, req.file.buffer);
        res.status(200).json({
            success: true,
            message: "Avatar updated successfully",
            data: profile,
        });
    } catch (error) {
        next(error);
    }
}
