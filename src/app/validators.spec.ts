import { UntypedFormControl, UntypedFormGroup } from '@angular/forms'
import { of } from 'rxjs'
import { OrcidValidators } from './validators'

describe('OrcidValidators.email', () => {
  it('rejects invisible formatting and control characters in email addresses', () => {
    for (const value of [
      '\u200buser@example.org',
      'user\u200d@example.org',
      'user@example.\u2060org',
      'user@example.org\u0000',
    ]) {
      expect(OrcidValidators.email(new UntypedFormControl(value))).toEqual({
        email: true,
      })
    }
  })

  it('keeps ordinary and internationalized addresses valid and empty optional values valid', () => {
    for (const value of ['', 'user@example.org', 'josé@example.org']) {
      expect(OrcidValidators.email(new UntypedFormControl(value))).toBeNull()
    }
  })

  it('blocks a hidden-character secondary email until corrected', () => {
    const backendValidation = jasmine.createSpy().and.returnValue(of(null))
    const secondary = new UntypedFormControl('', {
      validators: [OrcidValidators.email],
      asyncValidators: [backendValidation],
    })
    const form = new UntypedFormGroup({ secondary })
    backendValidation.calls.reset()

    secondary.setValue('user\u200b@example.org')
    expect(form.invalid).toBeTrue()
    expect(secondary.hasError('email')).toBeTrue()
    expect(backendValidation).not.toHaveBeenCalled()

    secondary.setValue('other@example.org')
    expect(form.valid).toBeTrue()
    expect(backendValidation).toHaveBeenCalled()
  })
})

describe('OrcidValidators.emailLength', () => {
  const validate = (value: string) =>
    OrcidValidators.emailLength(new UntypedFormControl(value))

  it('accepts 64 characters before @ and rejects 65', () => {
    expect(validate(`${'a'.repeat(64)}@example.org`)).toBeNull()
    expect(validate(`${'a'.repeat(65)}@example.org`)).toEqual({
      emailLocalPartLength: true,
    })
  })

  it('rejects domains over 255 characters independently of the total limit', () => {
    expect(validate(`a@${'b'.repeat(251)}.org`)).toBeNull()
    expect(validate(`a@${'b'.repeat(256)}`)).toEqual({
      emailDomainLength: true,
    })
  })

  it('accepts addresses up to 320 characters and rejects longer values', () => {
    expect(validate(`a@${'b'.repeat(250)}.org`)).toBeNull()
    expect(validate(`a@${'b'.repeat(251)}.org`)).toBeNull()
    expect(validate(`${'a'.repeat(64)}@${'b'.repeat(251)}.org`)).toBeNull()
    expect(validate('a'.repeat(321))).toEqual({ emailLength: true })
    expect(validate(`${'a'.repeat(64)}@${'b'.repeat(252)}.org`)).toEqual({
      emailDomainLength: true,
    })
  })

  it('handles empty values, surrounding whitespace, quoted @ and Unicode characters', () => {
    expect(validate('')).toBeNull()
    expect(validate(` ${'a'.repeat(64)}@example.org `)).toBeNull()
    expect(validate(`"${'a'.repeat(62)}@"@example.org`)).toEqual({
      emailLocalPartLength: true,
    })
    expect(validate(`${'😀'.repeat(64)}@example.org`)).toBeNull()
    expect(validate(`${'😀'.repeat(65)}@example.org`)).toEqual({
      emailLocalPartLength: true,
    })
  })

  it('prevents asynchronous validation until the address is within the limits', () => {
    const backendValidation = jasmine.createSpy().and.returnValue(of(null))
    const control = new UntypedFormControl('', {
      validators: [OrcidValidators.email, OrcidValidators.emailLength],
      asyncValidators: [backendValidation],
    })
    backendValidation.calls.reset()

    control.setValue(`${'a'.repeat(65)}@example.org`)
    expect(control.hasError('emailLocalPartLength')).toBeTrue()
    expect(backendValidation).not.toHaveBeenCalled()

    control.setValue(`${'a'.repeat(64)}@example.org`)
    expect(control.valid).toBeTrue()
    expect(backendValidation).toHaveBeenCalled()

    backendValidation.calls.reset()
    control.setValue(`${'a'.repeat(64)}@${'b'.repeat(251)}.org`)
    expect(control.valid).toBeTrue()
    expect(backendValidation).toHaveBeenCalled()
  })
})
