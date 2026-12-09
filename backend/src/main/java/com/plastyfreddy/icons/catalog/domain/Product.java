package com.plastyfreddy.icons.catalog.domain;

import com.plastyfreddy.icons.businessline.domain.BusinessLine;
import com.plastyfreddy.icons.shared.tenant.TenantAwareEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "products")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product extends TenantAwareEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
        name = "product_business_lines",
        joinColumns = @JoinColumn(name = "product_id"),
        inverseJoinColumns = @JoinColumn(name = "business_line_id")
    )
    @Builder.Default
    private Set<BusinessLine> businessLines = new HashSet<>();

    @Column(nullable = false, length = 50)
    private String code;

    @Column(nullable = false, length = 150)
    private String reference;

    @Column(name = "category_id", nullable = false)
    private Long categoryId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", insertable = false, updatable = false)
    private Category category;

    @Column(nullable = false)
    @Builder.Default
    private int stock = 0;

    @Column(name = "min_purchase", nullable = false)
    @Builder.Default
    private int minPurchase = 1;

    @Column(name = "min_stock", nullable = false)
    @Builder.Default
    private int minStock = 0;

    @Column(name = "purchase_price", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal purchasePrice = BigDecimal.ZERO;

    @Column(name = "sale_price", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal salePrice = BigDecimal.ZERO;

    @Column(nullable = false, length = 10)
    @Builder.Default
    private String unit = "Und";

    @Column(name = "image_url", length = 500)
    private String imageUrl;

    @Column(name = "linked_product_id")
    private Long linkedProductId;

    @Column(name = "units_per_package")
    private Integer unitsPerPackage;

    @Column(nullable = false)
    @Builder.Default
    private boolean blocked = false;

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

    public String computeStatus() {
        if (blocked) return "BLOCKED";
        if (stock == 0) return "OUT_OF_STOCK";
        if (stock <= minStock) return "LOW_STOCK";
        return "AVAILABLE";
    }
}
