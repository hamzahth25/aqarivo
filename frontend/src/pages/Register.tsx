import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { errorMessage } from "../services/api";
import "./auth.css";

export default function Register() {
    const { register } = useAuth();
    const navigate = useNavigate();
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [role, setRole] = useState<"customer" | "owner">("customer");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");

        if (fullName.trim().length < 3) {
            setError("Full name must be at least 3 characters.");
            return;
        }
        if (password.length < 10) {
            setError("Password must be at least 10 characters.");
            return;
        }

        setLoading(true);
        try {
            await register({
                full_name: fullName.trim(),
                email: email.trim(),
                password,
                role,
            });
            navigate("/login", { replace: true });
        } catch (registerError) {
            setError(errorMessage(registerError));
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
                        <span className="visual-tag">YOUR JOURNEY STARTS HERE</span>
                        <h2>Find your place.<br />Create your<br /><span>next chapter.</span></h2>
                        <p>Join AQARIVO and discover properties that match your lifestyle and dreams.</p>
                    </div>
                    <div className="visual-footer">Find your place. Start your story.</div>
                </div>

                <div className="auth-form-section register-form-section">
                    <div className="auth-form-wrapper">
                        <div className="mobile-brand"><span className="brand-icon">A</span><span>AQARIVO</span></div>
                        <div className="auth-heading">
                            <span className="auth-eyebrow">GET STARTED</span>
                            <h1>Create your account</h1>
                            <p>Join AQARIVO and start exploring your possibilities.</p>
                        </div>

                        <form className="auth-form" onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="fullName">Full name</label>
                                <input id="fullName" type="text" value={fullName}
                                    onChange={(event) => setFullName(event.target.value)}
                                    placeholder="Enter your full name" autoComplete="name" minLength={3} maxLength={120} required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="registerEmail">Email address</label>
                                <input id="registerEmail" type="email" value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    placeholder="name@example.com" autoComplete="email" maxLength={254} required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="registerPassword">Password</label>
                                <div className="password-input-wrapper">
                                    <input id="registerPassword" type={showPassword ? "text" : "password"}
                                        value={password} onChange={(event) => setPassword(event.target.value)}
                                        placeholder="Create a password" autoComplete="new-password" minLength={10} required />
                                    <button type="button" className="password-toggle"
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}>
                                        {showPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>
                            <div className="form-group">
                                <label htmlFor="accountType">Account type</label>
                                <select id="accountType" className="auth-select" value={role}
                                    onChange={(event) => setRole(event.target.value as "customer" | "owner")}>
                                    <option value="customer">Customer - Looking for properties</option>
                                    <option value="owner">Property Owner - Listing properties</option>
                                </select>
                            </div>
                            {error && <p className="auth-error" role="alert">{error}</p>}
                            <button type="submit" className="auth-submit-button" disabled={loading}>
                                {loading ? "Creating account..." : "Create account"} {!loading && <span>→</span>}
                            </button>
                        </form>

                        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
                        <p className="auth-terms">By continuing, you agree to AQARIVO's Terms of Service and Privacy Policy.</p>
                    </div>
                </div>
            </section>
        </main>
    );
}
