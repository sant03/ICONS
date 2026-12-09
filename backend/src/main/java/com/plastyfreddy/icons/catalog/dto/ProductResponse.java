package com.plastyfreddy.icons.catalog.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record ProductResponse(
    Long id,
    String code,
    String reference,
    Long categoryId,
    String categoryName,
    int stock,
    int minPurchase,
    int minStock,
    BigDecimal purchasePrice,
    BigDecimal salePrice,
    String unit,
    String imageUrl,
    boolean blocked,
    String status,
    Instant createdAt,
    Long linkedProductId,
    Integer unitsPerPackage,
    String linkedProductCode,
    String linkedProductReference,
    int totalPackagesOpened,
    Integer linkedProductStock,
    List<ProductPriceVariantResponse> priceVariants,
    List<Long> businessLineIds
) {}
