import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractActionReferences, runParityAudit } from './parity-audit';
import { runOpacityAudit, scanContentForOpacityViolations } from './ui-opacity-audit';
import { validateEventSchemas } from './validate-event-schemas';

describe('ui-opacity-audit', () => {
  it('detects Tailwind bg opacity, whole-element opacity, blur, and translucent color backgrounds', () => {
    const sample = `
      <div className="bg-red-500/10 bg-white/80 bg-opacity-50 backdrop-blur-md">
        <span style={{ backgroundColor: 'rgba(255, 255, 255, 0.8)' }}>Test</span>
        <span className="bg-[hsla(120,50%,40%,0.4)]">Hue</span>
      </div>
    `;

    const violations = scanContentForOpacityViolations(sample, 'apps/web/src/Card.tsx');
    expect(violations.map((v) => v.rule)).toEqual([
      'tailwind-bg-slash-opacity',
      'tailwind-bg-slash-opacity',
      'tailwind-bg-opacity',
      'backdrop-blur',
      'translucent-color',
      'translucent-color',
    ]);
  });

  it('detects disabled opacity and modern alpha colors that can fade surfaces', () => {
    const sample = `
      <button className="disabled:opacity-60 bg-[#12345680]">Save</button>
      <div style={{ backgroundColor: 'rgb(20 77 54 / 50%)', opacity: 0.8 }} />
    `;

    const violations = scanContentForOpacityViolations(sample, 'apps/web/src/Button.tsx');
    expect(violations.map((violation) => violation.rule)).toEqual([
      'tailwind-opacity',
      'translucent-hex',
      'translucent-color',
      'css-opacity',
    ]);
  });

  it('allows solid opaque colors and non-background shadows', () => {
    const sample = `
      <div className="bg-white bg-primary text-ink-primary border border-border" style={{ backgroundColor: '#FAF7F2', boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)' }}>
        <span style={{ backgroundColor: 'rgba(20, 77, 54, 1)' }}>Opaque</span>
      </div>
    `;

    const violations = scanContentForOpacityViolations(sample, 'apps/web/src/SolidCard.tsx');
    expect(violations).toEqual([]);
  });

  it('scans web, mobile, website, and token sources in the repository', () => {
    const result = runOpacityAudit();
    expect(result.scannedFiles).toBeGreaterThanOrEqual(1);
    expect(result.violations).toEqual([]);
    expect(result.scannedPaths.some((file) => file.startsWith('apps/web/src/'))).toBe(true);
    expect(result.scannedPaths.some((file) => file.startsWith('apps/mobile/src/'))).toBe(true);
    expect(result.scannedPaths.some((file) => file.startsWith('apps/website/src/'))).toBe(true);
    expect(result.scannedPaths.some((file) => file.startsWith('packages/ui-tokens/src/'))).toBe(true);
  });
});

describe('parity-audit', () => {
  it('extracts data-action and actionId references accurately', () => {
    const sample = `
      <button data-action="fasting.start">Start</button>
      <ActionButton actionId="meal_log.confirm_planned" />
      const cfg = { actionId: 'triage.submit_request' };
    `;
    const refs = extractActionReferences(sample, 'apps/web/src/Journal.tsx');
    expect(refs.map((r) => r.actionId)).toEqual([
      'fasting.start',
      'meal_log.confirm_planned',
      'triage.submit_request',
    ]);
  });

  it('passes on valid actions and fails on unregistered actions', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'afyattude-parity-'));
    try {
      const webSrc = path.join(tmpDir, 'apps', 'web', 'src');
      fs.mkdirSync(webSrc, { recursive: true });
      fs.writeFileSync(
        path.join(webSrc, 'Valid.tsx'),
        `<button data-action="fasting.start">Start</button>`
      );

      const passResult = runParityAudit({ repoRoot: tmpDir, scanDirs: [webSrc] });
      expect(passResult.violations).toEqual([]);
      expect(passResult.referencesFound).toBe(1);

      fs.writeFileSync(
        path.join(webSrc, 'Invalid.tsx'),
        `<button data-action="billing.fake_checkout">Pay</button>`
      );

      const failResult = runParityAudit({ repoRoot: tmpDir, scanDirs: [webSrc] });
      expect(failResult.violations).toHaveLength(1);
      expect(failResult.violations[0]?.actionId).toBe('billing.fake_checkout');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('validate-event-schemas', () => {
  it('validates all contracts/events/*.schema.json files', () => {
    const results = validateEventSchemas();
    expect(results).toHaveLength(8);
    expect(results.every((r) => r.valid)).toBe(true);
  });
});
