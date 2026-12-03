import '../../../locale';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CreditNoteListItem } from '../../../models/credit-note.model';
import { CreditNoteService } from '../../../services/credit-note.service';
import { NotaCreditoComponent } from './nota-credito.component';

describe('NotaCreditoComponent', () => {
  let fixture: ComponentFixture<NotaCreditoComponent>;
  let service: jasmine.SpyObj<CreditNoteService>;
  const creditNote: CreditNoteListItem = {
    id: 'credit-note-1',
    creditNoteNumber: 'NC-202610-00001',
    creditNoteDate: '2026-10-30T00:00:00Z',
    invoiceId: 'invoice-1',
    relatedInvoiceNumber: 'FAT-202610-00001',
    relatedInvoiceDate: '2026-10-28T00:00:00Z',
    contactId: 'contact-1',
    contactName: 'Cliente',
    taxableTotal: 100,
    vatTotal: 22,
    grossTotal: 122,
    reason: 'GoodsReturn',
    sdiStatus: 'NotTransmitted',
    allocatedAmount: 0,
    remainingCredit: 122
  };

  beforeEach(async () => {
    service = jasmine.createSpyObj<CreditNoteService>('CreditNoteService', ['getList']);
    service.getList.and.returnValue(of({
      items: [creditNote], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1
    }));

    await TestBed.configureTestingModule({
      imports: [NotaCreditoComponent],
      providers: [
        provideRouter([]),
        { provide: CreditNoteService, useValue: service }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(NotaCreditoComponent);
  });

  it('renders credit notes with the source invoice, localized reason and fiscal totals', () => {
    fixture.detectChanges();

    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelector('h1')?.textContent).toContain('Note di credito');
    expect(html.textContent).toContain(creditNote.creditNoteNumber);
    expect(html.textContent).toContain(creditNote.relatedInvoiceNumber);
    expect(html.textContent).toContain('Cliente');
    expect(html.textContent).toContain('Reso merce');
    expect(html.textContent).toContain('Non trasmessa');
    expect(html.textContent).toContain('122,00');
    expect(html.querySelector('tbody tr td:last-child button')?.textContent).toContain('Dettaglio');
    expect(service.getList).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      search: undefined,
      sdiStatus: undefined,
      dateFrom: undefined,
      dateTo: undefined,
      sortBy: 'creditNoteDate',
      sortDescending: true
    });
  });

  it('passes search, SDI status and date filters to the paged list', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.searchTerm = 'NC-202610';
    component.sdiStatusFilter = 'Accepted';
    component.dateFrom = '2026-10-01';
    component.dateTo = '2026-10-31';

    component.onFilterChange();

    expect(service.getList.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      page: 1,
      search: 'NC-202610',
      sdiStatus: 'Accepted',
      dateFrom: '2026-10-01',
      dateTo: '2026-10-31'
    }));
  });
});
