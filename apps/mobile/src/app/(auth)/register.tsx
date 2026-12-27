import { afyattudeColors } from '@afyattude/ui-tokens';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import {
  authSessionService,
  EmailVerificationRequiredError,
  getPostAuthRoute,
} from '../../services/auth-session';

export default function RegisterScreen() {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading: authLoading,
    sessionError,
    enrollmentStatus,
    register,
    registerWithGoogleIdToken,
  } = useAuthSession();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && sessionError) {
      router.replace('/');
    } else if (!authLoading && isAuthenticated) {
      router.replace(getPostAuthRoute(isAuthenticated, enrollmentStatus));
    }
  }, [authLoading, enrollmentStatus, isAuthenticated, router, sessionError]);

  const handleRegister = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsVerification(false);
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name to continue.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const next = await register(email.trim(), password, fullName);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      if (err instanceof EmailVerificationRequiredError) {
        setNeedsVerification(true);
        setInfoMsg(err.message);
      } else {
        setErrorMsg(firebaseAuthErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const next = await authSessionService.completeEmailVerification(true, fullName);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      if (err instanceof EmailVerificationRequiredError) {
        setInfoMsg('Email is not verified yet. Open the link in your inbox, then tap Continue.');
      } else {
        setErrorMsg(firebaseAuthErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await authSessionService.resendVerificationEmail();
      setInfoMsg('Verification email resent. Check your inbox (and spam folder).');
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
      {infoMsg ? <StatusBanner title="Verify your email" message={infoMsg} tone="info" /> : null}

      <Card>
        <SectionTitle title="Create your account" subtitle="Choose Google or sign up with email and password" />
        <GoogleAuthButton
          actionId="auth.register"
          label="Continue with Google"
          loading={loading || authLoading}
          onIdToken={handleGoogleRegister}
        />
        <Text style={styles.orText}>or sign up with email</Text>
        <TextField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Your full name"
          autoCapitalize="words"
        />
        <TextField
          label="Email address"
          value={email}
          onChangeText={setEmail}
          placeholder="amina@example.co.ke"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          label="Confirm password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Confirm your password"
          secureTextEntry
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
          loading={loading || authLoading}
        />
        {needsVerification ? (
          <>
            <ActionButton
              actionId="auth.register"
              label="I've verified — Continue"
              onPress={handleCheckVerification}
              variant="accent"
              loading={loading || authLoading}
            />
            <NavButton
              label="Resend verification email"
              onPress={handleResendVerification}
              variant="secondary"
            />
          </>
        ) : null}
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
