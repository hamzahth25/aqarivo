import { useState } from "react";

import SubscriptionCard from "../components/business/SubscriptionCard";
import DashboardLayout, { Notice } from "../components/layout/DashboardLayout";
import { seededPlans } from "../services/subscriptionPlans-service";

export default function Subscriptions() {
    const [message, setMessage] = useState("");

    return (
        <DashboardLayout role="owner" title="Subscription Plans" subtitle="Choose the plan that fits your real estate needs on AQARIVO.">
            {message && <Notice>{message}</Notice>}
            <div className="grid gap-4 md:grid-cols-3">
                {seededPlans.map((plan) => (
                    <SubscriptionCard key={plan.code} plan={plan} current={plan.code === "free"}
                        onChoose={() => setMessage(`Test checkout for ${plan.name} is not connected yet.`)} />
                ))}
            </div>
        </DashboardLayout>
    );
}
