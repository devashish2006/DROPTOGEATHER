import { SiteFooter, SiteHeader } from "@/components/landing/site-header";
import { Hero } from "@/components/landing/hero";
import { Faq, Features, FinalCta, HowItWorks, Ownership, R2Explainer } from "@/components/landing/sections";
import { getCurrentUser } from "@/lib/supabase/server";

async function isSignedIn() {
  try {
    const { user } = await getCurrentUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

export default async function LandingPage() {
  const signedIn = await isSignedIn();
  return (
    <>
      <SiteHeader signedIn={signedIn} />
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Features />
        <Ownership />
        <R2Explainer />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
