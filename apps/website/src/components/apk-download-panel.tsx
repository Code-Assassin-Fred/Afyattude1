import { ButtonLink } from './ui';

export function ApkDownloadPanel({ apk }: { apk: { url: string; sha256: string } | null }) {
  if (!apk) {
    return (
      <section aria-labelledby="apk-status" className="rounded-xl border-2 border-warning bg-warning-surface p-6">
        <h2 id="apk-status" className="text-xl font-semibold text-ink-primary">Android APK pending</h2>
        <p className="mt-3 leading-7 text-ink-secondary">
          The signed APK has not been published yet. A download and SHA-256 checksum will appear here after the release
          artifact is available and verified.
        </p>
        <p className="mt-3 font-semibold text-warning">Artifact status: pending</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="apk-status" className="rounded-xl border border-border bg-card p-6">
      <h2 id="apk-status" className="text-xl font-semibold text-ink-primary">Verified Android APK</h2>
      <p className="mt-3 text-sm font-semibold text-ink-secondary">SHA-256 checksum</p>
      <code className="mt-2 block break-all rounded-md bg-surface-subtle p-3 text-sm text-ink-primary">{apk.sha256}</code>
      <ButtonLink href={apk.url} external download className="mt-5">Download verified APK</ButtonLink>
    </section>
  );
}
