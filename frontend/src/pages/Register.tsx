
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { register } from "../services/auth-service";
import "./Register.css";

const Register = () => {
    const navigate = useNavigate();

    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [role, setRole] = useState<"customer" | "owner">("customer");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // Handle registration form submission
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        setError("");
        setLoading(true);

        try {
            await register({
                full_name: fullName,
                email,
                password,
                role,
            });

            // Redirect to login after successful registration
            navigate("/login", { replace: true });
        } catch (registerError) {
            setError(
                registerError instanceof Error
                    ? registerError.message
                    : "Unable to create account"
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
                        <span className="visual-tag">YOUR JOURNEY STARTS HERE</span>
                        <h2>
                            Find your place.
                            <br />
                            Create your
                            <br />
                            <span>next chapter.</span>
                        </h2>
                        <p>
                            Join AQARIVO and discover properties
                            that match your lifestyle and dreams.
                        </p>
                    </div>

                    <div className="visual-footer">
                        <span>Find your place. Start your story.</span>
                    </div>
                </div>

                {/* Right side: Registration form */}
                <div className="auth-form-section">
                    <div className="auth-form-wrapper">

                        <div className="mobile-brand">
                            <span className="brand-icon">A</span>
                            <span>AQARIVO</span>
                        </div>

                        <div className="auth-heading">
                            <span className="auth-eyebrow">GET STARTED</span>
                            <h1>Create your account</h1>
                            <p>
                                Join AQARIVO and start exploring your possibilities.
                            </p>
                        </div>

                        <form className="auth-form" onSubmit={handleSubmit}>

                            {/* Full name */}
                            <div className="form-group">
                                <label htmlFor="fullName">Full name</label>
                                <input
                                    id="fullName"
                                    type="text"
                                    placeholder="Enter your full name"
                                    value={fullName}
                                    onChange={(event) =>
                                        setFullName(event.target.value)
                                    }
                                    autoComplete="name"
                                    required
                                />
                            </div>

                            {/* Email */}
                            <div className="form-group">
                                <label htmlFor="registerEmail">Email address</label>
                                <input
                                    id="registerEmail"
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

                            {/* Password */}
                            <div className="form-group">
                                <label htmlFor="registerPassword">Password</label>

                                <div className="password-input-wrapper">
                                    <input
                                        id="registerPassword"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Create a password"
                                        value={password}
                                        onChange={(event) =>
                                            setPassword(event.target.value)
                                        }
                                        autoComplete="new-password"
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

                            {/* Account type */}
                            <div className="form-group">
                                <label htmlFor="accountType">Account type</label>

                                <select
                                    id="accountType"
                                    className="auth-select"
                                    value={role}
                                    onChange={(event) =>
                                        setRole(
                                            event.target.value as "customer" | "owner"
                                        )
                                    }
                                >
                                    <option value="customer">
                                        Customer - Looking for properties
                                    </option>
                                    <option value="owner">
                                        Property Owner - Listing properties
                                    </option>
                                </select>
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
                                {loading ? "Creating account..." : "Create account"}
                                {!loading && <span>→</span>}
                            </button>
                        </form>

                        <p className="auth-switch">
                            Already have an account?
                            <Link to="/login">Sign in</Link>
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

export default Register;
