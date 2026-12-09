package com.plastyfreddy.icons.catalog.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.List;

public record CreateProductRequest(
    @NotBlank(message = "La referencia del producto es obligatoria")
    @Size(max = 150)
    String reference,

    @NotNull(message = "La categoría es obligatoria")
    Long categoryId,

    @Min(value = 0, message = "El stock inicial no puede ser negativo")
    int stock,

    @Min(value = 1, message = "El mínimo de compra debe ser mayor a 0")
    int minPurchase,

    @Min(value = 0, message = "El mínimo en stock no puede ser negativo")
    int minStock,

    @NotNull(message = "El precio de compra es obligatorio")
    @DecimalMin(value = "0.00", message = "El precio de compra no puede ser negativo")
    BigDecimal purchasePrice,

    @NotNull(message = "El precio de venta es obligatorio")
    @DecimalMin(value = "0.00", message = "El precio de venta no puede ser negativo")
    BigDecimal salePrice,

    @Size(max = 10)
    String unit,

    @Size(max = 500)
    String imageUrl,

    @Min(value = 1, message = "Las unidades por paquete deben ser al menos 1")
    Integer unitsPerPackage,

    @DecimalMin(value = "0.00", message = "El precio de venta unitario no puede ser negativo")
    BigDecimal unitSalePrice,

    @DecimalMin(value = "0.00", message = "El precio de compra unitario no puede ser negativo")
    BigDecimal unitPurchasePrice,

    @Valid
    List<ProductPriceVariantRequest> priceVariants,

    java.util.List<Long> businessLineIds
) {}
