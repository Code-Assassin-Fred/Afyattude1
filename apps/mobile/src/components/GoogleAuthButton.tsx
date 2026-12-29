import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  TurboModuleRegistry,
  View,
} from 'react-native';
import type { ActionId } from '@afyattude/shared-types';
import { afyattudeColors } from '@afyattude/ui-tokens';
import { StatusBanner } from './ThemeComponents';
import { firebaseGoogleWebClientId } from '../services/firebase';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

function GoogleGIcon() {
  return (
    <View style={styles.googleIconRing} accessible={false}>
      <Text style={styles.googleIconLetter}>G</Text>
    </View>
  );
}

function GoogleButtonSurface({
  actionId,
  label,
  onPress,
  disabled = false,
  loading = false,
}: {
  actionId: ActionId;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.googleButton, disabled ? styles.googleButtonDisabled : null]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      testID={actionId}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={`Action: ${actionId}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={disabled ? '#FFFFFF' : afyattudeColors.inkPrimary} />
      ) : (
        <View style={styles.googleButtonContent}>
          <GoogleGIcon />
          <Text style={[styles.googleButtonText, disabled ? styles.googleButtonTextDisabled : null]}>
            {label}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

function getNativeGoogleSignin(): GoogleSigninModule | null {
  try {
    if (!TurboModuleRegistry?.get?.('RNGoogleSignin')) {
      return null;
    }
    return require('@react-native-google-signin/google-signin') as GoogleSigninModule;
  } catch {
    return null;
  }
}

export function GoogleAuthButton({
  actionId,
  label,
  loading,
  onIdToken,
}: {
  actionId: ActionId;
  label: string;
  loading: boolean;
  onIdToken: (idToken: string) => Promise<void>;
}) {
  if (!firebaseGoogleWebClientId) {
    return (
      <View style={styles.wrapper}>
        <StatusBanner
          title="Google sign-in setup needed"
          message="Add EXPO_PUBLIC_FIREBASE_GOOGLE_WEB_CLIENT_ID to apps/mobile/.env.local to enable native Google sign-in."
          tone="warning"
        />
        <GoogleButtonSurface
          actionId={actionId}
          label="Google sign-in not configured"
          onPress={() => undefined}
          disabled
        />
      </View>
    );
  }

  const nativeGoogleSignin = getNativeGoogleSignin();
  if (!nativeGoogleSignin) {
    return (
      <View style={styles.wrapper}>
        <StatusBanner
          title="Google sign-in requires a Dev Build / APK"
          message="Expo Go does not include the native Google Sign-In module. Use email & password in Expo Go, or run a development/preview APK build to test Google sign-in."
          tone="info"
        />
        <GoogleButtonSurface
          actionId={actionId}
          label="Google sign-in unavailable in Expo Go"
          onPress={() => undefined}
          disabled
        />
      </View>
    );
  }

  return (
    <ConfiguredGoogleAuthButton
      nativeGoogleSignin={nativeGoogleSignin}
      actionId={actionId}
      label={label}
      loading={loading}
      onIdToken={onIdToken}
    />
  );
}

function ConfiguredGoogleAuthButton({
  nativeGoogleSignin,
  actionId,
  label,
  loading,
  onIdToken,
}: {
  nativeGoogleSignin: GoogleSigninModule;
  actionId: ActionId;
  label: string;
  loading: boolean;
  onIdToken: (idToken: string) => Promise<void>;
}) {
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = nativeGoogleSignin;
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    GoogleSignin.configure({
      webClientId: firebaseGoogleWebClientId,
    });
  }, [GoogleSignin]);

  const handlePress = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) {
        return;
      }
      const idToken = response.data.idToken;
      if (!idToken) {
        setErrorMsg(
          'Google sign-in did not return an ID token. Verify EXPO_PUBLIC_FIREBASE_GOOGLE_WEB_CLIENT_ID is your Web OAuth client ID.',
        );
        return;
      }
      await onIdToken(idToken);
    } catch (error) {
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) {
          return;
        }
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          setErrorMsg('Google Play Services is not available or needs an update on this device.');
          return;
        }
      }
      setErrorMsg(error instanceof Error ? error.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <View style={styles.wrapper}>
      {errorMsg ? <StatusBanner title="Google sign-in error" message={errorMsg} tone="danger" /> : null}
      <GoogleButtonSurface
        actionId={actionId}
        label={label}
        onPress={() => {
          void handlePress();
        }}
        loading={loading || signingIn}
        disabled={loading || signingIn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    gap: 8,
  },
  googleButton: {
    width: '100%',
    alignSelf: 'stretch',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: afyattudeColors.borderStrong,
    backgroundColor: afyattudeColors.surface,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButtonDisabled: {
    backgroundColor: '#C62828',
    borderColor: '#C62828',
  },
  googleButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleIconRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderTopColor: '#EA4335',
    borderLeftColor: '#FBBC05',
    borderBottomColor: '#34A853',
    borderRightColor: '#4285F4',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconLetter: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4285F4',
    lineHeight: 13,
  },
  googleButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: afyattudeColors.inkPrimary,
  },
  googleButtonTextDisabled: {
    color: '#FFFFFF',
  },
});
