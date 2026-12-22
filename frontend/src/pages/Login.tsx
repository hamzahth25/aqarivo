import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import "./login.css";

const Login = () => {
    const { login } = useAuth();
    const navigate = useNavigate();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // Handle login form submission
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        setError("");
        setLoading(true);

        try {
            await login(email, password);
            navigate("/", { replace: true });
        } catch (loginError) {
            setError(
                loginError instanceof Error
                    ? loginError.message
                    : "Unable to sign in"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="auth-page">
            <section className="auth-container">

                {/* Left side: Brand and property image */}
                <div className="auth-visual">
                    <div className="auth-brand">
                        <span className="brand-icon">A</span>
                        <span>AQARIVO</span>
                    </div>

                    <div className="visual-content">
                        <span className="visual-tag">FIND YOUR PLACE</span>
                        <h2>
                            Discover a place
                            <br />
                            you'll love to call
                            <br />
                            <span>home.</span>
                        </h2>
                        <p>
                            Explore properties and find your perfect place
                            across the Middle East.
                        </p>
                    </div>

                    <div className="visual-footer">
                        <span>Find your place. Start your story.</span>
                    </div>
                </div>

                {/* Right side: Login form */}
                <div className="auth-form-section">
                    <div className="auth-form-wrapper">

                        <div className="mobile-brand">
                            <span className="brand-icon">A</span>
                            <span>AQARIVO</span>
                        </div>

                        <div className="auth-heading">
                            <span className="auth-eyebrow">WELCOME BACK</span>
                            <h1>Welcome back</h1>
                            <p>
                                Enter your details to access your account.
                            </p>
                        </div>

                        <form className="auth-form" onSubmit={handleSubmit}>

                            {/* Email field */}
                            <div className="form-group">
                                <label htmlFor="email">Email address</label>
                                <input
                                    id="email"
                                    type="email"
                                    placeholder="name@example.com"
                                    value={email}
                                    onChange={(event) =>
                                        setEmail(event.target.value)
                                    }
                                    autoComplete="email"
                                    required
                                />
                            </div>

                            {/* Password field */}
                            <div className="form-group">
                                <div className="password-label">
                                    <label htmlFor="password">Password</label>
                                </div>

                                <div className="password-input-wrapper">
                                    <input
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Enter your password"
                                        value={password}
                                        onChange={(event) =>
                                            setPassword(event.target.value)
                                        }
                                        autoComplete="current-password"
                                        required
                                    />

                                    <button
                                        type="button"
                                        className="password-toggle"
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                    >
                                        {showPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>

                            {/* Error message */}
                            {error && (
                                <p className="auth-error" role="alert">
                                    {error}
                                </p>
                            )}

                            {/* Submit button */}
                            <button
                                type="submit"
                                className="auth-submit-button"
                                disabled={loading}
                            >
                                {loading ? "Signing in..." : "Sign in"}
                                {!loading && <span>→</span>}
                            </button>
                        </form>

                        <p className="auth-switch">
                            Don't have an account?
                            <Link to="/register">Create account</Link>
                        </p>

                        <p className="auth-terms">
                            By continuing, you agree to AQARIVO's Terms
                            of Service and Privacy Policy.
                        </p>
                    </div>
                </div>
            </section>
        </main>
    );
};

export default Login;