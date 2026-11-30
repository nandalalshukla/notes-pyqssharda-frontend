import LoginForm from "@/components/forms/loginForm";
import { ServerAuthProvider } from "@/components/ServerAuthProvider";
import { getServerAuthStatus, safeReturnTo } from "@/lib/server/auth";
import { redirect } from "next/navigation";

const LoginPage = async ({ searchParams }: { searchParams: Promise<{ next?: string }> }) => {
  const { next } = await searchParams;
  const nextPath = next ? safeReturnTo(next) : "/";
  const status = await getServerAuthStatus();
  if (status === "authenticated") redirect(nextPath);
  if (status === "unavailable") {
    throw new Error("Authentication service is temporarily unavailable.");
  }

  return (
    <ServerAuthProvider user={null} status="unauthenticated">
      <LoginForm nextPath={nextPath} />
    </ServerAuthProvider>
  );
};
export default LoginPage;
