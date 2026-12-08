package com.plastyfreddy.icons.catalog.dto;

import java.math.BigDecimal;

public record ProductPriceVariantResponse(
    Long id,
    String label,
    BigDecimal price
) {}
