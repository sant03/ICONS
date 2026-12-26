package com.plastyfreddy.icons.production.dto;

public record ProductOptionResponse(
    Long id,
    String code,
    String reference,
    Integer dailyTarget,
    boolean hasRecipe
) {}
