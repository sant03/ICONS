package com.plastyfreddy.icons.production.domain;

import com.plastyfreddy.icons.shared.tenant.TenantAwareEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "prod_materials")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProdMaterial extends TenantAwareEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "business_line_id", nullable = false)
    private Long businessLineId;

    @Column(nullable = false, length = 50)
    private String code;

    @Column(nullable = false, length = 150)
    private String reference;

    @Column(nullable = false, length = 10)
    @Builder.Default
    private String unit = "Und";

    @Column(name = "purchase_pack_size", nullable = false)
    @Builder.Default
    private int purchasePackSize = 1;

    @Column(nullable = false)
    @Builder.Default
    private int stock = 0;

    @Column(name = "min_stock", nullable = false)
    @Builder.Default
    private int minStock = 0;

    @Column(name = "min_purchase", nullable = false)
    @Builder.Default
    private int minPurchase = 1;

    @Column(name = "purchase_price", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal purchasePrice = BigDecimal.ZERO;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    public boolean isDeleted() {
        return deletedAt != null;
    }

    public void softDelete() {
        this.deletedAt = Instant.now();
        String suffix = "_DEL_" + this.id;
        if (this.code != null && !this.code.contains("_DEL_")) {
            this.code = this.code + suffix;
        }
        if (this.reference != null && !this.reference.contains("_DEL_")) {
            this.reference = this.reference + suffix;
        }
    }
}
