export const TogglzFlag = {
  WORDPRESS_HOME_PAGE: 'WORDPRESS_HOME_PAGE',
  HEADER_COMPACT: 'HEADER_COMPACT',
  DISABLE_UI_SEARCH: 'DISABLE_UI_SEARCH',
  OAUTH_AUTHORIZATION: 'OAUTH_AUTHORIZATION',
  OAUTH2_AUTHORIZATION: 'OAUTH2_AUTHORIZATION',
  OAUTH_SIGNIN: 'OAUTH_SIGNIN',
  EMAIL_DOMAINS_UI: 'EMAIL_DOMAINS_UI',
  FEATURED_WORKS_UI: 'FEATURED_WORKS_UI',
  LOGIN_DOMAINS_INTERSTITIAL: 'LOGIN_DOMAINS_INTERSTITIAL',
  OAUTH_DOMAINS_INTERSTITIAL: 'OAUTH_DOMAINS_INTERSTITIAL',
  LOGIN_AFFILIATION_INTERSTITIAL: 'LOGIN_AFFILIATION_INTERSTITIAL',
  OAUTH_AFFILIATION_INTERSTITIAL: 'OAUTH_AFFILIATION_INTERSTITIAL',
  LOGIN_BACKUP_EMAIL_INTERSTITIAL: 'LOGIN_BACKUP_EMAIL_INTERSTITIAL',
  OAUTH_BACKUP_EMAIL_INTERSTITIAL: 'OAUTH_BACKUP_EMAIL_INTERSTITIAL',
  MAINTENANCE_MESSAGE: 'MAINTENANCE_MESSAGE',
  FEATURED_AFFILIATIONS: 'FEATURED_AFFILIATIONS',
  PERMISSION_NOTIFICATIONS: 'PERMISSION_NOTIFICATIONS',
  SEARCH_AND_LINK_WIZARD_WITH_CERTIFIED_AND_FEATURED_LINKS:
    'SEARCH_AND_LINK_WIZARD_WITH_CERTIFIED_AND_FEATURED_LINKS',
  TWO_FACTOR_RECOVERY_PHONE: 'TWO_FACTOR_RECOVERY_PHONE',
  /**
   * The add-a-recovery-number interstitial, one flag per flow like the others:
   * the interstitial managers resolve their flag by prefix, so each turns on
   * its own flow and nothing else (F2.1).
   */
  LOGIN_RECOVERY_PHONE_INTERSTITIAL: 'LOGIN_RECOVERY_PHONE_INTERSTITIAL',
  OAUTH_RECOVERY_PHONE_INTERSTITIAL: 'OAUTH_RECOVERY_PHONE_INTERSTITIAL',
  /** Real User Monitoring / session recording (supports percentage 0–100 via FEATURE_PERCENTAGE). */
  RUM: 'RUM',
  /**
   * CookieYes instead of OneTrust as the consent manager (PD-15237). Read
   * before bootstrap by scripts/onetrust.runtime.js, which treats only "true"
   * or "100" as on: no percentages.
   */
  COOKIE_YES_CONSENT: 'COOKIE_YES_CONSENT',
} as const

export type TogglzFlag = (typeof TogglzFlag)[keyof typeof TogglzFlag]

// Keys returned by config.json that are not Togglz flags.
export const ConfigMessageKey = {
  RECAPTCHA_WEB_KEY: 'RECAPTCHA_WEB_KEY',
  MAINTENANCE_MESSAGE: 'MAINTENANCE_MESSAGE',
  SEARCH_BASE: 'SEARCH_BASE',
  PUB_BASE_URI: 'PUB_BASE_URI',
  ABOUT_URI: 'ABOUT_URI',
} as const

export type ConfigMessageKey =
  (typeof ConfigMessageKey)[keyof typeof ConfigMessageKey]

export type ConfigMessages = Record<TogglzFlag | ConfigMessageKey, string>

export interface Config {
  messages: ConfigMessages
}
