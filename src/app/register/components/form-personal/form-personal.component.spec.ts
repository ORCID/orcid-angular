import { ComponentFixture, TestBed } from '@angular/core/testing'

import { Overlay } from '@angular/cdk/overlay'
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { RouterTestingModule } from '@angular/router/testing'
import { PlatformInfoService } from '../../../cdk/platform-info'
import { MdePopoverModule } from '../../../cdk/popover'
import { SnackbarService } from '../../../cdk/snackbar/snackbar.service'
import { WINDOW_PROVIDERS } from '../../../cdk/window'
import { ErrorHandlerService } from '../../../core/error-handler/error-handler.service'
import { ReactivationService } from '../../../core/reactivation/reactivation.service'
import { RegisterService } from '../../../core/register/register.service'
import { FormPersonalComponent } from './form-personal.component'

import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'

describe('FormPersonalComponent', () => {
  let component: FormPersonalComponent
  let fixture: ComponentFixture<FormPersonalComponent>

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, MdePopoverModule, RouterTestingModule],
      declarations: [FormPersonalComponent],
      providers: [
        WINDOW_PROVIDERS,
        ReactivationService,
        RegisterService,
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
    fixture = TestBed.createComponent(FormPersonalComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('validates length on primary, confirmation and additional emails', () => {
    for (const control of [
      component.emails.get('email'),
      component.emails.get('confirmEmail'),
      component.additionalEmails.get('0'),
    ]) {
      control.setValue(`${'a'.repeat(65)}@example.org`)
      expect(control.hasError('emailLocalPartLength')).toBeTrue()
    }
  })

  it('displays length errors for the primary and confirmation emails', () => {
    const primary = component.emails.get('email')
    const confirmation = component.emails.get('confirmEmail')
    primary.setValue(`${'a'.repeat(65)}@example.org`)
    confirmation.setValue(primary.value)
    primary.markAsTouched()
    confirmation.markAsTouched()
    fixture.detectChanges()

    const errors = Array.from(
      fixture.nativeElement.querySelectorAll(
        'mat-error'
      ) as NodeListOf<HTMLElement>
    ).filter((element) => element.textContent.includes('before @'))
    expect(errors.length).toBe(2)
  })
})
