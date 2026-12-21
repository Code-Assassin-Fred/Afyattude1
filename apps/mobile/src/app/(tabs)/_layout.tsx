import { Redirect, Tabs } from 'expo-router';
import { useAuthSession } from '../../services/app-providers';
import { isEnrollmentApproved } from '../../services/auth-session';

export default function MemberTabsLayout() {
  const { isAuthenticated, enrollmentStatus } = useAuthSession();

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }
  if (!isEnrollmentApproved(enrollmentStatus)) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  return (
    <Tabs screenOptions={{ headerShown: true, tabBarActiveTintColor: '#144D36' }}>
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
      <Tabs.Screen name="log" options={{ title: 'Log a Meal' }} />
      <Tabs.Screen name="journal" options={{ title: 'Check-ins' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
