package com.plastyfreddy.icons.catalog.dto;

import java.util.List;

public record CategoryResponse(
    Long id,
    String name,
    String status,
    long productCount,
    List<Long> businessLineIds
) {}
