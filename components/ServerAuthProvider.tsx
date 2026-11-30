"use client";

import { createContext, useContext, useEffect } from "react";
import useAuthStore from "@/stores/user/authStore";
import type { User } from "@/lib/api/user/user.api";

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
  useEffect(() => {
    useAuthStore.setState({
      user,
      isAuthenticated: status === "authenticated" && Boolean(user),
      authLoading: false,
      authInitialized: true,
      ...(status === "unauthenticated" && { lastLoginTime: null }),
    });
  }, [status, user]);

  return (
    <ServerAuthContext.Provider value={{ user, status }}>
      {children}
    </ServerAuthContext.Provider>
  );
}

export function useServerAuth() {
  return useContext(ServerAuthContext);
}
