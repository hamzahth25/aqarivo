import { type FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { errorMessage } from "../services/api";
import "./auth.css";

export default function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            await login(email.trim(), password);
            const state = location.state as { from?: string } | null;
            navigate(state?.from ?? "/", { replace: true });
        } catch (loginError) {
            setError(errorMessage(loginError));
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="auth-page">
            <section className="auth-container">
                <div className="auth-visual">
                    <div className="auth-brand"><span className="brand-icon">A</span><span>AQARIVO</span></div>
                    <div className="visual-content">
                        <span className="visual-tag">FIND YOUR PLACE</span>
                        <h2>Discover a place<br />you'll love to call<br /><span>home.</span></h2>
                        <p>Explore properties and find your perfect place across the Middle East.</p>
                    </div>
                    <div className="visual-footer">Find your place. Start your story.</div>
                </div>

                <div className="auth-form-section">
                    <div className="auth-form-wrapper">
                        <div className="mobile-brand"><span className="brand-icon">A</span><span>AQARIVO</span></div>
                        <div className="auth-heading">
                            <span className="auth-eyebrow">WELCOME BACK</span>
                            <h1>Welcome back</h1>
                            <p>Enter your details to access your account.</p>
                        </div>

                        <form className="auth-form" onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="email">Email address</label>
                                <input id="email" type="email" value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    placeholder="name@example.com" autoComplete="email" required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="password">Password</label>
                                <div className="password-input-wrapper">
                                    <input id="password" type={showPassword ? "text" : "password"}
                                        value={password} onChange={(event) => setPassword(event.target.value)}
                                        placeholder="Enter your password" autoComplete="current-password" required />
                                    <button type="button" className="password-toggle"
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}>
                                        {showPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>
                            {error && <p className="auth-error" role="alert">{error}</p>}
                            <button type="submit" className="auth-submit-button" disabled={loading}>
                                {loading ? "Signing in..." : "Sign in"} {!loading && <span>→</span>}
                            </button>
                        </form>

                        <p className="auth-switch">Don't have an account? <Link to="/register">Create account</Link></p>
                        <p className="auth-terms">By continuing, you agree to AQARIVO's Terms of Service and Privacy Policy.</p>
                    </div>
                </div>
            </section>
        </main>
    );
}
