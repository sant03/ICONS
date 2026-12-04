package com.plastyfreddy.icons.catalog.dto;

import jakarta.validation.constraints.Min;

public record BreakPackageRequest(
    @Min(value = 1, message = "La cantidad de paquetes a romper debe ser al menos 1")
    int quantity
) {}
