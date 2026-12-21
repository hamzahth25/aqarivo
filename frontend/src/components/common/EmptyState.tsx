import type { ReactNode } from "react";

export default function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className="rounded border border-dashed border-line px-6 py-10 text-center">
            <p className="font-serif text-lg">{title}</p>
            {children && <div className="mt-1 text-sm text-muted">{children}</div>}
        </div>
    );
}
