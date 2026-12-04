package com.plastyfreddy.icons.dailyclose;

import com.plastyfreddy.icons.dailyclose.domain.DailyClose;
import com.plastyfreddy.icons.dailyclose.domain.DailyCloseRepository;
import com.plastyfreddy.icons.dailyclose.dto.CreateDailyCloseRequest;
import com.plastyfreddy.icons.dailyclose.dto.DailyCloseResponse;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

@Service
@RequiredArgsConstructor
public class DailyCloseService {

    private final DailyCloseRepository repository;
    private final SequenceService sequenceService;

    @Transactional
    public DailyCloseResponse create(CreateDailyCloseRequest request) {
        Long tenantId = TenantContext.require();

        if (repository.existsByTenantIdAndCloseDate(tenantId, request.closeDate())) {
            throw BusinessException.conflict("Ya existe un cierre registrado para la fecha " + request.closeDate());
        }

        DailyClose entity = DailyClose.builder()
            .code(sequenceService.nextCode("DAILY_CLOSE"))
            .closeDate(request.closeDate())
            .periodType(request.periodType())
            .periodLabel(request.periodLabel())
            .expectedSales(request.expectedSales())
            .expectedOrders(request.expectedOrders())
            .expectedTotal(request.expectedTotal())
            .pendingTotal(request.pendingTotal())
            .cashCounted(request.cashCounted())
            .bankTransfers(request.bankTransfers())
            .minorExpenses(request.minorExpenses())
            .reportedTotal(request.reportedTotal())
            .difference(request.difference())
            .notes(request.notes())
            .closedByUserId(CurrentUser.getUserId())
            .closedByUsername(CurrentUser.getUsername())
            .build();

        return DailyCloseResponse.from(repository.save(entity));
    }

    @Transactional(readOnly = true)
    public Page<DailyCloseResponse> list(LocalDate from, LocalDate to, Pageable pageable) {
        Long tenantId = TenantContext.require();

        Page<DailyClose> page;
        if (from != null && to != null) {
            page = repository.findByTenantIdAndDateRange(tenantId, from, to, pageable);
        } else {
            page = repository.findByTenantIdOrderByCloseDateDescCreatedAtDesc(tenantId, pageable);
        }
        return page.map(DailyCloseResponse::from);
    }

    @Transactional(readOnly = true)
    public boolean existsByDate(LocalDate date) {
        Long tenantId = TenantContext.require();
        return repository.existsByTenantIdAndCloseDate(tenantId, date);
    }
}
