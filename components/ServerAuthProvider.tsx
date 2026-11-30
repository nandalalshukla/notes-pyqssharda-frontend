"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import useAuthStore from "@/stores/user/authStore";
import type { User } from "@/lib/api/user/user.api";
import { normalizeAuthUser } from "@/lib/authUser";

interface ServerAuthContextValue {
  user: User | null;
  status: "authenticated" | "unauthenticated" | "unavailable";
}

const ServerAuthContext = createContext<ServerAuthContextValue>({
  user: null,
  status: "unauthenticated",
});

export function ServerAuthProvider({
  children,
  user,
  status,
}: {
  children: React.ReactNode;
  user: User | null;
  status: "authenticated" | "unauthenticated" | "unavailable";
}) {
  const normalizedUser = useMemo(() => normalizeAuthUser(user), [user]);
  useEffect(() => {
    useAuthStore.setState({
      user: normalizedUser,
      isAuthenticated: status === "authenticated" && Boolean(normalizedUser),
      authLoading: false,
      authInitialized: true,
      ...(status === "unauthenticated" && { lastLoginTime: null }),
    });
  }, [status, normalizedUser]);

  return (
    <ServerAuthContext.Provider value={{ user: normalizedUser, status }}>
      {children}
    </ServerAuthContext.Provider>
  );
}

export function useServerAuth() {
  return useContext(ServerAuthContext);
}
