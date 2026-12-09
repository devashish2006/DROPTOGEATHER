import { SiteFooter, SiteHeader } from "@/components/landing/site-header";
import { Hero } from "@/components/landing/hero";
import { Faq, Features, FinalCta, Ownership, Providers, Showcase, Speed } from "@/components/landing/sections";

// Fully static: prerendered once and served from the edge (no per-request auth lookup).
export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Providers />
        <Showcase />
        <Features />
        <Speed />
        <Ownership />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
