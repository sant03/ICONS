package com.plastyfreddy.icons.dailyclose.dto;

import com.plastyfreddy.icons.dailyclose.domain.DailyClose;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record DailyCloseResponse(
    Long id,
    String code,
    LocalDate closeDate,
    String periodType,
    String periodLabel,
    BigDecimal expectedSales,
    BigDecimal expectedOrders,
    BigDecimal expectedTotal,
    BigDecimal pendingTotal,
    BigDecimal cashCounted,
    BigDecimal bankTransfers,
    BigDecimal minorExpenses,
    BigDecimal reportedTotal,
    BigDecimal difference,
    String notes,
    String closedByUsername,
    Instant createdAt
) {
    public static DailyCloseResponse from(DailyClose d) {
        return new DailyCloseResponse(
            d.getId(),
            d.getCode(),
            d.getCloseDate(),
            d.getPeriodType(),
            d.getPeriodLabel(),
            d.getExpectedSales(),
            d.getExpectedOrders(),
            d.getExpectedTotal(),
            d.getPendingTotal(),
            d.getCashCounted(),
            d.getBankTransfers(),
            d.getMinorExpenses(),
            d.getReportedTotal(),
            d.getDifference(),
            d.getNotes(),
            d.getClosedByUsername(),
            d.getCreatedAt()
        );
    }
}
