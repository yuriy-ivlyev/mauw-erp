import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { ProductService } from '../../../services/product.service';
import { ProductMatrixModalComponent, MatrixSelection } from './product-matrix-modal.component';
import { ProductParentDto, ProductMatrixDto } from '../../../models/product.model';
import { OrderFulfillmentResult } from '../../../models/order.model';
import { CassaSessionService, CartItem, CashDiscount, CassaContact, CassaPreviewLine, CassaPreviewState, PausedSessionSummary, CassaEmissionItem } from '../../../services/cassa-session.service';
import { DiscountDialogComponent } from './discount-dialog.component';
import { PriceList } from '../../../models/price-list.model';
import { PriceListService, priceError } from '../../../services/price-list.service';
import { AddActionButtonComponent } from '../../../shared/add-action-button/add-action-button.component';

interface BarcodeVariant {
  barcode: string;
  variantId: string;
  productId: string;
  productName: string;
  size: string;
  color: string;
  unitNetPrice: number;
  vatRate: number;
  quantityAvailable: number;
  weightGrams?: number | null;
}

interface PageResponse<T> {
  items: T[];
  totalCount: number;
}

@Component({
  selector: 'app-banco-cassa',
  standalone: true,
  imports: [CommonModule, FormsModule, ProductMatrixModalComponent, DiscountDialogComponent, AddActionButtonComponent],
  template: `
<!-- ===== MODALI ===== -->

<!-- Sconti della riga -->
<app-discount-dialog
  *ngIf="discountItem as target"
  [item]="target"
  [line]="previewLine(discountIndex!)"
  (applied)="onDiscountApplied($event)"
  (closed)="closeDiscount()">
</app-discount-dialog>

<!-- Matrix modal overlay -->
<app-product-matrix-modal
  *ngIf="matrixProduct"
  [matrix]="matrixProduct"
  (cancel)="closeMatrix()"
  (confirmed)="onMatrixConfirmed($event)">
</app-product-matrix-modal>

<!-- Conferma svuota carrello -->
<div *ngIf="showClearCartConfirm"
  class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
    <h2 class="text-lg font-bold text-gray-800 mb-2">Svuota carrello?</h2>
    <p class="text-sm text-gray-500 mb-6">Tutti gli articoli verranno rimossi. L'operazione non è reversibile.</p>
    <div class="flex gap-3 justify-end">
      <button (click)="showClearCartConfirm = false" class="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition">Annulla</button>
      <button (click)="confirmClearCart()" class="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition">Svuota</button>
    </div>
  </div>
</div>

<!-- Sessione sospesa con successo -->
<div *ngIf="showSuspendSuccess"
  class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
    <div class="text-center mb-4">
      <div class="text-5xl mb-3">⏸️</div>
      <h2 class="text-xl font-bold text-gray-800">Sessione sospesa</h2>
      <p class="text-sm text-gray-500 mt-1">Comunica questo codice all'operatore che dovrà riprendere la sessione</p>
    </div>
    <div class="bg-blue-50 border-2 border-blue-300 rounded-xl p-4 text-center mb-6">
      <div class="text-xs text-blue-500 uppercase font-semibold mb-1">Codice sessione</div>
      <div class="text-3xl font-mono font-bold text-blue-700 tracking-widest">{{ currentSessionCode }}</div>
    </div>
    <button (click)="closeSuspendSuccess()" class="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition">Chiudi</button>
  </div>
</div>

<!-- Modale riprendi sessione -->
<div *ngIf="showResumeModal"
  class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6">
    <h2 class="text-lg font-bold text-gray-800 mb-1">Riprendi sessione</h2>
    <p class="text-sm text-gray-500 mb-4">Seleziona una sessione sospesa da riprendere su questo terminale.</p>
    <div *ngIf="loadingPausedSessions" class="text-center py-8 text-gray-400">Caricamento...</div>
    <div *ngIf="!loadingPausedSessions && pausedSessions.length === 0" class="text-center py-8 text-gray-400">
      <div class="text-3xl mb-2">🔍</div>
      <p class="text-sm">Nessuna sessione sospesa trovata</p>
    </div>
    <div *ngIf="!loadingPausedSessions && pausedSessions.length > 0" class="space-y-2 max-h-72 overflow-y-auto mb-4">
      <div *ngFor="let s of pausedSessions"
        class="border rounded-xl px-4 py-3 flex items-center justify-between hover:bg-blue-50 transition">
        <div>
          <div class="font-mono font-bold text-blue-700 text-sm">{{ s.sessionCode }}</div>
          <div class="text-xs text-gray-500 mt-0.5">
            {{ s.contactName ?? 'Nessun cliente' }} · {{ s.cartItemCount }} articoli ·
            {{ s.updatedAt | date:'dd/MM HH:mm' }}
          </div>
        </div>
        <button (click)="doResumeSession(s)"
          [disabled]="resumeLoading"
          class="ml-4 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg transition">
          {{ resumeLoading ? '...' : '▶ Riprendi' }}
        </button>
      </div>
    </div>
    <button (click)="showResumeModal = false" class="w-full px-4 py-2 text-sm text-gray-500 hover:bg-gray-100 rounded-lg transition">Chiudi</button>
  </div>
</div>

<!-- Conferma termina sessione -->
<div *ngIf="showTerminateConfirm"
  class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
    <h2 class="text-lg font-bold text-gray-800 mb-2">Terminare la sessione?</h2>
    <p class="text-sm text-gray-500 mb-6">Il carrello verrà svuotato e la sessione non sarà più recuperabile da nessun terminale.</p>
    <div class="flex gap-3 justify-end">
      <button (click)="showTerminateConfirm = false" [disabled]="terminateLoading" class="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition">Annulla</button>
      <button (click)="doTerminateSession()" [disabled]="terminateLoading"
        class="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold rounded-lg transition">
        {{ terminateLoading ? '...' : 'Termina' }}
      </button>
    </div>
  </div>
</div>

<!-- ===== LAYOUT PRINCIPALE ===== -->
<div [attr.inert]="generating ? '' : null" [attr.aria-busy]="!!generating"
  class="flex flex-col h-[calc(100vh-7rem)] bg-gray-100 overflow-hidden">

  <!-- Barra sessione -->
  <div class="bg-white border-b px-4 py-2 flex items-center justify-between flex-shrink-0">
    <div class="flex items-center gap-2">
      <span class="text-xs text-gray-400 font-medium uppercase tracking-wide">Sessione:</span>
      <span *ngIf="currentSessionCode" class="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">{{ currentSessionCode }}</span>
      <span *ngIf="!currentSessionCode" class="text-xs text-gray-400 italic">non salvata</span>
    </div>
    <div class="bg-blue-50 px-4 py-2 text-sm flex flex-wrap gap-3 items-center">
      <label>Listino <select aria-label="Listino vendita" [ngModel]="selectedPriceListId"
        (ngModelChange)="sessionService.setPriceList($event)" class="border rounded p-1">
        <option [ngValue]="null">Predefinito cliente / prezzo base</option>
        <option *ngFor="let list of priceLists" [value]="list.id" [disabled]="!list.isActive">{{ list.name }}{{ list.isActive ? '' : ' (inattivo)' }}</option>
      </select></label>
      <span *ngIf="pricingPending">Aggiornamento prezzi…</span>
      <span *ngIf="pricingError" role="alert" class="text-red-700">{{ pricingError }}</span>
    </div>
    <div class="flex items-center gap-2">
      <button (click)="openResumeModal()"
        class="px-3 py-1.5 text-xs font-semibold text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition flex items-center gap-1">
        ▶ Riprendi sessione
      </button>
      <button (click)="suspendSession()"
        [disabled]="cart.length === 0 || !selectedContact || suspendLoading"
        [title]="!selectedContact ? 'Seleziona un cliente per sospendere' : ''"
        class="px-3 py-1.5 text-xs font-semibold text-yellow-700 border border-yellow-300 bg-yellow-50 hover:bg-yellow-100 disabled:opacity-40 rounded-lg transition flex items-center gap-1">
        {{ suspendLoading ? '...' : '⏸ Sospendi' }}
      </button>
      <button (click)="showTerminateConfirm = true"
        class="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition flex items-center gap-1">
        🔴 Termina sessione
      </button>
    </div>
  </div>

  <div class="flex flex-1 overflow-hidden">

  <!-- ===== LEFT: Cliente + Scanner + Ricerca ===== -->
  <div class="w-80 flex flex-col bg-white border-r shadow-sm flex-shrink-0 overflow-hidden">

    <!-- 1. CLIENTE OBBLIGATORIO -->
    <div class="p-4 border-b" [class.bg-green-50]="selectedContact" [class.bg-orange-50]="!selectedContact">
      <label class="block text-xs font-semibold uppercase tracking-wide mb-1"
        [class.text-orange-600]="!selectedContact" [class.text-green-700]="selectedContact">
        {{ selectedContact ? '✓ Cliente selezionato' : '⚠️ Seleziona Cliente (obbligatorio)' }}
      </label>
      <input [(ngModel)]="contactSearch" (input)="onContactSearch()"
        type="text"
        [placeholder]="selectedContact ? selectedContact.businessName : 'Cerca cliente o azienda...'"
        class="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none"
        [class.border-green-400]="selectedContact"
        [class.border-orange-400]="!selectedContact"
        [class.bg-white]="true" />
      <div *ngIf="contactResults.length > 0"
        class="mt-1 max-h-40 overflow-y-auto border border-gray-200 rounded-lg divide-y shadow-sm bg-white z-20 relative">
        <div *ngFor="let c of contactResults"
          class="px-3 py-2 hover:bg-blue-50 cursor-pointer"
          (click)="selectContact(c)">
          <div class="text-sm font-medium">{{ c.businessName }}</div>
          <div class="text-xs text-gray-500">P.IVA: {{ c.vatNumber }}</div>
        </div>
      </div>
      <div *ngIf="selectedContact" class="mt-2 flex items-center justify-between">
        <div>
          <div class="text-xs font-semibold text-green-800">{{ selectedContact.businessName }}</div>
          <div *ngIf="selectedContact.vatNumber" class="text-xs text-green-600 font-mono">P.IVA: {{ selectedContact.vatNumber }}</div>
        </div>
        <button (click)="clearContact()" class="text-green-400 hover:text-red-500 text-lg leading-none transition">&times;</button>
      </div>
    </div>

    <!-- 2. SCANNER + RICERCA (disabilitati senza cliente) -->
    <div class="p-4 border-b bg-gray-50 flex-1 overflow-y-auto min-h-0" [class.opacity-40]="!selectedContact" [class.pointer-events-none]="!selectedContact">
      <h2 class="text-sm font-bold text-gray-700 mb-3">📦 Aggiungi Articolo</h2>

      <!-- Barcode scanner -->
      <div class="mb-4">
        <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Scansiona Barcode</label>
        <div class="relative">
          <input #barcodeInputEl
            [(ngModel)]="barcodeInput_value"
            (keydown.enter)="lookupBarcode()"
            (input)="onBarcodeInput()"
            type="text"
            placeholder="Barcode / codice..."
            class="w-full pl-9 pr-3 py-2.5 border-2 rounded-lg text-sm focus:outline-none focus:border-blue-500 font-mono"
            [class.border-red-400]="barcodeError"
            [class.border-gray-200]="!barcodeError" />
          <svg class="absolute left-2.5 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
              d="M12 4v1m6 11h2m-6 0h-2m0 0H8m4 0v1m-4 0H6m0 0H4m2 0V9m0 0H4m2 0v1M8 4h1m4 0h1m4 0h1M4 4h1"/>
          </svg>
        </div>
        <p *ngIf="barcodeError" class="text-red-500 text-xs mt-1">{{ barcodeError }}</p>
        <app-add-action-button class="mt-2" [label]="lookingUp ? 'Ricerca barcode in corso' : 'Aggiungi da barcode'"
          [disabled]="!barcodeInput_value || lookingUp" (activated)="lookupBarcode()">
        </app-add-action-button>
      </div>

      <div class="relative flex items-center mb-4">
        <div class="flex-grow border-t border-gray-200"></div>
        <span class="mx-3 text-xs text-gray-400 font-medium">oppure cerca modello</span>
        <div class="flex-grow border-t border-gray-200"></div>
      </div>

      <!-- Product PARENT search -->
      <div>
        <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Cerca per Nome / Codice Fornitore</label>
        <input [(ngModel)]="productSearch" (input)="onProductSearch()"
          type="text" placeholder="Es. AB26W220 o nome articolo..."
          class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500" />

        <div *ngIf="parentResults.length > 0"
          class="mt-2 max-h-56 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 shadow-sm bg-white">
          <div *ngFor="let p of parentResults"
            class="px-3 py-2.5 hover:bg-blue-50 cursor-pointer transition"
            (click)="onParentProductClick(p)">
            <div class="font-medium text-sm text-gray-800 truncate">{{ p.name }}</div>
            <div class="flex gap-2 mt-0.5 items-center">
              <span class="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-mono">{{ p.supplierCode }}</span>
              <span *ngIf="p.hasVariants" class="text-xs bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded">Taglia/Colore</span>
              <span *ngIf="!p.hasVariants" class="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">Unico</span>
              <span class="text-xs text-gray-400 ml-auto">{{ p.variantCount }} var.</span>
            </div>
          </div>
        </div>
        <p *ngIf="searchDone && parentResults.length === 0 && productSearch" class="text-xs text-gray-400 mt-2 text-center">
          Nessun risultato
        </p>
      </div>
    </div>

    <!-- 3. N° DOCUMENTO -->
    <div class="p-4">
      <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">N° Documento</label>
      <input [(ngModel)]="documentNumber" (ngModelChange)="sessionService.setDocumentNumber($event)" type="text" placeholder="Autogenerato se vuoto"
        class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500" />
    </div>
  </div>

  <!-- ===== CENTER: Cart ===== -->
  <div class="flex-1 flex flex-col overflow-hidden">
    <div class="px-6 py-4 bg-white border-b flex items-center justify-between">
      <h1 class="text-xl font-bold text-gray-800">🛒 Banco / Cassa Showroom</h1>
      <button *ngIf="cart.length > 0" (click)="showClearCartConfirm = true"
        class="text-xs text-red-600 hover:text-white hover:bg-red-600 font-medium border border-red-400 hover:border-red-600 px-3 py-1 rounded transition">
        Svuota carrello
      </button>
    </div>

    <!-- Cart items -->
    <div class="flex-1 overflow-y-auto p-6 min-h-0">
      <div *ngIf="cart.length === 0" class="flex flex-col items-center justify-center h-full text-gray-400">
        <div class="text-6xl mb-4">🛍️</div>
        <p class="text-lg font-medium">Carrello vuoto</p>
        <p class="text-sm mt-1">Scansiona un barcode o cerca un articolo</p>
      </div>

      <div *ngIf="cart.length > 0" class="space-y-1">
        <div *ngFor="let item of cart; let i = index; trackBy: trackCartItem"
          class="bg-white rounded-xl border border-gray-100 shadow-sm px-3 py-2 flex items-center gap-3"
          data-testid="cart-row">
          <!-- Product info -->
          <div class="flex-1 min-w-0">
            <div class="font-semibold text-gray-800 truncate">{{ item.productName }}</div>
            <div class="flex gap-2 mt-0.5 flex-wrap">
              <span *ngIf="item.color" class="text-xs bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">{{ item.color }}</span>
              <span *ngIf="item.size" class="text-xs bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">{{ item.size }}</span>
              <span class="text-xs text-gray-400 font-mono">{{ item.barcode }}</span>
              <span [class]="'text-xs px-1.5 py-0.5 rounded font-semibold ' + (item.maxQuantity > item.quantity ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500')">
                Disp: {{ item.maxQuantity }} pz
              </span>
            </div>
          </div>

          <!-- Unit price -->
          <select *ngIf="item.vatRate === 0" [(ngModel)]="item.natureCode"
            (ngModelChange)="syncToService()" aria-label="Natura IVA obbligatoria"
            class="border rounded text-xs w-20">
            <option [ngValue]="null">Natura IVA</option>
            <option *ngFor="let code of natureCodes" [value]="code">{{ code }}</option>
          </select>
          <div class="text-right w-40 flex-shrink-0">
            <div class="text-xs text-gray-400">Prezzo netto</div>
            <ng-container *ngIf="discountedPrice(i) !== null; else plainPrice">
              <div class="flex items-baseline justify-end gap-2 whitespace-nowrap">
                <span class="text-xs text-red-600 line-through" data-testid="old-price">{{ item.unitNetPrice | number:'1.2-8' }} €</span>
                <span class="text-sm font-bold text-green-700" data-testid="new-price">{{ discountedPrice(i) | number:'1.2-8' }} €</span>
              </div>
            </ng-container>
            <ng-template #plainPrice>
              <div class="text-sm font-medium" data-testid="plain-price">{{ item.unitNetPrice | number:'1.2-8' }} €</div>
            </ng-template>
            <div class="mt-1 flex items-center justify-end gap-1.5">
              <span *ngIf="appliedPercent(i) > 0" class="text-xs font-medium text-green-700" data-testid="discount-badge">
                −{{ appliedPercent(i) | number:'1.0-2' }}%
              </span>
              <button *ngIf="!item.isCustomerReturn" type="button" (click)="openDiscount(i)"
                aria-label="Sconti riga" title="Sconti riga" data-testid="discount-button"
                [class]="'w-7 h-7 rounded-full border flex items-center justify-center transition ' +
                  (item.cashDiscount ? 'border-green-500 bg-green-50 text-green-700'
                    : appliedPercent(i) > 0 ? 'border-blue-300 bg-blue-50 text-blue-600'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-100')">
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" class="h-4 w-4" fill="none"
                  stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <circle cx="7.5" cy="7.5" r="2.5" /><circle cx="16.5" cy="16.5" r="2.5" /><path d="M18 6 6 18" />
                </svg>
              </button>
            </div>
          </div>

          <!-- Quantity controls -->
          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button (click)="decreaseQty(i)"
              class="w-7 h-7 rounded-full border border-gray-200 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-sm transition">
              –
            </button>
            <span class="w-8 text-center font-bold text-gray-800">{{ item.quantity }}</span>
            <button (click)="increaseQty(i)"
              [disabled]="item.quantity >= item.maxQuantity"
              class="w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 flex items-center justify-center text-white font-bold text-sm transition">
              +
            </button>
          </div>

          <!-- Line total (calculated by the backend) -->
          <div class="text-right w-24 flex-shrink-0">
            <div class="text-xs text-gray-400">Imponibile riga</div>
            <div class="font-bold text-gray-800">
              {{ lineNetTotal(i) !== null ? ((lineNetTotal(i) | number:'1.2-2') + ' €') : '–' }}
            </div>
          </div>

          <!-- Remove -->
          <button type="button" (click)="removeItem(i)" aria-label="Rimuovi riga" title="Rimuovi riga"
            data-testid="remove-item"
            class="text-red-600 hover:text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded p-1 transition text-xl leading-none flex-shrink-0">
            &times;
          </button>
        </div>
      </div>
    </div>

    <!-- Totals + Actions -->
    <div *ngIf="cart.length > 0" class="bg-white border-t px-4 py-2.5 flex-shrink-0">
      <div class="flex items-center justify-between gap-4">

        <!-- Totals: calculated by the backend -->
        <div class="flex items-center gap-5 divide-x divide-gray-200">
          <div class="text-right pr-5">
            <div class="text-[10px] text-gray-400 uppercase tracking-wide font-medium">Imponibile</div>
            <div class="text-sm font-semibold text-gray-700">{{ preview.data ? ((preview.data.totalTaxable | number:'1.2-2') + ' €') : '–' }}</div>
          </div>
          <div class="text-right pr-5">
            <div class="text-[10px] text-gray-400 uppercase tracking-wide font-medium">IVA</div>
            <div class="text-sm font-semibold text-gray-500">{{ preview.data ? ((preview.data.totalVat | number:'1.2-2') + ' €') : '–' }}</div>
          </div>
          <div class="text-right pr-5">
            <div class="text-[10px] text-gray-400 uppercase tracking-wide font-medium">Totale documento</div>
            <div class="text-base font-extrabold text-blue-700">{{ preview.data ? ((preview.data.totalGross | number:'1.2-2') + ' €') : '–' }}</div>
          </div>
          <div class="text-right">
            <div class="text-[10px] text-gray-400 uppercase tracking-wide font-medium">Peso</div>
            <div class="text-sm font-medium text-gray-400">{{ weightKg | number:'1.2-2' }} kg</div>
          </div>
        </div>
        <div *ngIf="pricingPending || preview.error || pricingError" class="text-xs max-w-xs"
          [class.text-gray-500]="pricingPending && !preview.error && !pricingError"
          [class.text-red-600]="!!preview.error || !!pricingError" role="status">
          <span *ngIf="pricingPending && !preview.error && !pricingError">Calcolo totali in corso…</span>
          <span *ngIf="preview.error || pricingError" role="alert">{{ preview.error || pricingError }}</span>
        </div>

        <!-- Action buttons: aligned right -->
        <div class="flex gap-2 flex-shrink-0 ml-auto">
          <select [(ngModel)]="paymentMethod" [disabled]="!!generating"
            aria-label="Metodo di pagamento"
            class="px-2 py-2 border border-gray-300 rounded-lg bg-white text-sm">
            <option value="Contanti">Contanti</option>
            <option value="Carta">Carta</option>
            <option value="Bonifico">Bonifico</option>
          </select>
          <button (click)="finalizeCashSale()"
            [disabled]="!selectedContact || generating || !sessionService.canSubmit"
            class="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-sm font-semibold rounded-lg shadow transition flex items-center gap-1.5">
            <span>💶</span>
            <span>{{ generating === 'cash-sale' ? '...' : 'Vendita + ricevuta' }}</span>
          </button>
          <button (click)="generateDocument('ddt')"
            [disabled]="!selectedContact || generating || !sessionService.canSubmit"
            class="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white text-sm font-semibold rounded-lg shadow transition flex items-center gap-1.5">
            <span>🚚</span>
            <span>{{ generating === 'ddt' ? '...' : 'DDT' }}</span>
          </button>
          <button (click)="generateDocument('invoice')"
            [disabled]="!selectedContact || generating || !sessionService.canSubmit"
            class="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-sm font-semibold rounded-lg shadow transition flex items-center gap-1.5">
            <span>🧾</span>
            <span>{{ generating === 'invoice' ? '...' : 'Fattura' }}</span>
          </button>
        </div>
      </div>
      <p *ngIf="!selectedContact" class="text-[11px] text-orange-500 mt-1">⚠️ Seleziona un cliente per procedere</p>
      <p *ngIf="generateError" class="text-[11px] text-red-500 mt-1">{{ generateError }}</p>
    </div>
  </div>

  </div><!-- /flex row -->
</div><!-- /flex-col outer -->
  `
})
export class BancoCassaComponent implements OnInit, OnDestroy {
  readonly natureCodes = ['N1', 'N2.1', 'N2.2', 'N3.1', 'N3.2', 'N3.3', 'N3.4', 'N3.5', 'N3.6',
    'N4', 'N5', 'N6.1', 'N6.2', 'N6.3', 'N6.4', 'N6.5', 'N6.6', 'N6.7', 'N6.8', 'N6.9', 'N7'];
  // Barcode
  barcodeInput_value = '';
  barcodeError: string | null = null;
  lookingUp = false;

  // Product PARENT search
  productSearch = '';
  parentResults: ProductParentDto[] = [];
  searchDone = false;
  private searchTimer: any;

  // Matrix modal
  matrixProduct: ProductMatrixDto | null = null;
  matrixLoading = false;

  // Contact
  contactSearch = '';
  contactResults: CassaContact[] = [];
  selectedContact: CassaContact | null = null;
  private contactTimer: any;

  // Document
  documentNumber = '';
  paymentMethod = 'Contanti';

  // Cart
  cart: CartItem[] = [];

  // Default warehouse
  private defaultWarehouseId: string | null = null;

  // Generation
  generating: 'cash-sale' | 'ddt' | 'invoice' | null = null;
  generateError: string | null = null;
  private completedCashOrderIdForInvoice: string | null = null;

  // Session management
  currentSessionCode: string | null = null;
  showSuspendSuccess = false;
  showResumeModal = false;
  showTerminateConfirm = false;
  showClearCartConfirm = false;
  pausedSessions: PausedSessionSummary[] = [];
  loadingPausedSessions = false;
  suspendLoading = false;
  terminateLoading = false;
  resumeLoading = false;

  preview: CassaPreviewState = { data: null, error: null };
  private previewSub?: Subscription;
  private stateSub?: Subscription;
  private pricingSub?: Subscription;
  priceLists: PriceList[] = [];
  selectedPriceListId: string | null = null;
  pricingPending = false;
  pricingError: string | null = null;

  discountIndex: number | null = null;

  get weightKg(): number {
    const weightG = this.cart.reduce((s, i) => s + (i.weightGrams ?? 0) * i.quantity, 0);
    return weightG / 1000;
  }

  previewLine(index: number): CassaPreviewLine | null {
    const lines = this.preview.data?.lines;
    return lines && lines.length === this.cart.length ? lines[index] : null;
  }

  lineNetTotal(index: number): number | null {
    return this.previewLine(index)?.lineNetTotal ?? null;
  }

  /** Prezzo unitario dopo gli sconti, calcolato dal backend; null se la riga non e scontata. */
  discountedPrice(index: number): number | null {
    const line = this.previewLine(index);
    if (line) return line.discountPercent > 0 ? line.discountedUnitPrice ?? null : null;
    const item = this.cart[index];
    return !item.cashDiscount && (item.discountPercent ?? 0) > 0 ? item.agreedUnitNetPrice ?? null : null;
  }

  appliedPercent(index: number): number {
    return this.previewLine(index)?.discountPercent ?? this.cart[index].discountPercent ?? 0;
  }

  get discountItem(): CartItem | null {
    return this.discountIndex === null ? null : this.cart[this.discountIndex] ?? null;
  }

  openDiscount(index: number): void {
    this.discountIndex = index;
  }

  closeDiscount(): void {
    this.discountIndex = null;
  }

  onDiscountApplied(discount: CashDiscount | null): void {
    const item = this.discountItem;
    if (item) item.cashDiscount = discount;
    this.discountIndex = null;
    this.syncToService();
  }

  constructor(
    private api: ApiService,
    private productService: ProductService,
    private router: Router,
    private prices: PriceListService,
    protected sessionService: CassaSessionService,
    private auth: AuthService
  ) {}

  ngOnInit(): void {
    const snap = this.sessionService.snapshot;
    this.cart = snap.cart;
    this.selectedContact = snap.selectedContact;
    this.documentNumber = snap.documentNumber;
    this.currentSessionCode = snap.sessionCode;
    this.previewSub = this.sessionService.preview$.subscribe(state => this.preview = state);
    this.stateSub = this.sessionService.state$.subscribe(state => {
      this.cart = state.cart;
      this.selectedContact = state.selectedContact;
      this.selectedPriceListId = state.priceListId ?? null;
    });
    this.pricingSub = this.sessionService.pricing$.subscribe(state => {
      this.pricingPending = state.pending;
      this.pricingError = state.error;
    });
    this.prices.getAll().subscribe({
      next: lists => this.priceLists = lists,
      error: error => this.pricingError = priceError(error)
    });
    this.loadDefaultWarehouse();
  }

  ngOnDestroy(): void {
    this.previewSub?.unsubscribe();
    this.stateSub?.unsubscribe();
    this.pricingSub?.unsubscribe();
  }

  syncToService(): void {
    const { cart, selectedContact, documentNumber } = this;
    this.sessionService.setCart(cart);
    this.sessionService.setContact(selectedContact);
    this.sessionService.setDocumentNumber(documentNumber);
  }

  trackCartItem(_index: number, item: CartItem): string { return item.variantId; }

  private loadDefaultWarehouse(): void {
    this.api.get<any>('v1/warehouses?page=1&pageSize=100&isActive=true').subscribe({
      next: (res) => {
        const def = (res.items as any[]).find((w: any) => w.isDefault);
        this.defaultWarehouseId = def?.id ?? null;
      },
      error: () => {}
    });
  }

  // ── Barcode ──────────────────────────────────────────────
  onBarcodeInput(): void {
    this.barcodeError = null;
  }

  lookupBarcode(): void {
    const code = this.barcodeInput_value.trim();
    if (!code) return;
    this.barcodeError = null;
    this.lookingUp = true;
    // Use stock-aware endpoint when warehouse is known
    const url = this.defaultWarehouseId
      ? `v1/inventory/barcode/${encodeURIComponent(code)}?warehouseId=${this.defaultWarehouseId}`
      : `v1/products/barcode/${encodeURIComponent(code)}`;
    this.api.get<BarcodeVariant>(url).subscribe({
      next: (v) => {
        this.addBarcodeVariantToCart(v);
        this.barcodeInput_value = '';
        this.lookingUp = false;
      },
      error: () => {
        this.barcodeError = 'Barcode non trovato';
        this.lookingUp = false;
      }
    });
  }

  // ── Product search (parent products) ─────────────────────
  onProductSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchDone = false;
    if (!this.productSearch.trim()) { this.parentResults = []; return; }
    this.searchTimer = setTimeout(() => this.runParentSearch(), 350);
  }

  private runParentSearch(): void {
    const q = this.productSearch.trim();
    this.productService.searchParents(q, 20).subscribe({
      next: (res) => { this.parentResults = res; this.searchDone = true; },
      error: () => { this.parentResults = []; this.searchDone = true; }
    });
  }

  onParentProductClick(p: ProductParentDto): void {
    this.productSearch = '';
    this.parentResults = [];
    this.barcodeError = null;

    if (!p.hasVariants) {
      // Single-variant product: load matrix to get the single cell and add directly
      this.matrixLoading = true;
      this.productService.getProductMatrix(p.productId, this.defaultWarehouseId ?? undefined).subscribe({
        next: (matrix) => {
          this.matrixLoading = false;
          if (matrix.cells.length > 0) {
            const cell = matrix.cells[0];
            this.addBarcodeVariantToCart({
              barcode: cell.barcode,
              variantId: cell.variantId,
              productId: p.productId,
              productName: p.name,
              size: '',
              color: '',
              unitNetPrice: cell.unitNetPrice,
              vatRate: cell.vatRate,
              quantityAvailable: cell.availableStock
            });
          }
        },
        error: () => { this.matrixLoading = false; }
      });
    } else {
      // Product with variants: open matrix modal
      this.matrixLoading = true;
      this.productService.getProductMatrix(p.productId, this.defaultWarehouseId ?? undefined).subscribe({
        next: (matrix) => {
          this.matrixLoading = false;
          this.matrixProduct = matrix;
        },
        error: () => { this.matrixLoading = false; }
      });
    }
  }

  closeMatrix(): void {
    this.matrixProduct = null;
  }

  onMatrixConfirmed(selections: MatrixSelection[]): void {
    this.matrixProduct = null;
    for (const s of selections) {
      this.addBarcodeVariantToCart({
        barcode: s.barcode,
        variantId: s.variantId,
        productId: '',
        productName: s.productName,
        size: s.sizeName ?? '',
        color: s.colorName ?? '',
        unitNetPrice: s.unitNetPrice,
        vatRate: s.vatRate,
        quantityAvailable: s.availableStock,
        weightGrams: s.weightGrams
      }, s.quantity);
    }
  }

  // ── Contact search ────────────────────────────────────────
  onContactSearch(): void {
    clearTimeout(this.contactTimer);
    if (!this.contactSearch.trim()) { this.contactResults = []; return; }
    this.contactTimer = setTimeout(() => this.runContactSearch(), 300);
  }

  private runContactSearch(): void {
    const q = this.contactSearch.trim();
    // Il listino e il calcolo prezzi richiedono un profilo cliente: agenti e fornitori non sono selezionabili.
    this.api.get<PageResponse<CassaContact>>(
      `v1/contacts?page=1&pageSize=20&isCustomer=true&search=${encodeURIComponent(q)}`).subscribe({
      next: (res) => { this.contactResults = res.items || []; },
      error: () => { this.contactResults = []; }
    });
  }

  selectContact(c: CassaContact): void {
    this.selectedContact = c;
    this.contactSearch = '';
    this.contactResults = [];
    this.syncToService();
  }

  clearContact(): void {
    this.selectedContact = null;
    this.contactSearch = '';
    this.syncToService();
  }

  // ── Cart ──────────────────────────────────────────────────
  addBarcodeVariantToCart(v: BarcodeVariant, qty = 1): void {
    const available = v.quantityAvailable ?? 9999;
    const existing = this.cart.find(i => i.variantId === v.variantId);
    if (existing) {
      const newQty = existing.quantity + qty;
      if (newQty <= existing.maxQuantity) {
        existing.quantity = newQty;
      } else {
        this.barcodeError = `Giacenza esaurita (max ${existing.maxQuantity} pz disponibili)`;
      }
    } else {
      if (available <= 0 && qty > 0) {
        this.barcodeError = `⚠️ Giacenza esaurita – ${v.productName}`;
        return;
      }
      const item: CartItem = {
        ...v,
        quantity: qty,
        maxQuantity: Math.max(available, qty)
      };
      this.cart.push(item);
    }
    this.productSearch = '';
    this.parentResults = [];
    this.syncToService();
  }

  /** @deprecated use addBarcodeVariantToCart */
  addVariantToCart(v: BarcodeVariant): void {
    this.addBarcodeVariantToCart(v);
  }

  increaseQty(i: number): void {
    const item = this.cart[i];
    if (item.quantity >= item.maxQuantity) {
      this.generateError = `Giacenza massima raggiunta per "${item.productName}" (${item.maxQuantity} pz)`;
      return;
    }
    item.quantity++;
    this.syncToService();
  }

  decreaseQty(i: number): void {
    if (this.cart[i].quantity <= 1) { this.removeItem(i); return; }
    this.cart[i].quantity--;
    this.syncToService();
  }

  removeItem(i: number): void {
    this.cart.splice(i, 1);
    this.syncToService();
  }

  confirmClearCart(): void {
    this.cart = [];
    this.showClearCartConfirm = false;
    this.syncToService();
  }

  finalizeCashSale(): void {
    if (this.generating || !this.selectedContact || this.cart.length === 0) return;
    if (!this.sessionService.canSubmit) {
      this.generateError = this.pricingError ?? 'Attendere prezzi e anteprima fiscale validi.';
      return;
    }

    this.generating = 'cash-sale';
    this.generateError = null;
    this.sessionService.prepareEmission().subscribe({
      next: () => {
        const orderId = this.sessionService.snapshot.sessionId;
        if (!orderId) {
          this.generateError = 'La sessione cassa non è stata salvata correttamente.';
          this.generating = null;
          return;
        }

        this.api.post<OrderFulfillmentResult>(
          `v1/orders/${orderId}/finalize-cash-sale`,
          { paymentMethod: this.paymentMethod, transactionDetails: null }
        ).subscribe({
          next: result => {
            this.clearCashSaleSession();
            this.downloadCashReceipt(result);
          },
          error: error => {
            this.generateError = priceError(error);
            this.generating = null;
          }
        });
      },
      error: error => {
        this.generateError = error instanceof Error && !(error instanceof HttpErrorResponse)
          ? error.message
          : priceError(error);
        this.generating = null;
      }
    });
  }

  private clearCashSaleSession(): void {
    this.generating = null;
    this.sessionService.clearSession();
    this.cart = [];
    this.selectedContact = null;
    this.documentNumber = '';
    this.currentSessionCode = null;
  }

  private downloadCashReceipt(result: OrderFulfillmentResult): void {
    try {
      const binary = atob(result.documentBytes);
      const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
      const blob = new Blob([bytes], { type: result.contentType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.documentFileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.generateError = 'Vendita completata, ma non è stato possibile scaricare la ricevuta.';
    }
  }

  // ── Document generation ───────────────────────────────────
  generateDocument(type: 'ddt' | 'invoice'): void {
    if (this.generating || !this.selectedContact || this.cart.length === 0) return;
    if (!this.sessionService.canSubmit) {
      this.generateError = this.pricingError ?? 'Attendere prezzi e anteprima fiscale validi.';
      return;
    }
    this.generating = type;
    this.generateError = null;

    if (type === 'invoice' && this.completedCashOrderIdForInvoice) {
      this.generateInvoiceFromCompletedCashOrder(this.completedCashOrderIdForInvoice);
      return;
    }

    this.sessionService.prepareEmission().subscribe({
      next: saved => {
        this.currentSessionCode = this.sessionService.snapshot.sessionCode;
        if (type === 'invoice') {
          const orderId = this.sessionService.snapshot.sessionId;
          if (!orderId) {
            this.generateError = 'La sessione cassa non è stata salvata correttamente.';
            this.generating = null;
            return;
          }

          this.api.post<OrderFulfillmentResult>(
            `v1/orders/${orderId}/finalize-cash-sale`,
            { paymentMethod: this.paymentMethod, transactionDetails: null }
          ).subscribe({
            next: () => {
              this.completedCashOrderIdForInvoice = orderId;
              this.generateInvoiceFromCompletedCashOrder(orderId);
            },
            error: error => {
              this.generateError = priceError(error);
              this.generating = null;
            }
          });
          return;
        }

        const body = {
          contactId: saved.contactId,
          ddtNumber: saved.documentNumber || undefined
        };
        this.api.post<{ id: string }>('v1/ddts', body).subscribe({
          next: document => this.addItemsAndNavigate('ddt', document.id, saved.items),
          error: error => { this.generateError = priceError(error); this.generating = null; }
        });
      },
      error: (error: unknown) => {
        this.generateError = error instanceof Error && !(error instanceof HttpErrorResponse)
          ? error.message : priceError(error);
        this.generating = null;
      }
    });
  }

  private addItemsAndNavigate(type: 'ddt', docId: string, requests: CassaEmissionItem[]): void {
    const endpoint = `v1/ddts/${docId}/items`;

    const sendNext = (idx: number) => {
      if (idx >= requests.length) {
        // Record ShowroomSale movements on WH-CENTRALE
        this.recordStockMovements(docId, type);
        return;
      }
      this.api.post<any>(endpoint, requests[idx]).subscribe({
        next: () => sendNext(idx + 1),
        error: (e) => { this.generateError = `Errore articolo ${idx + 1}: ${e?.error ?? 'sconosciuto'}`; this.generating = null; }
      });
    };
    sendNext(0);
  }

  private recordStockMovements(docRef: string, type: 'ddt'): void {
    if (!this.defaultWarehouseId) {
      this.finalizeAfterGeneration(type);
      return;
    }
    const cartSnapshot = [...this.cart];
    const sendMovement = (idx: number) => {
      if (idx >= cartSnapshot.length) {
        this.finalizeAfterGeneration(type);
        return;
      }
      const item = cartSnapshot[idx];
      const body = {
        warehouseId: this.defaultWarehouseId,
        productVariantId: item.variantId,
        reason: 2, // ShowroomSale
        quantity: -item.quantity, // uscita
        documentReference: docRef,
        notes: `Vendita cassa – ${type === 'ddt' ? 'DDT' : 'Fattura'}`
      };
      this.api.post<any>('v1/inventory/movements', body).subscribe({
        next: () => sendMovement(idx + 1),
        error: () => sendMovement(idx + 1) // non blocca: log solo in console
      });
    };
    sendMovement(0);
  }

  private generateInvoiceFromCompletedCashOrder(orderId: string): void {
    this.api.post<{ id: string }>(`v1/invoices/from-order/${orderId}`, {}).subscribe({
      next: () => {
        this.completedCashOrderIdForInvoice = null;
        this.finalizeAfterGeneration('invoice');
      },
      error: error => {
        this.generateError = `Vendita completata, ma fattura non generata: ${priceError(error)}`;
        this.generating = null;
      }
    });
  }

  private finalizeAfterGeneration(type: 'ddt' | 'invoice'): void {
    this.generating = null;
    this.sessionService.clearSession();
    this.cart = [];
    this.documentNumber = '';
    this.currentSessionCode = null;
    this.router.navigate([this.destinationAfterGeneration(type)]);
  }

  // La lista DDT non e accessibile al ruolo Sales: viene reindirizzato all'elenco ordini.
  private destinationAfterGeneration(type: 'ddt' | 'invoice'): string {
    if (type === 'invoice') return '/fatturazione/fatture';
    return this.auth.hasRole('Admin') || this.auth.hasRole('Warehouse') ? '/ddt/elenco' : '/ordini/elenco';
  }

  // ── Session management ─────────────────────────────────────
  suspendSession(): void {
    if (this.cart.length === 0 || !this.selectedContact) return;
    if (!this.sessionService.canSubmit) {
      this.generateError = this.pricingError ?? 'Attendere prezzi e anteprima fiscale validi.';
      return;
    }
    this.suspendLoading = true;

    this.sessionService.createOrPauseSession().subscribe({
      next: (dto) => {
        this.sessionService.setSessionRef(dto.id, dto.sessionCode);
        this.currentSessionCode = dto.sessionCode;
        this.suspendLoading = false;
        this.showSuspendSuccess = true;
      },
      error: () => { this.suspendLoading = false; }
    });
  }

  closeSuspendSuccess(): void {
    this.showSuspendSuccess = false;
    this.sessionService.clearSession();
    this.cart = [];
    this.selectedContact = null;
    this.documentNumber = '';
    this.currentSessionCode = null;
  }

  openResumeModal(): void {
    this.showResumeModal = true;
    this.loadingPausedSessions = true;
    this.sessionService.getPausedSessions().subscribe({
      next: (list) => { this.pausedSessions = list; this.loadingPausedSessions = false; },
      error: () => { this.pausedSessions = []; this.loadingPausedSessions = false; }
    });
  }

  doResumeSession(summary: PausedSessionSummary): void {
    this.resumeLoading = true;
    const snap = this.sessionService.snapshot;
    const currentSessionId = snap.sessionId;
    const switchingSession = currentSessionId && currentSessionId !== summary.id;
    const hasNewCart = !currentSessionId && snap.cart.length > 0;

    const proceedResume = () => {
      this.sessionService.resumeSession(summary.id).subscribe({
        next: (detail) => {
          this.sessionService.applyLoadedSession(detail);
          const s = this.sessionService.snapshot;
          this.cart = s.cart;
          this.selectedContact = s.selectedContact;
          this.documentNumber = s.documentNumber;
          this.currentSessionCode = s.sessionCode;
          this.resumeLoading = false;
          this.showResumeModal = false;
        },
        error: () => { this.resumeLoading = false; }
      });
    };

    if (switchingSession) {
      // Sessione tracciata attiva → sospendi sempre prima di passare ad un'altra
      this.sessionService.createOrPauseSession().subscribe({
        next: () => { this.sessionService.clearSession(); proceedResume(); },
        error: (error) => {
          this.resumeLoading = false;
          this.generateError = error?.error ?? 'Impossibile salvare la sessione corrente.';
        }
      });
    } else if (hasNewCart && snap.selectedContact) {
      // Carrello nuovo (non salvato) con cliente → crea sessione prima di passare
      this.sessionService.createOrPauseSession().subscribe({
        next: () => { this.sessionService.clearSession(); proceedResume(); },
        error: (error) => {
          this.resumeLoading = false;
          this.generateError = error?.error ?? 'Impossibile salvare la sessione corrente.';
        }
      });
    } else if (hasNewCart && !snap.selectedContact) {
      // Carrello nuovo senza cliente → impossibile sospendere
      this.resumeLoading = false;
      this.showResumeModal = false;
      alert('Seleziona un cliente per poter sospendere la sessione corrente prima di passare ad un\'altra.');
    } else {
      proceedResume();
    }
  }

  doTerminateSession(): void {
    this.terminateLoading = true;
    const sessionId = this.sessionService.snapshot.sessionId;

    const cleanup = () => {
      this.sessionService.clearSession();
      this.cart = [];
      this.selectedContact = null;
      this.documentNumber = '';
      this.currentSessionCode = null;
      this.terminateLoading = false;
      this.showTerminateConfirm = false;
    };

    if (sessionId) {
      this.sessionService.terminateSession(sessionId).subscribe({
        next: cleanup,
        error: cleanup // clean locally even if server call fails
      });
    } else {
      cleanup();
    }
  }
}
