
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Protect routes from unauthenticated users
const ProtectedRoute = () => {
    const { isAuthenticated, loading } = useAuth();

    // Wait until authentication check is complete
    if (loading) {
        return <p>Loading...</p>;
    }

    // Redirect unauthenticated users to login
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    // Allow authenticated users to access the route
    return <Outlet />;
};

export default ProtectedRoute;
