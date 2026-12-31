import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'

import { DisplayExternalIdsComponent } from './display-external-ids.component'

import { Component, CUSTOM_ELEMENTS_SCHEMA, Input } from '@angular/core'

@Component({
  selector: 'app-panel-data-line',
  template: '<span class="line">{{ title }} {{ content }}</span>',
  standalone: false,
})
class StubPanelDataLineComponent {
  @Input() prefixTitle: any
  @Input() title: any
  @Input() content: any
  @Input() url: any
  @Input() titleMargin: any
  @Input() secondaryText: any
  @Input() marginBotton: any
  @Input() noBoldTitle: any
}

describe('DisplayExternalIdsComponent', () => {
  let component: DisplayExternalIdsComponent
  let fixture: ComponentFixture<DisplayExternalIdsComponent>

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [DisplayExternalIdsComponent, StubPanelDataLineComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents()
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(DisplayExternalIdsComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('renders a single externalIdentifier on the first change detection pass', () => {
    component.externalIdentifier = {
      externalIdentifierType: { value: 'doi' },
      externalIdentifierId: { value: '10.1234/subject' },
    } as any
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('.line').length).toBe(1)
    expect(fixture.nativeElement.textContent).toContain('10.1234/subject')
  })

  it('returns a single externalIdentifier without mutating the inputs', () => {
    component.externalIdentifier = {
      externalIdentifierType: { value: 'doi' },
      externalIdentifierId: { value: '10.1234/subject' },
    } as any
    const result = component.getExternalIdentifiers()
    expect(result.length).toBe(1)
    expect(result[0].externalIdentifierId.value).toBe('10.1234/subject')
    expect(component.externalIdentifiers).toBeUndefined()
  })

  it('orders a list of externalIdentifiers with DOIs first', () => {
    component.externalIdentifiers = [
      {
        externalIdentifierType: { value: 'pmid' },
        externalIdentifierId: { value: '123' },
      },
      {
        externalIdentifierType: { value: 'doi' },
        externalIdentifierId: { value: '10.1/x' },
      },
    ] as any
    const result = component.getExternalIdentifiers()
    expect(result.map((x) => x.externalIdentifierType.value)).toEqual([
      'doi',
      'pmid',
    ])
  })
})
