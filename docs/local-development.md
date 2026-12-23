# Local development

## Prerequisites

- Node.js 22.12 or newer
- pnpm 9.15
- Python 3.12

No Docker is required. The core platform automatically uses PGlite when `DATABASE_URL` is not set.

## Install

```powershell
pnpm install --frozen-lockfile
pnpm --filter "./packages/*" build
pnpm codegen
```

## Database

```powershell
pnpm --filter @afyattude/core-platform db:migrate
pnpm --filter @afyattude/core-platform db:seed
```

PGlite data is stored in `apps/core-platform/.pglite-data/` unless `PGLITE_DATA_DIR` is set. Tests use memory mode.

## Run applications

```powershell
pnpm dev
```

- Web: `http://localhost:3000`
- Website: `http://localhost:3001`
- Core API: `http://localhost:4000`
- AI service:

```powershell
apps\ai-service\.venv\Scripts\python.exe -m uvicorn afyattude_ai.main:app --host 0.0.0.0 --port 8000 --reload
```

## Firebase authentication (web and Android)

Firebase Auth handles email/password and Google identity; the Core API exchanges Firebase ID tokens
for Afyattude sessions and continues to own profiles, consent, onboarding, and clinician approval.
Enable Email/Password and Google providers in Firebase Console.

Sign-up is intentionally limited to authentication. After successful sign-up, users continue to a
separate profile-and-consent step, then proceed through the existing clinical baseline,
scorecard, meal-track, and Day-90 letter onboarding flow.

Local client settings are stored in ignored files:

- `apps/web/.env.local` contains the Firebase web app configuration.
- `apps/mobile/.env.local` contains the Android app configuration and emulator API URL.
- `apps/core-platform/.env.local` contains `FIREBASE_PROJECT_ID` for token verification.

Do not commit these files or any service-account private key. Firebase client API keys are public
app identifiers; the Core API verifies ID tokens against Google's published signing keys.

The Android OAuth client requires the app's signing SHA-1 fingerprint in Firebase project settings.
For local debug builds, retrieve it with:

```powershell
& 'C:\Program Files\Java\jdk-21\bin\keytool.exe' -list -v `
  -keystore "$env:USERPROFILE\.android\debug.keystore" `
  -alias androiddebugkey -storepass android -keypass android
```

After adding the SHA-1 fingerprint to the Android app in Firebase, download the updated
`google-services.json` and copy its Android OAuth client ID (`client_type: 1`) into
`EXPO_PUBLIC_FIREBASE_GOOGLE_ANDROID_CLIENT_ID` in `apps/mobile/.env.local`. The supplied app currently
has a web OAuth client but no Android OAuth client, so mobile Google sign-in stays disabled until
that step is done. Android emulator API traffic uses `10.0.2.2`; for a physical device, change
`EXPO_PUBLIC_API_URL` to this computer's LAN IP and ensure port 4000 is reachable.

## AI service setup

```powershell
$py312 = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
& $py312 -m venv apps\ai-service\.venv
& apps\ai-service\.venv\Scripts\python.exe -m pip install -e "apps/ai-service[dev]"
```

Provider credentials are optional. With no API key configured, the service returns deterministic offline/mock drafts and remains safe.
