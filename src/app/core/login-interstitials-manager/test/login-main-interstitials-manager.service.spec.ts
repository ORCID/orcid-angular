import { fakeAsync, TestBed, tick } from '@angular/core/testing'
import { of, EMPTY, throwError } from 'rxjs'
import { InterstitialsService } from 'src/app/cdk/interstitials/interstitials.service'
import { UserRecord } from 'src/app/types/record.local'
import { EmailsEndpoint, UserInfo } from 'src/app/types'
import { AffiliationUIGroup } from 'src/app/types/record-affiliation.endpoint'
import { LoginAffiliationInterstitialManagerService } from '../implementations/login-affiliation-interstitials-manager.service'
import { LoginDomainInterstitialManagerService } from '../implementations/login-domain-interstitials-manager.service'
import { LoginBackupEmailInterstitialManagerService } from '../implementations/login-backup-email-interstitials-manager.service'
import { LoginRecoveryPhoneInterstitialManagerService } from '../implementations/login-recovery-phone-interstitials-manager.service'
import { LoginMainInterstitialsManagerService } from '../login-main-interstitials-manager.service'
import { ShareEmailsDomainsComponentDialogOutput } from 'src/app/cdk/interstitials/share-emails-domains/interstitial-dialog-extend/share-emails-domains-dialog.component'
import { AffilationsComponentDialogOutput } from 'src/app/cdk/interstitials/affiliations-interstitial/interstitial-dialog-extend/affiliations-interstitial-dialog.component'
import { BackupEmailComponentDialogOutput } from 'src/app/cdk/interstitials/backup-email/interstitial-dialog-extend/backup-email-dialog.component'
import { RecoveryPhoneComponentDialogOutput } from '../abstractions/dialog-interface'
import { PlatformInfoService } from 'src/app/cdk/platform-info'
import { OauthURLSessionManagerService } from '../../oauth-urlsession-manager/oauth-urlsession-manager.service'
import { PlatformInfo } from 'src/app/cdk/platform-info/platform-info.type'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { WINDOW_PROVIDERS } from 'src/app/cdk/window'
import { RecoveryPhoneInterstitialComponent } from 'src/app/cdk/interstitials/recovery-phone/interstitial-component/recovery-phone-interstitial.component'
import { Status } from 'src/app/types/two-factor.endpoint'
import { TogglzService } from '../../togglz/togglz.service'
import { QaFlagsService } from '../../qa-flag/qa-flag.service'
import { TwoFactorAuthenticationService } from '../../two-factor-authentication/two-factor-authentication.service'
import { InterstitialObservabilityService } from '../interstitial-observability.service'

// Mock runtime environment for debugging logs if needed
// (Remove or adapt if your environment differs)
declare const runtimeEnvironment: any
runtimeEnvironment.debugger = true

describe('LoginMainInterstitialsManagerService', () => {
  let service: LoginMainInterstitialsManagerService

  // Mocks for dependencies
  let mockInterstitialsService: jasmine.SpyObj<InterstitialsService>
  let mockLoginDomainInterstitialManagerService: jasmine.SpyObj<LoginDomainInterstitialManagerService>
  let mockLoginAffiliationInterstitialManagerService: jasmine.SpyObj<LoginAffiliationInterstitialManagerService>
  let mockLoginBackupEmailInterstitialManagerService: jasmine.SpyObj<LoginBackupEmailInterstitialManagerService>
  let mockLoginRecoveryPhoneInterstitialManagerService: jasmine.SpyObj<LoginRecoveryPhoneInterstitialManagerService>
  let mockPlatformInfoService: jasmine.SpyObj<PlatformInfoService>
  let oauthUrlSession: OauthURLSessionManagerService

  // Example valid user
  const validUserRecord: UserRecord = {
    userInfo: {
      EFFECTIVE_USER_ORCID: '0000-0001-2345-6789',
      REAL_USER_ORCID: '0000-0001-2345-6789',
    } as UserInfo,
    emails: {
      emails: [{ value: 'test@example.com' }],
      emailDomains: [],
      errors: [],
    },
    affiliations: [
      { type: 'EMPLOYMENT', affiliationGroup: [] },
    ] as AffiliationUIGroup[],
  } as UserRecord

  // Example invalid user (missing affiliations)
  const invalidUserRecord: UserRecord = {
    userInfo: {
      EFFECTIVE_USER_ORCID: '0000-0001-2345-6789',
      REAL_USER_ORCID: '0000-0001-2345-6789',
    } as UserInfo,
    emails: {
      emails: [{ value: 'test@example.com' }],
      emailDomains: [],
      errors: [],
    },
    affiliations: undefined, // No affiliations,
  } as UserRecord

  beforeEach(() => {
    localStorage.removeItem('oauthJustRegistered')
    // Create spy objects for each dependency
    mockInterstitialsService = jasmine.createSpyObj<InterstitialsService>(
      'InterstitialsService',
      [
        'checkIfSessionAlreadyCheckedInterstitialsLogic',
        'markCurrentSessionToNoCheckInterstitialsLogic',
      ]
    )

    mockLoginDomainInterstitialManagerService =
      jasmine.createSpyObj<LoginDomainInterstitialManagerService>(
        'LoginDomainInterstitialManagerService',
        [
          'userIsElegibleForInterstitial',
          'getInterstitialTogglz',
          'getInterstitialViewed',
          'showInterstitialAsDialog',
        ],
        {
          // if needed, you can define read-only property stubs here
          INTERSTITIAL_NAME: 'DOMAIN_INTERSTITIAL',
        }
      )

    mockLoginAffiliationInterstitialManagerService =
      jasmine.createSpyObj<LoginAffiliationInterstitialManagerService>(
        'LoginAffiliationInterstitialManagerService',
        [
          'userIsElegibleForInterstitial',
          'getInterstitialTogglz',
          'getInterstitialViewed',
          'showInterstitialAsDialog',
        ],
        {
          INTERSTITIAL_NAME: 'AFFILIATION_INTERSTITIAL',
        }
      )

    mockLoginBackupEmailInterstitialManagerService =
      jasmine.createSpyObj<LoginBackupEmailInterstitialManagerService>(
        'LoginBackupEmailInterstitialManagerService',
        [
          'userIsElegibleForInterstitial',
          'getInterstitialTogglz',
          'getInterstitialViewed',
          'showInterstitialAsDialog',
          'showInterstitialAsComponent',
        ],
        {
          INTERSTITIAL_NAME: 'BACKUP_EMAIL_INTERSTITIAL',
        }
      )
    // The backup email interstitial runs first, tests that assert on the other
    // two opt it out unless they are exercising the ordering itself
    mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )

    mockLoginRecoveryPhoneInterstitialManagerService =
      jasmine.createSpyObj<LoginRecoveryPhoneInterstitialManagerService>(
        'LoginRecoveryPhoneInterstitialManagerService',
        [
          'userIsElegibleForInterstitial',
          'getInterstitialTogglz',
          'getInterstitialViewed',
          'showInterstitialAsDialog',
        ],
        {
          INTERSTITIAL_NAME: 'RECOVERY_PHONE_INTERSTITIAL',
        }
      )
    // Last in the chain, so it is reached by every test that gets that far;
    // the ordering tests are the ones that turn it on
    mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )

    mockPlatformInfoService = jasmine.createSpyObj<PlatformInfoService>(
      'PlatformInfoService',
      ['get']
    )
    // No `justRegistered` parameter unless a test says otherwise
    mockPlatformInfoService.get.and.returnValue(
      of({ queryParameters: {} } as unknown as PlatformInfo)
    )

    // Provide the service along with its mocked dependencies
    TestBed.configureTestingModule({
      providers: [
        LoginMainInterstitialsManagerService,
        { provide: InterstitialsService, useValue: mockInterstitialsService },
        { provide: PlatformInfoService, useValue: mockPlatformInfoService },
        // Real service on purpose: it has no constructor dependencies, so the
        // OAuth just-registered flag is exercised through actual localStorage
        // rather than a spy that could drift from the real read.
        OauthURLSessionManagerService,
        {
          provide: LoginDomainInterstitialManagerService,
          useValue: mockLoginDomainInterstitialManagerService,
        },
        {
          provide: LoginAffiliationInterstitialManagerService,
          useValue: mockLoginAffiliationInterstitialManagerService,
        },
        {
          provide: LoginBackupEmailInterstitialManagerService,
          useValue: mockLoginBackupEmailInterstitialManagerService,
        },
        {
          provide: LoginRecoveryPhoneInterstitialManagerService,
          useValue: mockLoginRecoveryPhoneInterstitialManagerService,
        },
      ],
    })

    oauthUrlSession = TestBed.inject(OauthURLSessionManagerService)
    service = TestBed.inject(LoginMainInterstitialsManagerService)
  })

  afterEach(() => {
    localStorage.removeItem('oauthJustRegistered')
    // Reset calls so each test starts fresh
    jasmine.clock().uninstall()
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.calls.reset()
    mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic.calls.reset()
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.calls.reset()
    mockLoginDomainInterstitialManagerService.getInterstitialTogglz.calls.reset()
    mockLoginDomainInterstitialManagerService.getInterstitialViewed.calls.reset()
    mockLoginDomainInterstitialManagerService.showInterstitialAsDialog.calls.reset()
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.calls.reset()
    mockLoginAffiliationInterstitialManagerService.getInterstitialTogglz.calls.reset()
    mockLoginAffiliationInterstitialManagerService.getInterstitialViewed.calls.reset()
    mockLoginAffiliationInterstitialManagerService.showInterstitialAsDialog.calls.reset()
    mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.calls.reset()
    mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.calls.reset()
    mockLoginBackupEmailInterstitialManagerService.getInterstitialViewed.calls.reset()
    mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog.calls.reset()
    mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial.calls.reset()
    mockLoginRecoveryPhoneInterstitialManagerService.getInterstitialTogglz.calls.reset()
    mockLoginRecoveryPhoneInterstitialManagerService.getInterstitialViewed.calls.reset()
    mockLoginRecoveryPhoneInterstitialManagerService.showInterstitialAsDialog.calls.reset()
  })

  it('should be created', () => {
    expect(service).toBeTruthy()
  })

  it('should return EMPTY immediately if userRecord is invalid', (done) => {
    // This user is invalid because there are no affiliations
    service
      .checkLoginInterstitials(invalidUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: () => fail('Should not emit any value'),
        complete: () => {
          // No calls should be made
          expect(
            mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()

          done()
        },
      })
  })

  it('should return EMPTY immediately if session is already checked', (done) => {
    // Mark session as already checked
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      true
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: () => fail('Should not emit any value'),
        complete: () => {
          // No calls to the interstitial services if session is already checked
          expect(
            mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()

          done()
        },
      })
  })

  it('should call only the first service that is eligible, togglz on, and not previously viewed', fakeAsync(() => {
    // Session not checked previously
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    // First service (DomainInterstitial) is eligible
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginDomainInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginDomainInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginDomainInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'domains-interstitial',
      } as ShareEmailsDomainsComponentDialogOutput)
    )

    // We won't even get to LoginAffiliationInterstitialManagerService in this scenario
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    ) // Irrelevant, won't be called
    mockLoginAffiliationInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginAffiliationInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginAffiliationInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({} as AffilationsComponentDialogOutput)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: (result) => {
          // Expect it to be the domain result
          expect(result).toEqual({
            type: 'domains-interstitial',
          } as ShareEmailsDomainsComponentDialogOutput)
        },
        complete: () => {
          // LoginDomainInterstitialManagerService should have been fully called
          expect(
            mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
          ).toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.getInterstitialTogglz
          ).toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.getInterstitialViewed
          ).toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.showInterstitialAsDialog
          ).toHaveBeenCalled()

          // Affiliation service should NOT have been used
          expect(
            mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
          // Nor the recovery phone one, which sits behind it
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
        },
      })
    tick(1)

    // Finalize block
    expect(
      mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
    ).toHaveBeenCalled()
  }))

  it('should show the backup email interstitial first when every interstitial is available', fakeAsync(() => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginBackupEmailInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'backup-email-interstitial',
      } as BackupEmailComponentDialogOutput)
    )

    // Both of these would also qualify, the ordering must keep them out
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: (result) => {
          expect(result).toEqual({
            type: 'backup-email-interstitial',
          } as BackupEmailComponentDialogOutput)
        },
        complete: () => {
          expect(
            mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog
          ).toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
        },
      })
    tick(1)

    expect(
      mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
    ).toHaveBeenCalled()
  }))

  it('should fall through to the domains interstitial when the backup email togglz is off', fakeAsync(() => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(false)
    )

    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginDomainInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginDomainInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginDomainInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'domains-interstitial',
      } as ShareEmailsDomainsComponentDialogOutput)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: (result) => {
          expect(result).toEqual({ type: 'domains-interstitial' })
        },
        complete: () => {
          expect(
            mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog
          ).not.toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.showInterstitialAsDialog
          ).toHaveBeenCalled()
        },
      })
    tick(1)
  }))

  // The recovery phone interstitial sits last in the ordered array. That
  // position is product-owned: it is what lets an applicable domains or
  // affiliation interstitial go first (PD-15166), and five end-to-end specs
  // dismiss the backup email interstitial by name on sign in, so anything
  // promoted above it would break them.
  it('should show the recovery phone interstitial only after the other three decline', fakeAsync(() => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )

    mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginRecoveryPhoneInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginRecoveryPhoneInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginRecoveryPhoneInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'recovery-phone-interstitial',
        addedRecoveryPhone: '***********6789',
      } as RecoveryPhoneComponentDialogOutput)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: (result) => {
          expect(result).toEqual({
            type: 'recovery-phone-interstitial',
            addedRecoveryPhone: '***********6789',
          } as RecoveryPhoneComponentDialogOutput)
        },
        complete: () => {
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.showInterstitialAsDialog
          ).toHaveBeenCalled()
        },
      })
    tick(1)

    expect(
      mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
    ).toHaveBeenCalled()
  }))

  it('should not promote the recovery phone interstitial above the backup email one', fakeAsync(() => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    // Both qualify; the array order is the only thing separating them
    mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginBackupEmailInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'backup-email-interstitial',
      } as BackupEmailComponentDialogOutput)
    )

    mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: (result) => {
          expect(result).toEqual({
            type: 'backup-email-interstitial',
          } as BackupEmailComponentDialogOutput)
        },
        complete: () => {
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial
          ).not.toHaveBeenCalled()
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.showInterstitialAsDialog
          ).not.toHaveBeenCalled()
        },
      })
    tick(1)
  }))

  it('should proceed to second service if first service is not eligible or togglz is off or was viewed already', fakeAsync(() => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    // First service: user is eligible but togglz is FALSE -> skip
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginDomainInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(false)
    ) // togglz is off
    // Since togglz is off, it won't call getInterstitialViewed or showInterstitial for the domain service
    mockLoginDomainInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginDomainInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'domains-interstitial',
      } as ShareEmailsDomainsComponentDialogOutput)
    )

    // Second service: user is eligible, togglz on, not viewed
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )
    mockLoginAffiliationInterstitialManagerService.getInterstitialTogglz.and.returnValue(
      of(true)
    )
    mockLoginAffiliationInterstitialManagerService.getInterstitialViewed.and.returnValue(
      of(false)
    )
    mockLoginAffiliationInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
      of({
        type: 'affiliation-interstitial',
      } as AffilationsComponentDialogOutput)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: (result) => {
          // Expect it to come from the affiliation service
          expect(result).toEqual({ type: 'affiliation-interstitial' })
        },
        complete: () => {
          // LoginDomainInterstitialManagerService should have been called partially
          expect(
            mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
          ).toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.getInterstitialTogglz
          ).toHaveBeenCalled()
          // But not getInterstitialViewed or showInterstitial because togglz returned false
          expect(
            mockLoginDomainInterstitialManagerService.getInterstitialViewed
          ).not.toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.showInterstitialAsDialog
          ).not.toHaveBeenCalled()

          // Then second service steps in
          expect(
            mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
          ).toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.getInterstitialTogglz
          ).toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.getInterstitialViewed
          ).toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.showInterstitialAsDialog
          ).toHaveBeenCalled()
        },
      })
    tick(0)
    // Finalize block
    expect(
      mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
    ).toHaveBeenCalled()
  }))

  it('should handle a case where no services are eligible / togglz on / not viewed, returning EMPTY', fakeAsync(() => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    // Make both services ineligible
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(false)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: () => fail('No interstitial should be shown'),
        complete: () => {
          // We checked both services but neither was eligible
          expect(
            mockLoginDomainInterstitialManagerService.getInterstitialTogglz
          ).not.toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.getInterstitialViewed
          ).not.toHaveBeenCalled()
          expect(
            mockLoginDomainInterstitialManagerService.showInterstitialAsDialog
          ).not.toHaveBeenCalled()

          expect(
            mockLoginAffiliationInterstitialManagerService.getInterstitialTogglz
          ).not.toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.getInterstitialViewed
          ).not.toHaveBeenCalled()
          expect(
            mockLoginAffiliationInterstitialManagerService.showInterstitialAsDialog
          ).not.toHaveBeenCalled()

          // The recovery phone one is last, so it is the only one that is
          // reached and still declines on its own rule
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.userIsElegibleForInterstitial
          ).toHaveBeenCalled()
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.getInterstitialTogglz
          ).not.toHaveBeenCalled()
          expect(
            mockLoginRecoveryPhoneInterstitialManagerService.showInterstitialAsDialog
          ).not.toHaveBeenCalled()
        },
      })
    tick(1)

    // Finalize block still runs
    expect(
      mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
    ).toHaveBeenCalled()
  }))

  it('should still call finalize block if an error occurs in an interstitial service', (done) => {
    mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
      false
    )

    // First service errors out
    mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      throwError(() => new Error('Service error'))
    )

    // We do not expect the second service to be called since the pipeline errors out
    mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
      of(true)
    )

    service
      .checkLoginInterstitials(validUserRecord, {
        returnType: 'dialog',
        togglzPrefix: 'LOGIN',
      })
      .subscribe({
        next: () => fail('Should not emit a valid result due to error'),
        error: (err) => {
          expect(err).toBeTruthy()
        },
        complete: () => {
          fail('Should not complete if there was an error thrown')
        },
      })

    // Wait a tick for finalize to trigger
    setTimeout(() => {
      expect(
        mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
      ).toHaveBeenCalled()
      // Even on error, finalize block is called:
      expect(
        mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
      ).toHaveBeenCalled()
      done()
    }, 0)
  })

  describe('a user who just registered', () => {
    it('shows no interstitial when the justRegistered query parameter is present', (done) => {
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )
      mockPlatformInfoService.get.and.returnValue(
        of({
          queryParameters: { justRegistered: 'true' },
        } as unknown as PlatformInfo)
      )
      // Would otherwise qualify
      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'dialog',
          togglzPrefix: 'LOGIN',
        })
        .subscribe({
          next: () => fail('Should not emit any value'),
          complete: () => {
            expect(
              mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            expect(
              mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            expect(
              mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            // Suppressed for this session, but never marked as viewed, so it
            // still shows on the next sign in
            expect(
              mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
            ).toHaveBeenCalled()
            done()
          },
        })
    })

    it('shows no interstitial in the OAuth flow, where a localStorage flag replaces the query parameter', (done) => {
      // Registering inside an OAuth request never reaches my-orcid, so the
      // backend never appends `justRegistered`; register.component sets this
      // flag instead and the user lands on the authorize page. PD-12904.
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )
      oauthUrlSession.setJustRegistered(true)
      // Would otherwise qualify
      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'component',
          togglzPrefix: 'OAUTH',
        })
        .subscribe({
          next: () => fail('Should not emit any value'),
          complete: () => {
            expect(
              mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            expect(
              mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            expect(
              mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            expect(
              mockInterstitialsService.markCurrentSessionToNoCheckInterstitialsLogic
            ).toHaveBeenCalled()
            done()
          },
        })
    })

    it('still suppresses after the flag was consumed destructively by another reader', (done) => {
      // form-authorize and oauth-error consume this flag for RUM context. The
      // authorize page renders those only after the interstitial check, but the
      // gate must not depend on that ordering.
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )
      oauthUrlSession.setJustRegistered(true)
      expect(oauthUrlSession.consumeJustRegistered()).toBeTrue()
      expect(localStorage.getItem('oauthJustRegistered')).toBeNull()

      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'component',
          togglzPrefix: 'OAUTH',
        })
        .subscribe({
          next: () => fail('Should not emit any value'),
          complete: () => {
            expect(
              mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial
            ).not.toHaveBeenCalled()
            done()
          },
        })
    })

    it('does not suppress when the OAuth flag has expired', fakeAsync(() => {
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )
      localStorage.setItem(
        'oauthJustRegistered',
        JSON.stringify({ value: true, expiresAt: Date.now() - 1000 })
      )

      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )
      mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.and.returnValue(
        of(true)
      )
      mockLoginBackupEmailInterstitialManagerService.getInterstitialViewed.and.returnValue(
        of(false)
      )
      mockLoginBackupEmailInterstitialManagerService.showInterstitialAsComponent.and.returnValue(
        of({} as any)
      )

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'component',
          togglzPrefix: 'OAUTH',
        })
        .subscribe()
      tick(1)

      expect(
        mockLoginBackupEmailInterstitialManagerService.showInterstitialAsComponent
      ).toHaveBeenCalled()
    }))

    it('ignores a stale OAuth flag on the my-orcid surface', fakeAsync(() => {
      // The my-orcid branch never sets this flag — it carries `justRegistered`
      // on the URL instead. A flag seen here can only be left over from an
      // unrelated OAuth flow, so it must not suppress anything.
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )
      oauthUrlSession.setJustRegistered(true)

      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )
      mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.and.returnValue(
        of(true)
      )
      mockLoginBackupEmailInterstitialManagerService.getInterstitialViewed.and.returnValue(
        of(false)
      )
      mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
        of({
          type: 'backup-email-interstitial',
        } as BackupEmailComponentDialogOutput)
      )

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'dialog',
          togglzPrefix: 'LOGIN',
        })
        .subscribe()
      tick(1)

      expect(
        mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog
      ).toHaveBeenCalled()
    }))

    it('still shows the interstitial without the query parameter', fakeAsync(() => {
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )

      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )
      mockLoginBackupEmailInterstitialManagerService.getInterstitialTogglz.and.returnValue(
        of(true)
      )
      mockLoginBackupEmailInterstitialManagerService.getInterstitialViewed.and.returnValue(
        of(false)
      )
      mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
        of({
          type: 'backup-email-interstitial',
        } as BackupEmailComponentDialogOutput)
      )

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'dialog',
          togglzPrefix: 'LOGIN',
        })
        .subscribe()
      tick(1)

      expect(
        mockLoginBackupEmailInterstitialManagerService.showInterstitialAsDialog
      ).toHaveBeenCalled()
    }))
  })

  // PD-15166. The recovery phone rule no longer waits for the domains and
  // affiliation interstitials to have been seen; the chain order is what lets
  // one of them go first. These run the real recovery phone manager behind
  // mocked earlier ones, so the ordering is asserted against the real rule.
  describe('with the real recovery phone manager last in the chain', () => {
    let interstitialsSeen: Record<string, boolean>
    let mockMatDialog: jasmine.SpyObj<MatDialog>
    let mockTwoFactorService: jasmine.SpyObj<TwoFactorAuthenticationService>

    const recoveryPhoneOutput = {
      type: 'recovery-phone-interstitial',
      addedRecoveryPhone: '***********6789',
    } as RecoveryPhoneComponentDialogOutput

    const domainsOutput = {
      type: 'domains-interstitial',
    } as ShareEmailsDomainsComponentDialogOutput

    // A private email domain, so the domains interstitial is the one that
    // applies; the domains manager itself is mocked per test
    const recordWithPrivateDomain: UserRecord = {
      ...validUserRecord,
      emails: {
        emails: [{ value: 'test@example.edu' }],
        emailDomains: [{ value: 'example.edu', visibility: 'PRIVATE' }],
        errors: [],
      } as unknown as EmailsEndpoint,
    } as UserRecord

    beforeEach(() => {
      // Nothing seen yet unless a test says otherwise
      interstitialsSeen = {}
      mockInterstitialsService = jasmine.createSpyObj<InterstitialsService>(
        'InterstitialsService',
        [
          'checkIfSessionAlreadyCheckedInterstitialsLogic',
          'markCurrentSessionToNoCheckInterstitialsLogic',
          'getInterstitialsViewed',
          'setInterstitialsViewed',
        ]
      )
      mockInterstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic.and.returnValue(
        false
      )
      mockInterstitialsService.getInterstitialsViewed.and.callFake((name) =>
        of(!!interstitialsSeen[name])
      )
      mockInterstitialsService.setInterstitialsViewed.and.returnValue(of(null))

      const mockTogglzService = jasmine.createSpyObj<TogglzService>(
        'TogglzService',
        ['getStateOf']
      )
      mockTogglzService.getStateOf.and.returnValue(of(true))

      const mockQaFlagsService = jasmine.createSpyObj<QaFlagsService>(
        'QaFlagsService',
        ['isFlagEnabled']
      )
      mockQaFlagsService.isFlagEnabled.and.returnValue(false)

      // 2FA on and no recovery number: the state the interstitial exists for
      mockTwoFactorService =
        jasmine.createSpyObj<TwoFactorAuthenticationService>(
          'TwoFactorAuthenticationService',
          ['checkState']
        )
      mockTwoFactorService.checkState.and.returnValue(
        of({ enabled: true } as Status)
      )

      const mockDialogRef = jasmine.createSpyObj<MatDialogRef<any>>(
        'MatDialogRef',
        ['afterClosed']
      )
      mockDialogRef.afterClosed.and.returnValue(of(recoveryPhoneOutput))
      mockMatDialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open'])
      mockMatDialog.open.and.returnValue(mockDialogRef)

      TestBed.resetTestingModule()
      TestBed.configureTestingModule({
        providers: [
          LoginMainInterstitialsManagerService,
          LoginRecoveryPhoneInterstitialManagerService,
          WINDOW_PROVIDERS,
          OauthURLSessionManagerService,
          { provide: InterstitialsService, useValue: mockInterstitialsService },
          { provide: PlatformInfoService, useValue: mockPlatformInfoService },
          {
            provide: LoginDomainInterstitialManagerService,
            useValue: mockLoginDomainInterstitialManagerService,
          },
          {
            provide: LoginAffiliationInterstitialManagerService,
            useValue: mockLoginAffiliationInterstitialManagerService,
          },
          {
            provide: LoginBackupEmailInterstitialManagerService,
            useValue: mockLoginBackupEmailInterstitialManagerService,
          },
          { provide: MatDialog, useValue: mockMatDialog },
          { provide: TogglzService, useValue: mockTogglzService },
          { provide: QaFlagsService, useValue: mockQaFlagsService },
          {
            provide: TwoFactorAuthenticationService,
            useValue: mockTwoFactorService,
          },
          {
            provide: InterstitialObservabilityService,
            useValue: jasmine.createSpyObj<InterstitialObservabilityService>(
              'InterstitialObservabilityService',
              ['shown', 'outcome', 'closed']
            ),
          },
        ],
      })
      service = TestBed.inject(LoginMainInterstitialsManagerService)

      // Neither earlier interstitial applies unless a test says otherwise
      mockLoginBackupEmailInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(false)
      )
      mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(false)
      )
      mockLoginAffiliationInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(false)
      )
    })

    function makeDomainsApply(alreadySeen: boolean) {
      interstitialsSeen['DOMAIN_INTERSTITIAL'] = alreadySeen
      mockLoginDomainInterstitialManagerService.userIsElegibleForInterstitial.and.returnValue(
        of(true)
      )
      mockLoginDomainInterstitialManagerService.getInterstitialTogglz.and.returnValue(
        of(true)
      )
      mockLoginDomainInterstitialManagerService.getInterstitialViewed.and.returnValue(
        of(alreadySeen)
      )
      mockLoginDomainInterstitialManagerService.showInterstitialAsDialog.and.returnValue(
        of(domainsOutput)
      )
    }

    it('lets an applicable, unseen domains interstitial pre-empt the recovery phone one', fakeAsync(() => {
      makeDomainsApply(false)
      let result: any

      service
        .checkLoginInterstitials(recordWithPrivateDomain, {
          returnType: 'dialog',
          togglzPrefix: 'LOGIN',
        })
        .subscribe((r) => (result = r))
      tick(1)

      expect(result).toEqual(domainsOutput)
      // One per session: the recovery phone rule is never even evaluated
      expect(mockTwoFactorService.checkState).not.toHaveBeenCalled()
      expect(mockMatDialog.open).not.toHaveBeenCalled()
      expect(
        mockInterstitialsService.setInterstitialsViewed
      ).not.toHaveBeenCalledWith('RECOVERY_PHONE_INTERSTITIAL')
    }))

    it('shows the recovery phone interstitial when the domains interstitial does not apply, though it was never seen', fakeAsync(() => {
      // validUserRecord has no email domain: neither the domains nor the
      // affiliation interstitial applies, and neither has been seen
      let result: any

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'dialog',
          togglzPrefix: 'LOGIN',
        })
        .subscribe((r) => (result = r))
      tick(1)

      expect(
        mockLoginDomainInterstitialManagerService.showInterstitialAsDialog
      ).not.toHaveBeenCalled()
      expect(result).toEqual(recoveryPhoneOutput)
      expect(
        mockInterstitialsService.setInterstitialsViewed
      ).toHaveBeenCalledWith('RECOVERY_PHONE_INTERSTITIAL')
      expect(mockMatDialog.open).toHaveBeenCalledTimes(1)
    }))

    it('shows the recovery phone interstitial on the next sign in, once the applicable domains interstitial was seen', fakeAsync(() => {
      // The affiliation interstitial does not apply and was never seen
      makeDomainsApply(true)
      let result: any

      service
        .checkLoginInterstitials(recordWithPrivateDomain, {
          returnType: 'dialog',
          togglzPrefix: 'LOGIN',
        })
        .subscribe((r) => (result = r))
      tick(1)

      expect(
        mockLoginDomainInterstitialManagerService.showInterstitialAsDialog
      ).not.toHaveBeenCalled()
      expect(result).toEqual(recoveryPhoneOutput)
    }))

    it('shows the recovery phone component on the OAuth flow when nothing earlier applies', fakeAsync(() => {
      let result: any

      service
        .checkLoginInterstitials(validUserRecord, {
          returnType: 'component',
          togglzPrefix: 'OAUTH',
        })
        .subscribe((r) => (result = r))
      tick(1)

      expect(result).toBe(RecoveryPhoneInterstitialComponent)
      expect(
        mockInterstitialsService.setInterstitialsViewed
      ).toHaveBeenCalledWith('RECOVERY_PHONE_INTERSTITIAL')
    }))
  })
})
