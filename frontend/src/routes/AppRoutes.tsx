import { Navigate, Route, Routes } from "react-router-dom";

import AdminDashboard from "../pages/admin/AdminDashboard";
import ManageProperties from "../pages/admin/ManageProperties";
import ManageUsers from "../pages/admin/ManageUsers";
import Reports from "../pages/admin/Reports";
import InvestmentCalculator from "../pages/InvestmentCalculator";
import MortgageCalculator from "../pages/MortgageCalculator";
import Subscriptions from "../pages/Subscriptions";

/** Business & Administration routes. Other modules add their own routes here. */
export default function AppRoutes() {
    return (
        <Routes>
            <Route path="/" element={<Navigate to="/admin" replace />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<ManageUsers />} />
            <Route path="/admin/properties" element={<ManageProperties />} />
            <Route path="/admin/reports" element={<Reports />} />
            <Route path="/admin/subscriptions" element={<Subscriptions admin />} />
            <Route path="/owner/subscription" element={<Subscriptions />} />
            <Route path="/calculators/mortgage" element={<MortgageCalculator />} />
            <Route path="/calculators/investment" element={<InvestmentCalculator />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
    );
}
