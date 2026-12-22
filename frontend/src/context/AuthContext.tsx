
import {createContext,useContext,useEffect,useState,type ReactNode,} from "react";
import {login as loginService,logout as logoutService,getCurrentUser,} from "../services/auth-service";
    

// Define the authenticated user structure
interface User {
    id: number;
    full_name: string;
    email: string;
    role: "customer" | "owner" | "admin";
    status: "active" | "suspended";
}

// Define the context structure
interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAuthenticated: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
}

// Create the authentication context
const AuthContext = createContext<AuthContextType | undefined>(
    undefined
);

// AuthProvider component
export const AuthProvider = ({
    children,
}: {
    children: ReactNode;
}) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    // Check if a user is already logged in
    useEffect(() => {
        const checkAuth = async () => {
            try {
                const response = await getCurrentUser();
                setUser(response.data);
            } catch {
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        checkAuth();
    }, []);

    // Login function
    const login = async (email: string, password: string) => {
        const response = await loginService({ email, password });
        const userData = response.data as User;

        setUser(userData);
    };

    // Logout function
    const logout = async () => {
        await logoutService();
        setUser(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                isAuthenticated: user !== null,
                login,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

// Custom hook to access authentication context
export const useAuth = () => {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used inside AuthProvider"
        );
    }

    return context;
};
