import React from 'react';
import { ClinicianAreaShell } from '@/components/clinician/ClinicianAreaShell';

export default function ClinicianLayout({ children }: { children: React.ReactNode }) {
  return <ClinicianAreaShell>{children}</ClinicianAreaShell>;
}
