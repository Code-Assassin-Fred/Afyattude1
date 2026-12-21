import { afyattudeColors } from '@afyattude/ui-tokens';
import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuthSession } from '../services/app-providers';
import { getPostAuthRoute } from '../services/auth-session';

export default function IndexGateScreen() {
  const { isLoading, isAuthenticated, enrollmentStatus } = useAuthSession();

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={afyattudeColors.primary} />
        <Text style={styles.title}>Afyattude</Text>
        <Text style={styles.subtitle}>Checking your clinical session...</Text>
      </View>
    );
  }

  return <Redirect href={getPostAuthRoute(isAuthenticated, enrollmentStatus)} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: afyattudeColors.surface,
    gap: 10,
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: afyattudeColors.primary,
  },
  subtitle: {
    fontSize: 14,
    color: afyattudeColors.inkSecondary,
  },
});
