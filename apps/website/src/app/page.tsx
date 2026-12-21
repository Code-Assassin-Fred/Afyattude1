import Link from 'next/link';
import { ArrowRight, HeartPulse, Utensils } from 'lucide-react';
import { AndroidAppLinks, WebAppLoginButton } from '@/components/app-links';
import { Container, Eyebrow, MedicalDisclaimer, PatternBand } from '@/components/ui';

export default function HomePage() {
  return (
    <>
      <section className="bg-surface-subtle py-16 sm:py-24">
        <Container className="grid items-center gap-12 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <Eyebrow>Metabolic wellness, made personal</Eyebrow>
            <h1 className="mt-5 max-w-3xl font-display text-5xl font-semibold leading-[1.08] text-ink-primary sm:text-6xl">
              A steadier path to understanding your health.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-ink-secondary">
              Afyattude is a 90-day, clinician-supervised wellness program exploring insulin resistance, everyday
              habits, and fertility wellness. Your plan is built around your own information and familiar foods.
            </p>
            <p className="mt-4 max-w-2xl font-medium leading-7 text-ink-primary">
              This is a program description, not a promise of reversal or a particular health result. The public
              program details are pending review.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <WebAppLoginButton />
              <Link
                href="/download"
                className="inline-flex min-h-12 items-center gap-2 rounded-md border-2 border-primary bg-card px-5 py-3 font-semibold text-primary hover:bg-primary-soft"
              >
                Get the Android app <ArrowRight aria-hidden="true" className="h-5 w-5" />
              </Link>
            </div>
            <div className="mt-5"><AndroidAppLinks /></div>
          </div>
          <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
            <div className="grid gap-5">
              <div className="flex gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-white">
                  <HeartPulse aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-semibold text-ink-primary">Understand your markers</h2>
                  <p className="mt-1 leading-6 text-ink-secondary">A clinician reviews your baseline scorecard with you.</p>
                </div>
              </div>
              <div className="flex gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-white">
                  <Utensils aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-semibold text-ink-primary">Work with familiar foods</h2>
                  <p className="mt-1 leading-6 text-ink-secondary">Explore everyday Kenyan meals as part of your plan.</p>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>
      <PatternBand />
      <section className="py-16">
        <Container>
          <Eyebrow>Explore Afyattude</Eyebrow>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              { href: '/method', title: 'Our method', text: 'Learn about Insulin IQ and the five-stage framework.' },
              { href: '/how-it-works', title: 'How it works', text: 'See the steps from onboarding through day 90.' },
              { href: '/stories', title: 'Member stories', text: 'Read about the status of stories and consent.' },
            ].map((item) => (
              <Link key={item.href} href={item.href} className="rounded-xl border border-border bg-card p-6 hover:border-primary">
                <h2 className="font-display text-2xl font-semibold text-ink-primary">{item.title}</h2>
                <p className="mt-3 leading-7 text-ink-secondary">{item.text}</p>
                <span className="mt-4 inline-flex items-center gap-2 font-semibold text-primary">
                  Learn more <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </div>
          <MedicalDisclaimer className="mt-10" />
        </Container>
      </section>
    </>
  );
}
