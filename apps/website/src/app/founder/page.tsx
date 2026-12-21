import type { Metadata } from 'next';
import { Container, MedicalDisclaimer, PageHero, PendingReviewNote } from '@/components/ui';

export const metadata: Metadata = { title: 'About the founder' };

export default function FounderPage() {
  return (
    <>
      <PageHero
        eyebrow="About the founder"
        title="A founder profile that is still being verified."
        intro="The founder biography, organizational mission, and clinical philosophy require review and approval before publication."
      />
      <Container className="py-14">
        <PendingReviewNote>
          The name provided for this profile is Joseph Ndiang’ui Githinji. This placeholder does not verify a job title,
          medical qualification, registration, experience, or other credential.
        </PendingReviewNote>
        <section className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-display text-2xl font-semibold text-ink-primary">Biography</h2>
            <p className="mt-3 leading-7 text-ink-secondary">Placeholder. An approved biography has not been supplied.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-display text-2xl font-semibold text-ink-primary">Afya Watch Institute</h2>
            <p className="mt-3 leading-7 text-ink-secondary">The organization’s approved mission statement is pending.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 md:col-span-2">
            <h2 className="font-display text-2xl font-semibold text-ink-primary">Clinical philosophy and credentials</h2>
            <p className="mt-3 leading-7 text-ink-secondary">
              This section is intentionally not making professional or clinical claims. Verified details and approved
              copy will be added only after confirmation.
            </p>
          </div>
        </section>
        <MedicalDisclaimer className="mt-10" />
      </Container>
    </>
  );
}
