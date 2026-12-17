import {
  Component,
  EventEmitter,
  OnDestroy,
  OnInit,
  Output,
} from '@angular/core'
import { Subject } from 'rxjs'
import { takeUntil } from 'rxjs/operators'
import { PlatformInfoService } from 'src/app/cdk/platform-info'
import {
  EMAIL_REGEXP,
  ORCID_REGEXP_CASE_INSENSITIVE,
  ORCID_URI_REGEXP,
} from 'src/app/constants'
import {
  AccountTrustedIndividualsService,
  DelegateInvitationSearchRequest,
  DelegateInvitationSearchResult,
} from 'src/app/core/account-trusted-individuals/account-trusted-individuals.service'
import { UserService } from 'src/app/core'

@Component({
  selector: 'app-settings-trusted-individuals-search',
  templateUrl: './settings-trusted-individuals-search.component.html',
  styleUrls: [
    './settings-trusted-individuals-search.component.scss',
    './settings-trusted-individuals-search.component.scss-theme.scss',
  ],
  standalone: false,
})
export class SettingsTrustedIndividualsSearchComponent
  implements OnInit, OnDestroy
{
  @Output() invitationSent = new EventEmitter<void>()
  private destroy = new Subject<void>()
  isMobile: boolean
  searchValue = ''
  loading = false
  canInvite = false
  error = ''
  errorValue = ''
  searchError = false
  success = false
  sentTo = ''
  sentLookupType: 'ORCID' | 'EMAIL' | null = null
  sentName = ''
  sentOrcid = ''
  result: DelegateInvitationSearchResult | null = null
  request: DelegateInvitationSearchRequest | null = null

  constructor(
    private account: AccountTrustedIndividualsService,
    private platform: PlatformInfoService,
    private user: UserService
  ) {}

  ngOnInit(): void {
    this.platform
      .get()
      .pipe(takeUntil(this.destroy))
      .subscribe((platform) => {
        this.isMobile = platform.columns4 || platform.columns8
      })
    this.user
      .getUserSession()
      .pipe(takeUntil(this.destroy))
      .subscribe((session) => {
        this.canInvite =
          !!session.userInfo && session.userInfo.LOCKED !== 'true'
      })
  }

  inputChanged(): void {
    this.result = null
    this.request = null
    this.error = ''
    this.errorValue = ''
    this.searchError = false
    this.success = false
    this.sentLookupType = null
    this.sentName = ''
    this.sentOrcid = ''
  }

  search(value: string): void {
    if (this.loading) return
    this.inputChanged()
    this.searchError = true
    const input = (value || '').trim()
    let request: DelegateInvitationSearchRequest
    if (input.includes('@')) {
      if (!EMAIL_REGEXP.test(input)) {
        this.error = $localize`:@@account.invitationInvalidEmail:Please enter a valid email address`
        return
      }
      request = { lookupType: 'EMAIL', value: input }
    } else {
      const orcid = this.normalizeOrcid(input)
      if (!this.validOrcid(orcid)) {
        this.error = $localize`:@@account.invitationInvalidOrcid:Please enter a valid ORCID iD`
        return
      }
      request = { lookupType: 'ORCID', value: orcid }
    }
    this.loading = true
    this.account
      .searchInvitation(request)
      .pipe(takeUntil(this.destroy))
      .subscribe({
        next: (result) => {
          this.loading = false
          if (result.status === 'FOUND') {
            this.request = request
            this.result = result
          } else {
            this.searchError = result.status !== 'NOT_FOUND'
            this.error =
              result.status === 'INVALID'
                ? this.invalidMessage(request.lookupType)
                : this.statusMessage(result.status)
          }
        },
        error: () => {
          this.loading = false
          this.error = this.statusMessage('ERROR')
        },
      })
  }

  send(): void {
    if (!this.request || this.loading || !this.canInvite) return
    const sentRequest = this.request
    const sentResult = this.result
    this.loading = true
    this.error = ''
    this.errorValue = ''
    this.searchError = false
    this.account
      .sendInvitation(sentRequest)
      .pipe(takeUntil(this.destroy))
      .subscribe({
        next: (response) => {
          this.loading = false
          if (response.status === 'SENT') {
            this.sentTo = sentRequest.value
            this.sentLookupType = sentRequest.lookupType
            this.sentName = sentResult?.publicName || ''
            this.sentOrcid = sentResult?.orcid || sentRequest.value
            this.result = null
            this.request = null
            this.success = true
            this.invitationSent.emit()
          } else {
            this.errorValue = this.valueFor(response.status, this.request.value)
            this.result = null
            this.request = null
            this.error =
              response.status === 'ACTIVE_INVITATION'
                ? $localize`:@@account.invitationSendPending:An invitation is already pending for`
                : response.status === 'ALREADY_DELEGATE'
                ? $localize`:@@account.invitationSendAlreadyDelegate:An account delegate already exists for`
                : this.statusMessage(response.status)
          }
        },
        error: () => {
          this.loading = false
          this.error = this.statusMessage('ERROR')
        },
      })
  }

  private normalizeOrcid(value: string): string {
    let identifier = value
    const uri = value.replace(/^https?:\/\//i, '')
    if (new RegExp(`^(?:${ORCID_URI_REGEXP.source})$`, 'i').test(uri)) {
      try {
        const url = new URL(`https://${uri}`)
        if (
          ![
            'orcid.org',
            'qa.orcid.org',
            'sandbox.orcid.org',
            'dev.orcid.org',
            'localhost',
          ].includes(url.hostname) ||
          url.username ||
          url.password ||
          url.search ||
          url.hash
        )
          return ''
        identifier = uri.slice(uri.indexOf('/') + 1)
      } catch {
        return ''
      }
    }
    if (
      !new RegExp(`^(?:${ORCID_REGEXP_CASE_INSENSITIVE.source})$`, 'i').test(
        identifier
      )
    )
      return ''
    const digits = identifier.replace(/[- ]/g, '').toUpperCase()
    return digits.length === 16
      ? `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(
          8,
          12
        )}-${digits.slice(12)}`
      : ''
  }

  private validOrcid(value: string): boolean {
    return /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(value)
  }

  private valueFor(status: string, value: string): string {
    return status === 'ACTIVE_INVITATION' || status === 'ALREADY_DELEGATE'
      ? value
      : ''
  }

  private statusMessage(status: string): string {
    switch (status) {
      case 'INVALID':
        return $localize`:@@account.invitationInvalid:Enter a valid ORCID iD or email address.`
      case 'NOT_FOUND':
        return $localize`:@@account.invitationNotFound:No results found. Please try a different email address or ORCID iD.`
      case 'SELF':
        return $localize`:@@account.invitationSelf:You can't add yourself as a trusted individual`
      case 'ACTIVE_INVITATION':
        return $localize`:@@account.invitationPending:This user has an active delegate invitation from you already`
      case 'ALREADY_DELEGATE':
        return $localize`:@@account.invitationAlreadyDelegate:This user is already an account delegate for your ORCID record`
      default:
        return $localize`:@@account.invitationError:Something went wrong. Please try again.`
    }
  }

  private invalidMessage(lookupType: string): string {
    return lookupType === 'EMAIL'
      ? $localize`:@@account.invitationInvalidEmail:Please enter a valid email address`
      : $localize`:@@account.invitationInvalidOrcid:Please enter a valid ORCID iD`
  }

  ngOnDestroy(): void {
    this.destroy.next()
    this.destroy.complete()
  }
}
