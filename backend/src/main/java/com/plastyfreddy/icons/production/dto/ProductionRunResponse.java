package com.plastyfreddy.icons.production.dto;

import java.time.LocalDate;
import java.util.List;

public record ProductionRunResponse(
    Long id,
    String code,
    LocalDate runDate,
    String status,
    String comment,
    String createdBy,
    String createdAt,
    List<Item> items
) {
    public record Item(
        Long productId,
        String productReference,
        int quantity,
        List<Consumption> consumptions
    ) {}

    public record Consumption(
        Long materialId,
        String materialReference,
        int quantityPerUnit,
        int quantityConsumed
    ) {}
}
