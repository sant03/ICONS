package com.plastyfreddy.icons.production.domain;

import com.plastyfreddy.icons.shared.tenant.TenantAwareEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "prod_run_consumptions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProdRunConsumption extends TenantAwareEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "business_line_id", nullable = false)
    private Long businessLineId;

    @Column(name = "run_item_id", nullable = false)
    private Long runItemId;

    @Column(name = "material_id", nullable = false)
    private Long materialId;

    @Column(name = "quantity_per_unit", nullable = false)
    private int quantityPerUnit;

    @Column(name = "quantity_consumed", nullable = false)
    private int quantityConsumed;
}
