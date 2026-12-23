import { afyattudeColors } from '@afyattude/ui-tokens';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  Card,
  NavButton,
  ScreenContainer,
  SectionTitle,
  StatusBanner,
  TextField,
} from '../../components/ThemeComponents';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { useAuthSession } from '../../services/app-providers';
import { firebaseAuthErrorMessage } from '../../services/firebase';
import { getPostAuthRoute } from '../../services/auth-session';

export default function RegisterScreen() {
  const router = useRouter();
  const { register, registerWithGoogleIdToken } = useAuthSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const next = await register(email.trim(), password);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setErrorMsg(firebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async (idToken: string) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const next = await registerWithGoogleIdToken(idToken);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setErrorMsg(firebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.brandHeader}>
        <Text style={styles.brandName}>Afyattude</Text>
        <Text style={styles.brandTagline}>Create your account, then complete onboarding.</Text>
      </View>

      {errorMsg ? <StatusBanner title="Sign-up error" message={errorMsg} tone="danger" /> : null}

      <Card>
        <SectionTitle title="Create your account" subtitle="Choose Google or sign up with email and password" />
        <GoogleAuthButton
          actionId="auth.register"
          label="Continue with Google"
          loading={loading}
          onIdToken={handleGoogleRegister}
        />
        <Text style={styles.orText}>or sign up with email</Text>
        <TextField
          label="Email address"
          value={email}
          onChangeText={setEmail}
          placeholder="amina@example.co.ke"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          label="Password (8+ characters)"
          value={password}
          onChangeText={setPassword}
          placeholder="Create a password"
          secureTextEntry
          autoCapitalize="none"
        />
        <ActionButton
          actionId="auth.register"
          label="Create account & continue"
          onPress={handleRegister}
          loading={loading}
        />
        <NavButton
          label="Already have an account? Sign in"
          onPress={() => router.replace('/(auth)/login')}
          variant="secondary"
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    paddingVertical: 12,
    gap: 4,
  },
  brandName: {
    fontSize: 28,
    fontWeight: '700',
    color: afyattudeColors.primary,
  },
  brandTagline: {
    fontSize: 14,
    color: afyattudeColors.inkSecondary,
  },
  orText: {
    textAlign: 'center',
    color: afyattudeColors.inkSecondary,
    fontSize: 12,
    marginVertical: 8,
  },
});
