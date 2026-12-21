import { HTTP_INTERCEPTORS, HttpClient } from '@angular/common/http'
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { WINDOW } from '../../cdk/window'
import { CloudflareChallengeInterceptor } from './cloudflare-challenge.interceptor'

describe('CloudflareChallengeInterceptor', () => {
  let http: HttpClient
  let requests: HttpTestingController
  let stored: Map<string, string>
  const reload = jasmine.createSpy('reload')
  const url = '/userStatus.json'
  const challenge = {
    status: 403,
    statusText: 'Forbidden',
    headers: { 'cf-mitigated': 'challenge' },
  }

  beforeEach(() => {
    reload.calls.reset()
    stored = new Map()
    const sessionStorage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    }
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: WINDOW, useValue: { location: { reload }, sessionStorage } },
        {
          provide: HTTP_INTERCEPTORS,
          useClass: CloudflareChallengeInterceptor,
          multi: true,
        },
      ],
    })
    http = TestBed.inject(HttpClient)
    requests = TestBed.inject(HttpTestingController)
  })
  afterEach(() => requests.verify())

  it('reloads the page when Cloudflare challenges a call', () => {
    let failed = false
    http.get(url).subscribe({ error: () => (failed = true) })
    requests.expectOne(url).flush('', challenge)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(failed).toBeFalse()
  })

  it('reloads once when several calls are challenged', () => {
    http.get(url).subscribe()
    http.get(url).subscribe()
    requests.match(url).forEach((request) => request.flush('', challenge))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload twice within a minute', () => {
    stored.set('cf-challenge-reload', String(Date.now()))
    let failed = false
    http.get(url).subscribe({ error: () => (failed = true) })
    requests.expectOne(url).flush('', challenge)
    expect(reload).not.toHaveBeenCalled()
    expect(failed).toBeTrue()
  })

  it('passes other errors through', () => {
    let failed = false
    http.get(url).subscribe({ error: () => (failed = true) })
    requests.expectOne(url).flush('', { status: 403, statusText: 'Forbidden' })
    expect(reload).not.toHaveBeenCalled()
    expect(failed).toBeTrue()
  })

  it('does not reload when a save is challenged', () => {
    const save = '/account/nameForm.json'
    let failed = false
    http.post(save, {}).subscribe({ error: () => (failed = true) })
    requests.expectOne(save).flush('', challenge)
    expect(reload).not.toHaveBeenCalled()
    expect(failed).toBeTrue()
  })
})
