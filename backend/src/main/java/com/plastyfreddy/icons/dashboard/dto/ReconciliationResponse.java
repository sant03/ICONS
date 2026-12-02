package com.plastyfreddy.icons.dashboard.dto;

import java.math.BigDecimal;
import java.util.List;

public record ReconciliationResponse(
    String from,
    String to,
    Summary sales,
    Summary purchases,
    OrdersSummary orders,
    BigDecimal netBalance,
    List<DailyRow> daily
) {

    public record Summary(
        long count,
        BigDecimal total,
        long cancelledCount,
        BigDecimal cancelledTotal
    ) {}

    public record OrdersSummary(
        long count,
        BigDecimal total,
        long pendingCount,
        long completedCount,
        long cancelledCount
    ) {}

    public record DailyRow(
        String date,
        BigDecimal salesTotal,
        long salesCount,
        BigDecimal purchasesTotal,
        long purchasesCount,
        BigDecimal ordersTotal,
        long ordersCount,
        BigDecimal net
    ) {}
}
