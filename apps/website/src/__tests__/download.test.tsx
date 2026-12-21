import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DownloadPage from '@/app/download/page';
import { ApkDownloadPanel } from '@/components/apk-download-panel';
import { getPublishedApk } from '@/lib/site-config';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('APK release state', () => {
  it('shows pending status and no fabricated checksum or filename when no artifact is configured', () => {
    vi.stubEnv('NEXT_PUBLIC_APK_URL', '');
    vi.stubEnv('NEXT_PUBLIC_APK_SHA256', '');
    expect(getPublishedApk()).toBeNull();
    const { container } = render(<DownloadPage />);
    expect(screen.getByText('Artifact status: pending')).toBeInTheDocument();
    expect(screen.getByText(/signed APK has not been published yet/i)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[a-f0-9]{64}/i);
    expect(container.textContent).not.toMatch(/afyattude-[\w.-]+\.apk/i);
    expect(screen.queryByRole('link', { name: 'Download verified APK' })).not.toBeInTheDocument();
  });

  it('keeps the release pending when only one artifact field is configured or its URL is not HTTPS', () => {
    vi.stubEnv('NEXT_PUBLIC_APK_URL', 'https://downloads.example.test/release.apk');
    vi.stubEnv('NEXT_PUBLIC_APK_SHA256', '');
    expect(getPublishedApk()).toBeNull();

    vi.stubEnv('NEXT_PUBLIC_APK_SHA256', 'a'.repeat(64));
    vi.stubEnv('NEXT_PUBLIC_APK_URL', 'http://downloads.example.test/release.apk');
    expect(getPublishedApk()).toBeNull();
  });

  it('shows a download and exact checksum only for a complete HTTPS release configuration', () => {
    const checksum = 'a'.repeat(64);
    render(<ApkDownloadPanel apk={{ url: 'https://downloads.example.test/release.apk', sha256: checksum }} />);
    expect(screen.getByRole('link', { name: 'Download verified APK' })).toHaveAttribute(
      'href',
      'https://downloads.example.test/release.apk',
    );
    expect(screen.getByText(checksum)).toBeInTheDocument();
  });
});
