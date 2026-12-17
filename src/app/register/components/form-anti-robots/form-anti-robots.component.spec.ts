import { ComponentFixture, TestBed } from '@angular/core/testing'

import { Overlay } from '@angular/cdk/overlay'
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { ErrorStateMatcher } from '@angular/material/core'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { RouterTestingModule } from '@angular/router/testing'
import { PlatformInfoService } from '../../../cdk/platform-info'
import { SnackbarService } from '../../../cdk/snackbar/snackbar.service'
import { WINDOW_PROVIDERS } from '../../../cdk/window'
import { ErrorHandlerService } from '../../../core/error-handler/error-handler.service'
import { RegisterService } from '../../../core/register/register.service'
import { FormAntiRobotsComponent } from './form-anti-robots.component'

import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'

describe('FormAntiRobotsComponent', () => {
  let component: FormAntiRobotsComponent
  let fixture: ComponentFixture<FormAntiRobotsComponent>

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule],
      declarations: [FormAntiRobotsComponent],
      providers: [
        WINDOW_PROVIDERS,
        RegisterService,
        ErrorStateMatcher,
        PlatformInfoService,
        ErrorHandlerService,
        SnackbarService,
        MatSnackBar,
        MatDialog,
        Overlay,
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents()
  })

  beforeEach(() => {
    fixture = TestBed.createComponent(FormAntiRobotsComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('displays backend errors beside the challenge and clears them on a new token', () => {
    component.backendErrors = ['Verification failed']
    const cleared = spyOn(component.backendErrorsCleared, 'emit')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Verification failed')
    component.captcha.setValue(null)
    expect(cleared).not.toHaveBeenCalled()
    component.captcha.setValue('new-token')
    expect(cleared).toHaveBeenCalled()
  })

  it('resets the active captcha provider', () => {
    const reset = jasmine.createSpy('reset')
    const onExpired = jasmine.createSpy('onExpired')
    component.turnstile = { reset } as any
    component.recaptcha = { onExpired } as any
    component.resetCaptcha()
    expect(reset).toHaveBeenCalled()
    expect(onExpired).toHaveBeenCalled()
  })
})
