
import { api } from "./api";

// Register a new user
export const register = async (userData: {
    full_name: string;
    email: string;
    password: string;
    role: "customer" | "owner";
}) => {
    return api("/auth/register", {
        method: "POST",
        body: JSON.stringify(userData),
    });
};

// Login an existing user
export const login = async (credentials: {
    email: string;
    password: string;
}) => {
    return api("/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials),
    });
};

// Get the currently authenticated user
export const getCurrentUser = async () => {
    return api("/auth/me", {
        method: "GET",
    });
};

// Logout the current user
export const logout = async () => {
    return api("/auth/logout", {
        method: "POST",
    });
};
