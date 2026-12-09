import { LoginForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = typeof params?.next === "string" ? params.next : "/dashboard";
  const error = typeof params?.error === "string" ? params.error.slice(0, 200) : "";
  return <LoginForm next={next} initialError={error} />;
}
