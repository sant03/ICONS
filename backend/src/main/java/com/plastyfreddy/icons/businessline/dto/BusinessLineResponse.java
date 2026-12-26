package com.plastyfreddy.icons.businessline.dto;

import java.time.Instant;

public record BusinessLineResponse(
    Long id,
    String name,
    String description,
    String color,
    String status,
    Instant createdAt,
    boolean productionEnabled,
    boolean productionEligible
) {}
