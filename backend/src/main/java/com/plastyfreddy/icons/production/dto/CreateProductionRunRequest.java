package com.plastyfreddy.icons.production.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record CreateProductionRunRequest(
    LocalDate runDate,
    @Size(max = 255) String comment,
    @NotEmpty @Valid List<Item> items
) {
    public record Item(
        @NotNull Long productId,
        @Min(1) int quantity
    ) {}
}
