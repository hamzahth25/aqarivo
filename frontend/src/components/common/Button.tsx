import type { ButtonHTMLAttributes } from "react";

import { useText } from "../../api";

const variants = {
    primary: "bg-navy text-white border-navy hover:bg-navy-light dark:bg-navy-light dark:border-gold",
    outline: "bg-surface text-ink border-line hover:border-navy dark:hover:border-gold",
    danger: "bg-surface text-red-700 border-red-300 hover:bg-red-50 dark:text-red-300 dark:border-red-800 dark:hover:bg-red-950",
};

export default function Button({
    variant = "outline",
    className = "",
    children,
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
    const text = useText();
    return (
        <button
            type="button"
            className={`inline-flex items-center justify-center gap-2 rounded border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
            {...props}
        >
            {typeof children === "string" ? text(children) : children}
        </button>
    );
}
