import type { Metadata } from 'next';
import { PageHero, Container, MedicalDisclaimer, PendingReviewNote } from '@/components/ui';
import { KENYAN_STAPLES, SCORECARD_MARKERS, STAGES } from '@/content/method';

export const metadata: Metadata = { title: 'Our method' };

export default function MethodPage() {
  return (
    <>
      <PageHero
        eyebrow="Our method"
        title="Insulin IQ: learn, track, and review together."
        intro="Insulin IQ describes Afyattude’s approach to understanding metabolic health through clinician-guided education, personal tracking, and sustainable routines. It is not a diagnostic tool or a substitute for clinical care."
      >
        <p className="mt-5 text-sm font-medium">Program copy and framework descriptions are pending clinical review.</p>
      </PageHero>
      <Container className="py-14">
        <PendingReviewNote>The framework is described for general information; it does not guarantee a health outcome.</PendingReviewNote>
        <section className="mt-12" aria-labelledby="framework-heading">
          <h2 id="framework-heading" className="font-display text-3xl font-semibold text-ink-primary">Five stages, one step at a time</h2>
          <ol className="mt-7 grid gap-5 md:grid-cols-2">
            {STAGES.map((stage) => (
              <li key={stage.number} className="rounded-xl border border-border bg-card p-6">
                <p className="text-sm font-bold uppercase tracking-wide text-accent">Stage {stage.number}</p>
                <h3 className="mt-2 font-display text-2xl font-semibold text-ink-primary">{stage.name}</h3>
                <p className="mt-3 leading-7 text-ink-secondary">{stage.summary}</p>
              </li>
            ))}
          </ol>
        </section>
        <div className="mt-14 grid gap-8 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-display text-2xl font-semibold text-ink-primary">A broader scorecard</h2>
            <p className="mt-3 leading-7 text-ink-secondary">
              Waist-to-height ratio (WHtR) compares waist measurement with height. HOMA-IR is a calculation based on
              fasting glucose and fasting insulin. A clinician interprets these measures with your context; neither is
              presented here as a diagnosis.
            </p>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {SCORECARD_MARKERS.map((marker) => <li key={marker} className="rounded-md bg-surface-subtle px-3 py-2">{marker}</li>)}
            </ul>
          </section>
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-display text-2xl font-semibold text-ink-primary">Food that fits real life</h2>
            <p className="mt-3 leading-7 text-ink-secondary">
              Meal planning starts with familiar Kenyan foods rather than asking you to replace your food culture.
              Recommendations depend on individual needs and clinician guidance.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {KENYAN_STAPLES.map((food) => <li key={food} className="rounded-full border border-border bg-surface-subtle px-3 py-1">{food}</li>)}
            </ul>
          </section>
        </div>
        <MedicalDisclaimer className="mt-10" />
      </Container>
    </>
  );
}
