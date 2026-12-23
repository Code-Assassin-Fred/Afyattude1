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
        { href: '/admin', label: 'Overview', icon: 'home' },
        { href: '/admin#users', label: 'User management', icon: 'member' },
        { href: '/admin#foods', label: 'Food database', icon: 'onboarding' },
        { href: '/admin#templates', label: 'Templates', icon: 'home' },
        { href: '/admin#ai', label: 'AI providers', icon: 'admin' },
        { href: '/admin#audit', label: 'Audit & consent', icon: 'clinician' },
      ]}
    >
      {children}
    </StaffAreaShell>
  );
}
