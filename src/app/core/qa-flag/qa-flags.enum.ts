export enum QaFlag {
  forceDomainInterstitialAsNeverSeem = 'forceDomainInterstitialAsNeverSeem',
  forceInterstitialCheckOnEveryReload = 'forceInterstitialChecksOnEveryReload',
  forceAffiliationInterstitialNotSeem = 'forceAffiliationInterstitialAsNeverSeem',
  forceBackupEmailInterstitialNotSeem = 'forceBackupEmailInterstitialAsNeverSeem',
  forceRecoveryPhoneInterstitialNotSeem = 'forceRecoveryPhoneInterstitialAsNeverSeem',
  /**
   * Shortens the client's recovery phone elevation timer, in milliseconds.
   * Unlike the others this one carries a number rather than 'true', so it is
   * read where it is used rather than through QaFlagsService.
   */
  recoveryPhoneElevationTtlMillis = 'recoveryPhoneElevationTtlMillis',
  /**
   * Overrides the COOKIE_YES_CONSENT flag in this browser (PD-15237): 'true'
   * loads CookieYes, 'false' (from ?cookieyes=false) loads OneTrust, and no
   * value follows the flag. Read by scripts/onetrust.runtime.js before
   * bootstrap, so it applies on the next page load, and only on a QA or
   * development host. setQAflag(…, false) removes it.
   */
  useCookieYesConsent = 'useCookieYesConsent',
}
