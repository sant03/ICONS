package com.plastyfreddy.icons.dailyclose.domain;

import com.plastyfreddy.icons.shared.tenant.TenantAwareEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "daily_closes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DailyClose extends TenantAwareEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String code;

    @Column(name = "close_date", nullable = false)
    private LocalDate closeDate;

    @Column(name = "period_type", nullable = false, length = 20)
    private String periodType;

    @Column(name = "period_label", nullable = false, length = 100)
    private String periodLabel;

    @Column(name = "expected_sales", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal expectedSales = BigDecimal.ZERO;

    @Column(name = "expected_orders", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal expectedOrders = BigDecimal.ZERO;

    @Column(name = "expected_total", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal expectedTotal = BigDecimal.ZERO;

    @Column(name = "pending_total", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal pendingTotal = BigDecimal.ZERO;

    @Column(name = "cash_counted", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal cashCounted = BigDecimal.ZERO;

    @Column(name = "bank_transfers", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal bankTransfers = BigDecimal.ZERO;

    @Column(name = "minor_expenses", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal minorExpenses = BigDecimal.ZERO;

    @Column(name = "reported_total", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal reportedTotal = BigDecimal.ZERO;

    @Column(nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal difference = BigDecimal.ZERO;

    @Column(length = 1000)
    private String notes;

    @Column(name = "closed_by_user_id", nullable = false)
    private Long closedByUserId;

    @Column(name = "closed_by_username", nullable = false, length = 100)
    private String closedByUsername;
}
