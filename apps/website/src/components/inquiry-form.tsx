'use client';

import { useState, type FormEvent } from 'react';

type FormState = 'idle' | 'sending' | 'sent' | 'error';

export function InquiryForm() {
  const [state, setState] = useState<FormState>('idle');
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState('sending');
    setMessage('');
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: data.get('name'),
      email: data.get('email'),
      phone: data.get('phone'),
      message: data.get('message'),
      consent: data.get('consent') === 'on',
    };

    try {
      const response = await fetch('/api/inquiry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        message?: string;
        fields?: Record<string, string>;
      };
      if (!response.ok) {
        const detail = result.fields ? Object.values(result.fields)[0] : result.message;
        throw new Error(detail || 'We could not send your inquiry. Please try again.');
      }
      form.reset();
      setState('sent');
      setMessage('Thank you. Your inquiry has been received.');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'We could not send your inquiry. Please try again.');
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-label="Clinic inquiry">
      <div>
        <label htmlFor="inquiry-name" className="mb-1 block font-semibold text-ink-primary">Name</label>
        <input id="inquiry-name" name="name" autoComplete="name" maxLength={120} required className="form-field" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="inquiry-email" className="mb-1 block font-semibold text-ink-primary">Email</label>
          <input id="inquiry-email" name="email" type="email" autoComplete="email" maxLength={254} className="form-field" />
        </div>
        <div>
          <label htmlFor="inquiry-phone" className="mb-1 block font-semibold text-ink-primary">Phone</label>
          <input id="inquiry-phone" name="phone" type="tel" autoComplete="tel" maxLength={20} className="form-field" />
        </div>
      </div>
      <p className="text-sm text-ink-secondary">Provide an email address or phone number so the team can reply.</p>
      <div>
        <label htmlFor="inquiry-message" className="mb-1 block font-semibold text-ink-primary">How can we help?</label>
        <textarea id="inquiry-message" name="message" rows={5} minLength={10} maxLength={2000} required className="form-field" />
      </div>
      <label className="flex items-start gap-3 text-sm leading-6 text-ink-secondary">
        <input name="consent" type="checkbox" required className="mt-1 h-4 w-4 accent-primary" />
        <span>I agree to be contacted about this inquiry. Please do not include sensitive medical information.</span>
      </label>
      <button
        type="submit"
        disabled={state === 'sending'}
        className="inline-flex min-h-12 w-fit items-center justify-center rounded-md bg-primary px-6 py-3 font-semibold text-white hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:bg-primary"
      >
        {state === 'sending' ? 'Sending…' : 'Send inquiry'}
      </button>
      {message && (
        <p role={state === 'error' ? 'alert' : 'status'} className="font-medium text-ink-primary">
          {message}
        </p>
      )}
    </form>
  );
}
