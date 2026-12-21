import type { Metadata } from 'next';
import { Container, MedicalDisclaimer, PageHero, PendingReviewNote } from '@/components/ui';

export const metadata: Metadata = { title: 'Member stories' };

export default function StoriesPage() {
  return (
    <>
      <PageHero
        eyebrow="Member stories"
        title="Stories will be shared only with permission."
        intro="No member stories, quotations, or health outcomes have been approved for publication yet."
      />
      <Container className="py-14">
        <PendingReviewNote>
          Placeholder page. Member names, quotations, personal details, and outcome metrics will not be published without
          documented permission and appropriate review.
        </PendingReviewNote>
        <section className="mt-8 rounded-xl border-2 border-dashed border-warning bg-warning-surface p-8" aria-labelledby="stories-pending">
          <h2 id="stories-pending" className="font-display text-2xl font-semibold text-ink-primary">No stories published</h2>
          <p className="mt-3 max-w-3xl leading-7 text-ink-secondary">
            This section is intentionally empty. We will not use fictional member profiles, invented quotations, or
            fabricated patient results as testimonials.
          </p>
        </section>
        <MedicalDisclaimer className="mt-10" />
      </Container>
    </>
  );
}
