import type { Metadata } from 'next';
import { InquiryForm } from '@/components/inquiry-form';
import { Container, PageHero } from '@/components/ui';
import { getClinicContact, whatsappLink } from '@/lib/site-config';

export const metadata: Metadata = { title: 'Contact' };

export default function ContactPage() {
  const contact = getClinicContact();
  const whatsapp = whatsappLink(contact.whatsappNumber);
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Ask the Afyattude team a question."
        intro="Send a general program inquiry. Please do not share medical records, diagnoses, or other sensitive health information in this form."
      />
      <Container className="grid gap-10 py-14 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-xl border border-border bg-card p-6 sm:p-8">
          <h2 className="mb-6 font-display text-2xl font-semibold text-ink-primary">Clinic inquiry</h2>
          <InquiryForm />
          <p className="mt-5 text-sm leading-6 text-ink-secondary">
            Inquiries are subject to validation and rate limits. When the website’s service connection is not configured,
            messages cannot be delivered; please try again later.
          </p>
        </section>
        <aside className="h-fit rounded-xl border border-border bg-surface-subtle p-6">
          <h2 className="font-display text-2xl font-semibold text-ink-primary">{contact.name}</h2>
          <p className="mt-4 leading-7 text-ink-secondary">{contact.address}</p>
          {contact.email ? <p className="mt-3"><a className="font-semibold text-primary underline" href={`mailto:${contact.email}`}>{contact.email}</a></p> : null}
          {whatsapp ? (
            <p className="mt-3"><a className="font-semibold text-primary underline" href={whatsapp} rel="noopener noreferrer">Contact us on WhatsApp</a></p>
          ) : (
            <p className="mt-3 text-sm text-ink-secondary">WhatsApp contact details pending confirmation.</p>
          )}
          <p className="mt-6 text-sm font-semibold text-warning">Address and contact details are pending confirmation.</p>
        </aside>
      </Container>
    </>
  );
}
