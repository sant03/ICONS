package com.plastyfreddy.icons.production.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record SaveRecipeRequest(
    @Min(0) Integer dailyTarget,
    @Valid List<Entry> materials
) {
    public record Entry(
        @NotNull Long materialId,
        @Min(1) int quantityPerUnit
    ) {}
}
