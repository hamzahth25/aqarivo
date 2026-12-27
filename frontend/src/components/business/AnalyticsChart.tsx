import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export interface ChartPoint {
    /** YYYY-MM-DD */
    date: string;
    value: number;
}

/** Slot 1 of the validated categorical palette; passes the contrast checks on the ivory page background. */
const BAR = "var(--color-chart)";
const HEIGHT = 240;
const MARGIN = { top: 22, right: 8, bottom: 28, left: 40 };
const MAX_BAR = 24; // thin marks: never fill the slot
const GAP = 2;      // surface-coloured gap between neighbouring bars

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A round upper bound and tick step, e.g. 23 -> 25 in steps of 5. */
function niceScale(max: number) {
    if (max <= 4) return { top: 4, step: 1 };
    const rough = max / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
    return { top: Math.ceil(max / step) * step, step };
}

/** Column with a 4px rounded top and a square base. */
function columnPath(x: number, y: number, w: number, h: number) {
    const r = Math.min(4, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * One series of columns (for example views per day). A single series has no legend; the title says what is
 * plotted. The tooltip also opens from the keyboard (arrow keys), and the same numbers are in the table view.
 */
export default function AnalyticsChart({ title, unit, data }: { title: string; unit: string; data: ChartPoint[] }) {
    const text = useText();
    const box = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(640);
    const [active, setActive] = useState<number | null>(null);

    useEffect(() => {
        const el = box.current;
        if (!el) return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.floor(entry.contentRect.width))));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const inner = { w: width - MARGIN.left - MARGIN.right, h: HEIGHT - MARGIN.top - MARGIN.bottom };
    const max = Math.max(0, ...data.map((d) => d.value));
    const { top, step } = niceScale(max);
    const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
    const slot = data.length ? inner.w / data.length : inner.w;
    const barW = Math.max(1, Math.min(MAX_BAR, slot - GAP));
    const yOf = (v: number) => MARGIN.top + inner.h - (v / top) * inner.h;
    const xOf = (i: number) => MARGIN.left + i * slot + (slot - barW) / 2;
    const peak = max > 0 ? data.findIndex((d) => d.value === max) : -1;
    const total = data.reduce((sum, d) => sum + d.value, 0);
    // About six date labels, always including the first and last day.
    const every = Math.max(1, Math.ceil(data.length / 6));

    function onKey(event: KeyboardEvent) {
        const last = data.length - 1;
        const next: Record<string, number> = {
            ArrowRight: Math.min(last, (active ?? -1) + 1), ArrowLeft: Math.max(0, (active ?? 1) - 1), Home: 0, End: last,
        };
        if (event.key in next) {
            event.preventDefault();
            setActive(next[event.key]);
        } else if (event.key === "Escape") {
            setActive(null);
        }
    }

    const tip = active !== null ? data[active] : null;
    const tipLeft = tip ? Math.min(Math.max(xOf(active!) + barW / 2, 70), width - 70) : 0;

    return (
        <figure className="rounded border border-line p-4">
            <figcaption className="mb-2 text-sm font-semibold">{text(title)}</figcaption>
            <div ref={box} className="relative">
                <svg width={width} height={HEIGHT} role="group" tabIndex={0} onKeyDown={onKey} onBlur={() => setActive(null)}
                    aria-label={`${text(title)}. ${total} ${text(unit)} in ${data.length} days${peak >= 0 ? `, most on ${dayLong(data[peak].date)} with ${max}` : ""}. Use the left and right arrow keys to read each day.`}
                    className="block max-w-full rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={MARGIN.left} x2={width - MARGIN.right} y1={yOf(t)} y2={yOf(t)} className="stroke-line" strokeWidth={1} />
                            <text x={MARGIN.left - 8} y={yOf(t)} dy="0.32em" textAnchor="end" className="fill-muted" fontSize={11}>{t.toLocaleString("en-US")}</text>
                        </g>
                    ))}
                    {data.map((d, i) => {
                        const h = (d.value / top) * inner.h;
                        return (
                            <g key={d.date}>
                                {d.value > 0 && <path d={columnPath(xOf(i), yOf(d.value), barW, h)} fill={BAR} opacity={active === null || active === i ? 1 : 0.55} />}
                                {/* The hit area is the whole day, much bigger than a thin bar. */}
                                <rect x={MARGIN.left + i * slot} y={MARGIN.top} width={slot} height={inner.h} fill="transparent"
                                    onPointerEnter={() => setActive(i)} onPointerMove={() => setActive(i)} onPointerLeave={() => setActive(null)} />
                                {(i % every === 0 || i === data.length - 1) && (i === data.length - 1 || data.length - 1 - i >= every + 1) && (
                                    <text x={i === data.length - 1 ? width - MARGIN.right : xOf(i) + barW / 2} y={HEIGHT - 8} textAnchor={i === data.length - 1 ? "end" : "middle"} className="fill-muted" fontSize={11}>{dayLabel(d.date)}</text>
                                )}
                            </g>
                        );
                    })}
                    {/* One direct label: the busiest day. */}
                    {peak >= 0 && (
                        <text x={Math.min(Math.max(xOf(peak) + barW / 2, MARGIN.left + 12), width - MARGIN.right - 12)} y={yOf(max) - 6} textAnchor="middle" className="fill-ink" fontSize={11} fontWeight={600}>{max}</text>
                    )}
                </svg>
                {tip && (
                    <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 rounded border border-line bg-surface px-3 py-2 text-xs shadow"
                        style={{ left: tipLeft, top: Math.max(0, yOf(tip.value) - 58) }}>
                        <p className="text-sm font-semibold">{tip.value.toLocaleString("en-US")} {text(tip.value === 1 ? unit.replace(/s$/, "") : unit)}</p>
                        <p className="text-muted">{dayLong(tip.date)}</p>
                    </div>
                )}
            </div>
            <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-muted">{text("View as table")}</summary>
                <div className="mt-2 max-h-56 overflow-auto rounded border border-line">
                    <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-sand"><tr><th scope="col" className="px-3 py-1.5 text-start text-xs">{text("Day")}</th><th scope="col" className="px-3 py-1.5 text-end text-xs">{text(unit)}</th></tr></thead>
                        <tbody className="divide-y divide-line">
                            {data.map((d) => <tr key={d.date}><td className="px-3 py-1.5">{dayLong(d.date)}</td><td className="px-3 py-1.5 text-end">{d.value.toLocaleString("en-US")}</td></tr>)}
                        </tbody>
                    </table>
                </div>
            </details>
        </figure>
    );
}import { useText } from "../../api";

