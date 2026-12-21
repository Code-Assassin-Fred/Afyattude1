import type { GlucoseUnit } from '@afyattude/shared-types';
import {
  glucoseMgDlToMmol,
  glucoseMmolToMgDl,
  hdlMmolToMgDl,
  round1Safe,
  triglyceridesMmolToMgDl,
} from './math-helpers';

export function getGlucoseUnitLabel(unit: GlucoseUnit): string {
  return unit === 'mg_dl' ? 'mg/dL' : 'mmol/L';
}

export function convertMmolToDisplayGlucose(mmol: number, unit: GlucoseUnit): number {
  if (unit === 'mg_dl') {
    return glucoseMmolToMgDl(mmol);
  }
  return round1Safe(mmol, 2);
}

export function convertDisplayGlucoseToMmol(value: number, unit: GlucoseUnit): number {
  if (unit === 'mg_dl') {
    return glucoseMgDlToMmol(value);
  }
  return round1Safe(value, 3);
}

export function formatGlucose(mmol: number | null | undefined, unit: GlucoseUnit): string {
  if (mmol === null || mmol === undefined || !Number.isFinite(mmol)) {
    return '—';
  }
  if (unit === 'mg_dl') {
    return `${glucoseMmolToMgDl(mmol).toFixed(1)} mg/dL`;
  }
  return `${round1Safe(mmol, 2).toFixed(2)} mmol/L`;
}

export function formatTriglycerides(mmol: number | null | undefined, unit: GlucoseUnit): string {
  if (mmol === null || mmol === undefined || !Number.isFinite(mmol)) {
    return '—';
  }
  if (unit === 'mg_dl') {
    return `${triglyceridesMmolToMgDl(mmol).toFixed(1)} mg/dL`;
  }
  return `${round1Safe(mmol, 2).toFixed(2)} mmol/L`;
}

export function formatHdl(mmol: number | null | undefined, unit: GlucoseUnit): string {
  if (mmol === null || mmol === undefined || !Number.isFinite(mmol)) {
    return '—';
  }
  if (unit === 'mg_dl') {
    return `${hdlMmolToMgDl(mmol).toFixed(1)} mg/dL`;
  }
  return `${round1Safe(mmol, 2).toFixed(2)} mmol/L`;
}
