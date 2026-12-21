export default function Loading({ label = "Loading…" }: { label?: string }) {
    return (
        <p role="status" className="py-10 text-center text-sm text-muted">
            {label}
        </p>
    );
}
