export function formatDateTime(value: string, ar: boolean) {
    return new Intl.DateTimeFormat(ar ? "ar-LB" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
