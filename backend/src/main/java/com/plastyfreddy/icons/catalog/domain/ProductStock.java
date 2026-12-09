package com.plastyfreddy.icons.catalog.domain;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "product_stock",
       uniqueConstraints = @UniqueConstraint(columnNames = {"product_id", "business_line_id"}))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ProductStock {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    @Column(name = "business_line_id", nullable = false)
    private Long businessLineId;

    @Column(nullable = false)
    @Builder.Default
    private int stock = 0;

    @Column(name = "min_stock", nullable = false)
    @Builder.Default
    private int minStock = 0;
}
