using Mauw.Erp.Contracts.Dtos;
using Mauw.Erp.Contracts.Requests;

namespace Mauw.Erp.Application.Services;

public interface ICreditNoteService
{
    Task<OperationResult<PagedResult<CreditNoteListItemDto>>> GetAllAsync(
        int page = 1,
        int pageSize = 20,
        string? search = null,
        string? sdiStatus = null,
        DateOnly? dateFrom = null,
        DateOnly? dateTo = null,
        string? sortBy = null,
        bool sortDescending = true,
        CancellationToken cancellationToken = default);
    Task<OperationResult<List<CreditNoteAvailableCreditDto>>> GetAvailableForContactAsync(
        Guid contactId,
        CancellationToken cancellationToken = default);
    Task<OperationResult<CreditNoteDetailDto>> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken = default);
    Task<OperationResult<CreditNotePreviewDto>> PreviewAsync(
        CreateCreditNoteRequest request,
        CancellationToken cancellationToken = default);
}
