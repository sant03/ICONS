package com.plastyfreddy.icons.purchases.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateScheduledOrderRuleRequest(

    @NotBlank(message = "El nombre de la programación es obligatorio")
    @Size(max = 150)
    String name,

    Long supplierId,

    @Size(max = 150)
    String supplierName,

    Long templateOrderId,

    @NotBlank(message = "El disparador es obligatorio")
    String triggerMode,

    @NotBlank(message = "La frecuencia es obligatoria")
    String frequency,

    @NotNull(message = "La fecha de inicio es obligatoria")
    LocalDate startDate,

    @NotBlank(message = "La hora de ejecución es obligatoria")
    @Size(max = 5)
    String executionTime,

    List<String> weekDays,

    @Min(value = 1, message = "El umbral de stock debe ser mayor a cero")
    Integer minStockThreshold,

    Boolean autoApprove,

    Boolean notifyEmail,

    @DecimalMin(value = "0", message = "El presupuesto no puede ser negativo")
    BigDecimal maxBudget,

    BigDecimal estimatedTotal,

    Integer itemsCount
) {}
