import { ComponentFixture, TestBed } from '@angular/core/testing'

import { FormPersonalAdditionalEmailsComponent } from './form-personal-additional-emails.component'
import { MdePopoverModule } from '../../../cdk/popover'

import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'
import {
  ReactiveFormsModule,
  UntypedFormControl,
  UntypedFormGroup,
} from '@angular/forms'
import { MatInputModule } from '@angular/material/input'
import { OrcidValidators } from 'src/app/validators'

describe('FormPersonalAdditionalEmailsComponent', () => {
  let component: FormPersonalAdditionalEmailsComponent
  let fixture: ComponentFixture<FormPersonalAdditionalEmailsComponent>

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MdePopoverModule, ReactiveFormsModule, MatInputModule],
      declarations: [FormPersonalAdditionalEmailsComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents()
  })

  beforeEach(() => {
    fixture = TestBed.createComponent(FormPersonalAdditionalEmailsComponent)
    component = fixture.componentInstance
    component.additionalEmails = new UntypedFormGroup({})
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('displays the additional email length error', () => {
    const control = new UntypedFormControl(`${'a'.repeat(65)}@example.org`, [
      OrcidValidators.emailLength,
    ])
    component.additionalEmails = new UntypedFormGroup({ '0': control })
    control.markAsTouched()
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain(
      'The part before @ must be no more than 64 characters.'
    )
  })
})
