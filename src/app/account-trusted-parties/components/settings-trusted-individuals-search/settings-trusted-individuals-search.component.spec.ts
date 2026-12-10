import { ComponentFixture, TestBed } from '@angular/core/testing'

import { SettingsTrustedIndividualsSearchComponent } from './settings-trusted-individuals-search.component'
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { WINDOW_PROVIDERS } from '../../../cdk/window'
import { PlatformInfoService } from '../../../cdk/platform-info'
import { ErrorHandlerService } from '../../../core/error-handler/error-handler.service'
import { SnackbarService } from '../../../cdk/snackbar/snackbar.service'
import { MatSnackBar } from '@angular/material/snack-bar'
import { Overlay } from '@angular/cdk/overlay'
import { SearchService } from '../../../core/search/search.service'
import { AccountTrustedIndividualsService } from '../../../core/account-trusted-individuals/account-trusted-individuals.service'
import { UserService } from '../../../core'

import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { BehaviorSubject, of, throwError } from 'rxjs'

describe('SettingsTrustedIndividualsSearchComponent', () => {
  let component: SettingsTrustedIndividualsSearchComponent
  let fixture: ComponentFixture<SettingsTrustedIndividualsSearchComponent>
  let session: BehaviorSubject<any>

  beforeEach(async () => {
    session = new BehaviorSubject({ userInfo: { IS_LOCKED: 'false' } })
    await TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        MatDialogModule,
        RouterTestingModule,
        FormsModule,
      ],
      declarations: [SettingsTrustedIndividualsSearchComponent],
      providers: [
        WINDOW_PROVIDERS,
        AccountTrustedIndividualsService,
        SearchService,
        { provide: UserService, useValue: { getUserSession: () => session } },
        PlatformInfoService,
        ErrorHandlerService,
        SnackbarService,
        MatSnackBar,
        MatDialog,
        Overlay,
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents()
  })

  beforeEach(() => {
    fixture = TestBed.createComponent(SettingsTrustedIndividualsSearchComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('allows searching but disables sending while the account is locked', () => {
    session.next({ userInfo: { IS_LOCKED: 'true' } })
    const service = TestBed.inject(AccountTrustedIndividualsService)
    const search = spyOn(service, 'searchInvitation').and.returnValue(
      of({ status: 'FOUND', orcid: '0000-0002-1825-0097' })
    )
    const send = spyOn(service, 'sendInvitation')
    component.search('0000-0002-1825-0097')
    fixture.detectChanges()
    expect(search).toHaveBeenCalled()
    expect(
      fixture.nativeElement.querySelector('.invite-button').disabled
    ).toBeTrue()
    component.send()
    expect(send).not.toHaveBeenCalled()
    session.next({ userInfo: { IS_LOCKED: 'false' } })
    fixture.detectChanges()
    expect(
      fixture.nativeElement.querySelector('.invite-button').disabled
    ).toBeFalse()
  })

  it('rejects invalid email and malformed ORCID without searching', () => {
    const search = spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    )
    component.search('person@invalid')
    expect(component.error).toBeTruthy()
    component.search('0000-0002-1825-009')
    expect(component.error).toBeTruthy()
    expect(search).not.toHaveBeenCalled()
  })

  it('searches and sends only on confirmation, emitting once', () => {
    const service = TestBed.inject(AccountTrustedIndividualsService)
    const search = spyOn(service, 'searchInvitation').and.returnValue(
      of({
        status: 'FOUND',
        publicName: 'Name',
        orcid: '0000-0002-1825-0097',
        publicRecordUrl: 'https://orcid.org/0000-0002-1825-0097',
      })
    )
    const send = spyOn(service, 'sendInvitation').and.returnValue(
      of({ status: 'SENT' })
    )
    const emitted = spyOn(component.invitationSent, 'emit')
    component.search('0000-0002-1825-0097')
    expect(search).toHaveBeenCalledWith({
      lookupType: 'ORCID',
      value: '0000-0002-1825-0097',
    })
    expect(send).not.toHaveBeenCalled()
    component.send()
    component.send()
    expect(send).toHaveBeenCalledTimes(1)
    expect(emitted).toHaveBeenCalledTimes(1)
    expect(component.success).toBeTrue()
    fixture.detectChanges()
    const successNotice = fixture.nativeElement.querySelector(
      'app-alert-message[type="success"]'
    ).textContent
    expect(successNotice).toContain('Name')
    expect(successNotice).toContain('(0000-0002-1825-0097)')
  })

  it('uses the private-name placeholder in an ORCID invitation confirmation', () => {
    const service = TestBed.inject(AccountTrustedIndividualsService)
    spyOn(service, 'searchInvitation').and.returnValue(
      of({ status: 'FOUND', orcid: '0000-0002-1825-0097' })
    )
    spyOn(service, 'sendInvitation').and.returnValue(of({ status: 'SENT' }))

    component.search('0000-0002-1825-0097')
    component.send()
    fixture.detectChanges()

    const successNotice = fixture.nativeElement.querySelector(
      'app-alert-message[type="success"]'
    ).textContent
    expect(successNotice).toContain('Name is private')
    expect(successNotice).toContain('(0000-0002-1825-0097)')
  })

  it('normalizes ORCID record URLs for search and invitation', () => {
    const service = TestBed.inject(AccountTrustedIndividualsService)
    const search = spyOn(service, 'searchInvitation').and.returnValue(
      of({ status: 'FOUND' })
    )
    const send = spyOn(service, 'sendInvitation').and.returnValue(
      of({ status: 'SENT' })
    )
    component.search(' https://dev.orcid.org/0000-0003-3274-930X ')
    const request = {
      lookupType: 'ORCID' as const,
      value: '0000-0003-3274-930X',
    }
    expect(search).toHaveBeenCalledWith(request)
    component.send()
    expect(send).toHaveBeenCalledWith(request)
    component.search('https://orcid.org/0000-0002-1825-0097')
    expect(search).toHaveBeenCalledWith({
      lookupType: 'ORCID',
      value: '0000-0002-1825-0097',
    })
  })

  it('rejects invalid ORCID URLs without searching', () => {
    const search = spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    )
    for (const value of [
      'https://example.org/0000-0002-1825-0097',
      'https://orcid.org.example.org/0000-0002-1825-0097',
      'https://orcid.org/0000-0002-1825-009',
      'https://orcid.org/0000-0002-1825-0097/extra',
      'https://evil-orcid.org/0000-0002-1825-0097',
      'https://localhost/extra/0000-0002-1825-0097',
      'prefix0000-0002-1825-0097',
      'person@example.c',
    ]) {
      component.search(value)
      expect(component.error).toBeTruthy()
    }
    expect(search).not.toHaveBeenCalled()
  })

  it('accepts shared ORCID URI and identifier formats and normalizes them', () => {
    const search = spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    ).and.returnValue(of({ status: 'FOUND' }))
    for (const value of [
      'orcid.org/0000000218250097',
      'https://qa.orcid.org/0000-0002-1825-0097',
      'http://localhost:4200/0000-0002-1825-0097',
      '0000 0002 1825 0097',
    ]) {
      component.search(value)
      expect(search).toHaveBeenCalledWith({
        lookupType: 'ORCID',
        value: '0000-0002-1825-0097',
      })
      expect(component.error).toBe('')
    }
    expect(search).toHaveBeenCalledTimes(4)
  })

  it('shows only entered email even if the response contains identity data', () => {
    spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    ).and.returnValue(
      of({ status: 'FOUND', publicName: 'Private name', orcid: 'private' })
    )
    component.search('person@example.org')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('person@example.org')
    expect(fixture.nativeElement.textContent).not.toContain('Private name')
  })

  it('shows the private name placeholder for an ORCID result without a public name', () => {
    spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    ).and.returnValue(
      of({
        status: 'FOUND',
        orcid: '0000-0002-1825-0097',
        publicRecordUrl: 'https://orcid.org/0000-0002-1825-0097',
      })
    )
    component.search('0000-0002-1825-0097')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Name is private')
    expect(fixture.nativeElement.textContent).toContain('0000-0002-1825-0097')
  })

  it('handles backend and network failures without emitting success', () => {
    const service = TestBed.inject(AccountTrustedIndividualsService)
    const search = spyOn(service, 'searchInvitation').and.returnValue(
      of({ status: 'SELF' })
    )
    const emitted = spyOn(component.invitationSent, 'emit')
    component.search('person@example.org')
    expect(component.error).toContain('yourself')
    search.and.returnValue(throwError(() => new Error('network')))
    component.search('person@example.org')
    expect(component.error).toBeTruthy()
    expect(component.loading).toBeFalse()
    expect(emitted).not.toHaveBeenCalled()
  })

  it('reports a send rejection without claiming success', () => {
    const service = TestBed.inject(AccountTrustedIndividualsService)
    spyOn(service, 'searchInvitation').and.returnValue(of({ status: 'FOUND' }))
    spyOn(service, 'sendInvitation').and.returnValue(
      of({ status: 'ACTIVE_INVITATION' })
    )
    const emitted = spyOn(component.invitationSent, 'emit')
    component.search('person@example.org')
    component.send()
    expect(component.error).toContain('pending')
    expect(component.success).toBeFalse()
    expect(emitted).not.toHaveBeenCalled()
  })

  it('displays validation and search failures inline and clears them on input change', () => {
    const search = spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    ).and.returnValue(of({ status: 'ACTIVE_INVITATION' }))
    component.search('invalid')
    fixture.detectChanges()
    expect(
      fixture.nativeElement.querySelector('#invitation-error.warn')
    ).toBeTruthy()
    expect(
      fixture.nativeElement.querySelector('app-alert-message[type="warning"]')
    ).toBeNull()
    component.search('person@example.org')
    fixture.detectChanges()
    expect(
      fixture.nativeElement
        .querySelector('#invitation-error')
        .textContent.trim()
    ).toBe('This user has an active delegate invitation from you already')
    search.and.returnValue(throwError(() => new Error('network')))
    component.search('person@example.org')
    fixture.detectChanges()
    expect(
      fixture.nativeElement.querySelector('#invitation-error.warn')
    ).toBeTruthy()
    component.inputChanged()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('#invitation-error')).toBeNull()
  })

  it('keeps send failures in a warning notice rather than an inline error', () => {
    const service = TestBed.inject(AccountTrustedIndividualsService)
    spyOn(service, 'searchInvitation').and.returnValue(of({ status: 'FOUND' }))
    const send = spyOn(service, 'sendInvitation').and.returnValue(
      throwError(() => new Error('network'))
    )
    component.search('person@example.org')
    component.send()
    fixture.detectChanges()
    expect(
      fixture.nativeElement.querySelector('app-alert-message[type="warning"]')
    ).toBeTruthy()
    expect(
      fixture.nativeElement.querySelector('#invitation-error.warn')
    ).toBeNull()
    send.and.returnValue(of({ status: 'ACTIVE_INVITATION' }))
    component.send()
    fixture.detectChanges()
    expect(
      fixture.nativeElement.querySelector(
        'app-alert-message[type="warning"] strong'
      ).textContent
    ).toBe('person@example.org')
  })

  it('displays the specified search feedback in the correct location', () => {
    const search = spyOn(
      TestBed.inject(AccountTrustedIndividualsService),
      'searchInvitation'
    )
    const inlineCases = [
      ['person@invalid', 'Please enter a valid email address'],
      ['0000-0002-1825-009', 'Please enter a valid ORCID iD'],
    ]
    for (const [value, message] of inlineCases) {
      component.search(value)
      fixture.detectChanges()
      expect(
        fixture.nativeElement
          .querySelector('#invitation-error')
          .textContent.trim()
      ).toBe(message)
    }
    for (const [status, message] of [
      ['SELF', "You can't add yourself as a trusted individual"],
      [
        'ALREADY_DELEGATE',
        'This user is already an account delegate for your ORCID record',
      ],
      [
        'ACTIVE_INVITATION',
        'This user has an active delegate invitation from you already',
      ],
    ]) {
      search.and.returnValue(of({ status }))
      component.search('person@example.org')
      fixture.detectChanges()
      expect(
        fixture.nativeElement
          .querySelector('#invitation-error')
          .textContent.trim()
      ).toBe(message)
      expect(
        fixture.nativeElement.querySelector('app-alert-message[type="warning"]')
      ).toBeNull()
    }
    search.and.returnValue(of({ status: 'NOT_FOUND' }))
    for (const value of [
      'person@example.org',
      '0000-0002-1825-0097',
      '0101-0101-0101-0101',
      'https://dev.orcid.org/0101-0101-0101-0101',
    ]) {
      component.search(value)
      fixture.detectChanges()
      expect(
        fixture.nativeElement.querySelector('#invitation-error')
      ).toBeNull()
      expect(
        fixture.nativeElement
          .querySelector('app-alert-message[type="warning"]')
          .textContent.trim()
      ).toBe(
        'No results found. Please try a different email address or ORCID iD.'
      )
    }
  })
})
