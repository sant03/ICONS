package com.plastyfreddy.icons.dailyclose.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CreateDailyCloseRequest(
    @NotNull LocalDate closeDate,
    @NotBlank String periodType,
    @NotBlank String periodLabel,
    @NotNull BigDecimal expectedSales,
    @NotNull BigDecimal expectedOrders,
    @NotNull BigDecimal expectedTotal,
    @NotNull BigDecimal pendingTotal,
    @NotNull BigDecimal cashCounted,
    @NotNull BigDecimal bankTransfers,
    @NotNull BigDecimal minorExpenses,
    @NotNull BigDecimal reportedTotal,
    @NotNull BigDecimal difference,
    String notes
) {}
