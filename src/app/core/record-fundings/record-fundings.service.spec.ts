import { TestBed } from '@angular/core/testing'

import { RecordFundingsService } from './record-fundings.service'
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { WINDOW_PROVIDERS } from '../../cdk/window'
import { PlatformInfoService } from '../../cdk/platform-info'
import { ErrorHandlerService } from '../error-handler/error-handler.service'
import { SnackbarService } from '../../cdk/snackbar/snackbar.service'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MatDialog } from '@angular/material/dialog'
import { Overlay } from '@angular/cdk/overlay'
import {
  Funding,
  FundingGroup,
  FundingTypes,
} from '../../types/record-funding.endpoint'

import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'

declare const runtimeEnvironment: { API_WEB: string }

describe('FundingService', () => {
  let service: RecordFundingsService
  let httpTestingController: HttpTestingController

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule],
      providers: [
        WINDOW_PROVIDERS,
        PlatformInfoService,
        ErrorHandlerService,
        SnackbarService,
        MatSnackBar,
        MatDialog,
        Overlay,
      ],
    })
  )

  beforeEach(() => {
    service = TestBed.inject(RecordFundingsService)
    httpTestingController = TestBed.inject(HttpTestingController)
  })

  afterEach(() => {
    httpTestingController.verify()
  })

  it('should be created', () => {
    expect(service).toBeTruthy()
  })

  it('searches funding organizations without restricting results to funders', () => {
    service.getOrganization('grant').subscribe()

    const request = httpTestingController.expectOne(
      runtimeEnvironment.API_WEB + 'fundings/disambiguated/name/grant?limit=100'
    )
    expect(request.request.method).toEqual('GET')
    request.flush([])
  })
})

export function getFundingGroup(): FundingGroup[] {
  return [
    {
      defaultFunding: getFunding(),
      fundings: [getFunding()],
      externalIdentifiers: [],
    },
  ] as FundingGroup[]
}

function getFunding(): Funding {
  return {
    fundingName: {
      value: 'Grant',
    },
    fundingTitle: { title: { value: 'funding' } },
    fundingType: {
      value: FundingTypes.grant,
    },
    putCode: {
      value: '1',
    },
    visibility: { visibility: 'PUBLIC' },
  } as Funding
}
