import { Navigate, Route, Routes } from "react-router-dom";

import AdminDashboard from "../pages/admin/AdminDashboard";
import ManageProperties from "../pages/admin/ManageProperties";
import ManageUsers from "../pages/admin/ManageUsers";
import PlatformAnalytics from "../pages/admin/PlatformAnalytics";
import Reports from "../pages/admin/Reports";
import InvestmentCalculator from "../pages/InvestmentCalculator";
import MortgageCalculator from "../pages/MortgageCalculator";
import OwnerAnalytics from "../pages/OwnerAnalytics";
import FeaturedProperties from "../pages/FeaturedProperties";
import Subscriptions from "../pages/Subscriptions";
import Login from "../pages/Login";
import Register from "../pages/Register";
import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "../context/useAuth";
import Profile from "../pages/Profile";

function RootRedirect() {
    const { isAuthenticated, loading, user } = useAuth();

    if (loading) {
        return <div className="grid min-h-screen place-items-center">Loading...</div>;
    }
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }
    if (user?.role === "owner") {
        return <Navigate to="/owner/subscription" replace />;
    }
    if (user?.role === "customer") {
        return <Navigate to="/calculators/investment" replace />;
    }
    return <Navigate to="/admin" replace />;
}

/** Business & Administration routes. Other modules add their own routes here. */
export default function AppRoutes() {
    return (
        <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route element={<ProtectedRoute />}>
                <Route path="/profile" element={<Profile />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/users" element={<ManageUsers />} />
                <Route path="/admin/properties" element={<ManageProperties />} />
                <Route path="/admin/analytics" element={<PlatformAnalytics />} />
                <Route path="/admin/reports" element={<Reports />} />
                <Route path="/admin/subscriptions" element={<Subscriptions admin />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["owner"]} />}>
                <Route path="/owner/subscription" element={<Subscriptions />} />
                <Route path="/owner/featured" element={<FeaturedProperties />} />
                <Route path="/owner/analytics" element={<OwnerAnalytics />} />
            </Route>

            <Route path="/calculators/mortgage" element={<MortgageCalculator />} />
            <Route path="/calculators/investment" element={<InvestmentCalculator />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}
