import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLocale } from "../api";
import { LanguageToggle } from "../components/layout/DashboardLayout";
import { useAuth } from "../context/useAuth";
import { errorMessage } from "../services/api";
import "./auth.css";

export default function Register() {
    const { t } = useLocale();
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
            setError(t("Full name must be at least 3 characters.", "يجب أن يتكون الاسم من 3 أحرف على الأقل."));
            return;
        }
        if (password.length < 10) {
            setError(t("Password must be at least 10 characters.", "يجب أن تتكون كلمة المرور من 10 أحرف على الأقل."));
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
                        <span className="visual-tag">{t("YOUR JOURNEY STARTS HERE", "رحلتك تبدأ هنا")}</span>
                        <h2>{t("Find your place. Create your", "اعثر على مكانك. واكتب")}<br /><span>{t("next chapter.", "فصلك القادم.")}</span></h2>
                        <p>{t("Join AQARIVO and discover properties that match your lifestyle and dreams.", "انضم إلى أكاريفو واكتشف عقارات تناسب أسلوب حياتك وأحلامك.")}</p>
                    </div>
                    <div className="visual-footer">{t("Find your place. Start your story.", "اعثر على مكانك. ابدأ قصتك.")}</div>
                </div>

                <div className="auth-form-section register-form-section">
                    <div className="auth-form-wrapper">
                        <div className="flex justify-end text-sm"><LanguageToggle /></div>
                        <div className="mobile-brand"><span className="brand-icon">A</span><span>AQARIVO</span></div>
                        <div className="auth-heading">
                            <span className="auth-eyebrow">{t("GET STARTED", "ابدأ الآن")}</span>
                            <h1>{t("Create your account", "أنشئ حسابك")}</h1>
                            <p>{t("Join AQARIVO and start exploring your possibilities.", "انضم إلى أكاريفو وابدأ الاستكشاف.")}</p>
                        </div>

                        <form className="auth-form" onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="fullName">{t("Full name", "الاسم الكامل")}</label>
                                <input id="fullName" type="text" value={fullName}
                                    onChange={(event) => setFullName(event.target.value)}
                                    placeholder={t("Enter your full name", "أدخل اسمك الكامل")} autoComplete="name" minLength={3} maxLength={120} required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="registerEmail">{t("Email address", "البريد الإلكتروني")}</label>
                                <input id="registerEmail" type="email" value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    placeholder="name@example.com" autoComplete="email" maxLength={254} required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="registerPassword">{t("Password", "كلمة المرور")}</label>
                                <div className="password-input-wrapper">
                                    <input id="registerPassword" type={showPassword ? "text" : "password"}
                                        value={password} onChange={(event) => setPassword(event.target.value)}
                                        placeholder={t("Create a password", "أنشئ كلمة مرور")} autoComplete="new-password" minLength={10} required />
                                    <button type="button" className="password-toggle"
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        aria-label={showPassword ? t("Hide password", "إخفاء كلمة المرور") : t("Show password", "إظهار كلمة المرور")}>
                                        {showPassword ? t("Hide", "إخفاء") : t("Show", "إظهار")}
                                    </button>
                                </div>
                            </div>
                            <div className="form-group">
                                <label htmlFor="accountType">{t("Account type", "نوع الحساب")}</label>
                                <select id="accountType" className="auth-select" value={role}
                                    onChange={(event) => setRole(event.target.value as "customer" | "owner")}>
                                    <option value="customer">{t("Customer - Looking for properties", "عميل - أبحث عن عقار")}</option>
                                    <option value="owner">{t("Property Owner - Listing properties", "مالك عقار - أعرض عقارات")}</option>
                                </select>
                            </div>
                            {error && <p className="auth-error" role="alert">{error}</p>}
                            <button type="submit" className="auth-submit-button" disabled={loading}>
                                {loading ? t("Creating account...", "جارٍ إنشاء الحساب...") : t("Create account", "إنشاء حساب")} {!loading && <span className="inline-block rtl:rotate-180">→</span>}
                            </button>
                        </form>

                        <p className="auth-switch">{t("Already have an account?", "لديك حساب بالفعل؟")} <Link to="/login">{t("Sign in", "تسجيل الدخول")}</Link></p>
                        <p className="auth-terms">{t("By continuing, you agree to AQARIVO's Terms of Service and Privacy Policy.", "بالمتابعة، أنت توافق على شروط الخدمة وسياسة الخصوصية في أكاريفو.")}</p>
                    </div>
                </div>
            </section>
        </main>
    );
}
