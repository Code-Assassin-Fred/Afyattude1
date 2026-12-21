import type { Metadata } from 'next';
import { AndroidAppLinks } from '@/components/app-links';
import { ApkDownloadPanel } from '@/components/apk-download-panel';
import { Container, PageHero } from '@/components/ui';
import { getPublishedApk } from '@/lib/site-config';

export const metadata: Metadata = { title: 'Download the app' };

export default function DownloadPage() {
  const apk = getPublishedApk();
  return (
    <>
      <PageHero
        eyebrow="Android app"
        title="Choose a verified way to get the app."
        intro="The Android release will be available through Google Play or as a signed APK with its SHA-256 checksum."
      />
      <Container className="max-w-4xl py-14">
        <section className="mb-8 rounded-xl border border-border bg-card p-6">
          <h2 className="font-display text-2xl font-semibold text-ink-primary">Google Play</h2>
          <p className="mt-2 leading-7 text-ink-secondary">The store listing is shown when its release URL is configured.</p>
          <div className="mt-5"><AndroidAppLinks /></div>
        </section>
        <ApkDownloadPanel apk={apk} />
        <p className="mt-6 text-sm leading-6 text-ink-secondary">
          Before installing an APK, verify its checksum against the value published here. Do not install APK files from
          unverified sources.
        </p>
      </Container>
    </>
  );
}
