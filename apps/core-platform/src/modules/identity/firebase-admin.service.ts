import { Injectable } from '@nestjs/common';
import { App, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const APP_NAME = 'afyattude-admin';

@Injectable()
export class FirebaseAdminService {
  private cachedApp: App | null = null;

  isConfigured(): boolean {
    return Boolean(
      process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY,
    );
  }

  private getApp(): App | null {
    if (!this.isConfigured()) {
      return null;
    }
    if (this.cachedApp) {
      return this.cachedApp;
    }
    const existing = getApps().find((app) => app.name === APP_NAME);
    if (existing) {
      this.cachedApp = existing;
      return existing;
    }
    const privateKey = process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n');
    this.cachedApp = initializeApp(
      {
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID!,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
          privateKey,
        }),
      },
      APP_NAME,
    );
    return this.cachedApp;
  }

  /** Deletes a user from Firebase Auth. Returns true if deleted or already absent. */
  async deleteUserByUid(uid: string): Promise<boolean> {
    const app = this.getApp();
    if (!app || !uid) {
      return false;
    }
    try {
      await getAuth(app).deleteUser(uid);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'auth/user-not-found') {
        return true;
      }
      throw err;
    }
  }

  /** Checks whether a Firebase Auth user still exists. Returns null if not configured or transient error. */
  async userExists(uid: string): Promise<boolean | null> {
    const app = this.getApp();
    if (!app || !uid) {
      return null;
    }
    try {
      await getAuth(app).getUser(uid);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'auth/user-not-found') {
        return false;
      }
      return null;
    }
  }
}
