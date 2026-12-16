import { ComponentType } from '@angular/cdk/overlay'
import { Injectable } from '@angular/core'
import { MatDialog, MatDialogConfig } from '@angular/material/dialog'
import { forkJoin, Observable, of } from 'rxjs'
import { catchError, map, take } from 'rxjs/operators'

import { InterstitialType } from 'src/app/cdk/interstitials/interstitial.type'
import { InterstitialsService } from 'src/app/cdk/interstitials/interstitials.service'
import { RecoveryPhoneInterstitialComponent } from 'src/app/cdk/interstitials/recovery-phone/interstitial-component/recovery-phone-interstitial.component'
import {
  RecoveryPhoneComponentDialogInput,
  RecoveryPhoneInterstitialDialogComponent,
} from 'src/app/cdk/interstitials/recovery-phone/interstitial-dialog-extend/recovery-phone-interstitial-dialog.component'
import { TogglzFlag } from 'src/app/types/config.endpoint'
import { UserRecord } from 'src/app/types/record.local'

import { QaFlag } from '../../qa-flag/qa-flags.enum'
import { QaFlagsService } from '../../qa-flag/qa-flag.service'
import { TogglzService } from '../../togglz/togglz.service'
import { TwoFactorAuthenticationService } from '../../two-factor-authentication/two-factor-authentication.service'
import { RecoveryPhoneComponentDialogOutput } from '../abstractions/dialog-interface'
import { LoginBaseInterstitialManagerService } from '../abstractions/login-abstract-interstitial-manager.service'

@Injectable({
  providedIn: 'root',
})
export class LoginRecoveryPhoneInterstitialManagerService extends LoginBaseInterstitialManagerService<
  RecoveryPhoneComponentDialogInput,
  RecoveryPhoneComponentDialogOutput,
  RecoveryPhoneInterstitialComponent
> {
  QA_FLAG_FOR_FORCE_INTERSTITIAL_AS_NEVER_SEEN =
    QaFlag.forceRecoveryPhoneInterstitialNotSeem
  INTERSTITIAL_NAME: InterstitialType = 'RECOVERY_PHONE_INTERSTITIAL'
  /**
   * One entry per flow (F2.1). `getInterstitialTogglz()` picks the flag by
   * prefix, so each flag turns on its own flow: the sign-in dialog, or the
   * form inside the OAuth authorization page.
   */
  INTERSTITIAL_TOGGLE: TogglzFlag[] = [
    TogglzFlag.LOGIN_RECOVERY_PHONE_INTERSTITIAL,
    TogglzFlag.OAUTH_RECOVERY_PHONE_INTERSTITIAL,
  ]

  constructor(
    matDialog: MatDialog,
    interstitialsService: InterstitialsService,
    togglzService: TogglzService,
    qaFlagService: QaFlagsService,
    private _twoFactorAuthenticationService: TwoFactorAuthenticationService
  ) {
    // Pass dependencies to the parent. Note the parent takes togglz before
    // interstitials, which is not the order this constructor declares them in.
    super(matDialog, togglzService, interstitialsService, qaFlagService)
  }

  /**
   * On either flow (F2.1): show this to the account owner when the feature is
   * on, 2FA is active and no recovery number is stored yet. Nothing else about
   * the record matters (PD-15166).
   *
   * It does not wait for the public domains or affiliation interstitials.
   * Those reach narrow audiences, so requiring them to have been seen first
   * kept most 2FA users from ever getting this one. The chain order still
   * puts it last: a record that qualifies for one of those, and has not seen
   * it, gets that one on this sign in and this one on the next, because only
   * one interstitial is shown per session.
   *
   * Every failure — an HTTP error, a missing record, a rejected lookup —
   * answers `false`. Eligibility is the only gate early enough to stop an
   * interstitial, because `showInterstitialAsDialog()` records the visit
   * *before* it opens anything: being shown is what marks it seen. A lookup
   * that throws after the chain has committed would charge the user for a view
   * they never got and keep them from ever getting it again, so this has to
   * fail closed.
   */
  userIsElegibleForInterstitial(userRecord: UserRecord): Observable<boolean> {
    // Impersonation and popup windows. The main manager checks these too; the
    // other managers repeat them so each one is answerable on its own.
    if (this.isBlockedContext(userRecord)) {
      return of(false)
    }

    return forkJoin({
      // The feature as a whole, separate from this interstitial's own flag
      // (R7.4), so the interstitial can be turned on and off on its own
      recoveryPhoneFeatureEnabled: this.togglzService
        .getStateOf(TogglzFlag.TWO_FACTOR_RECOVERY_PHONE)
        .pipe(take(1)),
      twoFactorStatus: this._twoFactorAuthenticationService
        .checkState()
        .pipe(take(1)),
    }).pipe(
      map(
        ({ recoveryPhoneFeatureEnabled, twoFactorStatus }) =>
          recoveryPhoneFeatureEnabled &&
          twoFactorStatus?.enabled === true &&
          !twoFactorStatus?.maskedRecoveryPhoneNumber
      ),
      catchError(() => of(false))
    )
  }

  // Return the dialog component that we want to display
  getDialogComponentToShow(): ComponentType<any> {
    return RecoveryPhoneInterstitialDialogComponent
  }

  // The component reads everything it needs from the form, so the dialog
  // carries only its discriminator
  getDialogDataToShow(
    userRecord: UserRecord
  ): RecoveryPhoneComponentDialogInput {
    return {
      type: 'recovery-phone-interstitial',
    }
  }

  /**
   * What the OAuth authorization page mounts inline (F2.3). The base
   * component, not the dialog subclass: its `afterSummit` swaps the form for
   * the confirmation that ends with "Continue to <client>" (F2.5).
   */
  getComponentToShow(): ComponentType<RecoveryPhoneInterstitialComponent> {
    return RecoveryPhoneInterstitialComponent
  }

  /**
   * The shared config leaves the dialog without an accessible name and with
   * aria-modal off, so screen readers announce an unnamed dialog and can still
   * reach the record behind it (R6.2, R7.3).
   */
  protected override getDefaultDialogConfig(
    data: RecoveryPhoneComponentDialogInput
  ): MatDialogConfig<RecoveryPhoneComponentDialogInput> {
    return {
      ...super.getDefaultDialogConfig(data),
      ariaLabel: $localize`:@@shared.dialogAriaLabeledByRecoveryPhone:Add a recovery phone number dialog`,
      ariaModal: true,
    }
  }
}
