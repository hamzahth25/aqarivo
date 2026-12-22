
import { pool } from "../config/database";
import argon2 from "argon2";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";

// Register a new user
export const registerUser = async (
    name: string,
    email: string,
    password: string,
    role: "customer" | "owner"
) => {
    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // Check if email already exists
    const existingUser = await pool.query(
        "SELECT id FROM users WHERE email = $1",
        [normalizedEmail]
    );

    // If email already exists, throw an error
    if (existingUser.rows.length > 0) {
        throw new Error("Email already exists");
    }

    // Hash the password using Argon2
    const hashedPassword = await argon2.hash(password);

    // Insert the new user into the users table
    const result = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, full_name, email, role`,
        [name.trim(), normalizedEmail, hashedPassword, role]
    );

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
        throw new Error("Invalid email or password");
    }

    const user = result.rows[0];

    // Verify password using Argon2
    const isPasswordValid = await argon2.verify(
        user.password_hash,
        password
    );

    if (!isPasswordValid) {
        throw new Error("Invalid email or password");
    }

    // Check if account is active
    if (user.status !== "active") {
        throw new Error("Account is suspended");
    }

    // Generate JWT Access Token
    const accessToken = jwt.sign(
        {
            id: user.id,
            role: user.role
        },
        env.JWT_SECRET,
        {
            expiresIn: parseInt(env.JWT_EXPIRES_IN, 10)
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
