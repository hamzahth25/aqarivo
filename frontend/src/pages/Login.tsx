import { type FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLocale } from "../api";
import { LanguageToggle } from "../components/layout/DashboardLayout";
import { useAuth } from "../context/useAuth";
import { errorMessage } from "../services/api";
import "./auth.css";

export default function Login() {
    const { t } = useLocale();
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
                        <span className="visual-tag">{t("FIND YOUR PLACE", "اعثر على مكانك")}</span>
                        <h2>{t("Discover a place you'll love to call", "اكتشف مكاناً تحب أن تسميه")}<br /><span>{t("home.", "بيتك.")}</span></h2>
                        <p>{t("Explore properties and find your perfect place across the Middle East.", "استكشف العقارات واعثر على مكانك المثالي في الشرق الأوسط.")}</p>
                    </div>
                    <div className="visual-footer">{t("Find your place. Start your story.", "اعثر على مكانك. ابدأ قصتك.")}</div>
                </div>

                <div className="auth-form-section">
                    <div className="auth-form-wrapper">
                        <div className="flex justify-end text-sm"><LanguageToggle /></div>
                        <div className="mobile-brand"><span className="brand-icon">A</span><span>AQARIVO</span></div>
                        <div className="auth-heading">
                            <span className="auth-eyebrow">{t("WELCOME BACK", "أهلاً بعودتك")}</span>
                            <h1>{t("Welcome back", "أهلاً بعودتك")}</h1>
                            <p>{t("Enter your details to access your account.", "أدخل بياناتك للوصول إلى حسابك.")}</p>
                        </div>

                        <form className="auth-form" onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="email">{t("Email address", "البريد الإلكتروني")}</label>
                                <input id="email" type="email" value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    placeholder="name@example.com" autoComplete="email" required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="password">{t("Password", "كلمة المرور")}</label>
                                <div className="password-input-wrapper">
                                    <input id="password" type={showPassword ? "text" : "password"}
                                        value={password} onChange={(event) => setPassword(event.target.value)}
                                        placeholder={t("Enter your password", "أدخل كلمة المرور")} autoComplete="current-password" required />
                                    <button type="button" className="password-toggle"
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        aria-label={showPassword ? t("Hide password", "إخفاء كلمة المرور") : t("Show password", "إظهار كلمة المرور")}>
                                        {showPassword ? t("Hide", "إخفاء") : t("Show", "إظهار")}
                                    </button>
                                </div>
                            </div>
                            {error && <p className="auth-error" role="alert">{error}</p>}
                            <button type="submit" className="auth-submit-button" disabled={loading}>
                                {loading ? t("Signing in...", "جارٍ تسجيل الدخول...") : t("Sign in", "تسجيل الدخول")} {!loading && <span className="inline-block rtl:rotate-180">→</span>}
                            </button>
                        </form>

                        <p className="auth-switch">{t("Don't have an account?", "ليس لديك حساب؟")} <Link to="/register">{t("Create account", "إنشاء حساب")}</Link></p>
                        <p className="auth-terms">{t("By continuing, you agree to AQARIVO's Terms of Service and Privacy Policy.", "بالمتابعة، أنت توافق على شروط الخدمة وسياسة الخصوصية في أكاريفو.")}</p>
                    </div>
                </div>
            </section>
        </main>
    );
}
