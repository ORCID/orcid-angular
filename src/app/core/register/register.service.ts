import { HttpClient } from '@angular/common/http'
import { Injectable } from '@angular/core'
import { UntypedFormGroup } from '@angular/forms'
import { Observable, of, throwError } from 'rxjs'
import { catchError, first, map, switchMap, tap } from 'rxjs/operators'
import { PlatformInfo, PlatformInfoService } from 'src/app/cdk/platform-info'
import { LegacyOauthRequestInfoForm as RequestInfoForm } from 'src/app/types/request-info-form.endpoint'
import {
  DuplicatedName,
  RegisterConfirmResponse,
  RegisterForm,
} from 'src/app/types/register.endpoint'

import { ERROR_REPORT } from 'src/app/errors'
import { objectToUrlParameters } from '../../constants'
import { ReactivationLocal } from '../../types/reactivation.local'
import { ErrorHandlerService } from '../error-handler/error-handler.service'
import { UserService } from '../user/user.service'
import { RegisterBackendValidatorMixin } from './register.backend-validators'
import { RegisterFormAdapterMixin } from './register.form-adapter'
import { EmailCategoryEndpoint } from 'src/app/types/register.email-category'

// Mixing boiler plate

class RegisterServiceBase {
  backendRegistrationForm: RegisterForm
  constructor(
    public _http: HttpClient,
    public _errorHandler: ErrorHandlerService
  ) {}
}
const _RegisterServiceMixingBase = RegisterBackendValidatorMixin(
  RegisterFormAdapterMixin(RegisterServiceBase)
)

@Injectable({
  providedIn: 'root',
})
export class RegisterService extends _RegisterServiceMixingBase {
  constructor(
    _http: HttpClient,
    _errorHandler: ErrorHandlerService,
    private _userService: UserService,
    private _platform: PlatformInfoService
  ) {
    super(_http, _errorHandler)
  }

  public checkDuplicatedResearcher(names: {
    familyNames: string
    givenNames: string
  }) {
    return this._http
      .get<DuplicatedName[]>(
        runtimeEnvironment.API_WEB + `dupicateResearcher.json`,
        {
          params: names,
          withCredentials: true,
        }
      )
      .pipe(catchError((error) => this._errorHandler.handleError(error)))
  }

  getRegisterForm(): Observable<RegisterForm> {
    return this._http
      .get<RegisterForm>(`${runtimeEnvironment.API_WEB}register.json`, {
        withCredentials: true,
      })
      .pipe(catchError((error) => this._errorHandler.handleError(error)))
      .pipe(map((form) => (this.backendRegistrationForm = form)))
  }

  getEmailCategory(email: string): Observable<EmailCategoryEndpoint> {
    return this._http.get<any>(
      `${runtimeEnvironment.API_WEB}email-domain/find-category?domain=${email}`
    )
  }

  register(
    StepA: UntypedFormGroup,
    StepB: UntypedFormGroup,
    StepC: UntypedFormGroup,
    StepC2: UntypedFormGroup,
    StepD: UntypedFormGroup,
    reactivation: ReactivationLocal,
    requestInfoForm?: RequestInfoForm,
    updateUserService = true
  ): Observable<RegisterConfirmResponse> {
    this.backendRegistrationForm.valNumClient =
      this.backendRegistrationForm.valNumServer / 2
    const registerForm = this.formGroupToFullRegistrationForm(
      StepA,
      StepB,
      StepC,
      StepC2,
      StepD
    )
    this.addOauthContext(registerForm, requestInfoForm)
    return this._platform.get().pipe(
      first(),
      switchMap((platform) => {
        let url = `${runtimeEnvironment.API_WEB}`
        if (
          platform.institutional ||
          platform.queryParameters.linkType === 'shibboleth'
        ) {
          url += `shibboleth/`
        }

        if (reactivation.isReactivation) {
          url += `reactivationConfirm.json?${objectToUrlParameters(
            platform.queryParameters
          )}`
          registerForm.resetParams = reactivation.reactivationCode
        } else {
          url += `registerConfirm.json?${objectToUrlParameters(
            platform.queryParameters
          )}`
        }

        const registerFormWithTypeContext = this.addCreationTypeContext(
          platform,
          registerForm
        )

        return this._http
          .post<RegisterConfirmResponse>(
            url,
            Object.assign(
              this.backendRegistrationForm,
              registerFormWithTypeContext
            ),
            { withCredentials: true }
          )
          .pipe(
            catchError((error) =>
              this._errorHandler.handleError(error, ERROR_REPORT.REGISTER)
            ),
            switchMap((value) => {
              if (value.errors?.length) {
                return of(value)
              }
              return this._userService.refreshUserSession(true, true).pipe(
                first(),
                map((userStatus) => {
                  if (!userStatus.loggedIn && !value.errors) {
                    // sanity check the user should be logged
                    this._errorHandler.handleError(
                      new Error('registerSanityIssue'),
                      ERROR_REPORT.REGISTER
                    )
                  }
                  return value
                })
              )
            })
          )
      })
    )
  }

  addOauthContext(
    registerForm: RegisterForm,
    requestInfoForm?: RequestInfoForm
  ): void {
    if (requestInfoForm) {
      registerForm.referredBy = { value: requestInfoForm.clientId }
    }
  }
  addCreationTypeContext(
    platform: PlatformInfo,
    registerForm: RegisterForm
  ): RegisterForm {
    /// TODO @leomendoza123 depend only on the user session thirty party login data
    /// avoid taking data from the the parameters.
    if (
      platform.social ||
      platform.queryParameters.providerId === 'facebook' ||
      platform.queryParameters.providerId === 'google'
    ) {
      registerForm.linkType = 'social'
      return registerForm
    } else if (platform.institutional || platform.queryParameters.providerId) {
      registerForm.linkType = 'shibboleth'
      return registerForm
    } else {
      return registerForm
    }
  }
}
