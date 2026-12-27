import { Check } from "lucide-react";

import { useText } from "../../api";
import type { Plan } from "../../services/subscriptionPlans-service";
import Button from "../common/Button";

export default function SubscriptionCard({ plan, current, onChoose }: { plan: Plan; current: boolean; onChoose: () => void }) {
    const text = useText();
    const features = [
        text("Up to {{count}} listings", { count: plan.listingLimit }),
        plan.featuredLimit ? text("{{count}} featured placements", { count: plan.featuredLimit }) : text("Basic listing exposure"),
        plan.priceUsd ? text("Priority support") : text("Standard support"),
    ];

    return (
        <article className="flex flex-col rounded border border-line p-5">
            <h2 className="font-serif text-xl font-bold">{plan.name}</h2>
            <p className="mt-1 min-h-10 text-sm text-muted">{plan.description}</p>
            <p className="mt-4 border-b border-line pb-4">
                <span className="font-serif text-3xl font-bold">${plan.priceUsd}</span>
                <span className="text-sm text-muted"> {text("/ month")}</span>
            </p>
            <ul className="my-5 flex-1 space-y-2 text-sm">
                {features.map((feature) => (
                    <li key={feature} className="flex items-center gap-2">
                        <Check size={16} className="text-gold" aria-hidden="true" />
                        {feature}
                    </li>
                ))}
            </ul>
            <Button variant={plan.priceUsd ? "primary" : "outline"} disabled={current || !plan.priceUsd} onClick={onChoose} className="w-full py-2">
                {current ? "Current plan" : plan.priceUsd ? text("Choose {{name}}", { name: plan.name }) : "Included without payment"}
            </Button>
        </article>
    );
}
