import { StaffAreaShell } from '@/components/clinician/shared';

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <StaffAreaShell
      areaName="Admin portal"
      allowedRoles={['admin']}
      title="Admin portal"
      subtitle="Platform operations, governed settings and auditable changes."
      navItems={[
        { href: '/admin', label: 'Overview', icon: 'home' },
        { href: '/admin#users', label: 'Users', icon: 'users' },
        { href: '/admin#meal-plans', label: 'Meal Plans', icon: 'meals' },
        { href: '/admin#consent', label: 'Consent Records', icon: 'consent' },
        { href: '/admin#audit', label: 'Audit Log', icon: 'audit' },
        { href: '/admin#settings', label: 'Settings', icon: 'settings' },
      ]}
    >
      {children}
    </StaffAreaShell>
  );
}
