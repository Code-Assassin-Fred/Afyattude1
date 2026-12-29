import { afyattudeColors } from '@afyattude/ui-tokens';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AuthSessionProvider, OfflineProvider } from '../services/app-providers';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured and displayed cleanly in fallback UI
  }

  override render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Unable to start Afyattude</Text>
          <Text style={styles.errorMessage}>
            {this.state.errorMessage ?? 'An unexpected startup error occurred.'}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => this.setState({ hasError: false, errorMessage: null })}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  return (
    <RootErrorBoundary>
      <AuthSessionProvider>
        <OfflineProvider>
          <StatusBar style="dark" backgroundColor={afyattudeColors.surface} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: afyattudeColors.surface },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)/register" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)/onboarding" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack>
        </OfflineProvider>
      </AuthSessionProvider>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: afyattudeColors.surface,
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: afyattudeColors.inkPrimary,
  },
  errorMessage: {
    fontSize: 13,
    color: afyattudeColors.danger,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: afyattudeColors.primary,
    borderRadius: 4,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
