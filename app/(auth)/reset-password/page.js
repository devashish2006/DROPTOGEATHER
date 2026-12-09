import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  let hasSession = false;
  try {
    const { user } = await getCurrentUser();
    hasSession = Boolean(user);
  } catch {
    hasSession = false;
  }
  return <ResetPasswordForm hasSession={hasSession} />;
}
