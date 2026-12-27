import { type ChangeEvent, type FormEvent, useState } from "react";
import DashboardLayout, { Notice } from "../components/layout/DashboardLayout";
import { useLocale } from "../api";
import { useAuth } from "../context/useAuth";
import { errorMessage } from "../services/api";
import {
    avatarUrl,
    changePassword,
    updateProfile,
    uploadAvatar,
} from "../services/profile-service";

export default function Profile() {
    const { t } = useLocale();
    const { user, refreshUser } = useAuth();
    const [fullName, setFullName] = useState(user?.full_name ?? "");
    const [email, setEmail] = useState(user?.email ?? "");
    const [phone, setPhone] = useState(user?.phone ?? "");
    const [businessName, setBusinessName] = useState(user?.business_name ?? "");
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [avatarSaving, setAvatarSaving] = useState(false);

    async function saveProfile(event: FormEvent) {
        event.preventDefault();
        setError("");
        setMessage("");
        if (fullName.trim().length < 3) {
            setError(t("Full name must be at least 3 characters.", "يجب أن يتكون الاسم من 3 أحرف على الأقل."));
            return;
        }
        setSaving(true);
        try {
            await updateProfile({
                full_name: fullName.trim(),
                email: email.trim(),
                phone: phone.trim() || null,
                business_name: businessName.trim() || null,
            });
            await refreshUser();
            setMessage(t("Profile updated successfully.", "تم تحديث الملف الشخصي."));
        } catch (saveError) {
            setError(errorMessage(saveError));
        } finally {
            setSaving(false);
        }
    }

    async function savePassword(event: FormEvent) {
        event.preventDefault();
        setError("");
        setMessage("");
        if (newPassword.length < 10) {
            setError(t("New password must be at least 10 characters.", "يجب أن تتكون كلمة المرور الجديدة من 10 أحرف على الأقل."));
            return;
        }
        if (newPassword !== confirmPassword) {
            setError(t("Passwords do not match.", "كلمتا المرور غير متطابقتين."));
            return;
        }
        setSaving(true);
        try {
            await changePassword({
                current_password: currentPassword,
                new_password: newPassword,
                confirm_password: confirmPassword,
            });
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setMessage(t("Password changed successfully.", "تم تغيير كلمة المرور."));
        } catch (passwordError) {
            setError(errorMessage(passwordError));
        } finally {
            setSaving(false);
        }
    }

    async function saveAvatar(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) return;
        setError("");
        setMessage("");
        setAvatarSaving(true);
        try {
            await uploadAvatar(file);
            await refreshUser();
            setMessage(t("Avatar updated successfully.", "تم تحديث الصورة."));
        } catch (avatarError) {
            setError(errorMessage(avatarError));
        } finally {
            setAvatarSaving(false);
            event.target.value = "";
        }
    }

    const role = user?.role === "customer" ? "customer" : user?.role === "owner" ? "owner" : "admin";
    const image = avatarUrl(user?.avatar_url);

    return (
        <DashboardLayout role={role} title={t("Profile", "الملف الشخصي")} subtitle={t("Manage your account details and security.", "إدارة بيانات حسابك وأمانه.")}>
            {message && <Notice>{message}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}

            <section className="mb-6 max-w-3xl rounded border border-line bg-surface p-5">
                <h2 className="font-serif text-xl font-bold">{t("Avatar", "الصورة الشخصية")}</h2>
                <div className="mt-4 flex items-center gap-5">
                    {image
                        ? <img src={image} alt={t("Profile avatar", "الصورة الشخصية")} className="h-24 w-24 rounded-full object-cover" />
                        : <div className="grid h-24 w-24 place-items-center rounded-full bg-sand text-3xl font-bold text-ink">{fullName.charAt(0).toUpperCase() || "A"}</div>}
                    <label className="cursor-pointer rounded border border-line px-4 py-2 text-sm font-semibold">
                        {avatarSaving ? t("Uploading...", "جارٍ الرفع...") : t("Choose image", "اختر صورة")}
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={saveAvatar} className="hidden" disabled={avatarSaving} />
                    </label>
                </div>
            </section>

            <form onSubmit={saveProfile} className="mb-6 grid max-w-3xl gap-4 rounded border border-line bg-surface p-5 sm:grid-cols-2">
                <h2 className="font-serif text-xl font-bold sm:col-span-2">{t("Profile details", "بيانات الملف الشخصي")}</h2>
                <label className="text-sm font-medium">{t("Full name", "الاسم الكامل")}<input className="field mt-1" value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={3} maxLength={120} required /></label>
                <label className="text-sm font-medium">{t("Email", "البريد الإلكتروني")}<input type="email" className="field mt-1" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
                <label className="text-sm font-medium">{t("Phone", "الهاتف")}<input className="field mt-1" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} /></label>
                {user?.role === "owner" && <label className="text-sm font-medium">{t("Business name", "الاسم التجاري")}<input className="field mt-1" value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={160} /></label>}
                <button type="submit" disabled={saving} className="rounded bg-navy px-4 py-2 text-sm font-semibold text-white dark:bg-navy-light sm:col-span-2">{saving ? t("Saving...", "جارٍ الحفظ...") : t("Save profile", "حفظ الملف")}</button>
            </form>

            <form onSubmit={savePassword} className="grid max-w-3xl gap-4 rounded border border-line bg-surface p-5 sm:grid-cols-2">
                <h2 className="font-serif text-xl font-bold sm:col-span-2">{t("Change password", "تغيير كلمة المرور")}</h2>
                <label className="text-sm font-medium sm:col-span-2">{t("Current password", "كلمة المرور الحالية")}<input type="password" className="field mt-1" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
                <label className="text-sm font-medium">{t("New password", "كلمة المرور الجديدة")}<input type="password" className="field mt-1" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={10} required /></label>
                <label className="text-sm font-medium">{t("Confirm password", "تأكيد كلمة المرور")}<input type="password" className="field mt-1" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={10} required /></label>
                <button type="submit" disabled={saving} className="rounded bg-navy px-4 py-2 text-sm font-semibold text-white dark:bg-navy-light sm:col-span-2">{saving ? t("Saving...", "جارٍ الحفظ...") : t("Change password", "تغيير كلمة المرور")}</button>
            </form>
        </DashboardLayout>
    );
}
