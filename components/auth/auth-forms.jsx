"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CheckCircle2, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { authSchemas } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

function safeNext(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

function friendlyAuthError(error) {
  const msg = error?.message || "";
  if (/invalid login credentials/i.test(msg)) return "Incorrect email or password.";
  if (/email not confirmed/i.test(msg)) return "Confirm your email first. Check your inbox for the link.";
  if (/already registered|already exists/i.test(msg)) return "An account with this email already exists. Try signing in.";
  if (/rate limit/i.test(msg)) return "Too many attempts. Please wait a minute and try again.";
  if (/fetch/i.test(msg)) return "Can't reach the authentication service. Check your connection.";
  return msg || "Something went wrong. Please try again.";
}

function Heading({ title, subtitle }) {
  return (
    <div className="mb-8">
      <h1 className="text-[28px] font-semibold tracking-tight text-ink-950">{title}</h1>
      {subtitle && <p className="mt-2 text-[15px] text-ink-500">{subtitle}</p>}
    </div>
  );
}

export function LoginForm({ next, initialError }) {
  const router = useRouter();
  const [formError, setFormError] = useState(initialError || "");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(authSchemas.login) });

  async function onSubmit(values) {
    setFormError("");
    const { error } = await createClient().auth.signInWithPassword(values);
    if (error) return setFormError(friendlyAuthError(error));
    router.replace(safeNext(next));
    router.refresh();
  }

  return (
    <>
      <Heading title="Welcome back" subtitle="Sign in to manage your events." />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <Field id="email" label="Email" error={errors.email?.message}>
          {(a) => <Input type="email" autoComplete="email" placeholder="you@example.com" {...a} {...register("email")} />}
        </Field>
        <Field id="password" label="Password" error={errors.password?.message}>
          {(a) => <Input type="password" autoComplete="current-password" {...a} {...register("password")} />}
        </Field>
        <div className="-mt-1 flex justify-end">
          <Link href="/forgot-password" className="text-sm text-brand-600 hover:text-brand-700">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">
        New to DropTogether?{" "}
        <Link href="/signup" className="font-medium text-ink-950 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}

export function SignupForm() {
  const router = useRouter();
  const [formError, setFormError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(authSchemas.signup) });

  async function onSubmit({ fullName, email, password }) {
    setFormError("");
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard/storage`,
      },
    });
    if (error) return setFormError(friendlyAuthError(error));
    if (data.session) {
      toast.success("Account created. Let's connect your storage.");
      router.replace("/dashboard/storage");
      router.refresh();
      return;
    }
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-2xl bg-brand-50">
          <MailCheck className="size-6 text-brand-600" aria-hidden="true" />
        </div>
        <Heading title="Check your inbox" subtitle={`We sent a confirmation link to ${sentTo}. Click it to activate your account.`} />
        <Button href="/login" variant="secondary">
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <>
      <Heading title="Create your account" subtitle="Free to start. Bring your own storage: Supabase, R2, S3 or B2." />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <Field id="fullName" label="Your name" error={errors.fullName?.message}>
          {(a) => <Input autoComplete="name" placeholder="Priya Sharma" {...a} {...register("fullName")} />}
        </Field>
        <Field id="email" label="Email" error={errors.email?.message}>
          {(a) => <Input type="email" autoComplete="email" placeholder="you@example.com" {...a} {...register("email")} />}
        </Field>
        <Field id="password" label="Password" hint="At least 8 characters." error={errors.password?.message}>
          {(a) => <Input type="password" autoComplete="new-password" {...a} {...register("password")} />}
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-ink-950 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(authSchemas.forgot) });

  async function onSubmit({ email }) {
    setFormError("");
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    if (error && /rate limit/i.test(error.message)) return setFormError(friendlyAuthError(error));
    // Same response whether or not the account exists (prevents email enumeration).
    setSent(true);
  }

  if (sent) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-2xl bg-brand-50">
          <MailCheck className="size-6 text-brand-600" aria-hidden="true" />
        </div>
        <Heading title="Check your email" subtitle="If an account exists for that address, you'll get a link to reset your password." />
        <Button href="/login" variant="secondary">
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <>
      <Heading title="Reset your password" subtitle="Enter your email and we'll send you a reset link." />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <Field id="email" label="Email" error={errors.email?.message}>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register("email")} />}
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">
        <Link href="/login" className="font-medium text-ink-950 hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

export function ResetPasswordForm({ hasSession }) {
  const router = useRouter();
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(authSchemas.reset) });

  if (!hasSession) {
    return (
      <>
        <Heading title="Link expired" subtitle="This password reset link is invalid or has expired. Request a new one." />
        <Button href="/forgot-password">Request a new link</Button>
      </>
    );
  }

  async function onSubmit({ password }) {
    setFormError("");
    const { error } = await createClient().auth.updateUser({ password });
    if (error) return setFormError(friendlyAuthError(error));
    setDone(true);
    toast.success("Password updated");
    setTimeout(() => {
      router.replace("/dashboard");
      router.refresh();
    }, 900);
  }

  if (done) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto mb-4 size-10 text-emerald-500" aria-hidden="true" />
        <Heading title="Password updated" subtitle="Taking you to your dashboard…" />
      </div>
    );
  }

  return (
    <>
      <Heading title="Choose a new password" />
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}
        <Field id="password" label="New password" error={errors.password?.message}>
          {(a) => <Input type="password" autoComplete="new-password" {...a} {...register("password")} />}
        </Field>
        <Field id="confirm" label="Confirm password" error={errors.confirm?.message}>
          {(a) => <Input type="password" autoComplete="new-password" {...a} {...register("confirm")} />}
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Update password
        </Button>
      </form>
    </>
  );
}

function FormAlert({ children }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      {children}
    </div>
  );
}
