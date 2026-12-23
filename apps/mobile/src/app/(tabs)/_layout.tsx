import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuthSession } from '../../services/app-providers';
import { isEnrollmentApproved } from '../../services/auth-session';

export default function MemberTabsLayout() {
  const { isAuthenticated, isLoading, enrollmentStatus, sessionError } = useAuthSession();

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <ActivityIndicator />
        <Text>Checking your secure session…</Text>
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
