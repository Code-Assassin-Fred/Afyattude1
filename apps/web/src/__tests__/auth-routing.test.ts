import { describe, expect, it } from 'vitest';
import type { CoreSchemas } from '@afyattude/api-client';
import { homeRouteFor } from '../lib/api';

function currentUser(
  role: CoreSchemas['Role'],
  enrollment_status: CoreSchemas['EnrollmentStatus'],
): Pick<CoreSchemas['UserMeResponse'], 'user' | 'enrollment_status'> {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      tenant_id: '00000000-0000-4000-8000-000000000002',
      email: 'member@example.com',
      full_name: 'Test Member',
      role,
      account_status: 'active',
      preferred_glucose_unit: 'mmol_l',
    },
    enrollment_status,
  };
}

describe('authenticated web routing', () => {
  it('sends members to onboarding until their enrollment is approved', () => {
    expect(homeRouteFor(currentUser('member', 'onboarding_incomplete'))).toBe('/onboarding');
    expect(homeRouteFor(currentUser('member', 'changes_requested'))).toBe('/onboarding');
    expect(homeRouteFor(currentUser('member', 'pending_clinician_approval'))).toBe('/onboarding');
    expect(homeRouteFor(currentUser('member', 'approved_active'))).toBe('/member');
    expect(homeRouteFor(currentUser('member', 'paused'))).toBe('/member');
  });

  it('routes staff to their role-specific workspace', () => {
    expect(homeRouteFor(currentUser('clinician', 'approved_active'))).toBe('/clinician');
    expect(homeRouteFor(currentUser('coach', 'approved_active'))).toBe('/clinician');
    expect(homeRouteFor(currentUser('admin', 'approved_active'))).toBe('/admin');
  });
});
