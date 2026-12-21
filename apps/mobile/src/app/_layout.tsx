import { afyattudeColors } from '@afyattude/ui-tokens';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthSessionProvider, OfflineProvider } from '../services/app-providers';

export default function RootLayout() {
  return (
    <AuthSessionProvider>
      <OfflineProvider>
        <StatusBar style="dark" backgroundColor={afyattudeColors.surface} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: afyattudeColors.card },
            headerTintColor: afyattudeColors.inkPrimary,
            contentStyle: { backgroundColor: afyattudeColors.surface },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)/login" options={{ title: 'Sign in' }} />
          <Stack.Screen name="(auth)/register" options={{ title: 'Create account' }} />
          <Stack.Screen name="(auth)/onboarding" options={{ title: 'Member onboarding' }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      </OfflineProvider>
    </AuthSessionProvider>
  );
}
