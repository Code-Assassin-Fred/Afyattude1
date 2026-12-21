import { CANONICAL_ACTION_IDS, type ActionId } from '@afyattude/shared-types';

const CANONICAL_SET: ReadonlySet<string> = new Set<string>(CANONICAL_ACTION_IDS);

export const MOBILE_MEMBER_ACTION_IDS: readonly ActionId[] = [
  'auth.register',
  'auth.login',
  'auth.logout',
  'auth.request_password_reset',
  'auth.reset_password',
  'consent.record',
  'onboarding.submit_baseline',
  'scorecard.record_baseline',
  'letter.lock_future_self',
  'food.search',
  'food.lookup_barcode',
  'household.create',
  'household.join',
  'saved_meal.create',
  'saved_meal.update',
  'weekly_plan.upsert',
  'weekly_plan.apply_template',
  'meal_log.confirm_planned',
  'meal_log.create_manual',
  'meal_log.swap_planned',
  'fasting.start',
  'fasting.stop',
  'journal.log_daily',
  'checkin.submit_weekly',
  'fertility.log_cycle',
  'triage.submit_request',
  'snap_verify.presign_upload',
  'snap_verify.analyze_meal',
  'snap_verify.parse_text',
  'report.export_pdf',
  'privacy.export_my_data',
  'privacy.request_account_deletion',
] as const;

export function isCanonicalActionId(value: string): value is ActionId {
  return CANONICAL_SET.has(value);
}

export function splitActionId(actionId: ActionId): { objectType: string; action: string } {
  const dotIdx = actionId.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= actionId.length - 1) {
    throw new Error(`Invalid canonical actionId: ${actionId}`);
  }
  return {
    objectType: actionId.slice(0, dotIdx),
    action: actionId.slice(dotIdx + 1),
  };
}
