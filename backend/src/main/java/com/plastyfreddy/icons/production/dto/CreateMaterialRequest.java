package com.plastyfreddy.icons.production.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;

public record CreateMaterialRequest(
    @NotBlank @Size(max = 150) String reference,
    @Size(max = 10) String unit,
    @Min(1) Integer purchasePackSize,
    @Min(0) Integer initialStock,
    @Min(0) Integer minStock,
    @Min(1) Integer minPurchase,
    @DecimalMin("0.00") BigDecimal purchasePrice
) {}
