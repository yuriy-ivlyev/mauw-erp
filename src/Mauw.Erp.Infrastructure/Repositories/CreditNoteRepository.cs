using Mauw.Erp.Domain.Entities;
using Mauw.Erp.Domain.Enums;
using Mauw.Erp.Domain.Repositories;
using Mauw.Erp.Infrastructure.DbContext;
using Microsoft.EntityFrameworkCore;

namespace Mauw.Erp.Infrastructure.Repositories;

public class CreditNoteRepository(MauwDbContext dbContext) : Repository<CreditNote, Guid>(dbContext), ICreditNoteRepository
{
    public async Task<(IEnumerable<CreditNote> Items, int Total)> GetPagedAsync(
        string? search,
        int page,
        int pageSize,
        SdiStatus? sdiStatus = null,
        DateOnly? dateFrom = null,
        DateOnly? dateTo = null,
        string? sortBy = null,
        bool sortDescending = true,
        CancellationToken cancellationToken = default)
    {
        var query = _dbSet.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(note =>
                note.CreditNoteNumber.Contains(term) ||
                (note.RelatedInvoiceNumber ?? note.Invoice.InvoiceNumber).Contains(term) ||
                note.Invoice.Contact.BusinessName.Contains(term));
        }

        if (sdiStatus.HasValue)
            query = query.Where(note => note.SdiStatus == sdiStatus.Value);

        if (dateFrom.HasValue)
        {
            var start = dateFrom.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            query = query.Where(note => note.CreditNoteDate >= start);
        }

        if (dateTo.HasValue)
        {
            var end = dateTo.Value.ToDateTime(TimeOnly.MaxValue, DateTimeKind.Utc);
            query = query.Where(note => note.CreditNoteDate <= end);
        }

        var total = await query.CountAsync(cancellationToken);
        IOrderedQueryable<CreditNote> orderedQuery = (sortBy?.Trim().ToLowerInvariant(), sortDescending) switch
        {
            ("creditnotenumber", false) => query.OrderBy(note => note.CreditNoteNumber),
            ("creditnotenumber", true) => query.OrderByDescending(note => note.CreditNoteNumber),
            ("relatedinvoicenumber", false) => query.OrderBy(note =>
                note.RelatedInvoiceNumber ?? note.Invoice.InvoiceNumber),
            ("relatedinvoicenumber", true) => query.OrderByDescending(note =>
                note.RelatedInvoiceNumber ?? note.Invoice.InvoiceNumber),
            ("contactname", false) => query.OrderBy(note => note.Invoice.Contact.BusinessName),
            ("contactname", true) => query.OrderByDescending(note => note.Invoice.Contact.BusinessName),
            ("reason", false) => query.OrderBy(note => note.Reason),
            ("reason", true) => query.OrderByDescending(note => note.Reason),
            ("sdistatus", false) => query.OrderBy(note => note.SdiStatus),
            ("sdistatus", true) => query.OrderByDescending(note => note.SdiStatus),
            ("taxabletotal", false) => query.OrderBy(note => note.TaxableTotal),
            ("taxabletotal", true) => query.OrderByDescending(note => note.TaxableTotal),
            ("vattotal", false) => query.OrderBy(note => note.VatTotal),
            ("vattotal", true) => query.OrderByDescending(note => note.VatTotal),
            ("grosstotal", false) => query.OrderBy(note => note.GrossTotal),
            ("grosstotal", true) => query.OrderByDescending(note => note.GrossTotal),
            ("remainingcredit", false) => query.OrderBy(note => note.GrossTotal - note.AllocatedAmount),
            ("remainingcredit", true) => query.OrderByDescending(note => note.GrossTotal - note.AllocatedAmount),
            ("creditnotedate", false) => query.OrderBy(note => note.CreditNoteDate),
            _ => query.OrderByDescending(note => note.CreditNoteDate)
        };
        var items = await orderedQuery
            .ThenByDescending(note => note.CreditNoteNumber)
            .ThenByDescending(note => note.Id)
            .Include(note => note.Invoice)
                .ThenInclude(invoice => invoice.Contact)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return (items, total);
    }

    public override async Task<CreditNote?> GetByIdAsync(Guid id) =>
        await _dbSet
            .Include(note => note.Items).ThenInclude(item => item.Variant!).ThenInclude(variant => variant.Product)
            .Include(note => note.Items).ThenInclude(item => item.Variant!).ThenInclude(variant => variant.Color)
            .Include(note => note.Items).ThenInclude(item => item.Variant!).ThenInclude(variant => variant.Size)
            .AsSplitQuery()
            .FirstOrDefaultAsync(note => note.Id == id);

    public async Task<IEnumerable<CreditNote>> GetByInvoiceIdsAsync(IEnumerable<Guid> invoiceIds)
        => await _dbSet
            .AsNoTracking()
            .Include(note => note.Items)
            .Where(note => invoiceIds.Contains(note.InvoiceId))
            .ToListAsync();

    public Task<List<CreditNote>> GetForStatementByContactIdAsync(
        Guid contactId,
        CancellationToken cancellationToken = default) =>
        _dbSet
            .AsNoTracking()
            .Where(note => note.Invoice.ContactId == contactId && note.Invoice.ConfirmedAt.HasValue)
            .ToListAsync(cancellationToken);

    public Task<CreditNote?> GetForAllocationAsync(Guid creditNoteId) =>
        _dbSet
            .Include(note => note.Invoice)
            .FirstOrDefaultAsync(note => note.Id == creditNoteId);

    public Task<List<CreditNote>> GetAvailableForContactAsync(Guid contactId) =>
        _dbSet
            .AsNoTracking()
            .Include(note => note.Invoice)
            .Where(note => note.Invoice.ContactId == contactId && note.AllocatedAmount < note.GrossTotal)
            .OrderBy(note => note.CreditNoteDate)
            .ThenBy(note => note.CreditNoteNumber)
            .ToListAsync();

    public async Task<int> CountCreditNotesByPrefixAsync(string prefix)
        => await _dbSet.CountAsync(note => note.CreditNoteNumber.StartsWith(prefix));

    public async Task AcquireInvoiceCreditNoteLockAsync(Guid invoiceId)
    {
        var lockKey = $"credit-note-invoice:{invoiceId:N}";
        await _dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))");
    }

    public async Task AcquireCreditNoteAllocationLockAsync(Guid creditNoteId)
    {
        var lockKey = $"credit-note-allocation:{creditNoteId:N}";
        await _dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))");
    }

    public async Task AcquireSdiTransmissionLockAsync(Guid creditNoteId)
    {
        var lockKey = $"credit-note-sdi-transmission:{creditNoteId:N}";
        await _dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))");
    }

    public async Task AcquireCreditNoteNumberLockAsync(string prefix) =>
        await _dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({prefix}, 0))");

    public async Task<List<string>> GetCreditNoteNumbersByPrefixAsync(string prefix) =>
        await _dbSet
            .IgnoreQueryFilters()
            .Where(note => note.CreditNoteNumber.StartsWith(prefix))
            .Select(note => note.CreditNoteNumber)
            .ToListAsync();
}
