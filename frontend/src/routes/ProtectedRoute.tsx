import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import type { UserRole } from "../services/auth-service";

export default function ProtectedRoute({
    allowedRoles,
}: {
    allowedRoles?: UserRole[];
}) {
    const { isAuthenticated, loading, user } = useAuth();
    const location = useLocation();

    if (loading) {
        return <div className="grid min-h-screen place-items-center">Loading...</div>;
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    }

    if (
        allowedRoles
        && (
            !user
            || user.status !== "active"
            || !["customer", "owner", "admin"].includes(user.role)
            || !allowedRoles.includes(user.role)
        )
    ) {
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
}
