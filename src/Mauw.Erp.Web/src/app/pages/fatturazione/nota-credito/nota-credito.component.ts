import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { CreditNoteListItem } from '../../../models/credit-note.model';
import { SortChange } from '../../../models/pagination.model';
import { CreditNoteService } from '../../../services/credit-note.service';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { SortHeaderDirective } from '../../../shared/sort-header/sort-header.directive';

@Component({
  selector: 'app-nota-credito',
  standalone: true,
  imports: [CommonModule, FormsModule, PaginationComponent, RouterLink, SortHeaderDirective],
  templateUrl: './nota-credito.component.html'
})
export class NotaCreditoComponent implements OnInit, OnDestroy {
  creditNotes: CreditNoteListItem[] = [];
  totalCount = 0;
  currentPage = 1;
  pageSize = 20;
  searchTerm = '';
  sdiStatusFilter = '';
  dateFrom = '';
  dateTo = '';
  sortBy = 'creditNoteDate';
  sortDescending = true;
  loading = false;
  errorMessage = '';

  private readonly destroy$ = new Subject<void>();
  private readonly search$ = new Subject<string>();

  constructor(
    private readonly creditNotesApi: CreditNoteService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.search$.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.currentPage = 1;
      this.loadCreditNotes();
    });

    this.loadCreditNotes();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchChange(): void {
    this.search$.next(this.searchTerm);
  }

  loadCreditNotes(): void {
    if (this.dateFrom && this.dateTo && this.dateFrom > this.dateTo) {
      this.loading = false;
      this.errorMessage = 'La data iniziale non può essere successiva alla data finale.';
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.creditNotesApi.getList({
      page: this.currentPage,
      pageSize: this.pageSize,
      search: this.searchTerm.trim() || undefined,
      sdiStatus: this.sdiStatusFilter || undefined,
      dateFrom: this.dateFrom || undefined,
      dateTo: this.dateTo || undefined,
      sortBy: this.sortBy,
      sortDescending: this.sortDescending
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: result => {
        this.totalCount = result.totalCount;
        const lastPage = Math.max(1, Math.ceil(this.totalCount / this.pageSize));
        if (this.currentPage > lastPage) {
          this.currentPage = lastPage;
          this.loadCreditNotes();
          return;
        }

        this.creditNotes = result.items;
        this.loading = false;
      },
      error: error => {
        this.errorMessage = this.describeError(error);
        this.loading = false;
      }
    });
  }

  goToPage(page: number): void {
    const lastPage = Math.max(1, Math.ceil(this.totalCount / this.pageSize));
    if (!Number.isInteger(page) || page < 1 || page > lastPage) {
      return;
    }
    this.currentPage = page;
    this.loadCreditNotes();
  }

  onPageSizeChange(pageSize: number): void {
    this.pageSize = pageSize;
    this.currentPage = 1;
    this.loadCreditNotes();
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.loadCreditNotes();
  }

  onSortChange(sort: SortChange): void {
    this.sortBy = sort.sortBy;
    this.sortDescending = sort.sortDescending;
    this.currentPage = 1;
    this.loadCreditNotes();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.sdiStatusFilter = '';
    this.dateFrom = '';
    this.dateTo = '';
    this.currentPage = 1;
    this.loadCreditNotes();
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      NotTransmitted: 'Non trasmessa',
      Pending: 'In coda',
      Transmitted: 'Trasmessa',
      Accepted: 'Accettata'
    };
    return labels[status] ?? status;
  }

  statusClass(status: string): string {
    const classes: Record<string, string> = {
      NotTransmitted: 'bg-slate-100 text-slate-700',
      Pending: 'bg-amber-100 text-amber-800',
      Transmitted: 'bg-blue-100 text-blue-800',
      Accepted: 'bg-green-100 text-green-800'
    };
    return classes[status] ?? 'bg-slate-100 text-slate-700';
  }

  reasonLabel(reason: string | null): string {
    const labels: Record<string, string> = {
      GoodsReturn: 'Reso merce',
      PriceAdjustment: 'Rettifica prezzo',
      CommercialAllowance: 'Sconto commerciale',
      FullCancellation: 'Storno totale'
    };
    return reason ? labels[reason] ?? reason : '—';
  }

  openCreditNote(id: string): void {
    void this.router.navigate(['/fatturazione/nota-credito', id]);
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (typeof error.error === 'string' && error.error.trim()) {
        return error.error;
      }
      if (error.error && typeof error.error === 'object' &&
          'detail' in error.error && typeof error.error.detail === 'string') {
        return error.error.detail;
      }
    }
    return 'Impossibile caricare le note di credito.';
  }
}
