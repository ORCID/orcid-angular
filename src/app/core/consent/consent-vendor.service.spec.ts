import { TestBed } from '@angular/core/testing'
import { WINDOW } from 'src/app/cdk/window'
import { ConsentVendorService } from './consent-vendor.service'

describe('ConsentVendorService', () => {
  let fakeWindow: any

  function createService(): ConsentVendorService {
    TestBed.configureTestingModule({
      providers: [{ provide: WINDOW, useValue: fakeWindow }],
    })
    return TestBed.inject(ConsentVendorService)
  }

  function enterKeydown(repeat = false): KeyboardEvent {
    return new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat,
      cancelable: true,
    })
  }

  beforeEach(() => {
    fakeWindow = {
      orcidConsent: { vendor: 'cookieyes' },
      revisitCkyConsent: jasmine.createSpy('revisitCkyConsent'),
    }
  })

  describe('reading the vendor', () => {
    it('treats a page the loader has not decided yet as OneTrust', () => {
      delete fakeWindow.orcidConsent
      const service = createService()

      expect(service.vendor).toBe('onetrust')
      expect(service.isCookieYes()).toBeFalse()
    })

    it('treats an undecided vendor as OneTrust', () => {
      fakeWindow.orcidConsent = {}

      expect(createService().vendor).toBe('onetrust')
    })

    it('reports CookieYes when the loader chose it', () => {
      const service = createService()

      expect(service.vendor).toBe('cookieyes')
      expect(service.isCookieYes()).toBeTrue()
    })

    it('sees a decision the loader makes after the service was created', () => {
      // The loader waits for config.json, so the app usually bootstraps first.
      fakeWindow.orcidConsent = {}
      const service = createService()
      expect(service.vendor).toBe('onetrust')

      fakeWindow.orcidConsent.vendor = 'cookieyes'

      expect(service.vendor).toBe('cookieyes')
    })
  })

  describe('while OneTrust is the vendor', () => {
    beforeEach(() => {
      fakeWindow.orcidConsent.vendor = 'onetrust'
    })

    it('does not open CookieYes from the footer link', () => {
      createService().openPreferences()

      expect(fakeWindow.revisitCkyConsent).not.toHaveBeenCalled()
    })

    it("leaves the footer link's events to OneTrust", () => {
      const enter = enterKeydown()
      createService().openPreferences(enter)

      expect(enter.defaultPrevented).toBeFalse()
    })
  })

  describe('while CookieYes is the vendor', () => {
    it('opens the preference centre exactly once per call', () => {
      createService().openPreferences()

      expect(fakeWindow.revisitCkyConsent).toHaveBeenCalledTimes(1)
    })

    it("prevents the Enter keypress from activating the dialog's first control", () => {
      const enter = enterKeydown()
      createService().openPreferences(enter)

      expect(enter.defaultPrevented).toBeTrue()
      expect(fakeWindow.revisitCkyConsent).toHaveBeenCalledTimes(1)
    })

    it('ignores a held-down Enter key', () => {
      const repeat = enterKeydown(true)
      createService().openPreferences(repeat)

      expect(repeat.defaultPrevented).toBeTrue()
      expect(fakeWindow.revisitCkyConsent).not.toHaveBeenCalled()
    })

    it('does not throw before the CookieYes script has loaded', () => {
      delete fakeWindow.revisitCkyConsent

      expect(() => createService().openPreferences()).not.toThrow()
    })

    it('writes no cookie of its own', () => {
      // The OPS-2428 proof of concept kept one test cookie per category.
      const before = document.cookie
      createService().openPreferences()

      expect(document.cookie).toBe(before)
    })
  })
})
