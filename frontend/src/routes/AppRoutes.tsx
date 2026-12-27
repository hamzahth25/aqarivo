import { Navigate, Route, Routes, useParams } from "react-router-dom";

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
import CustomerHome from "../pages/account/CustomerHome";
import Messages from "../pages/account/Messages";
import Notifications from "../pages/account/Notifications";
import SavedProperties from "../pages/account/SavedProperties";
import SavedSearches from "../pages/account/SavedSearches";
import Viewings from "../pages/account/Viewings";
import MarketLayout from "../MarketLayout";
import Owner from "../Owner";
import { Home } from "../Home";
import { Explore } from "../Explore";
import { Compare } from "../Compare";
import { Details } from "../Details";
import { OwnerListings } from "../OwnerListings";
import { PropertyEditor } from "../PropertyEditor";
import { PropertyManager } from "../PropertyManager";

// A new key resets the page state when moving from one listing to another
function PropertyDetails() {
    const { id } = useParams();
    return <Details key={id} />;
}

/** Sends a signed-in user to the dashboard for their role. */
function DashboardRedirect() {
    const { isAuthenticated, loading, user } = useAuth();

    if (loading) {
        return <div className="grid min-h-screen place-items-center">Loading...</div>;
    }
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }
    if (user?.role === "owner") {
        return <Navigate to="/owner" replace />;
    }
    if (user?.role === "customer") {
        return <Navigate to="/account" replace />;
    }
    return <Navigate to="/admin" replace />;
}

/** All application routes. The marketplace pages are public; dashboards need a role. */
export default function AppRoutes() {
    return (
        <Routes>
            {/* Public marketplace (Developer 1): no sign-in needed */}
            <Route element={<MarketLayout />}>
                <Route path="/" element={<Home />} />
                <Route path="/properties" element={<Explore />} />
                <Route path="/properties/:id" element={<PropertyDetails />} />
                <Route path="/compare" element={<Compare />} />
            </Route>

            <Route path="/dashboard" element={<DashboardRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route element={<ProtectedRoute />}>
                <Route path="/profile" element={<Profile />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
                <Route path="/account" element={<CustomerHome />} />
                <Route path="/account/saved" element={<SavedProperties />} />
                <Route path="/account/searches" element={<SavedSearches />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["customer", "owner"]} />}>
                <Route path="/account/viewings" element={<Viewings />} />
                <Route path="/account/messages" element={<Messages />} />
                <Route path="/account/messages/:id" element={<Messages />} />
                <Route path="/account/notifications" element={<Notifications />} />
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
                <Route element={<Owner />}>
                    <Route path="/owner" element={<OwnerListings />} />
                    <Route path="/owner/new" element={<PropertyEditor />} />
                    <Route path="/owner/:id" element={<PropertyManager />} />
                    <Route path="/owner/:id/edit" element={<PropertyManager edit />} />
                </Route>
            </Route>

            <Route path="/calculators/mortgage" element={<MortgageCalculator />} />
            <Route path="/calculators/investment" element={<InvestmentCalculator />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}
