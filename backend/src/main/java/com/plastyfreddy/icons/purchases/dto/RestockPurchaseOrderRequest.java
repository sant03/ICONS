package com.plastyfreddy.icons.purchases.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record RestockPurchaseOrderRequest(
    @Valid @NotNull List<RestockItemRequest> items,
    String notes
) {
    public record RestockItemRequest(
        @NotNull Long productId,
        @Min(0) int receivedQty,
        boolean included
    ) {}
}
