package com.plastyfreddy.icons.purchases.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record ScheduledOrderRuleResponse(
    Long id,
    String name,
    Long supplierId,
    String supplierName,
    Long templateOrderId,
    String triggerMode,
    String frequency,
    LocalDate startDate,
    String executionTime,
    List<String> weekDays,
    int minStockThreshold,
    boolean autoApprove,
    boolean notifyEmail,
    BigDecimal maxBudget,
    BigDecimal estimatedTotal,
    int itemsCount,
    boolean active,
    Instant lastRunAt,
    Instant createdAt,
    String templateCode,
    boolean templateMissing
) {}
