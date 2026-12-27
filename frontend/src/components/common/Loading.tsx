import { useLocale } from "../../api";

export default function Loading({ label }: { label?: string }) {
    const { t } = useLocale();
    return (
        <p role="status" className="py-10 text-center text-sm text-muted">
            {label ?? t("Loading…", "جارٍ التحميل…")}
        </p>
    );
}
