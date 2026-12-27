import {
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { AuthContext } from "./auth-context";
import {
    getCurrentUser,
    login as loginService,
    logout as logoutService,
    register as registerService,
    type AuthUser,
    type RegisterInput,
} from "../services/auth-service";

function isValidActiveUser(user: AuthUser | null): user is AuthUser {
    return user !== null
        && user.status === "active"
        && ["customer", "owner", "admin"].includes(user.role);
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);
    const restorationRef = useRef<Promise<AuthUser | null> | null>(null);
    const operationRef = useRef(0);

    useEffect(() => {
        let cancelled = false;

        restorationRef.current ??= getCurrentUser()
            .then((currentUser) => isValidActiveUser(currentUser) ? currentUser : null)
            .catch(() => null);

        void restorationRef.current.then((currentUser) => {
            if (cancelled) return;
            if (operationRef.current === 0) setUser(currentUser);
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, []);

    const login = async (email: string, password: string) => {
        const operation = ++operationRef.current;
        try {
            const authenticatedUser = await loginService(email, password);
            if (operation === operationRef.current) {
                const activeUser: AuthUser = {
                    ...authenticatedUser,
                    status: "active",
                };
                setUser(isValidActiveUser(activeUser) ? activeUser : null);
            }
        } catch (error) {
            if (operation === operationRef.current) setUser(null);
            throw error;
        }
    };

    const register = async (input: RegisterInput) => {
        const operation = ++operationRef.current;
        await registerService(input);
        if (operation === operationRef.current) setUser(null);
    };

    const logout = async () => {
        const operation = ++operationRef.current;
        try {
            await logoutService();
        } finally {
            if (operation === operationRef.current) setUser(null);
        }
    };

    const refreshUser = async () => {
        const operation = ++operationRef.current;
        try {
            const currentUser = await getCurrentUser();
            if (operation === operationRef.current) {
                setUser(isValidActiveUser(currentUser) ? currentUser : null);
            }
        } catch {
            if (operation === operationRef.current) setUser(null);
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                isAuthenticated: isValidActiveUser(user),
                login,
                register,
                logout,
                refreshUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
