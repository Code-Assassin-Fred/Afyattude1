import { roundTo } from '@afyattude/clinical-math';

export {
  computeBmi,
  computeFastingDurationMinutes,
  computeFoodPortionMacros,
  computeHomaIrFromMgDl,
  computeHomaIrFromMmol,
  computeNetCarbs,
  computeWhtr,
  evaluate7MarkerScorecard,
  glucoseMgDlToMmol,
  glucoseMmolToMgDl,
  hdlMgDlToMmol,
  hdlMmolToMgDl,
  isWhtrAtTarget,
  round2,
  round3,
  roundTo,
  screenTriageRedFlags,
  sumMealMacros,
  triglyceridesMgDlToMmol,
  triglyceridesMmolToMgDl,
} from '@afyattude/clinical-math';

export function round1Safe(value: number, decimals: number): number {
  return roundTo(value, decimals);
}
