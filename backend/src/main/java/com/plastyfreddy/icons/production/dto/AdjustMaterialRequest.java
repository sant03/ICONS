package com.plastyfreddy.icons.production.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdjustMaterialRequest(
    @NotNull int quantity,
    @NotBlank @Size(max = 255) String reason
) {}
