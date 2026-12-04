package com.plastyfreddy.icons.catalog.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record LinkVariantRequest(
    @NotNull(message = "Las unidades por paquete son obligatorias")
    @Min(value = 1, message = "Las unidades por paquete deben ser al menos 1")
    Integer unitsPerPackage,

    @NotNull(message = "El precio de venta de la variante es obligatorio")
    BigDecimal variantSalePrice,

    @NotNull(message = "El precio de compra de la variante es obligatorio")
    BigDecimal variantPurchasePrice
) {}
