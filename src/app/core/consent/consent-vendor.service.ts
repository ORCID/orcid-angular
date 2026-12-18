import { Injectable, inject } from '@angular/core'
import { WINDOW } from 'src/app/cdk/window'

export type ConsentVendor = 'onetrust' | 'cookieyes'

interface ConsentWindow extends Window {
  orcidConsent?: { vendor?: ConsentVendor }
  revisitCkyConsent?: () => void
}

/**
 * Which consent manager scripts/onetrust.runtime.js loaded on this page, as
 * the COOKIE_YES_CONSENT flag decided, and the one thing the app does on top
 * of CookieYes: opening its preference centre from the footer link. The
 * loader decides after config.json answers, so until then the vendor reads as
 * OneTrust; read it when it is needed rather than once.
 */
@Injectable({
  providedIn: 'root',
})
export class ConsentVendorService {
  private _window = inject(WINDOW) as ConsentWindow

  get vendor(): ConsentVendor {
    return this._window.orcidConsent?.vendor === 'cookieyes'
      ? 'cookieyes'
      : 'onetrust'
  }

  isCookieYes(): boolean {
    return this.vendor === 'cookieyes'
  }

  /**
   * Opens the CookieYes preference centre. OneTrust binds its own footer link
   * by class, so this does nothing while OneTrust is the vendor, not even to
   * the event.
   *
   * The trigger's default is prevented because the preference centre takes
   * focus as it opens: the keypress that follows an Enter keydown would land on
   * its first control and activate it, closing the dialog it just opened.
   */
  openPreferences(trigger?: Event): void {
    if (!this.isCookieYes()) {
      return
    }
    if ((trigger as KeyboardEvent | undefined)?.repeat) {
      trigger.preventDefault()
      return
    }
    trigger?.preventDefault()
    this._window.revisitCkyConsent?.()
  }
}
