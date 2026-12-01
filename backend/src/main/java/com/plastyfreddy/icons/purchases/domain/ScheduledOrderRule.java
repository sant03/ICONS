package com.plastyfreddy.icons.purchases.domain;

import com.plastyfreddy.icons.shared.tenant.TenantAwareEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "scheduled_purchase_order_rules")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ScheduledOrderRule extends TenantAwareEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "supplier_id")
    private Long supplierId;

    @Column(name = "supplier_name", length = 150)
    private String supplierName;

    @Column(name = "template_order_id")
    private Long templateOrderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "trigger_mode", nullable = false, length = 20)
    @Builder.Default
    private ScheduledTriggerMode triggerMode = ScheduledTriggerMode.SCHEDULE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private ScheduledFrequency frequency = ScheduledFrequency.WEEKLY;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "execution_time", nullable = false, length = 5)
    @Builder.Default
    private String executionTime = "08:00";

    @Column(name = "week_days", length = 20)
    private String weekDays;

    @Column(name = "min_stock_threshold", nullable = false)
    @Builder.Default
    private int minStockThreshold = 10;

    @Column(name = "auto_approve", nullable = false)
    @Builder.Default
    private boolean autoApprove = true;

    @Column(name = "notify_email", nullable = false)
    @Builder.Default
    private boolean notifyEmail = true;

    @Column(name = "max_budget", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal maxBudget = BigDecimal.ZERO;

    @Column(name = "estimated_total", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal estimatedTotal = BigDecimal.ZERO;

    @Column(name = "items_count", nullable = false)
    @Builder.Default
    private int itemsCount = 0;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;

    @Column(name = "last_run_at")
    private Instant lastRunAt;
}
