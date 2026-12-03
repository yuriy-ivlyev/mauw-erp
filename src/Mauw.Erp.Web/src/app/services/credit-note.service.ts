import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CreditNoteIssued,
  CreditNoteDetail,
  CreditNoteListParams,
  CreditNotePagedResult,
  CreditNotePreview,
  CreditNoteSummary,
  CreateCreditNoteRequest,
  AvailableCreditNote
} from '../models/credit-note.model';

@Injectable({ providedIn: 'root' })
export class CreditNoteService {
  private readonly base = `${environment.apiUrl}/v1/credit-notes`;
  private readonly contactsBase = `${environment.apiUrl}/v1/contacts`;

  constructor(private readonly http: HttpClient) {}

  getList(filters: CreditNoteListParams): Observable<CreditNotePagedResult> {
    let params = new HttpParams()
      .set('page', String(filters.page))
      .set('pageSize', String(filters.pageSize))
      .set('sortBy', filters.sortBy ?? 'creditNoteDate')
      .set('sortDescending', String(filters.sortDescending ?? true));
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.sdiStatus) params = params.set('sdiStatus', filters.sdiStatus);
    if (filters.dateFrom) params = params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params = params.set('dateTo', filters.dateTo);
    return this.http.get<CreditNotePagedResult>(this.base, { params });
  }

  previewCreditNote(request: CreateCreditNoteRequest): Observable<CreditNotePreview> {
    return this.http.post<CreditNotePreview>(`${this.base}/preview`, request);
  }

  createCreditNote(request: CreateCreditNoteRequest): Observable<CreditNoteIssued> {
    return this.http.post<CreditNoteIssued>(this.base, request);
  }

  getById(id: string): Observable<CreditNoteDetail> {
    return this.http.get<CreditNoteDetail>(`${this.base}/${id}`);
  }

  transmitToSdi(id: string): Observable<CreditNoteSummary> {
    return this.http.post<CreditNoteSummary>(`${this.base}/${id}/transmit-sdi`, {});
  }

  downloadXml(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/xml`, { responseType: 'blob' });
  }

  getAvailableForContact(contactId: string): Observable<AvailableCreditNote[]> {
    return this.http.get<AvailableCreditNote[]>(
      `${this.contactsBase}/${contactId}/available-credit-notes`);
  }
}
