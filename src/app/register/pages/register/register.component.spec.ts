import { UntypedFormGroup } from '@angular/forms'
import { of } from 'rxjs'
import { RegisterComponent } from './register.component'

describe('RegisterComponent confirmation', () => {
  let component: RegisterComponent
  let service: any
  let resetCaptcha: jasmine.Spy
  let redirect: jasmine.Spy

  beforeEach(() => {
    service = {
      backendRegistrationForm: {},
      backendRegisterFormValidate: () => of({ errors: [] }),
      register: jasmine.createSpy('register'),
    }
    const observability = {
      initializeJourney: () => {},
      reportRegisterEvent: () => {},
      reportRegisterErrorEvent: () => {},
    }
    component = new RegisterComponent(
      null,
      { get: () => of({}) } as any,
      null,
      service,
      null,
      null,
      null,
      null,
      null,
      null,
      observability as any,
      null,
      { get: () => 'https://example.org/oauth' } as any
    )
    component.FormGroupStepA = new UntypedFormGroup({})
    component.FormGroupStepB = new UntypedFormGroup({})
    component.FormGroupStepC = new UntypedFormGroup({})
    component.FormGroupStepC2 = new UntypedFormGroup({})
    component.FormGroupStepD = new UntypedFormGroup({})
    component.lastStep = {} as any
    resetCaptcha = jasmine.createSpy('resetCaptcha')
    component.stepD = { antiRobots: { resetCaptcha } } as any
    redirect = spyOn(component, 'afterRegisterRedirectionHandler')
  })

  for (const isReactivation of [false, true]) {
    for (const oauthEnabled of [false, true]) {
      it(`shows confirmation errors without redirecting (reactivation=${isReactivation}, oauth=${oauthEnabled})`, () => {
        component.reactivation.isReactivation = isReactivation
        component.isOauthAuthorizationTogglzEnable = oauthEnabled
        service.register.and.returnValue(
          of({ url: '/register', errors: ['Verification failed'] })
        )

        component.register()

        expect(component.loading).toBeFalse()
        expect(component.validationErrors).toEqual(['Verification failed'])
        expect(resetCaptcha).toHaveBeenCalled()
        expect(redirect).not.toHaveBeenCalled()
      })
    }
  }

  it('redirects on successful confirmation', () => {
    const response = { url: '/my-orcid', errors: [] }
    service.register.and.returnValue(of(response))
    component.register()
    expect(redirect).toHaveBeenCalledWith(response)
    expect(resetCaptcha).not.toHaveBeenCalled()
  })
})
