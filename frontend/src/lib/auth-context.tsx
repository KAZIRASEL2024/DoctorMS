"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { User, ClinicMembership, ClinicRole, SystemRole } from "@/types";
import { apiClient, getBaseUrl } from "@/lib/api-client";

interface AuthContextType {
  user: User | null;
  token: string | null;
  activeClinicId: string | null;
  currentRole: ClinicRole | SystemRole | null;
  activeMembership: ClinicMembership | null;
  isLoading: boolean;
  isAuthLoading: boolean;
  isHydrated: boolean;
  login: {
    (email: string, password: string): Promise<User>;
    (token: string, refreshToken: string, user: User, defaultClinicId?: string): Promise<User>;
  };
  logout: () => void;
  switchClinic: (clinicId: string) => void;
  updateUser: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [activeClinicId, setActiveClinicId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const readLocalStorageAuth = () => {
    if (typeof window === "undefined") return { token: null, user: null, clinicId: null };
    const storedToken = localStorage.getItem("access_token") || localStorage.getItem("token") || null;
    const storedUserRaw = localStorage.getItem("user_info") || localStorage.getItem("user") || null;
    const storedClinicId = localStorage.getItem("active_clinic_id") || null;

    let parsedUser: User | null = null;
    if (storedUserRaw) {
      try {
        parsedUser = JSON.parse(storedUserRaw);
      } catch (err) {
        console.error("Failed to parse stored user", err);
      }
    }
    return { token: storedToken, user: parsedUser, clinicId: storedClinicId };
  };

  const logout = async () => {
    if (typeof window !== "undefined") {
      const accessToken =
        localStorage.getItem("access_token") || localStorage.getItem("token") || null;
      const refreshToken = localStorage.getItem("refresh_token") || null;

      // Best-effort server-side revocation of both access & refresh tokens so
      // logged-out / stolen tokens cannot be reused (Redis JWT blocklist).
      try {
        await fetch(`${getBaseUrl()}/auth/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({ refresh_token: refreshToken || "" }),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        // Ignore revocation failures; client-side cleanup still runs.
      }

      localStorage.removeItem("access_token");
      localStorage.removeItem("token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("user_info");
      localStorage.removeItem("user");
      localStorage.removeItem("active_clinic_id");
    }

    setToken(null);
    setUser(null);
    setActiveClinicId(null);
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  };

  useEffect(() => {
    const { token: storedToken, user: storedUser, clinicId: storedClinicId } = readLocalStorageAuth();

    if (storedToken) {
      setToken(storedToken);
      if (storedUser) {
        setUser(storedUser);
        setActiveClinicId(storedClinicId || storedUser.clinic_memberships?.[0]?.clinic_id || null);
      }

      // Background silent verification using strict 8s timeout; preserve cached session if offline
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      fetch(`${getBaseUrl()}/auth/me`, {
        headers: {
          Authorization: `Bearer ${storedToken}`,
          ...(storedClinicId ? { "X-Clinic-ID": storedClinicId } : {}),
        },
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            logout();
          } else if (res.ok) {
            const freshUser = await res.json();
            setUser(freshUser);
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem("user_info", JSON.stringify(freshUser));
                localStorage.setItem("user", JSON.stringify(freshUser));
              } catch (e) {}
            }
          }
        })
        .catch(() => {
          // Network offline / unreachable: preserve cached session safely, NEVER logout
        })
        .finally(() => {
          clearTimeout(timeoutId);
        });
    }
    setIsLoading(false);
    setIsHydrated(true);

    // Cross-tab authentication synchronization
    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key === "access_token" ||
        e.key === "token" ||
        e.key === "user_info" ||
        e.key === "user" ||
        e.key === "active_clinic_id"
      ) {
        const fresh = readLocalStorageAuth();
        if (fresh.token && fresh.user) {
          setToken(fresh.token);
          setUser(fresh.user);
          setActiveClinicId(fresh.clinicId || fresh.user.clinic_memberships?.[0]?.clinic_id || null);
        } else if (!fresh.token && !fresh.user) {
          setToken(null);
          setUser(null);
          setActiveClinicId(null);
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const persistAuthSession = (
    accessToken: string,
    refreshToken: string,
    userData: User,
    defaultClinicId?: string
  ): User => {
    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("token", accessToken);
    localStorage.setItem("refresh_token", refreshToken || "");
    localStorage.setItem("user_info", JSON.stringify(userData));
    localStorage.setItem("user", JSON.stringify(userData));

    const selectedClinicId =
      defaultClinicId || userData.clinic_memberships?.[0]?.clinic_id || null;

    if (selectedClinicId) {
      localStorage.setItem("active_clinic_id", selectedClinicId);
    }

    setToken(accessToken);
    setUser(userData);
    setActiveClinicId(selectedClinicId);
    setIsLoading(false);
    setIsHydrated(true);
    return userData;
  };

  async function login(email: string, password: string): Promise<User>;
  async function login(
    accessToken: string,
    refreshToken: string,
    userData: User,
    defaultClinicId?: string
  ): Promise<User>;
  async function login(
    arg1: string,
    arg2: string,
    userDataArg?: User,
    defaultClinicId?: string
  ): Promise<User> {
    // Session persistence mode (e.g. after patient self-registration)
    if (userDataArg) {
      return persistAuthSession(arg1, arg2, userDataArg, defaultClinicId);
    }

    // Credential authentication mode using apiClient with strict 8000ms timeout
    try {
      const data = await apiClient<{
        access_token: string;
        refresh_token: string;
        user?: User;
        active_clinic_id?: string;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: arg1.trim(), password: arg2 }),
        timeout: 8000,
      });

      if (!data?.access_token) {
        throw new Error("Authentication response missing access token.");
      }

      let resolvedUser: User | undefined = data.user;
      if (!resolvedUser) {
        try {
          resolvedUser = await apiClient<User>("/auth/me", {
            timeout: 8000,
            headers: {
              Authorization: `Bearer ${data.access_token}`,
              ...(data.active_clinic_id ? { "X-Clinic-ID": data.active_clinic_id } : {}),
            },
          });
        } catch {
          // Fall back to JWT payload claims if /auth/me fails or times out
          try {
            const payloadB64 = data.access_token.split(".")[1] || "";
            const claims = JSON.parse(atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/")));
            resolvedUser = {
              id: String(claims.sub || ""),
              email: String(claims.email || arg1.trim()),
              first_name: "User",
              last_name: "",
              system_role: (claims.system_role || "PATIENT") as SystemRole,
              clinic_memberships: [],
              is_active: true,
              created_at: new Date().toISOString(),
            } as User;
          } catch {
            throw new Error("Unable to resolve user profile after login.");
          }
        }
      }

      return persistAuthSession(
        data.access_token,
        data.refresh_token,
        resolvedUser,
        data.active_clinic_id
      );
    } catch (err: any) {
      throw new Error(err?.message || "Failed to connect to backend server");
    }
  }

  const switchClinic = (clinicId: string) => {
    localStorage.setItem("active_clinic_id", clinicId);
    setActiveClinicId(clinicId);
    window.location.reload();
  };

  const updateUser = (updatedFields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...updatedFields } as User;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("user_info", JSON.stringify(updated));
          localStorage.setItem("user", JSON.stringify(updated));
        } catch (e) { }
      }
      return updated;
    });
  };

  const activeMembership =
    user?.clinic_memberships?.find((m) => m.clinic_id === activeClinicId) || null;

  const currentRole: ClinicRole | SystemRole | null =
    user?.system_role === "SUPER_ADMIN"
      ? "SUPER_ADMIN"
      : user?.system_role === "PATIENT"
        ? "PATIENT"
        : user?.system_role === "NURSE" || activeMembership?.role === "NURSE"
          ? "NURSE"
          : user?.system_role === "LAB_ASSISTANT" || activeMembership?.role === "LAB_ASSISTANT"
            ? "LAB_ASSISTANT"
            : activeMembership?.role || (user?.role as ClinicRole | SystemRole) || user?.system_role || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        activeClinicId,
        currentRole,
        activeMembership,
        isLoading,
        isAuthLoading: isLoading || !isHydrated,
        isHydrated,
        login,
        logout,
        switchClinic,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
