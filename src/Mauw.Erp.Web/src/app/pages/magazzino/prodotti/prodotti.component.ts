import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ConfirmDeleteModalComponent } from '../../../shared/confirm-delete-modal/confirm-delete-modal.component';
import { ProductImageGalleryComponent } from '../../../components/product-image-gallery/product-image-gallery.component';
import { FormsModule } from '@angular/forms';
import { ProductService } from '../../../services/product.service';
import {
  PriceFormulaService, isPriceFormulaNotConfigured, priceFormulaErrorMessage
} from '../../../services/price-formula.service';
import { PriceFormulaCalculation } from '../../../models/price-formula.model';
import { AuthService } from '../../../services/auth.service';
import { hasDecimal8Precision } from '../../../services/price-list.validators';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { SortHeaderDirective } from '../../../shared/sort-header/sort-header.directive';
import { SortChange } from '../../../models/pagination.model';
import { AddActionButtonComponent } from '../../../shared/add-action-button/add-action-button.component';
import { TableActionButtonComponent } from '../../../shared/table-action-button/table-action-button.component';
import {
  ProductDto, PageResponse, ColorDto, SizeDto, CategoryDto, CollectionDto, MaterialDto,
  CreateProductRequest, CreateProductVariantRequest, ProductVariantDto
} from '../../../models/product.model';

type PriceTarget = 'product' | 'newVariant' | 'editVariant';

interface PriceFeedback {
  target: PriceTarget;
  breakdown?: string;
  error?: string;
  notConfigured?: boolean;
}

@Component({
  selector: 'app-prodotti',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink, ConfirmDeleteModalComponent, ProductImageGalleryComponent,
    PaginationComponent, SortHeaderDirective, AddActionButtonComponent, TableActionButtonComponent
  ],
  template: `
    <div class="mx-auto max-w-screen-2xl space-y-5 px-4 py-6 text-slate-800 sm:px-6">
      <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">Catalogo</p>
          <h1 class="text-3xl font-bold">Prodotti</h1>
          <p class="mt-1 text-sm text-slate-500">Consulta e gestisci i prodotti e le relative varianti.</p>
        </div>
        <app-add-action-button label="Nuovo prodotto" (activated)="openNewProductModal()"></app-add-action-button>
      </header>

      <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Ricerca prodotti">
        <label for="product-search" class="mb-2 block text-sm font-semibold text-slate-700">Cerca prodotti</label>
        <div class="flex flex-col gap-3 sm:flex-row">
          <input id="product-search" [(ngModel)]="searchTerm" (keyup.enter)="search()" type="search"
            [disabled]="loading" placeholder="Cerca per nome o codice a barre"
            class="min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
          <button type="button" [disabled]="loading" (click)="search()"
            class="min-h-10 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50">
            Cerca
          </button>
        </div>
      </section>

      <div *ngIf="error" role="alert"
        class="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">{{ error }}</div>
      <div *ngIf="loading" role="status" aria-live="polite"
        class="flex items-center gap-2 text-sm font-medium text-slate-600">
        <svg aria-hidden="true" focusable="false" class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4Z" />
        </svg>
        Caricamento prodotti…
      </div>

      <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-label="Elenco prodotti">
        <div class="overflow-x-auto">
        <table class="w-full min-w-[900px]">
          <thead class="border-b border-slate-200 bg-slate-50">
            <tr>
              <th scope="col" class="w-20 px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Immagine</th>
              <th scope="col" appSortHeader="barcode" [activeSortBy]="sortBy" [sortDescending]="sortDescending" (sortChange)="onSortChange($event)" class="px-5 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Codice a barre</th>
              <th scope="col" appSortHeader="name" [activeSortBy]="sortBy" [sortDescending]="sortDescending" (sortChange)="onSortChange($event)" class="px-5 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Prodotto</th>
              <th scope="col" appSortHeader="supplierCode" [activeSortBy]="sortBy" [sortDescending]="sortDescending" (sortChange)="onSortChange($event)" class="px-5 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Codice fornitore</th>
              <th scope="col" appSortHeader="variants" [activeSortBy]="sortBy" [sortDescending]="sortDescending" (sortChange)="onSortChange($event)" class="px-5 py-3 text-right text-xs font-bold uppercase tracking-wide text-slate-600">Varianti</th>
              <th scope="col" *ngIf="canSeeCosts" appSortHeader="purchaseCost" [activeSortBy]="sortBy" [sortDescending]="sortDescending" (sortChange)="onSortChange($event)" class="px-5 py-3 text-right text-xs font-bold uppercase tracking-wide text-slate-600">Costo acquisto</th>
              <th scope="col" appSortHeader="sellingPrice" [activeSortBy]="sortBy" [sortDescending]="sortDescending" (sortChange)="onSortChange($event)" class="px-5 py-3 text-right text-xs font-bold uppercase tracking-wide text-slate-600">Vendita netta</th>
              <th scope="col" class="px-5 py-3 text-center text-xs font-bold uppercase tracking-wide text-slate-600">Azioni</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let product of products" class="border-b border-slate-100 transition-colors hover:bg-slate-50">

              <!-- Cella immagine cliccabile -->
              <td class="px-4 py-3">
                <div (click)="openGalleryModal(product)"
                  class="w-14 h-14 rounded border border-gray-200 overflow-hidden cursor-pointer
                         hover:ring-2 hover:ring-blue-400 transition flex items-center justify-center
                         bg-gray-50 flex-shrink-0">
                  <img *ngIf="product.mainImageUrl; else noImg"
                    [src]="product.mainImageUrl" [alt]="product.name"
                    class="w-full h-full object-cover"
                    (error)="onThumbError($event, product)" />
                  <ng-template #noImg>
                    <span class="text-gray-400 text-xs text-center leading-tight px-1 select-none">nessuna immagine</span>
                  </ng-template>
                </div>
              </td>

              <td class="px-5 py-3 text-sm text-slate-700">{{ product.barcode }}</td>
              <td class="px-5 py-3 text-sm font-medium text-slate-900">{{ product.name }}</td>
              <td class="px-5 py-3 text-sm text-slate-600">{{ product.supplierCode || '—' }}</td>
              <td class="px-5 py-3 text-right text-sm tabular-nums text-slate-700">
                <span class="inline-flex min-w-8 justify-center rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">{{ product.variants.length }}</span>
              </td>
              <td *ngIf="canSeeCosts" class="px-5 py-3 text-right text-sm tabular-nums text-slate-700">
                <span *ngIf="product.variants.length > 0">
                  {{ costLabel(product.variants[0].purchaseCost) }}
                </span>
              </td>
              <td class="space-y-1 px-5 py-3 text-right text-sm tabular-nums text-slate-700">
                <ng-container *ngIf="sellingPriceRange(product) as range">
                  <span *ngIf="range.min != null && range.min === range.max">&euro;{{ range.min | number:'1.2-8' }}</span>
                  <span *ngIf="range.min != null && range.min !== range.max">Da &euro;{{ range.min | number:'1.2-8' }} a &euro;{{ range.max | number:'1.2-8' }}</span>
                  <span *ngIf="range.missing" class="block text-red-700 text-xs">Prezzi da completare</span>
                  <span *ngIf="range.empty" class="text-gray-500">Nessuna variante</span>
                </ng-container>
              </td>
              <td class="px-5 py-3">
                <div class="flex justify-center gap-2">
                  <app-table-action-button action="edit" [label]="'Modifica prodotto ' + product.name"
                    [disabled]="loading" (activated)="editProduct(product)">
                  </app-table-action-button>
                  <app-table-action-button action="delete" [label]="'Elimina prodotto ' + product.name"
                    [disabled]="loading" (activated)="askDelete(product.id, 'product')">
                  </app-table-action-button>
                </div>
              </td>
            </tr>
            <tr *ngIf="!loading && products.length === 0">
              <td [attr.colspan]="canSeeCosts ? 8 : 7" class="px-6 py-12 text-center">
                <p class="font-semibold text-slate-700">Nessun risultato trovato</p>
                <p class="mt-1 text-sm text-slate-500">Prova a modificare i termini di ricerca.</p>
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <div *ngIf="totalCount > 0" class="border-t border-slate-200 px-4 pb-4">
          <app-pagination [page]="currentPage" [pageSize]="pageSize" [totalCount]="totalCount"
            (pageChange)="goToPage($event)" (pageSizeChange)="onPageSizeChange($event)">
          </app-pagination>
        </div>
      </section>

      <!-- ===== Modal Crea/Modifica Prodotto ===== -->
      <div *ngIf="showModal" class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-3 sm:items-center sm:p-4">
        <div class="my-auto flex max-h-[calc(100vh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:max-h-[90vh]">
          <div class="sticky top-0 flex flex-shrink-0 items-center justify-between border-b border-slate-200 bg-white p-4 sm:p-6">
            <h2 class="text-xl font-bold text-slate-900 sm:text-2xl">{{ editingProductId ? 'Modifica prodotto' : 'Nuovo prodotto' }}</h2>
            <button type="button" aria-label="Chiudi finestra prodotto" title="Chiudi"
              (click)="closeModal()" class="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <!-- Tab Navigation -->
          <div class="border-b flex flex-shrink-0">
            <button
              (click)="activeTab = 'details'"
              [class]="'flex-1 px-4 py-3 text-center font-medium border-b-2 transition ' +
                (activeTab === 'details' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-800')">
              Dettagli Prodotto
            </button>
            <button
              *ngIf="editingProductId"
              (click)="activeTab = 'variants'"
              [class]="'flex-1 px-4 py-3 text-center font-medium border-b-2 transition ' +
                (activeTab === 'variants' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-800')">
              Varianti
            </button>
            <button
              *ngIf="editingProductId"
              (click)="activeTab = 'gallery'"
              [class]="'flex-1 px-4 py-3 text-center font-medium border-b-2 transition ' +
                (activeTab === 'gallery' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-800')">
              Galleria
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-4 sm:p-6">
            <!-- TAB: Details -->
            <div *ngIf="activeTab === 'details'" class="space-y-4">
              <label class="block">
                <input type="checkbox" aria-label="Prodotto con varianti" [(ngModel)]="formData.hasVariants"
                  [disabled]="loadingVariants || productVariants.length > 0" />
                Prodotto con varianti di colore e taglia
              </label>
              <p class="text-sm text-gray-500" *ngIf="formData.hasVariants">
                Il prezzo si imposta sulle singole varianti, anche per colore singolo e taglia unica.
              </p>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-sm font-medium text-slate-700">Codice a barre *</label>
                  <input [(ngModel)]="formData.barcode" type="text"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
                </div>
                <div>
                  <label class="mb-1 block text-sm font-medium text-slate-700">Nome prodotto *</label>
                  <input [(ngModel)]="formData.name" type="text"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
                </div>
                <div>
                  <label class="mb-1 block text-sm font-medium text-slate-700">Codice fornitore</label>
                  <input [(ngModel)]="formData.supplierCode" type="text"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
                </div>
                <div *ngIf="!formData.hasVariants">
                  <label class="mb-1 block text-sm font-medium text-slate-700">Prezzo di vendita netto</label>
                  <input aria-label="Prezzo vendita prodotto netto" [disabled]="calculatingPrice"
                    [(ngModel)]="formData.sellingPrice" type="number" step="0.00000001" min="0"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
                  <button *ngIf="canCalculateFromCost" type="button" (click)="calculateFromCost('product')"
                    [disabled]="calculatingPrice" aria-label="Calcola prezzo prodotto da costo"
                    class="mt-2 text-sm font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50">
                    {{ calculatingPrice ? 'Calcolo in corso…' : 'Calcola da costo' }}
                  </button>
                  <ng-container *ngTemplateOutlet="priceFeedbackTpl; context: { target: 'product' }"></ng-container>
                  <p class="text-xs text-gray-500">Si salva solo il prezzo netto.</p>
                </div>
                <div *ngIf="canSeeCosts || !editingProductId">
                  <label class="mb-1 block text-sm font-medium text-slate-700">Prezzo base fornitore *</label>
                  <input [(ngModel)]="formData.basePurchaseCost" type="number" step="0.01" min="0"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
                </div>
                <div>
                  <label class="mb-1 block text-sm font-medium text-slate-700">Aliquota IVA (%)</label>
                  <input [(ngModel)]="formData.vatRate" type="number" step="0.01"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
                </div>
              </div>

              <div class="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-sm font-medium text-slate-700">Categoria</label>
                  <select [(ngModel)]="formData.categoryId"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
                    <option value="">-- Seleziona categoria --</option>
                    <option *ngFor="let cat of categories" [value]="cat.id">{{ cat.name }}</option>
                  </select>
                </div>
                <div>
                  <label class="mb-1 block text-sm font-medium text-slate-700">Collezione</label>
                  <select [(ngModel)]="formData.collectionId"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
                    <option value="">-- Seleziona collezione --</option>
                    <option *ngFor="let col of collections" [value]="col.id">{{ col.name }}</option>
                  </select>
                </div>
                <div class="sm:col-span-2">
                  <label class="mb-1 block text-sm font-medium text-slate-700">Materiale</label>
                  <select [(ngModel)]="formData.materialId"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
                    <option value="">-- Seleziona materiale --</option>
                    <option *ngFor="let mat of materials" [value]="mat.id">{{ mat.name }}</option>
                  </select>
                </div>
              </div>

              <div *ngIf="formError" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{{ formError }}</div>
            </div>

            <!-- TAB: Variants -->
            <div *ngIf="activeTab === 'variants'" class="space-y-6">
              <!-- Variant Table -->
              <div>
                <h3 class="mb-4 text-lg font-semibold text-slate-900">Varianti esistenti</h3>
                <div *ngIf="loadingVariants" class="text-center text-gray-500 py-4">Caricamento...</div>
                <div *ngIf="!loadingVariants && productVariants.length === 0" class="rounded-lg border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                  Nessuna variante. Aggiungi la prima variante qui sotto.
                </div>
                <div *ngIf="!loadingVariants && productVariants.length > 0" class="overflow-x-auto rounded-lg border border-slate-200">
                  <table class="w-full min-w-[980px] text-sm">
                    <thead class="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th class="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Colore</th>
                        <th class="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Taglia</th>
                        <th class="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Codice fornitore</th>
                        <th class="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Codice a barre</th>
                        <th class="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide text-slate-600">{{ canSeeCosts ? 'Costo acquisto' : 'Prezzo vendita' }}</th>
                        <th class="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide text-slate-600">Peso (g)</th>
                        <th class="px-4 py-3 text-center text-xs font-bold uppercase tracking-wide text-slate-600">Azioni</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr *ngFor="let variant of productVariants"
                        [class.bg-yellow-50]="editingVariantId === variant.id"
                        class="border-b border-slate-100 hover:bg-slate-50">
                        
                        <!-- Normal mode: display data -->
                        <ng-container *ngIf="editingVariantId !== variant.id">
                          <td class="px-4 py-3 text-right tabular-nums">
                            <div class="flex gap-2 items-center">
                              <div class="w-5 h-5 rounded border" [style.backgroundColor]="getColorHtml(variant.colorId)"></div>
                              <span>{{ getColorName(variant.colorId) }}</span>
                            </div>
                          </td>
                          <td class="px-4 py-3">{{ getSizeName(variant.sizeId) }}</td>
                          <td class="px-4 py-3">{{ variant.supplierCode || '—' }}</td>
                          <td class="px-4 py-3">{{ variant.barcode }}</td>
                          <td class="px-4 py-3">
                            <div *ngIf="canSeeCosts">Acquisto: {{ costLabel(variant.purchaseCost) }}</div>
                            <div class="text-blue-700" *ngIf="variant.sellingPrice != null">Vendita netta: &euro;{{ variant.sellingPrice | number:'1.2-8' }}</div>
                            <div class="text-red-700" *ngIf="variant.sellingPrice == null">Prezzo da completare</div>
                          </td>
                          <td class="px-4 py-3 text-right tabular-nums text-slate-500">{{ variant.weightGrams != null ? (variant.weightGrams + ' g') : '—' }}</td>
                          <td class="px-4 py-3">
                            <div class="flex justify-center gap-2">
                              <app-table-action-button action="edit" [label]="'Modifica variante ' + variant.barcode"
                                [disabled]="savingVariantEdit || deletingVariantId === variant.id"
                                (activated)="startEditVariant(variant)">
                              </app-table-action-button>
                              <app-table-action-button *ngIf="formData.hasVariants" action="delete"
                                [label]="'Elimina variante ' + variant.barcode"
                                [disabled]="deletingVariantId === variant.id" (activated)="askDelete(variant.id, 'variant')">
                              </app-table-action-button>
                            </div>
                          </td>
                        </ng-container>

                        <!-- Edit mode: form inline -->
                        <ng-container *ngIf="editingVariantId === variant.id">
                          <td class="px-4 py-3">
                            <select [(ngModel)]="editingVariantForm.colorId"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary">
                              <option value="">-- N/A --</option>
                              <option *ngFor="let color of colors" [value]="color.id">
                                {{ color.name }}
                              </option>
                            </select>
                          </td>
                          <td class="px-4 py-3">
                            <select [(ngModel)]="editingVariantForm.sizeId"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary">
                              <option value="">-- N/A --</option>
                              <option *ngFor="let size of sizes" [value]="size.id">
                                {{ size.name }}
                              </option>
                            </select>
                          </td>
                          <td class="px-4 py-3">
                            <input [(ngModel)]="editingVariantForm.supplierCode" type="text" maxlength="100"
                              aria-label="Codice fornitore variante"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                          </td>
                          <td class="px-4 py-3">
                            <input [(ngModel)]="editingVariantForm.barcode" type="text"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                          </td>
                          <td class="px-4 py-3">
                            <input *ngIf="canSeeCosts" [(ngModel)]="editingVariantForm.purchaseCost" type="number" step="0.01"
                              aria-label="Costo acquisto variante"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                            <label class="mb-1 mt-2 block text-xs font-medium text-slate-700">Prezzo vendita netto</label>
                            <input aria-label="Prezzo vendita variante netto" [disabled]="calculatingPrice"
                              [(ngModel)]="editingVariantForm.sellingPrice" type="number" min="0" step="0.00000001"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums disabled:bg-slate-100" />
                            <button *ngIf="canCalculateFromCost" type="button" (click)="calculateFromCost('editVariant')"
                              [disabled]="calculatingPrice" aria-label="Calcola prezzo variante da costo"
                              class="mt-2 text-xs font-semibold text-primary hover:underline disabled:opacity-50">
                              {{ calculatingPrice ? 'Calcolo in corso…' : 'Calcola da costo' }}
                            </button>
                            <ng-container *ngTemplateOutlet="priceFeedbackTpl; context: { target: 'editVariant' }"></ng-container>
                          </td>
                          <td class="px-4 py-3">
                            <input [(ngModel)]="editingVariantForm.weightGrams" type="number" step="1" min="0" placeholder="g"
                              class="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                          </td>
                          <td class="px-4 py-3 text-center space-x-2">
                            <button
                              (click)="saveVariantEdit()"
                              [disabled]="savingVariantEdit || calculatingPrice"
                              class="text-green-600 hover:text-green-800 text-sm font-semibold disabled:opacity-50">
                              {{ savingVariantEdit ? '...' : 'Salva' }}
                            </button>
                            <button
                              (click)="cancelVariantEdit()"
                              class="text-gray-600 hover:text-gray-800 text-sm">
                              Annulla
                            </button>
                          </td>
                        </ng-container>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Add Variant Form -->
              <div *ngIf="formData.hasVariants" class="border-t pt-6">
                <h3 class="text-lg font-semibold mb-4">Aggiungi Nuova Variante</h3>
                <div class="bg-gray-50 rounded p-4 space-y-4">
                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Colore *</label>
                      <select [(ngModel)]="newVariantForm.colorId"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary">
                        <option value="">-- Seleziona colore --</option>
                        <option *ngFor="let color of colors" [value]="color.id">
                          {{ color.name }}
                        </option>
                      </select>
                      <div class="mt-2 flex gap-2 items-center" *ngIf="newVariantForm.colorId">
                        <div class="w-6 h-6 rounded border" 
                          [style.backgroundColor]="getColorHtml(newVariantForm.colorId)"></div>
                        <span class="text-xs text-gray-600">{{ getColorName(newVariantForm.colorId) }}</span>
                      </div>
                    </div>
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Taglia *</label>
                      <select [(ngModel)]="newVariantForm.sizeId"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary">
                        <option value="">-- Seleziona taglia --</option>
                        <option *ngFor="let size of sizes" [value]="size.id">{{ size.name }}</option>
                      </select>
                    </div>
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Codice fornitore variante</label>
                      <input [(ngModel)]="newVariantForm.supplierCode" type="text" maxlength="100"
                        placeholder="Codice articolo indicato dal fornitore"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                    </div>
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Codice a barre *</label>
                      <input [(ngModel)]="newVariantForm.barcode" type="text" placeholder="es. 1234567890"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                    </div>
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Costo acquisto *</label>
                      <input [(ngModel)]="newVariantForm.purchaseCost" type="number" step="0.01" placeholder="0,00"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                    </div>
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Prezzo di vendita netto</label>
                      <input aria-label="Nuovo prezzo vendita variante netto" [disabled]="calculatingPrice"
                        [(ngModel)]="newVariantForm.sellingPrice" type="number" min="0" step="0.00000001"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums disabled:bg-slate-100" />
                      <button *ngIf="canCalculateFromCost" type="button" (click)="calculateFromCost('newVariant')"
                        [disabled]="calculatingPrice" aria-label="Calcola prezzo nuova variante da costo"
                        class="mt-2 text-sm font-semibold text-primary hover:underline disabled:opacity-50">
                        {{ calculatingPrice ? 'Calcolo in corso…' : 'Calcola da costo' }}
                      </button>
                      <ng-container *ngTemplateOutlet="priceFeedbackTpl; context: { target: 'newVariant' }"></ng-container>
                    </div>
                    <div>
                      <label class="mb-1 block text-sm font-medium text-slate-700">Peso (grammi)</label>
                      <input [(ngModel)]="newVariantForm.weightGrams" type="number" step="1" min="0" placeholder="es. 350"
                        class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                    </div>
                  </div>
                  <div *ngIf="variantError" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{{ variantError }}</div>
                  <app-add-action-button [label]="savingVariant ? 'Aggiunta variante in corso' : 'Aggiungi variante'"
                    [disabled]="savingVariant || calculatingPrice" (activated)="addVariant()">
                  </app-add-action-button>
                </div>
              </div>
            </div>

            <!-- TAB: Gallery -->
            <div *ngIf="activeTab === 'gallery'">
              <app-product-image-gallery *ngIf="galleryProduct; else galleryNotSaved"
                [productId]="galleryProduct.id"
                [hasVariants]="galleryProduct.hasVariants"
                [variants]="productVariants"
                (changed)="onGalleryChanged()">
              </app-product-image-gallery>
              <ng-template #galleryNotSaved>
                <p class="text-sm text-gray-500">Salva il prodotto per poter caricare le immagini.</p>
              </ng-template>
            </div>
          </div>

          <div class="flex flex-col-reverse gap-3 border-t border-slate-200 p-4 sm:flex-row sm:justify-end sm:p-6">
            <button type="button" (click)="closeModal()"
              class="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:min-w-28">
              Annulla
            </button>
            <button type="button" (click)="saveProduct()" [disabled]="savingProduct || calculatingPrice"
              class="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-36">
              {{ savingProduct ? 'Salvataggio in corso…' : (editingProductId ? 'Salva' : 'Crea prodotto') }}
            </button>
          </div>
        </div>
      </div>

      <!-- ===== Modal Galleria Immagini (deprecated - now in modal tab) ===== -->
      <!-- Removed: Gallery is now integrated into the product modal as a tab -->

    <app-confirm-delete-modal
      [isOpen]="!!confirmDeleteId"
      message="Sei sicuro di voler eliminare questo elemento? L'operazione non è reversibile."
      (confirmed)="onDeleteConfirmed()"
      (cancelled)="onDeleteCancelled()">
    </app-confirm-delete-modal>

    <ng-template #priceFeedbackTpl let-target="target">
      <ng-container *ngIf="priceFeedback && priceFeedback.target === target">
        <p *ngIf="priceFeedback.breakdown" data-testid="price-breakdown" class="text-xs text-gray-600 mt-1">
          {{ priceFeedback.breakdown }}
        </p>
        <p *ngIf="priceFeedback.error" data-testid="price-error" class="text-xs text-red-600 mt-1">
          {{ priceFeedback.error }}
          <ng-container *ngIf="priceFeedback.notConfigured">
            <a routerLink="/impostazioni/formula-prezzi" class="underline">Impostazioni &gt; Formula prezzi</a>
          </ng-container>
        </p>
      </ng-container>
    </ng-template>
    </div>
  `
})
export class ProdottiComponent implements OnInit, OnDestroy {
  // Product list
  products: ProductDto[] = [];
  currentPage = 1;
  pageSize = 20;
  sortBy = 'name';
  sortDescending = false;
  totalCount = 0;
  totalPages = 0;
  loading = false;
  error: string | null = null;
  searchTerm = '';

  // Support data
  colors: ColorDto[] = [];
  sizes: SizeDto[] = [];
  categories: CategoryDto[] = [];
  collections: CollectionDto[] = [];
  materials: MaterialDto[] = [];
  loadingSupportData = false;

  // Modal state
  showModal = false;
  activeTab: 'details' | 'variants' | 'gallery' = 'details';
  editingProductId: string | null = null;
  savingProduct = false;
  formError: string | null = null;
  formData: CreateProductRequest = this.initializeProductForm();
  calculatingPrice = false;
  priceFeedback: PriceFeedback | null = null;
  private priceCalculation?: import('rxjs').Subscription;

  confirmDeleteId: string | null = null;
  confirmDeleteType: 'product' | 'variant' | null = null;

  askDelete(id: string, type: 'product' | 'variant' = 'product'): void {
    this.confirmDeleteId = id;
    this.confirmDeleteType = type;
  }

  onDeleteConfirmed(): void {
    if (!this.confirmDeleteId) return;
    const id = this.confirmDeleteId;
    const type = this.confirmDeleteType;
    this.confirmDeleteId = null;
    this.confirmDeleteType = null;
    if (type === 'product') this.deleteProduct(id);
    else if (type === 'variant') this.deleteVariant(id);
  }

  onDeleteCancelled(): void {
    this.confirmDeleteId = null;
    this.confirmDeleteType = null;
  }

  // Variant management
  productVariants: ProductVariantDto[] = [];
  loadingVariants = false;
  newVariantForm = this.initializeVariantForm();
  savingVariant = false;
  variantError: string | null = null;
  deletingVariantId: string | null = null;
  editingVariantId: string | null = null;
  savingVariantEdit = false;
  editingVariantForm = this.initializeVariantForm();

  // Gallery (now within modal)
  galleryProduct: ProductDto | null = null;

  constructor(
    private productService: ProductService,
    private priceFormulaService: PriceFormulaService,
    private authService: AuthService
  ) { }

  // L'endpoint di calcolo è riservato agli Admin: il magazzino non vede il pulsante.
  get canCalculateFromCost(): boolean {
    return this.authService.hasRole('Admin');
  }

  // Warehouse puo inserire un costo alla creazione (solo scrittura) ma non lo vede mai.
  get canSeeCosts(): boolean {
    return this.authService.canSeeCosts();
  }

  costLabel(value: number | null | undefined): string {
    return value == null || !Number.isFinite(value) ? '—' : `€${value.toFixed(2)}`;
  }

  ngOnInit(): void {
    this.loadSupportData();
    this.loadProducts();
  }

  ngOnDestroy(): void {
    this.cancelPriceCalculation();
  }

  private loadSupportData(): void {
    this.loadingSupportData = true;
    Promise.all([
      this.productService.getColors().toPromise(),
      this.productService.getSizes().toPromise(),
      this.productService.getCategories().toPromise(),
      this.productService.getCollections().toPromise(),
      this.productService.getMaterials().toPromise()
    ]).then(([colors, sizes, categories, collections, materials]) => {
      this.colors = colors || [];
      this.sizes = sizes || [];
      this.categories = categories || [];
      this.collections = collections || [];
      this.materials = materials || [];
      this.loadingSupportData = false;
    }).catch(err => {
      console.error('Error loading support data:', err);
      this.loadingSupportData = false;
    });
  }

  private initializeProductForm(): CreateProductRequest {
    return {
      supplierId: '',
      supplierCode: '',
      barcode: '',
      name: '',
      sellingPrice: null,
      vatRate: 0,
      basePurchaseCost: 0,
      hasVariants: true
    };
  }

  private initializeVariantForm(defaultPurchaseCost = 0, sellingPrice: number | null = null) {
    return {
      colorId: '',
      sizeId: '',
      supplierCode: '',
      barcode: '',
      purchaseCost: defaultPurchaseCost,
      sellingPrice,
      weightGrams: null as number | null
    };
  }

  loadProducts(): void {
    this.loading = true;
    this.error = null;
    this.productService.getProducts(
      this.currentPage, this.pageSize, this.searchTerm || undefined, this.sortBy, this.sortDescending
    ).subscribe({
      next: (response: PageResponse<ProductDto>) => {
        this.products = response.items;
        this.totalCount = response.totalCount;
        this.totalPages = response.totalPages;
        if (this.totalPages > 0 && this.currentPage > this.totalPages) {
          this.currentPage = this.totalPages;
          this.loadProducts();
          return;
        }
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Errore nel caricamento dei prodotti';
        this.loading = false;
        console.error(err);
      }
    });
  }

  search(): void {
    this.currentPage = 1;
    this.loadProducts();
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages && page !== this.currentPage) {
      this.currentPage = page;
      this.loadProducts();
    }
  }

  onPageSizeChange(pageSize: number): void {
    this.pageSize = pageSize;
    this.currentPage = 1;
    this.loadProducts();
  }

  onSortChange(sort: SortChange): void {
    this.sortBy = sort.sortBy;
    this.sortDescending = sort.sortDescending;
    this.currentPage = 1;
    this.loadProducts();
  }

  openNewProductModal(): void {
    this.cancelPriceCalculation();
    this.editingProductId = null;
    this.formData = this.initializeProductForm();
    this.newVariantForm = this.initializeVariantForm();
    this.productVariants = [];
    this.activeTab = 'details';
    this.formError = null;
    this.variantError = null;
    this.galleryProduct = null;
    this.showModal = true;
  }

  editProduct(product: ProductDto): void {
    this.cancelPriceCalculation();
    this.editingProductId = product.id;
    this.formData = {
      supplierId: product.supplierId,
      supplierCode: product.supplierCode,
      barcode: product.barcode,
      name: product.name,
      sellingPrice: product.hasVariants ? null : product.sellingPrice,
      vatRate: product.vatRate,
      basePurchaseCost: product.basePurchaseCost ?? 0,
      hasVariants: product.hasVariants ?? true,
      categoryId: product.categoryId,
      collectionId: product.collectionId,
      materialId: product.materialId
    };
    
    this.newVariantForm = this.initializeVariantForm(product.basePurchaseCost ?? 0);
    
    this.activeTab = 'details';
    this.formError = null;
    this.variantError = null;
    this.galleryProduct = { ...product };
    this.loadVariants(product.id);
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingProductId = null;
    this.formData = this.initializeProductForm();
    this.cancelPriceCalculation();
    this.newVariantForm = this.initializeVariantForm();
    this.productVariants = [];
    this.galleryProduct = null;
  }

  private loadVariants(productId: string): void {
    this.loadingVariants = true;
    this.productService.getProductVariants(productId).subscribe({
      next: (variants) => {
        this.productVariants = variants;
        this.loadingVariants = false;
      },
      error: (err) => {
        console.error('Error loading variants:', err);
        this.loadingVariants = false;
      }
    });
  }

  saveProduct(): void {
    if (this.calculatingPrice) return;
    this.formError = null;
    if (!this.formData.name || !this.formData.barcode) {
      this.formError = 'Completa i campi obbligatori (Nome e Barcode)';
      return;
    }
    const costRequired = this.canSeeCosts || !this.editingProductId;
    if (costRequired && (this.formData.basePurchaseCost == null || this.formData.basePurchaseCost < 0)) {
      this.formError = 'Il Prezzo Base Fornitore è obbligatorio';
      return;
    }
    if (!this.formData.hasVariants && !this.validSellingPrice(this.formData.sellingPrice)) {
      this.formError = 'Specificare il prezzo di vendita netto, non negativo e con massimo 8 decimali.';
      return;
    }
    if (!this.formData.supplierId?.trim()) {
      this.formData.supplierId = this.generateUUID();
    }

    this.savingProduct = true;
    // Chi non vede i costi in modifica invia 0: il server conserva il costo salvato.
    const basePurchaseCost = this.editingProductId && !this.canSeeCosts ? 0 : this.formData.basePurchaseCost;
    const request = {
      ...this.formData,
      basePurchaseCost,
      sellingPrice: this.formData.hasVariants ? null : this.formData.sellingPrice
    };
    const operation = this.editingProductId
      ? this.productService.updateProduct(this.editingProductId, request)
      : this.productService.createProduct(request);

    operation.subscribe({
      next: (product) => {
        this.savingProduct = false;
        if (!this.editingProductId) {
          this.editingProductId = product.id;
          this.galleryProduct = { ...product };
          this.newVariantForm = this.initializeVariantForm(product.basePurchaseCost ?? this.formData.basePurchaseCost ?? 0);
          if (product.hasVariants) this.activeTab = 'variants';
          else this.closeModal();
        } else {
          // Prodotto aggiornato: chiudi modale
          this.closeModal();
        }
        this.currentPage = 1;
        this.loadProducts();
      },
      error: (err) => {
        this.formError = err?.error && typeof err.error === 'string'
          ? err.error
          : (this.editingProductId ? 'Errore nella modifica del prodotto' : 'Errore nella creazione del prodotto');
        this.savingProduct = false;
        console.error(err);
      }
    });
  }

  addVariant(): void {
    if (this.calculatingPrice) return;
    this.variantError = null;
    if (!this.newVariantForm.colorId || !this.newVariantForm.sizeId || !this.newVariantForm.barcode || this.newVariantForm.purchaseCost === null || this.newVariantForm.purchaseCost === undefined) {
      this.variantError = 'Completa tutti i campi obbligatori';
      return;
    }
    if (this.productVariants.some(v => v.barcode === this.newVariantForm.barcode)) {
      this.variantError = 'Barcode già esistente';
      return;
    }
    if (!this.validVariantPricing(this.newVariantForm)) return;

    const request: CreateProductVariantRequest = {
      productId: this.editingProductId!,
      colorId: this.newVariantForm.colorId,
      sizeId: this.newVariantForm.sizeId,
      supplierCode: this.newVariantForm.supplierCode.trim() || null,
      barcode: this.newVariantForm.barcode,
      purchaseCost: this.newVariantForm.purchaseCost,
      sellingPrice: this.newVariantForm.sellingPrice,
      weightGrams: this.newVariantForm.weightGrams || null
    };

    this.savingVariant = true;
    this.productService.createProductVariant(request).subscribe({
      next: (variant) => {
        this.productVariants = [...this.productVariants, variant];
        this.newVariantForm = this.initializeVariantForm(this.formData.basePurchaseCost ?? 0);
        this.savingVariant = false;
      },
      error: (err) => {
        this.variantError = err?.error && typeof err.error === 'string'
          ? err.error
          : 'Errore nell\'aggiunta della variante';
        this.savingVariant = false;
        console.error(err);
      }
    });
  }

  deleteVariant(variantId: string): void {
    if (!this.editingProductId) return;

    this.deletingVariantId = variantId;
    this.productService.deleteProductVariant(this.editingProductId, variantId).subscribe({
      next: () => {
        this.productVariants = this.productVariants.filter(v => v.id !== variantId);
        this.deletingVariantId = null;
      },
      error: (err) => {
        this.variantError = 'Errore nell\'eliminazione della variante';
        this.deletingVariantId = null;
        console.error(err);
      }
    });
  }

  startEditVariant(variant: ProductVariantDto): void {
    this.cancelPriceCalculation();
    this.editingVariantId = variant.id;
    this.editingVariantForm = {
      colorId: variant.colorId || '',
      sizeId: variant.sizeId || '',
      supplierCode: variant.supplierCode || '',
      barcode: variant.barcode,
      purchaseCost: variant.purchaseCost ?? 0,
      sellingPrice: variant.sellingPrice,
      weightGrams: variant.weightGrams ?? null
    };
    this.variantError = null;
  }

  saveVariantEdit(): void {
    if (this.calculatingPrice) return;
    if (!this.editingProductId || !this.editingVariantId) return;
    if (!this.validVariantPricing(this.editingVariantForm)) return;

    this.savingVariantEdit = true;
    const request = {
      colorId: this.editingVariantForm.colorId || null,
      sizeId: this.editingVariantForm.sizeId || null,
      supplierCode: this.editingVariantForm.supplierCode.trim(),
      barcode: this.editingVariantForm.barcode,
      purchaseCost: this.canSeeCosts ? this.editingVariantForm.purchaseCost : 0,
      sellingPrice: this.editingVariantForm.sellingPrice,
      weightGrams: this.editingVariantForm.weightGrams || null
    };

    this.productService.updateProductVariant(this.editingProductId, this.editingVariantId, request).subscribe({
      next: (updated) => {
        this.productVariants = this.productVariants.map(v => v.id === this.editingVariantId ? updated : v);
        this.editingVariantId = null;
        this.savingVariantEdit = false;
      },
      error: (err) => {
        this.variantError = err?.error && typeof err.error === 'string'
          ? err.error
          : 'Errore nella modifica della variante';
        this.savingVariantEdit = false;
        console.error(err);
      }
    });
  }

  private validSellingPrice(price: number | null | undefined): boolean {
    return price != null && Number.isFinite(price) && price >= 0 && price < 1e14 && hasDecimal8Precision(price);
  }

  sellingPriceRange(product: ProductDto): { min: number | null; max: number | null; missing: boolean; empty: boolean } {
    const prices = product.hasVariants ? product.variants.map(variant => variant.sellingPrice) : [product.sellingPrice];
    const available = prices.filter((price): price is number => price != null);
    return {
      min: available.length ? Math.min(...available) : null,
      max: available.length ? Math.max(...available) : null,
      missing: available.length !== prices.length,
      empty: prices.length === 0
    };
  }

  private validVariantPricing(form: ReturnType<ProdottiComponent['initializeVariantForm']>): boolean {
    if (!this.validSellingPrice(form.sellingPrice)) {
      this.variantError = 'Specificare il prezzo di vendita netto, non negativo e con massimo 8 decimali.';
      return false;
    }
    return true;
  }

  cancelVariantEdit(): void {
    this.cancelPriceCalculation();
    this.editingVariantId = null;
    this.editingVariantForm = this.initializeVariantForm();
    this.variantError = null;
  }

  calculateFromCost(target: PriceTarget): void {
    this.cancelPriceCalculation();
    if (!this.canCalculateFromCost) return;
    const form = target === 'product' ? null : target === 'newVariant' ? this.newVariantForm : this.editingVariantForm;
    const cost = form ? form.purchaseCost : this.formData.basePurchaseCost;
    if (cost == null || !Number.isFinite(cost) || cost < 0 || !/^\d+(?:\.\d{1,4})?$/.test(String(cost))) {
      this.priceFeedback = {
        target, error: 'Specificare un costo di acquisto valido (non negativo, massimo 4 decimali).'
      };
      return;
    }
    this.calculatingPrice = true;
    this.priceCalculation = this.priceFormulaService.calculate(cost).subscribe({
      next: result => {
        if (form) form.sellingPrice = result.finalPrice;
        else this.formData.sellingPrice = result.finalPrice;
        this.priceFeedback = { target, breakdown: this.formatBreakdown(result) };
        this.calculatingPrice = false;
      },
      error: err => {
        const message = priceFormulaErrorMessage(err, 'Errore nel calcolo del prezzo di vendita.');
        this.priceFeedback = { target, error: message, notConfigured: isPriceFormulaNotConfigured(message) };
        this.calculatingPrice = false;
      }
    });
  }

  private formatBreakdown(result: PriceFormulaCalculation): string {
    const format = (value: number) => value.toLocaleString('en-US', {
      minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false
    });
    const values = [result.purchaseCost, ...result.steps.map(step => step.runningValue)].map(format);
    return `${values.join(' → ')} → arrotondato ${result.finalPrice.toFixed(2)}`;
  }

  private cancelPriceCalculation(): void {
    this.priceCalculation?.unsubscribe();
    this.calculatingPrice = false;
    this.priceFeedback = null;
  }



  deleteProduct(productId: string): void {
    this.loading = true;
    this.productService.deleteProduct(productId).subscribe({
      next: () => {
        this.loading = false;
        this.loadProducts();
      },
      error: (err) => {
        this.error = "Errore nell'eliminazione del prodotto";
        this.loading = false;
        console.error(err);
      }
    });
  }

  openGalleryModal(product: ProductDto): void {
    this.editProduct(product);
    this.activeTab = 'gallery';
  }

  closeGalleryModal(): void {
    this.closeModal();
    this.loadProducts();
  }

  onGalleryChanged(): void {
    // La miniatura in lista e i flag vetrina dipendono dalle immagini: si ricaricano entrambi.
    this.loadProducts();
    if (this.editingProductId) this.loadVariants(this.editingProductId);
  }

  onThumbError(event: Event, product: ProductDto): void {
    product.mainImageUrl = undefined;
    (event.target as HTMLImageElement).style.display = 'none';
  }

  getSizeName(sizeId?: string): string {
    if (!sizeId) return 'N/A';
    const size = this.sizes.find(s => s.id === sizeId);
    return size?.name || 'N/A';
  }

  getColorName(colorId?: string): string {
    if (!colorId) return 'N/A';
    const color = this.colors.find(c => c.id === colorId);
    return color?.name || 'N/A';
  }

  getColorHtml(colorId?: string): string {
    if (!colorId) return '#000000';
    const color = this.colors.find(c => c.id === colorId);
    return color?.htmlColor || '#000000';
  }

  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }
}
