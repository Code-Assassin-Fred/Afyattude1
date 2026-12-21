import { StaffAreaShell } from '@/components/clinician/shared';

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <StaffAreaShell
      areaName="Admin console"
      allowedRoles={['admin']}
      title="Admin console"
      subtitle="Platform operations, governed settings and auditable changes."
      navItems={[
        { href: '/admin', label: 'Platform administration', icon: 'admin' },
      ]}
    >
      {children}
    </StaffAreaShell>
  );
}
