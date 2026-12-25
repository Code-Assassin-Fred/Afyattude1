import { Container } from './ui';
import { AndroidAppLinks } from './app-links';

export function SiteFooter() {
  return (
    <footer className="mt-20 bg-[#091405] py-12 text-white">
      <Container className="grid gap-8 md:grid-cols-2 md:items-center">
        <div>
          <p className="font-display text-2xl font-semibold">Afyattude</p>
          <p className="mt-2 max-w-xl leading-7">
            A 90-day, clinician-supervised wellness program focused on metabolic health and fertility wellness.
            Program information is pending final review.
          </p>
        </div>
        <div className="space-y-4 md:justify-self-end">
          <AndroidAppLinks apkVariant="inverse" />
          <p className="text-sm">© {new Date().getFullYear()} Afyattude. Information on this site is not medical advice.</p>
        </div>
      </Container>
    </footer>
  );
}
