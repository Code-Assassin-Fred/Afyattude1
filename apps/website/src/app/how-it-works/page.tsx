import type { Metadata } from 'next';
import { Container, MedicalDisclaimer, PageHero, PendingReviewNote } from '@/components/ui';

export const metadata: Metadata = { title: 'How it works' };

const STEPS = [
  {
    title: 'Onboarding and seven-marker scorecard',
    text: 'Share relevant baseline information and review the seven-marker scorecard with the care team.',
  },
  {
    title: 'Clinician review and approval',
    text: 'A clinician reviews the information before program participation proceeds. The website does not make approval decisions.',
  },
  {
    title: 'Daily check-in and family meal planning',
    text: 'Use a brief daily check-in and confirm or swap meals in a weekly household plan.',
  },
  {
    title: 'Weekly reports and day-90 letter',
    text: 'Review clinician-checked progress summaries and revisit the letter written at the start of the journey.',
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="A guided 90-day wellness journey."
        intro="The program is designed around onboarding, clinician review, daily routines, and regular reflection. Timing and activities can depend on individual care needs."
      />
      <Container className="py-14">
        <PendingReviewNote>Public program details are pending review and may change before launch.</PendingReviewNote>
        <ol className="mt-10 grid gap-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid gap-4 rounded-xl border border-border bg-card p-6 sm:grid-cols-[4rem_1fr]">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-primary font-display text-xl font-bold text-white" aria-label={`Step ${index + 1}`}>
                {index + 1}
              </span>
              <div>
                <h2 className="font-display text-2xl font-semibold text-ink-primary">{step.title}</h2>
                <p className="mt-3 max-w-3xl leading-7 text-ink-secondary">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <MedicalDisclaimer className="mt-10" />
      </Container>
    </>
  );
}
