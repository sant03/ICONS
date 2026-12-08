package com.plastyfreddy.icons.sales.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record CustomerOrderResponse(
    Long id,
    String code,
    Long customerId,
    String customerName,
    LocalDate date,
    String status,
    String paymentStatus,
    int totalUnits,
    BigDecimal totalAmount,
    BigDecimal totalCost,
    BigDecimal profit,
    BigDecimal profitMargin,
    BigDecimal amountPaid,
    BigDecimal amountDue,
    String itemsSummary,
    String comments,
    boolean availableForDispatch,
    List<CustomerOrderItemResponse> items,
    List<Long> saleIds,
    Instant createdAt,
    Long businessLineId
) {}
