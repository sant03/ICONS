package com.plastyfreddy.icons.production.dto;

import java.math.BigDecimal;

public record MaterialResponse(
    Long id,
    String code,
    String reference,
    String unit,
    int purchasePackSize,
    int stock,
    int minStock,
    int minPurchase,
    BigDecimal purchasePrice,
    boolean inUse
) {}
