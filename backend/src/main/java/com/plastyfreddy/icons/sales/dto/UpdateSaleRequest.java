package com.plastyfreddy.icons.sales.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateSaleRequest(
    Long customerId,

    @Size(max = 150)
    String customerName,

    @DecimalMin(value = "0.00")
    BigDecimal amountPaid,

    @Size(max = 500)
    String notes
) {}
