package com.plastyfreddy.icons.production.dto;

import java.time.Instant;

public record MaterialMovementResponse(
    Long id,
    String type,
    int quantity,
    int stockAfter,
    String reason,
    String referenceType,
    Long referenceId,
    String createdBy,
    Instant createdAt
) {}
