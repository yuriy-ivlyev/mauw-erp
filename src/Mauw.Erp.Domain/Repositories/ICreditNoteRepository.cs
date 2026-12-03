namespace Mauw.Erp.Domain.Repositories;

using Mauw.Erp.Domain.Entities;
using Mauw.Erp.Domain.Enums;

public interface ICreditNoteRepository : IRepository<CreditNote, Guid>
{
    Task<(IEnumerable<CreditNote> Items, int Total)> GetPagedAsync(
        string? search,
        int page,
        int pageSize,
        SdiStatus? sdiStatus = null,
        DateOnly? dateFrom = null,
        DateOnly? dateTo = null,
        string? sortBy = null,
        bool sortDescending = true,
        CancellationToken cancellationToken = default);
    Task<IEnumerable<CreditNote>> GetByInvoiceIdsAsync(IEnumerable<Guid> invoiceIds);
    Task<List<CreditNote>> GetForStatementByContactIdAsync(
        Guid contactId,
        CancellationToken cancellationToken = default);
    Task<CreditNote?> GetForAllocationAsync(Guid creditNoteId);
    Task<List<CreditNote>> GetAvailableForContactAsync(Guid contactId);
    Task<int> CountCreditNotesByPrefixAsync(string prefix);
    Task AcquireInvoiceCreditNoteLockAsync(Guid invoiceId);
    Task AcquireCreditNoteAllocationLockAsync(Guid creditNoteId);
    Task AcquireSdiTransmissionLockAsync(Guid creditNoteId);
    Task AcquireCreditNoteNumberLockAsync(string prefix);
    Task<List<string>> GetCreditNoteNumbersByPrefixAsync(string prefix);
}
