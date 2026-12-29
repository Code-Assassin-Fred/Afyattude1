import { Redirect, Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { AnimatedLogo } from '../../components/AnimatedLogo';
import { useAuthSession } from '../../services/app-providers';
import { isEnrollmentApproved } from '../../services/auth-session';

export default function MemberTabsLayout() {
  const { isAuthenticated, isLoading, enrollmentStatus, user, sessionError } = useAuthSession();

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F4F5F4' }}>
        <AnimatedLogo />
      </View>
    );
  }
  if (sessionError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ textAlign: 'center' }}>{sessionError}</Text>
        <Text style={{ marginTop: 8, textAlign: 'center' }}>Return to the app start screen to retry.</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  const isStaff = user?.role === 'clinician' || user?.role === 'coach' || user?.role === 'admin';
  if (!isStaff && !isEnrollmentApproved(enrollmentStatus)) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  return (
    <Tabs screenOptions={{ headerShown: false, tabBarStyle: { display: 'none' } }}>
      <Tabs.Screen name="today" options={{ title: 'Portal' }} />
      <Tabs.Screen name="log" options={{ href: null }} />
      <Tabs.Screen name="journal" options={{ href: null }} />
      <Tabs.Screen name="more" options={{ href: null }} />
    </Tabs>
  );
}
