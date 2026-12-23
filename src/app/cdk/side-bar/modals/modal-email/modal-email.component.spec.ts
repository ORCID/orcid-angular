import { ComponentFixture, TestBed } from '@angular/core/testing'

import { ModalEmailComponent } from './modal-email.component'
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { WINDOW_PROVIDERS } from '../../../window'
import { PlatformInfoService } from '../../../platform-info'
import { ErrorHandlerService } from '../../../../core/error-handler/error-handler.service'
import { SnackbarService } from '../../../snackbar/snackbar.service'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MatTooltipModule } from '@angular/material/tooltip'
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogRef,
} from '@angular/material/dialog'
import { Overlay } from '@angular/cdk/overlay'
import { AlertMessageComponent } from '@orcid/ui'

import { CUSTOM_ELEMENTS_SCHEMA, Directive } from '@angular/core'
import { NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms'
import { of } from 'rxjs'
import { AssertionVisibilityString } from 'src/app/types'

@Directive({
  selector: 'app-visibility-selector',
  standalone: false,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: VisibilitySelectorStub,
      multi: true,
    },
  ],
})
class VisibilitySelectorStub {
  writeValue() {}
  registerOnChange() {}
  registerOnTouched() {}
}

describe('ModalEmailComponent', () => {
  let component: ModalEmailComponent
  let fixture: ComponentFixture<ModalEmailComponent>

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        AlertMessageComponent,
        ReactiveFormsModule,
        MatTooltipModule,
      ],
      declarations: [ModalEmailComponent, VisibilitySelectorStub],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: {} },
        { provide: MatDialogRef, useValue: {} },
        WINDOW_PROVIDERS,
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
    fixture = TestBed.createComponent(ModalEmailComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('rejects overly long email addresses and displays the reason', () => {
    component.originalEmailsBackendCopy = []
    component.addEmail({ value: '' } as AssertionVisibilityString)
    const control = component.emailsForm.get('emailInput-0.email')
    control.setValue(`${'a'.repeat(65)}@example.org`)
    control.markAsTouched()
    fixture.detectChanges()

    expect(control.hasError('emailLocalPartLength')).toBeTrue()
    expect(component.emailsForm.invalid).toBeTrue()
    expect(fixture.nativeElement.textContent).toContain(
      'The part before @ must be no more than 64 characters.'
    )
  })

  it('shows duplicate feedback for a hidden-character match in the modal', () => {
    component.originalEmailsBackendCopy = []
    component.addEmail({
      value: 'user@example.org',
    } as AssertionVisibilityString)
    component.addEmail({ value: '' } as AssertionVisibilityString)
    const control = component.emailsForm.get('emailInput-1.email')
    control.setValue('USER\u200b@example.org')
    expect(control.hasError('duplicated')).toBeTrue()
    control.setValue('other@example.org')
    expect(control.hasError('duplicated')).toBeFalse()
  })

  it('checks normalized hidden-character input with the account validator', () => {
    component.originalEmailsBackendCopy = []
    const validate = spyOn(
      component._recordEmails,
      'validateRegisterValue'
    ).and.returnValue(
      of({ value: 'user@example.org', errors: ['duplicate'] } as any)
    )
    component.addEmail({ value: '' } as AssertionVisibilityString)
    const control = component.emailsForm.get('emailInput-0.email')
    control.setValue('user\u200b@example.org')
    expect(validate).toHaveBeenCalledWith({ value: 'user@example.org' })
    expect(control.hasError('backendError')).toBeTrue()
    expect(control.value).toBe('user\u200b@example.org')
    validate.and.returnValue(
      of({ value: 'other@example.org', errors: [] } as any)
    )
    control.setValue('other\u200b@example.org')
    expect(control.hasError('email')).toBeTrue()
    control.setValue('other@example.org')
    expect(control.valid).toBeTrue()
  })
})
