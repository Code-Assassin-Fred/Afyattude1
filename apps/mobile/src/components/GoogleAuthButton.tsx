import { useEffect, useState } from 'react';
import { TurboModuleRegistry, View } from 'react-native';
import type { ActionId } from '@afyattude/shared-types';
import { ActionButton, StatusBanner } from './ThemeComponents';
import { firebaseGoogleWebClientId } from '../services/firebase';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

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
      <View>
        <StatusBanner
          title="Google sign-in setup needed"
          message="Add EXPO_PUBLIC_FIREBASE_GOOGLE_WEB_CLIENT_ID to apps/mobile/.env.local to enable native Google sign-in."
          tone="warning"
        />
        <ActionButton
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
      <View>
        <StatusBanner
          title="Google sign-in requires a Dev Build / APK"
          message="Expo Go does not include the native Google Sign-In module. Use email & password in Expo Go, or run a development/preview APK build to test Google sign-in."
          tone="info"
        />
        <ActionButton
          actionId={actionId}
          label="Google sign-in unavailable in Expo Go"
          onPress={() => undefined}
          disabled
          variant="secondary"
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
    <View>
      {errorMsg ? <StatusBanner title="Google sign-in error" message={errorMsg} tone="danger" /> : null}
      <ActionButton
        actionId={actionId}
        label={label}
        onPress={() => {
          void handlePress();
        }}
        loading={loading || signingIn}
        disabled={loading || signingIn}
        variant="secondary"
      />
    </View>
  );
}
