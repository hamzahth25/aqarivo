import type { ReactNode } from "react";

import { useText } from "../../api";

export default function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
    const text = useText();
    return (
        <div className="rounded border border-dashed border-line px-6 py-10 text-center">
            <p className="font-serif text-lg">{text(title)}</p>
            {children && <div className="mt-1 text-sm text-muted">{typeof children === "string" ? text(children) : children}</div>}
        </div>
    );
}
