package com.plastyfreddy.icons.catalog.dto;

public record CategoryResponse(
    Long id,
    String name,
    String status,
    long productCount
) {}
