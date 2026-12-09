import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo withText={false} />
      <p className="mt-6 font-mono text-sm text-brand-600">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink-950">Page not found</h1>
      <p className="mt-2 text-ink-500">The page you&apos;re looking for doesn&apos;t exist or you don&apos;t have access to it.</p>
      <Button href="/" className="mt-8">
        Back home
      </Button>
    </main>
  );
}
