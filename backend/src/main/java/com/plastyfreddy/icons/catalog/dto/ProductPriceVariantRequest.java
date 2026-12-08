package com.plastyfreddy.icons.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record ProductPriceVariantRequest(
    @NotBlank(message = "El nombre de la variante es obligatorio")
    @Size(max = 80)
    String label,

    @NotNull(message = "El precio de la variante es obligatorio")
    @DecimalMin(value = "0.00", message = "El precio de la variante no puede ser negativo")
    BigDecimal price
) {}
