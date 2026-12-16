import { Component, Injectable, Type } from '@angular/core'
import { Observable, EMPTY, from, of } from 'rxjs'
import {
  concatMap,
  filter,
  finalize,
  switchMap,
  take,
  tap,
} from 'rxjs/operators'
import { UserRecord } from 'src/app/types/record.local'
import { LoginDomainInterstitialManagerService } from './implementations/login-domain-interstitials-manager.service'
import { LoginAffiliationInterstitialManagerService } from './implementations/login-affiliation-interstitials-manager.service'
import { LoginBackupEmailInterstitialManagerService } from './implementations/login-backup-email-interstitials-manager.service'
import { LoginRecoveryPhoneInterstitialManagerService } from './implementations/login-recovery-phone-interstitials-manager.service'
import { InterstitialsService } from 'src/app/cdk/interstitials/interstitials.service'
import { LoginBaseInterstitialManagerService } from './abstractions/login-abstract-interstitial-manager.service'
import {
  BaseInterstitialDialogInput,
  BaseInterstitialDialogOutput,
} from './abstractions/dialog-interface'
import { ComponentType } from '@angular/cdk/overlay'
import { PlatformInfoService } from 'src/app/cdk/platform-info'
import { OauthURLSessionManagerService } from '../oauth-urlsession-manager/oauth-urlsession-manager.service'

@Injectable({
  providedIn: 'root',
})
export class LoginMainInterstitialsManagerService {
  private alreadyCheckedLoginInterstitials = false

  private interstitialServices: LoginBaseInterstitialManagerService<
    BaseInterstitialDialogInput,
    BaseInterstitialDialogOutput,
    any
  >[] = []

  constructor(
    private interstitialsService: InterstitialsService,
    private _platform: PlatformInfoService,
    private _oauthUrlSession: OauthURLSessionManagerService,
    LoginDomainInterstitialManagerService: LoginDomainInterstitialManagerService,
    LoginAffiliationInterstitialManagerService: LoginAffiliationInterstitialManagerService,
    LoginBackupEmailInterstitialManagerService: LoginBackupEmailInterstitialManagerService,
    LoginRecoveryPhoneInterstitialManagerService: LoginRecoveryPhoneInterstitialManagerService
  ) {
    // Delare here all the interstitial services.
    // This are the entry points to add new interstitials.
    // They should be added in the order they should be checked.
    // The first one that returns a component or a dialog subscription will be used.
    // The rest will be ignored.
    this.interstitialServices = [
      LoginBackupEmailInterstitialManagerService,
      LoginDomainInterstitialManagerService,
      LoginAffiliationInterstitialManagerService,
      // Last on purpose (R6.1). It does not wait for the domains or
      // affiliation interstitials (PD-15166), so its position is what lets an
      // unseen one that applies go first: that one wins this sign in and the
      // recovery phone follows on the next. Promoting it would also break the
      // five end-to-end specs that dismiss the backup email interstitial by
      // name on sign in.
      LoginRecoveryPhoneInterstitialManagerService,
    ]
  }

  checkLoginInterstitials(
    userRecord: UserRecord,
    opts: { returnType: 'dialog'; togglzPrefix: 'LOGIN' }
  ): Observable<BaseInterstitialDialogOutput>

  checkLoginInterstitials(
    userRecord: UserRecord,
    opts: { returnType: 'component'; togglzPrefix: 'OAUTH' }
  ): Observable<ComponentType<any>>
  /**
   * Main entry point to check whether login interstitials should be displayed.
   * Only the first one that should be shown will be shown.
   * Returns an Observable that completes after an interstitial is shown or if none is shown.
   */
  checkLoginInterstitials(
    userRecord: UserRecord,
    opts: {
      returnType: 'dialog' | 'component'
      togglzPrefix: 'OAUTH' | 'LOGIN'
    }
  ): Observable<BaseInterstitialDialogOutput | ComponentType<any>> {
    // Basic sanity checks
    if (!this.isUserFullyLoaded(userRecord)) return EMPTY
    if (this.alreadyCheckedLoginInterstitials) return EMPTY
    this.alreadyCheckedLoginInterstitials = true
    if (!this.isAccountOwner(userRecord)) {
      if (runtimeEnvironment.debugger) {
        console.info(
          '[Interstitial Manager] Impersoation, not checking interstitials'
        )
      }
      return EMPTY
    }

    if (this.userJustRegistered(opts.togglzPrefix)) {
      if (runtimeEnvironment.debugger) {
        console.info(
          '[Interstitial Manager] Just registered, not checking interstitials'
        )
      }
      // Suppress for this session only. The viewed flags are left untouched on
      // purpose, so the interstitial still shows on the next sign in.
      this.interstitialsService.markCurrentSessionToNoCheckInterstitialsLogic()
      return EMPTY
    }

    if (
      this.interstitialsService.checkIfSessionAlreadyCheckedInterstitialsLogic()
    ) {
      if (runtimeEnvironment.debugger) {
        console.info(
          '[Interstitial Manager] Session already checked for login interstitials'
        )
      }
      return EMPTY
    }

    return from(this.interstitialServices).pipe(
      // For each service, run the eligibility logic
      concatMap((service) =>
        service.userIsElegibleForInterstitial(userRecord).pipe(
          tap((result) =>
            this.debugLog(service, 'user is eligible for interstitial:', result)
          ),
          // Only pass through if eligible
          filter(Boolean),

          // Check togglz setting
          switchMap(() => service.getInterstitialTogglz(opts.togglzPrefix)),
          tap((togglzState) =>
            this.debugLog(
              service,
              `togglz state (prefix by ${opts.togglzPrefix}):`,
              togglzState
            )
          ),
          // Only pass through if togglz is enabled
          filter(Boolean),

          // Check if already viewed
          switchMap(() => service.getInterstitialViewed()),
          tap((hasBeenViewed) =>
            this.debugLog(service, 'has been viewed:', hasBeenViewed, false)
          ),
          filter((hasBeenViewed) => !hasBeenViewed),
          // Show the interstitial
          switchMap(() => {
            if (opts?.returnType === 'component') {
              this.debugLog(service, 'will show interstitial as a component 👀')
              return service.showInterstitialAsComponent()
            } else {
              this.debugLog(service, 'show interstitial as a dialog 👀')
              return service.showInterstitialAsDialog(userRecord)
            }
          })
        )
      ),

      // Only the first eligible service that passes all checks is used
      take(1),

      // On complete or error, mark the session as checked
      finalize(() => {
        if (runtimeEnvironment.debugger) {
          console.info('[Interstitial Manager] Finalize interstitials logic')
        }
        this.interstitialsService.markCurrentSessionToNoCheckInterstitialsLogic()
      })
    )
  }

  debugLog(
    service: any,
    message: string,
    value?: any,
    valueShouldBe: boolean = true
  ) {
    if (runtimeEnvironment.debugger) {
      console.info(
        '[Interstitial Manager]',
        service.INTERSTITIAL_NAME,
        message,
        value !== undefined ? value : '',
        value !== undefined
          ? valueShouldBe === value
            ? '✅'
            : "❌ (won't show)"
          : ''
      )
    }
  }

  /**
   * A user who has just finished registering has already been through a long
   * form, so no interstitial should interrupt them — in either flow.
   *
   * Registration signals this two different ways, because the backend only
   * appends the query parameter when there is no saved request target:
   *  - direct registration lands on my-orcid with `justRegistered` on the URL
   *  - registering inside an OAuth request goes to the authorize page instead,
   *    carrying the `oauthJustRegistered` localStorage flag
   *
   * The localStorage flag is only consulted on the OAuth surface. On my-orcid
   * the query parameter already covers the case and that branch never sets the
   * flag, so reading it there could only ever act on one left behind by an
   * unrelated OAuth flow — suppressing an interstitial that should have shown.
   *
   * The flag is read non-destructively: `consumeJustRegistered()` is the
   * one-time read owned by the RUM journey callers, and the authorize page
   * mounts those only after this check, so consuming here would race them.
   */
  private userJustRegistered(toggglzPrefix: 'OAUTH' | 'LOGIN'): boolean {
    let justRegistered = false
    this._platform
      .get()
      .pipe(take(1))
      .subscribe((platform) => {
        justRegistered =
          platform.queryParameters.hasOwnProperty('justRegistered')
      })
    if (justRegistered) {
      return true
    }
    return toggglzPrefix === 'OAUTH' && this._oauthUrlSession.isJustRegistered()
  }

  isAccountOwner(userRecord: UserRecord): boolean {
    return (
      !!userRecord?.userInfo &&
      userRecord.userInfo.REAL_USER_ORCID ===
        userRecord.userInfo.EFFECTIVE_USER_ORCID
    )
  }

  isUserFullyLoaded(userRecord: UserRecord): boolean {
    return (
      !!userRecord?.userInfo &&
      !!userRecord?.emails &&
      !!userRecord?.affiliations?.length
    )
  }
}
