// Chooses and loads the cookie consent manager for this page (PD-15237).
//
// The Togglz flag COOKIE_YES_CONSENT decides: CookieYes while it is on,
// OneTrust while it is off. The flag is read from the Registry's config.json
// before either script loads, so the banner waits for that one request. If
// the request fails, or takes longer than CONFIG_TIMEOUT_MS, OneTrust loads:
// turning the flag off is the rollback, and an unreachable flag behaves as off.
//
// On QA and development hosts a browser can override the flag for testing:
// ?cookieyes=true loads CookieYes and ?cookieyes=false loads OneTrust, on this
// and every later page, whatever the flag says. setQAflag('useCookieYesConsent',
// false) goes back to following the flag. Production and sandbox hosts ignore
// the override.
//
// Nothing loads inside an iframe, such as the trust-markers summary widget
// embedded on another site (PD-9698).
//
// The functions take the window, storage and document they act on, so the
// unit tests can drive them with fakes.
;(function (consent) {
  consent.FLAG = 'COOKIE_YES_CONSENT'
  consent.OVERRIDE_KEY = 'useCookieYesConsent'
  consent.CONFIG_TIMEOUT_MS = 3000

  /**
   * The vendor this browser asked for with ?cookieyes=true|false, remembered
   * in storage, or null to follow the flag. Only on QA and development hosts.
   */
  consent.readOverride = function (environment, search, storage, hostname) {
    if (
      !environment ||
      !environment.debugger ||
      !/(^|\.)(qa|dev)\.orcid\.org$/.test(hostname || '') ||
      !storage
    ) {
      return null
    }
    try {
      var requested = new URLSearchParams(search || '').get('cookieyes')
      if (requested === 'true' || requested === 'false') {
        storage.setItem(consent.OVERRIDE_KEY, requested)
      }
      var stored = storage.getItem(consent.OVERRIDE_KEY)
      if (stored === 'true') {
        return 'cookieyes'
      }
      if (stored === 'false') {
        return 'onetrust'
      }
      return null
    } catch (e) {
      return null
    }
  }

  /** CookieYes only when config.json reports the flag fully on. */
  consent.vendorFromConfig = function (config) {
    var value = config && config.messages && config.messages[consent.FLAG]
    return value === 'true' || value === '100' ? 'cookieyes' : 'onetrust'
  }

  /**
   * Reads the flag from config.json. Always resolves, never rejects: to
   * OneTrust when the request fails, answers badly, or times out.
   */
  consent.fetchVendor = function (win, environment, timeoutMs) {
    return new Promise(function (resolve) {
      var settled = false
      var timer = null
      var controller = null
      function settle(vendor) {
        if (settled) {
          return
        }
        settled = true
        if (timer !== null) {
          clearTimeout(timer)
        }
        resolve(vendor)
      }
      if (
        !environment ||
        !environment.API_WEB ||
        typeof win.fetch !== 'function'
      ) {
        settle('onetrust')
        return
      }
      try {
        if (typeof win.AbortController === 'function') {
          controller = new win.AbortController()
        }
        timer = setTimeout(function () {
          settle('onetrust')
          if (controller) {
            controller.abort()
          }
        }, timeoutMs)
        win
          .fetch(environment.API_WEB + 'config.json', {
            credentials: 'include',
            headers: { Accept: 'application/json' },
            signal: controller ? controller.signal : undefined,
          })
          .then(function (response) {
            if (!response || !response.ok) {
              throw new Error(
                'config.json answered ' + (response && response.status)
              )
            }
            return response.json()
          })
          .then(function (config) {
            settle(consent.vendorFromConfig(config))
          })
          .catch(function () {
            settle('onetrust')
          })
      } catch (e) {
        settle('onetrust')
      }
    })
  }

  /** Resolves to 'cookieyes' or 'onetrust'; never rejects. */
  consent.chooseVendor = function (win, storage) {
    var environment = win.runtimeEnvironment
    if (!environment || !environment.COOKIE_YES) {
      return Promise.resolve('onetrust')
    }
    var override = consent.readOverride(
      environment,
      win.location && win.location.search,
      storage,
      win.location && win.location.hostname
    )
    if (override) {
      return Promise.resolve(override)
    }
    return consent.fetchVendor(win, environment, consent.CONFIG_TIMEOUT_MS)
  }

  consent.loadVendor = function (environment, vendor, document) {
    if (vendor === 'cookieyes') {
      var cookieYesScript = document.createElement('script')
      cookieYesScript.id = 'cookieyes'
      cookieYesScript.type = 'text/javascript'
      cookieYesScript.src =
        'https://cdn-cookieyes.com/client_data/' +
        environment.COOKIE_YES +
        '/script.js'
      document.head.appendChild(cookieYesScript)
    } else if (environment.ONE_TRUST) {
      // Retrieve your key-value (assuming it's a string).
      var keyValue = environment.ONE_TRUST

      // Create the first script tag.
      var script1 = document.createElement('script')
      script1.type = 'text/javascript'
      script1.src =
        'https://cdn.cookielaw.org/consent/' + keyValue + '/OtAutoBlock.js'
      document.head.appendChild(script1)

      // Create the second script tag.
      var script2 = document.createElement('script')
      script2.type = 'text/javascript'
      script2.src = 'https://cdn.cookielaw.org/scripttemplates/otSDKStub.js'
      script2.charset = 'UTF-8'
      // Set data attributes as needed.
      script2.setAttribute('data-document-language', 'true')
      script2.setAttribute('data-domain-script', keyValue)
      document.head.appendChild(script2)
    }
  }

  /**
   * Waits for the runtime environment, chooses a vendor, publishes it as
   * orcidConsent.vendor and loads it. orcidConsent.ready resolves to the
   * vendor once its script has been added to the page.
   */
  consent.start = function (win) {
    win.orcidConsent = win.orcidConsent || {}
    var published = win.orcidConsent
    published.ready = new Promise(function (resolve) {
      ;(function waitForRuntimeEnvironment() {
        // Check if the runtime environment is available.
        if (win.runtimeEnvironment) {
          var storage = null
          try {
            storage = win.localStorage
          } catch (e) {}
          consent.chooseVendor(win, storage).then(function (vendor) {
            published.vendor = vendor
            try {
              consent.loadVendor(win.runtimeEnvironment, vendor, win.document)
            } catch (e) {}
            resolve(vendor)
          })
        } else {
          // If runtimeEnvironment is not yet available, check again in 50ms.
          setTimeout(waitForRuntimeEnvironment, 50)
        }
      })()
    })
    return published.ready
  }

  // Nothing loads inside an iframe, such as the trust-markers summary widget
  // embedded on another site (PD-9698). Keep this exact expression: Cypress,
  // which runs the app in an iframe of its own, rewrites `window.self ===
  // window.top` so the app still loads its consent manager there. Moved into
  // a function taking the window, the check is no longer rewritten and no
  // consent manager loads in any Cypress run.
  if (window.self === window.top) {
    consent.start(window)
  }
})((window.orcidConsent = window.orcidConsent || {}))
