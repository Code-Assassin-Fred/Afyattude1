import 'reflect-metadata';
import { DynamicModule, Module } from '@nestjs/common';
import { AiServiceClient } from './common/ai-service.client.js';
import { CacheService } from './common/cache.service.js';
import { ErrorEnvelopeFilter } from './common/error-envelope.filter.js';
import { EventBusService } from './common/event-bus.service.js';
import { HealthStorageController } from './common/health-storage.controller.js';
import { IdempotencyInterceptor } from './common/idempotency.interceptor.js';
import { IdempotencyService } from './common/idempotency.service.js';
import { MailerService } from './common/mailer.service.js';
import { StorageService } from './common/storage.service.js';
import { DatabaseService } from './db/database.service.js';
import { ActionRegistryService } from './modules/actions/action-registry.service.js';
import { ActionsController } from './modules/actions/actions.controller.js';
import { AdminPrivacyController } from './modules/admin/admin-privacy.controller.js';
import {
  AdminService,
  AiConfigService,
  PrivacyDpaService,
} from './modules/admin/admin.service.js';
import { AuditService, OutboxService } from './modules/audit/audit-outbox.service.js';
import { ClinicianWorkspaceService } from './modules/clinical/clinician-workspace.service.js';
import { ClinicianController } from './modules/clinical/clinician.controller.js';
import { OnboardingEnrollmentController } from './modules/clinical/onboarding-enrollment.controller.js';
import {
  EnrollmentApprovalService,
  OnboardingService,
} from './modules/clinical/onboarding-approval.service.js';
import { ReportService } from './modules/clinical/report.service.js';
import { AuthGuard } from './modules/identity/auth.guard.js';
import { CryptoAuthService } from './modules/identity/crypto-auth.service.js';
import { FirebaseAdminService } from './modules/identity/firebase-admin.service.js';
import { FirebaseTokenVerifierService } from './modules/identity/firebase-token-verifier.service.js';
import { IdentityController } from './modules/identity/identity.controller.js';
import { ConsentService, IdentityService } from './modules/identity/identity.service.js';
import { JournalController } from './modules/journal/journal.controller.js';
import { JournalService } from './modules/journal/journal.service.js';
import { MealPlanController } from './modules/meal-plan/meal-plan.controller.js';
import { WeeklyMealPlanService } from './modules/meal-plan/weekly-meal-plan.service.js';
import { NutritionController } from './modules/nutrition/nutrition.controller.js';
import {
  HouseholdService,
  NutritionService,
  SavedMealService,
} from './modules/nutrition/nutrition.service.js';
import { AiController } from './modules/triage/ai.controller.js';
import {
  AiConfigResolver,
  CoachingService,
  SnapAndVerifyService,
  TriageService,
} from './modules/triage/triage.service.js';

export interface CoreAppModuleOptions {
  databaseService?: DatabaseService;
  storageService?: StorageService;
  mailerService?: MailerService;
  eventBusService?: EventBusService;
  cacheService?: CacheService;
  aiServiceClient?: AiServiceClient;
}

@Module({})
export class AppModule {
  static register(options?: CoreAppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        HealthStorageController,
        ActionsController,
        IdentityController,
        OnboardingEnrollmentController,
        ClinicianController,
        JournalController,
        NutritionController,
        MealPlanController,
        AiController,
        AdminPrivacyController,
      ],
      providers: [
        {
          provide: DatabaseService,
          useFactory: () => options?.databaseService ?? new DatabaseService(),
        },
        {
          provide: CacheService,
          useFactory: () => options?.cacheService ?? new CacheService(),
        },
        {
          provide: EventBusService,
          useFactory: () => options?.eventBusService ?? new EventBusService(),
        },
        {
          provide: StorageService,
          useFactory: () => options?.storageService ?? new StorageService(),
        },
        {
          provide: MailerService,
          useFactory: () => options?.mailerService ?? new MailerService(),
        },
        {
          provide: AiServiceClient,
          useFactory: () => options?.aiServiceClient ?? new AiServiceClient(),
        },
        { provide: AuditService, useFactory: () => new AuditService() },
        { provide: OutboxService, useFactory: () => new OutboxService() },
        { provide: CryptoAuthService, useFactory: () => new CryptoAuthService() },
        { provide: FirebaseAdminService, useFactory: () => new FirebaseAdminService() },
        { provide: FirebaseTokenVerifierService, useFactory: () => new FirebaseTokenVerifierService() },
        {
          provide: IdempotencyService,
          useFactory: (db: DatabaseService, cache: CacheService) =>
            new IdempotencyService(db, cache),
          inject: [DatabaseService, CacheService],
        },
        {
          provide: AuthGuard,
          useFactory: (cryptoAuth: CryptoAuthService) => new AuthGuard(cryptoAuth),
          inject: [CryptoAuthService],
        },
        {
          provide: IdentityService,
          useFactory: (
            db: DatabaseService,
            cryptoAuth: CryptoAuthService,
            audit: AuditService,
            mailer: MailerService,
          ) => new IdentityService(db, cryptoAuth, audit, mailer),
          inject: [DatabaseService, CryptoAuthService, AuditService, MailerService],
        },
        {
          provide: ConsentService,
          useFactory: (db: DatabaseService, audit: AuditService) => new ConsentService(db, audit),
          inject: [DatabaseService, AuditService],
        },
        {
          provide: OnboardingService,
          useFactory: (db: DatabaseService, audit: AuditService, outbox: OutboxService) =>
            new OnboardingService(db, audit, outbox),
          inject: [DatabaseService, AuditService, OutboxService],
        },
        {
          provide: EnrollmentApprovalService,
          useFactory: (db: DatabaseService, audit: AuditService, outbox: OutboxService) =>
            new EnrollmentApprovalService(db, audit, outbox),
          inject: [DatabaseService, AuditService, OutboxService],
        },
        {
          provide: ClinicianWorkspaceService,
          useFactory: (db: DatabaseService, audit: AuditService, storage: StorageService) =>
            new ClinicianWorkspaceService(db, audit, storage),
          inject: [DatabaseService, AuditService, StorageService],
        },
        {
          provide: ReportService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            outbox: OutboxService,
            aiClient: AiServiceClient,
            storage: StorageService,
          ) => new ReportService(db, audit, outbox, aiClient, storage),
          inject: [DatabaseService, AuditService, OutboxService, AiServiceClient, StorageService],
        },
        {
          provide: NutritionService,
          useFactory: (db: DatabaseService, cache: CacheService, audit: AuditService) =>
            new NutritionService(db, cache, audit),
          inject: [DatabaseService, CacheService, AuditService],
        },
        {
          provide: HouseholdService,
          useFactory: (db: DatabaseService, audit: AuditService) =>
            new HouseholdService(db, audit),
          inject: [DatabaseService, AuditService],
        },
        {
          provide: SavedMealService,
          useFactory: (db: DatabaseService, audit: AuditService) =>
            new SavedMealService(db, audit),
          inject: [DatabaseService, AuditService],
        },
        {
          provide: WeeklyMealPlanService,
          useFactory: (db: DatabaseService, audit: AuditService) =>
            new WeeklyMealPlanService(db, audit),
          inject: [DatabaseService, AuditService],
        },
        {
          provide: JournalService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            outbox: OutboxService,
            savedMeals: SavedMealService,
          ) => new JournalService(db, audit, outbox, savedMeals),
          inject: [DatabaseService, AuditService, OutboxService, SavedMealService],
        },
        {
          provide: AiConfigResolver,
          useFactory: (db: DatabaseService) => new AiConfigResolver(db),
          inject: [DatabaseService],
        },
        {
          provide: TriageService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            outbox: OutboxService,
            aiClient: AiServiceClient,
            aiResolver: AiConfigResolver,
          ) => new TriageService(db, audit, outbox, aiClient, aiResolver),
          inject: [DatabaseService, AuditService, OutboxService, AiServiceClient, AiConfigResolver],
        },
        {
          provide: CoachingService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            aiClient: AiServiceClient,
            aiResolver: AiConfigResolver,
          ) => new CoachingService(db, audit, aiClient, aiResolver),
          inject: [DatabaseService, AuditService, AiServiceClient, AiConfigResolver],
        },
        {
          provide: SnapAndVerifyService,
          useFactory: (
            db: DatabaseService,
            storage: StorageService,
            aiClient: AiServiceClient,
            audit: AuditService,
          ) => new SnapAndVerifyService(db, storage, aiClient, audit),
          inject: [DatabaseService, StorageService, AiServiceClient, AuditService],
        },
        {
          provide: AdminService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            cryptoAuth: CryptoAuthService,
          ) => new AdminService(db, audit, cryptoAuth),
          inject: [DatabaseService, AuditService, CryptoAuthService],
        },
        {
          provide: AiConfigService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            outbox: OutboxService,
            cryptoAuth: CryptoAuthService,
          ) => new AiConfigService(db, audit, outbox, cryptoAuth),
          inject: [DatabaseService, AuditService, OutboxService, CryptoAuthService],
        },
        {
          provide: PrivacyDpaService,
          useFactory: (
            db: DatabaseService,
            audit: AuditService,
            storage: StorageService,
            firebaseAdmin: FirebaseAdminService,
          ) => new PrivacyDpaService(db, audit, storage, firebaseAdmin),
          inject: [DatabaseService, AuditService, StorageService, FirebaseAdminService],
        },
        {
          provide: ActionRegistryService,
          useFactory: (
            db: DatabaseService,
            identity: IdentityService,
            consent: ConsentService,
            onboarding: OnboardingService,
            enrollment: EnrollmentApprovalService,
            clinician: ClinicianWorkspaceService,
            reports: ReportService,
            nutrition: NutritionService,
            households: HouseholdService,
            savedMeals: SavedMealService,
            mealPlan: WeeklyMealPlanService,
            journal: JournalService,
            triage: TriageService,
            coaching: CoachingService,
            snapVerify: SnapAndVerifyService,
            admin: AdminService,
            aiConfig: AiConfigService,
            privacy: PrivacyDpaService,
          ) =>
            new ActionRegistryService(
              db,
              identity,
              consent,
              onboarding,
              enrollment,
              clinician,
              reports,
              nutrition,
              households,
              savedMeals,
              mealPlan,
              journal,
              triage,
              coaching,
              snapVerify,
              admin,
              aiConfig,
              privacy,
            ),
          inject: [
            DatabaseService,
            IdentityService,
            ConsentService,
            OnboardingService,
            EnrollmentApprovalService,
            ClinicianWorkspaceService,
            ReportService,
            NutritionService,
            HouseholdService,
            SavedMealService,
            WeeklyMealPlanService,
            JournalService,
            TriageService,
            CoachingService,
            SnapAndVerifyService,
            AdminService,
            AiConfigService,
            PrivacyDpaService,
          ],
        },
        {
          provide: IdempotencyInterceptor,
          useFactory: (idempotency: IdempotencyService) => new IdempotencyInterceptor(idempotency),
          inject: [IdempotencyService],
        },
        { provide: ErrorEnvelopeFilter, useFactory: () => new ErrorEnvelopeFilter() },
      ],
    };
  }
}
