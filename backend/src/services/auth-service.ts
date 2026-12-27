
import { pool } from "../config/database";
import argon2 from "argon2";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";
import { AppError } from "../utils/apiResponse";

const INVALID_CREDENTIALS = "Invalid email or password";

// Register a new user
export const registerUser = async (
    name: string,
    email: string,
    password: string,
    role: "customer" | "owner"
) => {
    if (role !== "customer" && role !== "owner") {
        throw new AppError(400, "Only customer and owner accounts can self-register", "INVALID_ROLE");
    }

    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // Check if email already exists
    const existingUser = await pool.query(
        "SELECT id FROM users WHERE email = $1",
        [normalizedEmail]
    );

    // If email already exists, throw an error
    if (existingUser.rows.length > 0) {
        throw new AppError(
            409,
            "An account with this email already exists",
            "EMAIL_ALREADY_EXISTS"
        );
    }

    // Hash the password using Argon2
    const hashedPassword = await argon2.hash(password);

    // Insert the new user into the users table
    let result;
    try {
        result = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, full_name, email, role`,
            [name.trim(), normalizedEmail, hashedPassword, role]
        );
    } catch (error) {
        if ((error as { code?: string }).code === "23505") {
            throw new AppError(
                409,
                "An account with this email already exists",
                "EMAIL_ALREADY_EXISTS"
            );
        }
        throw error;
    }

    // Return the created user
    return result.rows[0];
};


// Login an existing user
export const loginUser = async (
    email: string,
    password: string
) => {
    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // Find user by email
    const result = await pool.query(
        `SELECT id, full_name, email, password_hash, role, status
         FROM users
         WHERE email = $1`,
        [normalizedEmail]
    );

    // Check if user exists
    if (result.rows.length === 0) {
        throw new AppError(401, INVALID_CREDENTIALS, "INVALID_CREDENTIALS");
    }

    const user = result.rows[0];

    // Verify password using Argon2
    const isPasswordValid = await argon2.verify(
        user.password_hash,
        password
    );

    if (!isPasswordValid) {
        throw new AppError(401, INVALID_CREDENTIALS, "INVALID_CREDENTIALS");
    }

    // Check if account is active
    if (user.status !== "active") {
        throw new AppError(
            403,
            "This account is suspended",
            "ACCOUNT_SUSPENDED"
        );
    }

    // Generate JWT Access Token
    const accessToken = jwt.sign(
        {
            id: user.id,
            sub: String(user.id),
            role: user.role
        },
        env.JWT_SECRET,
        {
            expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"]
        }
    );

    // Return user information and token
    return {
        user: {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            role: user.role
        },
        accessToken
    };
};
