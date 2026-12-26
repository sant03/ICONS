package com.plastyfreddy.icons.businessline.dto;

import jakarta.validation.constraints.Size;

public record UpdateBusinessLineRequest(
    @Size(max = 100) String name,
    @Size(max = 300) String description,
    @Size(max = 7) String color,
    Boolean productionEnabled
) {}
