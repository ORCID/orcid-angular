import {
  ValidatorFn,
  AbstractControl,
  Validators,
  UntypedFormControl,
  UntypedFormGroup,
} from '@angular/forms'
import {
  EMAIL_REGEXP,
  EMAIL_REGEXP_GENERIC,
  ILLEGAL_NAME_CHARACTERS_REGEXP,
} from './constants'

export class OrcidValidators {
  static normalizeEmailForDuplicateCheck(value: string): string {
    return value.replace(/[\p{Cc}\p{Cf}]/gu, '')
  }

  static additionalEmail = (control: AbstractControl) => {
    const value = control.value
    const normalized = value
      ? OrcidValidators.normalizeEmailForDuplicateCheck(value)
      : value
    if (value && !normalized) {
      return { email: true }
    }
    return OrcidValidators.email(new UntypedFormControl(normalized))
  }

  static emailLength = (control: AbstractControl) => {
    const value: string = control.value?.trim()
    if (!value) {
      return null
    }

    const separator = value.lastIndexOf('@')
    if (separator !== -1) {
      if (Array.from(value.slice(0, separator)).length > 64) {
        return { emailLocalPartLength: true }
      }
      if (Array.from(value.slice(separator + 1)).length > 255) {
        return { emailDomainLength: true }
      }
    }
    return Array.from(value).length > 255 ? { emailLength: true } : null
  }

  static email = (control: AbstractControl) => {
    const patterErrors = Validators.pattern(EMAIL_REGEXP)
    const result = patterErrors(control)
    if (
      control.value &&
      (result?.pattern || /[\p{Cc}\p{Cf}]/u.test(control.value))
    ) {
      return { email: true }
    } else {
      return null
    }
  }

  static emailGeneric = (control: AbstractControl) => {
    const patterErrors = Validators.pattern(EMAIL_REGEXP_GENERIC)
    const result = patterErrors(control)
    if (control.value && result?.pattern) {
      return { email: true }
    } else {
      return null
    }
  }

  static illegalName = (control: AbstractControl) => {
    const patterErrors = Validators.pattern(ILLEGAL_NAME_CHARACTERS_REGEXP)
    const result = patterErrors(control)
    if (
      control.value &&
      (control.value.startsWith('http') || !result?.pattern)
    ) {
      return { illegalName: true }
    } else {
      return null
    }
  }

  static notPattern(pattern: string | RegExp): ValidatorFn {
    return (control: AbstractControl) => {
      const patterErrors = Validators.pattern(pattern)
      const result = patterErrors(control)

      if ((result && result.pattern) || control.value === '') {
        return null
      } else {
        return { notPattern: 'the pattern is valid' }
      }
    }
  }

  static patternAfterTrimming(pattern: RegExp): ValidatorFn {
    return (control: AbstractControl) => {
      if (control.value.trim() === '' || pattern.test(control.value.trim())) {
        return null
      } else {
        return { pattern: 'the pattern is valid' }
      }
    }
  }

  static matchValues(
    value1: string,
    value2: string,
    caseSensitive = true
  ): ValidatorFn {
    return (formGroup: UntypedFormGroup) => {
      const control = formGroup.controls[value1]
      const confirmControl = formGroup.controls[value2]

      if (!control || !confirmControl) {
        return null
      }

      if (confirmControl.errors && !confirmControl.errors.mismatch) {
        return null
      }

      const firstValue = caseSensitive
        ? control.value
        : control.value.toLowerCase()
      const secondValue = caseSensitive
        ? confirmControl.value
        : confirmControl.value.toLowerCase()

      if (firstValue !== secondValue) {
        confirmControl.setErrors({ mismatch: true })
      } else if (confirmControl.hasError('mismatch')) {
        delete confirmControl.errors['mismatch']
        confirmControl.updateValueAndValidity()
      }
    }
  }
}
