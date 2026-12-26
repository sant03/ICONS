package com.plastyfreddy.icons.production.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;

public record PurchaseMaterialRequest(
    @Min(1) int packs,
    @DecimalMin("0.00") BigDecimal packPrice
) {}
