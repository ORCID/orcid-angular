import { QaFlag } from '../qa-flag/qa-flags.enum'
import { TogglzFlag } from '../../types/config.endpoint'

/**
 * Covers scripts/onetrust.runtime.js, which Karma bundles as a global script
 * exactly as the application build does. Every function takes the window,
 * storage and document it acts on, so these specs drive it with fakes.
 */
describe('consent loader (scripts/onetrust.runtime.js)', () => {
  const consent = (window as any).orcidConsent
  const QA = 'qa.orcid.org'
  const PRODUCTION = 'orcid.org'
  const KEY = 'cookie-yes-key'

  let storage: Storage
  let store: Record<string, string>

  const production = {
    debugger: false,
    API_WEB: '//orcid.org/',
    ONE_TRUST: 'one-trust-key',
    COOKIE_YES: KEY,
  }
  const qa = {
    debugger: true,
    API_WEB: '//qa.orcid.org/',
    ONE_TRUST: 'one-trust-test-key',
    COOKIE_YES: KEY,
  }

  interface Deferred<T> {
    promise: Promise<T>
    resolve: (value: T) => void
    reject: (reason?: any) => void
  }

  function deferred<T>(): Deferred<T> {
    let resolve: (value: T) => void
    let reject: (reason?: any) => void
    const promise = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  /** A config.json answer, as the Registry's HomeController sends it. */
  function configResponse(flag: string | undefined, status = 200) {
    const messages: Record<string, string> = { RECAPTCHA_WEB_KEY: 'x' }
    if (flag !== undefined) {
      messages[TogglzFlag.COOKIE_YES_CONSENT] = flag
    }
    return {
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve({ messages }),
    }
  }

  function fetchAnswering(flag: string | undefined, status = 200) {
    return jasmine
      .createSpy('fetch')
      .and.callFake(() => Promise.resolve(configResponse(flag, status)))
  }

  class FakeAbortController {
    static instances: FakeAbortController[] = []
    signal = { aborted: false }
    constructor() {
      FakeAbortController.instances.push(this)
    }
    abort() {
      this.signal.aborted = true
    }
  }

  function fakeDocument() {
    const appended: any[] = []
    const doc = {
      createElement: () => {
        const attributes: Record<string, string> = {}
        return {
          attributes,
          setAttribute: (name: string, value: string) =>
            (attributes[name] = value),
        }
      },
      head: { appendChild: (element: any) => appended.push(element) },
    }
    return { doc, appended }
  }

  function fakeWindow(
    environment: any,
    { hostname = QA, search = '', fetch = fetchAnswering('false') as any } = {}
  ) {
    const { doc, appended } = fakeDocument()
    const win: any = {
      runtimeEnvironment: environment,
      location: { search, hostname },
      localStorage: storage,
      document: doc,
      fetch,
      AbortController: FakeAbortController,
    }
    return { win, appended }
  }

  function chooseVendor(win: any, s: Storage | null = storage) {
    return consent.chooseVendor(win, s)
  }

  function srcs(appended: any[]): string[] {
    return appended.map((script) => script.src)
  }

  beforeEach(() => {
    store = {}
    storage = {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, value: string) => (store[key] = value),
      removeItem: (key: string) => delete store[key],
    } as unknown as Storage
    FakeAbortController.instances = []
  })

  it('reads the Togglz flag the application knows as COOKIE_YES_CONSENT', () => {
    expect(consent.FLAG).toBe(TogglzFlag.COOKIE_YES_CONSENT)
  })

  it('keeps its override under the QA flag setQAflag writes', () => {
    expect(consent.OVERRIDE_KEY).toBe(QaFlag.useCookieYesConsent)
  })

  describe('following the COOKIE_YES_CONSENT flag', () => {
    it('asks config.json, with the session cookie, before loading anything', async () => {
      const { win } = fakeWindow(production, { hostname: PRODUCTION })

      await chooseVendor(win)

      expect(win.fetch).toHaveBeenCalledTimes(1)
      const [url, init] = win.fetch.calls.mostRecent().args
      expect(url).toBe('//orcid.org/config.json')
      expect(init.credentials).toBe('include')
    })

    it('loads CookieYes when the flag is "true"', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: fetchAnswering('true'),
      })

      expect(await chooseVendor(win)).toBe('cookieyes')
    })

    it('loads CookieYes when the flag is "100"', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: fetchAnswering('100'),
      })

      expect(await chooseVendor(win)).toBe('cookieyes')
    })

    it('loads OneTrust when the flag is "false"', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: fetchAnswering('false'),
      })

      expect(await chooseVendor(win)).toBe('onetrust')
    })

    it('loads OneTrust for a partial rollout, which it does not support', async () => {
      for (const flag of ['0', '1', '50', '99', 'TRUE', '']) {
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          fetch: fetchAnswering(flag),
        })

        expect(await chooseVendor(win))
          .withContext(flag)
          .toBe('onetrust')
      }
    })

    it('loads OneTrust when config.json does not carry the flag', async () => {
      // A Registry released before the flag existed.
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: fetchAnswering(undefined),
      })

      expect(await chooseVendor(win)).toBe('onetrust')
    })
  })

  describe('when config.json cannot answer', () => {
    it('loads OneTrust when the request fails', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: jasmine
          .createSpy('fetch')
          .and.returnValue(Promise.reject(new TypeError('Failed to fetch'))),
      })

      expect(await chooseVendor(win)).toBe('onetrust')
    })

    it('loads OneTrust when fetch throws before returning a promise', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: jasmine.createSpy('fetch').and.throwError('blocked'),
      })

      expect(await chooseVendor(win)).toBe('onetrust')
    })

    it('loads OneTrust when config.json answers with an error', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: fetchAnswering('true', 503),
      })

      expect(await chooseVendor(win)).toBe('onetrust')
    })

    it('loads OneTrust when config.json is not JSON', async () => {
      const { win } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: jasmine.createSpy('fetch').and.returnValue(
          Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.reject(new SyntaxError('Unexpected token <')),
          })
        ),
      })

      expect(await chooseVendor(win)).toBe('onetrust')
    })

    it('loads OneTrust when the browser has no fetch', async () => {
      const { win } = fakeWindow(production, { hostname: PRODUCTION })
      delete win.fetch

      expect(await chooseVendor(win)).toBe('onetrust')
    })

    describe('in time', () => {
      beforeEach(() => jasmine.clock().install())
      afterEach(() => jasmine.clock().uninstall())

      it('loads OneTrust when config.json takes too long, and aborts it', async () => {
        const answer = deferred<any>()
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          fetch: jasmine.createSpy('fetch').and.returnValue(answer.promise),
        })
        let vendor: string | undefined
        chooseVendor(win).then((chosen: string) => (vendor = chosen))

        jasmine.clock().tick(consent.CONFIG_TIMEOUT_MS - 1)
        await Promise.resolve()
        expect(vendor).toBeUndefined()

        jasmine.clock().tick(1)
        await Promise.resolve()
        expect(vendor).toBe('onetrust')
        expect(FakeAbortController.instances.length).toBe(1)
        expect(FakeAbortController.instances[0].signal.aborted).toBeTrue()
        expect(win.fetch.calls.mostRecent().args[1].signal).toBe(
          FakeAbortController.instances[0].signal
        )

        // A late "true" changes nothing: the page already has OneTrust.
        answer.resolve(configResponse('true'))
        await answer.promise
        await Promise.resolve()
        expect(vendor).toBe('onetrust')
      })

      it('keeps a short timeout, so the banner is not held back for long', () => {
        expect(consent.CONFIG_TIMEOUT_MS).toBeGreaterThan(0)
        expect(consent.CONFIG_TIMEOUT_MS).toBeLessThanOrEqual(5000)
      })

      it('times out even where AbortController is missing', async () => {
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          fetch: jasmine
            .createSpy('fetch')
            .and.returnValue(new Promise(() => {})),
        })
        delete win.AbortController
        const chosen = chooseVendor(win)

        jasmine.clock().tick(consent.CONFIG_TIMEOUT_MS)

        expect(await chosen).toBe('onetrust')
      })

      it('does not time out an answer that came in time', async () => {
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          fetch: fetchAnswering('true'),
        })

        const vendor = await chooseVendor(win)
        jasmine.clock().tick(consent.CONFIG_TIMEOUT_MS)

        expect(vendor).toBe('cookieyes')
        expect(FakeAbortController.instances[0].signal.aborted).toBeFalse()
      })
    })
  })

  describe('where CookieYes cannot load', () => {
    it('loads OneTrust without asking when the environment has no key', async () => {
      const { win } = fakeWindow(
        { ...production, COOKIE_YES: '' },
        { hostname: PRODUCTION, fetch: fetchAnswering('true') }
      )

      expect(await chooseVendor(win)).toBe('onetrust')
      expect(win.fetch).not.toHaveBeenCalled()
    })

    it('loads OneTrust without asking when there is no environment', async () => {
      const { win } = fakeWindow(undefined, { fetch: fetchAnswering('true') })

      expect(await chooseVendor(win)).toBe('onetrust')
      expect(win.fetch).not.toHaveBeenCalled()
    })
  })

  describe('the per-browser override', () => {
    describe('on a QA host', () => {
      it('loads CookieYes on ?cookieyes=true while the flag is off, without asking', async () => {
        const { win } = fakeWindow(qa, {
          search: '?cookieyes=true',
          fetch: fetchAnswering('false'),
        })

        expect(await chooseVendor(win)).toBe('cookieyes')
        expect(win.fetch).not.toHaveBeenCalled()
        expect(store[QaFlag.useCookieYesConsent]).toBe('true')
      })

      it('loads OneTrust on ?cookieyes=false while the flag is on', async () => {
        const { win } = fakeWindow(qa, {
          search: '?lang=en&cookieyes=false',
          fetch: fetchAnswering('true'),
        })

        expect(await chooseVendor(win)).toBe('onetrust')
        expect(win.fetch).not.toHaveBeenCalled()
        expect(store[QaFlag.useCookieYesConsent]).toBe('false')
      })

      it('remembers the override on later pages', async () => {
        store[QaFlag.useCookieYesConsent] = 'true'
        const { win } = fakeWindow(qa, { fetch: fetchAnswering('false') })

        expect(await chooseVendor(win)).toBe('cookieyes')
      })

      it('follows the flag again once setQAflag(…, false) removes it', async () => {
        store[QaFlag.useCookieYesConsent] = 'true'
        const { win } = fakeWindow(qa, { fetch: fetchAnswering('false') })
        expect(await chooseVendor(win)).toBe('cookieyes')

        delete store[QaFlag.useCookieYesConsent]

        expect(await chooseVendor(win)).toBe('onetrust')
        expect(win.fetch).toHaveBeenCalledTimes(1)
      })

      it('follows the flag when nothing is overridden', async () => {
        const { win } = fakeWindow(qa, { fetch: fetchAnswering('true') })

        expect(await chooseVendor(win)).toBe('cookieyes')
        expect(win.fetch).toHaveBeenCalledTimes(1)
        expect(store).toEqual({})
      })

      it('ignores any other value of the parameter', async () => {
        const { win } = fakeWindow(qa, {
          search: '?cookieyes=1',
          fetch: fetchAnswering('false'),
        })

        expect(await chooseVendor(win)).toBe('onetrust')
        expect(win.fetch).toHaveBeenCalledTimes(1)
        expect(store).toEqual({})
      })

      it('is honoured on development hosts too, and nowhere that only looks like one', async () => {
        const cases: [string, string][] = [
          ['qa.orcid.org', 'cookieyes'],
          ['dev.orcid.org', 'cookieyes'],
          ['cookieyes-poc.dev.orcid.org', 'cookieyes'],
          ['localhost', 'onetrust'],
          ['orcid.org.example.com', 'onetrust'],
          ['evilqa.orcid.org', 'onetrust'],
        ]
        for (const [hostname, expected] of cases) {
          store = { [QaFlag.useCookieYesConsent]: 'true' }
          const { win } = fakeWindow(qa, {
            hostname,
            fetch: fetchAnswering('false'),
          })

          expect(await chooseVendor(win, storage))
            .withContext(hostname)
            .toBe(expected)
        }
      })

      it('follows the flag when storage is unavailable', async () => {
        const { win } = fakeWindow(qa, {
          search: '?cookieyes=true',
          fetch: fetchAnswering('false'),
        })

        expect(await chooseVendor(win, null)).toBe('onetrust')
        expect(win.fetch).toHaveBeenCalledTimes(1)
      })

      it('follows the flag when storage throws', async () => {
        const blocked = () => {
          throw new Error('blocked')
        }
        const throwing = {
          getItem: blocked,
          setItem: blocked,
          removeItem: blocked,
        } as unknown as Storage
        const { win } = fakeWindow(qa, {
          search: '?cookieyes=true',
          fetch: fetchAnswering('true'),
        })

        expect(await chooseVendor(win, throwing)).toBe('cookieyes')
        expect(win.fetch).toHaveBeenCalledTimes(1)
      })
    })

    describe('in production', () => {
      it('ignores ?cookieyes=true, stores nothing, and follows the flag', async () => {
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          search: '?cookieyes=true',
          fetch: fetchAnswering('false'),
        })

        expect(await chooseVendor(win)).toBe('onetrust')
        expect(win.fetch).toHaveBeenCalledTimes(1)
        expect(store).toEqual({})
      })

      it('ignores ?cookieyes=false while the flag is on', async () => {
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          search: '?cookieyes=false',
          fetch: fetchAnswering('true'),
        })

        expect(await chooseVendor(win)).toBe('cookieyes')
        expect(store).toEqual({})
      })

      it('ignores an override already stored in the browser', async () => {
        store[QaFlag.useCookieYesConsent] = 'true'
        const { win } = fakeWindow(production, {
          hostname: PRODUCTION,
          fetch: fetchAnswering('false'),
        })

        expect(await chooseVendor(win)).toBe('onetrust')
      })

      it('ignores the override on production and sandbox hosts even with a debugging environment', async () => {
        for (const hostname of [
          'orcid.org',
          'www.orcid.org',
          'sandbox.orcid.org',
        ]) {
          store = { [QaFlag.useCookieYesConsent]: 'true' }
          const { win } = fakeWindow(qa, {
            hostname,
            search: '?cookieyes=true',
            fetch: fetchAnswering('false'),
          })

          expect(await chooseVendor(win, storage))
            .withContext(hostname)
            .toBe('onetrust')
        }
      })

      it('ignores the override on a QA host if a non-debugging environment reached it', async () => {
        store[QaFlag.useCookieYesConsent] = 'true'
        const { win } = fakeWindow(
          { ...qa, debugger: false },
          { search: '?cookieyes=true', fetch: fetchAnswering('false') }
        )

        expect(await chooseVendor(win)).toBe('onetrust')
      })
    })
  })

  describe('loading a vendor', () => {
    it('adds only the CookieYes script for CookieYes', () => {
      const { doc, appended } = fakeDocument()
      consent.loadVendor(qa, 'cookieyes', doc)

      expect(srcs(appended)).toEqual([
        'https://cdn-cookieyes.com/client_data/cookie-yes-key/script.js',
      ])
      expect(appended[0].id).toBe('cookieyes')
    })

    it('adds only the two OneTrust scripts, as before, for OneTrust', () => {
      const { doc, appended } = fakeDocument()
      consent.loadVendor(qa, 'onetrust', doc)

      expect(srcs(appended)).toEqual([
        'https://cdn.cookielaw.org/consent/one-trust-test-key/OtAutoBlock.js',
        'https://cdn.cookielaw.org/scripttemplates/otSDKStub.js',
      ])
      expect(appended[1].attributes).toEqual({
        'data-document-language': 'true',
        'data-domain-script': 'one-trust-test-key',
      })
    })

    it('adds nothing for OneTrust when the environment has no OneTrust key', () => {
      const { doc, appended } = fakeDocument()
      consent.loadVendor({ ...qa, ONE_TRUST: '' }, 'onetrust', doc)

      expect(appended).toEqual([])
    })
  })

  describe('starting on a page', () => {
    it('publishes the vendor the flag chose and loads it', async () => {
      const { win, appended } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: fetchAnswering('true'),
      })

      expect(await consent.start(win)).toBe('cookieyes')
      expect(win.orcidConsent.vendor).toBe('cookieyes')
      expect(win.orcidConsent.ready).toEqual(jasmine.any(Promise))
      expect(srcs(appended)).toEqual([
        'https://cdn-cookieyes.com/client_data/cookie-yes-key/script.js',
      ])
    })

    it('loads OneTrust exactly as before while the flag is off', async () => {
      const { win, appended } = fakeWindow(production, {
        hostname: PRODUCTION,
        search: '?cookieyes=true',
        fetch: fetchAnswering('false'),
      })

      await consent.start(win)

      expect(win.orcidConsent.vendor).toBe('onetrust')
      expect(
        appended.map(({ src, type, charset, attributes }: any) => ({
          src,
          type,
          charset,
          attributes,
        }))
      ).toEqual([
        {
          src: 'https://cdn.cookielaw.org/consent/one-trust-key/OtAutoBlock.js',
          type: 'text/javascript',
          charset: undefined,
          attributes: {},
        },
        {
          src: 'https://cdn.cookielaw.org/scripttemplates/otSDKStub.js',
          type: 'text/javascript',
          charset: 'UTF-8',
          attributes: {
            'data-document-language': 'true',
            'data-domain-script': 'one-trust-key',
          },
        },
      ])
      expect(store).toEqual({})
    })

    it('loads nothing, and publishes no vendor, until config.json answers', async () => {
      const answer = deferred<any>()
      const { win, appended } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: jasmine.createSpy('fetch').and.returnValue(answer.promise),
      })

      const ready = consent.start(win)
      await Promise.resolve()
      expect(appended).toEqual([])
      expect(win.orcidConsent.vendor).toBeUndefined()

      answer.resolve(configResponse('true'))
      await ready

      expect(win.orcidConsent.vendor).toBe('cookieyes')
      expect(appended.length).toBe(1)
    })

    it('loads OneTrust when config.json fails', async () => {
      const { win, appended } = fakeWindow(production, {
        hostname: PRODUCTION,
        fetch: jasmine
          .createSpy('fetch')
          .and.returnValue(Promise.reject(new TypeError('Failed to fetch'))),
      })

      expect(await consent.start(win)).toBe('onetrust')
      expect(appended.every((script) => /cookielaw/.test(script.src))).toBe(
        true
      )
      expect(appended.length).toBe(2)
    })

    it('waits for the runtime environment before choosing', async () => {
      jasmine.clock().install()
      try {
        const { win, appended } = fakeWindow(undefined, {
          hostname: PRODUCTION,
          fetch: fetchAnswering('true'),
        })
        const ready = consent.start(win)
        expect(appended).toEqual([])
        expect(win.fetch).not.toHaveBeenCalled()

        win.runtimeEnvironment = production
        jasmine.clock().tick(50)

        expect(await ready).toBe('cookieyes')
        expect(appended.length).toBe(1)
      } finally {
        jasmine.clock().uninstall()
      }
    })
  })

  describe('inside an iframe (PD-9698)', () => {
    it('starts only in a top-level window', () => {
      const top: any = {}
      top.self = top
      top.top = top

      expect(consent.isTopWindow(top)).toBeTrue()
      expect(consent.isTopWindow({ self: {}, top })).toBeFalse()
    })

    it('does not start when the parent cannot be read', () => {
      const guarded = {
        self: {},
        get top(): any {
          throw new DOMException('Blocked a frame', 'SecurityError')
        },
      }

      expect(consent.isTopWindow(guarded)).toBeFalse()
    })

    it('has not loaded a consent manager into the test page itself', () => {
      const consentScripts = Array.from(
        document.querySelectorAll('script[src]')
      ).filter((script) =>
        /cdn\.cookielaw\.org|cdn-cookieyes\.com/.test(
          script.getAttribute('src')
        )
      )
      if (window.self === window.top) {
        pending('Karma is not running the specs in an iframe')
      }
      expect(consentScripts).toEqual([])
      expect(consent.vendor).toBeUndefined()
    })
  })
})
