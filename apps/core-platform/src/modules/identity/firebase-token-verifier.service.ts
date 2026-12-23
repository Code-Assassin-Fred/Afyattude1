import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { unauthorized, validationFailed } from '../../common/errors.js';

const FIREBASE_SIGNING_KEYS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

export interface FirebaseIdentityClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
}

@Injectable()
export class FirebaseTokenVerifierService {
  async verify(idToken: string, traceId: string): Promise<FirebaseIdentityClaims> {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    if (!projectId) {
      throw validationFailed('Firebase authentication is not configured', traceId);
    }
    if (!idToken) {
      throw unauthorized('Firebase ID token is required', traceId);
    }

    try {
      const { payload } = await jwtVerify(idToken, FIREBASE_SIGNING_KEYS, {
        algorithms: ['RS256'],
        audience: projectId,
        issuer: `https://securetoken.google.com/${projectId}`,
      });
      if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
        throw new Error('Firebase ID token is missing its user identity');
      }

      return {
        uid: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
      };
    } catch {
      throw unauthorized('Invalid or expired Firebase ID token', traceId);
    }
  }
}
