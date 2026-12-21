import type { ButtonHTMLAttributes } from "react";

const variants = {
    primary: "bg-navy text-white border-navy hover:bg-navy-light",
    outline: "bg-white text-ink border-line hover:border-navy",
    danger: "bg-white text-red-700 border-red-300 hover:bg-red-50",
};

export default function Button({
    variant = "outline",
    className = "",
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
    return (
        <button
            type="button"
            className={`inline-flex items-center justify-center gap-2 rounded border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
            {...props}
        />
    );
}
