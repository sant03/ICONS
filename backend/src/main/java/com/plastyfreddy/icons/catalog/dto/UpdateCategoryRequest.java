package com.plastyfreddy.icons.catalog.dto;

import jakarta.validation.constraints.Size;

import java.util.List;

public record UpdateCategoryRequest(
    @Size(max = 100)
    String name,

    List<Long> businessLineIds
) {}
