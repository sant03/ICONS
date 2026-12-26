package com.plastyfreddy.icons.production.dto;

import java.util.List;

public record RecipeResponse(
    Long productId,
    String productReference,
    Integer dailyTarget,
    List<Item> materials
) {
    public record Item(
        Long materialId,
        String materialReference,
        int quantityPerUnit
    ) {}
}
