package com.plastyfreddy.icons.purchases.dto;

/**
 * Reasigna la orden plantilla de una programación. El modo Calendario exige
 * una orden; Stock/Híbrido permiten {@code null} para usar el inventario.
 */
public record UpdateScheduledTemplateRequest(Long templateOrderId) {}
