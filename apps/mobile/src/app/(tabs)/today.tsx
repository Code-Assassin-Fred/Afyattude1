import { useState } from 'react';
import { PortalDrawerShell } from '../../components/PortalDrawerShell';
import { MOBILE_ADMIN_NAV, MobileAdminPortal } from '../../components/portals/MobileAdminPortal';
import { MOBILE_CLINICIAN_NAV, MobileClinicianPortal } from '../../components/portals/MobileClinicianPortal';
import { MOBILE_MEMBER_NAV, MobileMemberPortal } from '../../components/portals/MobileMemberPortal';
import { useAuthSession } from '../../services/app-providers';

export default function PortalHomeScreen() {
  const { user, logout } = useAuthSession();
  const role = user?.role ?? 'member';

  const isAdmin = role === 'admin';
  const isClinician = role === 'clinician' || role === 'coach';

  const navItems = isAdmin
    ? MOBILE_ADMIN_NAV
    : isClinician
      ? MOBILE_CLINICIAN_NAV
      : MOBILE_MEMBER_NAV;

  const portalTitle = isAdmin
    ? 'Admin portal'
    : isClinician
      ? 'Specialist portal'
      : 'Member portal';

  const [activeSection, setActiveSection] = useState<string>(navItems[0]?.id ?? 'home');
  const currentSection = navItems.some((item) => item.id === activeSection)
    ? activeSection
    : (navItems[0]?.id ?? 'home');

  return (
    <PortalDrawerShell
      portalTitle={portalTitle}
      userName={user?.full_name}
      userRole={role}
      navItems={navItems}
      activeId={currentSection}
      onSelect={setActiveSection}
      onLogout={() => void logout()}
    >
      {isAdmin ? (
        <MobileAdminPortal section={currentSection} />
      ) : isClinician ? (
        <MobileClinicianPortal section={currentSection} />
      ) : (
        <MobileMemberPortal section={currentSection} onNavigate={setActiveSection} />
      )}
    </PortalDrawerShell>
  );
}
