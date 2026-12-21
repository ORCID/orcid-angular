import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http'
import { Inject, Injectable } from '@angular/core'
import { NEVER, Observable, throwError } from 'rxjs'
import { catchError } from 'rxjs/operators'
import { WINDOW } from '../../cdk/window'

const RELOAD_KEY = 'cf-challenge-reload'
const RELOAD_INTERVAL_MS = 60 * 1000

// A Cloudflare challenge can't be shown inside an API response, so reload the
// page and let Cloudflare show it as a full page.
// https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/
@Injectable()
export class CloudflareChallengeInterceptor implements HttpInterceptor {
  private reloading = false

  constructor(@Inject(WINDOW) private window: Window) {}

  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    return next.handle(req).pipe(
      catchError((error) => {
        // Reload only for reads: a reload would silently drop a save
        if (
          isChallenge(error) &&
          (this.reloading || (req.method === 'GET' && this.reload()))
        ) {
          return NEVER
        }
        return throwError(() => error)
      })
    )
  }

  // At most one reload a minute, so a page that keeps getting challenged
  // can't loop.
  private reload(): boolean {
    try {
      const storage = this.window.sessionStorage
      const last = Number(storage.getItem(RELOAD_KEY))
      if (Date.now() - last < RELOAD_INTERVAL_MS) return false
      storage.setItem(RELOAD_KEY, String(Date.now()))
    } catch {
      return false
    }
    this.reloading = true
    this.window.location.reload()
    return true
  }
}

function isChallenge(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.headers.get('cf-mitigated') === 'challenge'
  )
}
