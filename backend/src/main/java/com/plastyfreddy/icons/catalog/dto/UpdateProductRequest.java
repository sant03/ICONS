package com.plastyfreddy.icons.catalog.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public record UpdateProductRequest(
    @Size(max = 150)
    String reference,

    Long categoryId,

    @Min(value = 0, message = "El stock no puede ser negativo")
    Integer stock,

    @Min(value = 1, message = "El mínimo de compra debe ser mayor a 0")
    Integer minPurchase,

    @Min(value = 0, message = "El mínimo en stock no puede ser negativo")
    Integer minStock,

    @DecimalMin(value = "0.00", message = "El precio de compra no puede ser negativo")
    BigDecimal purchasePrice,

    @DecimalMin(value = "0.00", message = "El precio de venta no puede ser negativo")
    BigDecimal salePrice,

    @Size(max = 10)
    String unit,

    Boolean blocked,

    @Size(max = 500)
    String imageUrl,

    @Min(value = 1, message = "Las unidades por paquete deben ser al menos 1")
    Integer unitsPerPackage,

    @Valid
    List<ProductPriceVariantRequest> priceVariants,

    java.util.List<Long> businessLineIds
) {}
