package com.plastyfreddy.icons.purchases.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.List;

public interface ScheduledOrderRuleRepository extends JpaRepository<ScheduledOrderRule, Long> {

    Page<ScheduledOrderRule> findByTenantIdOrderByCreatedAtDesc(Long tenantId, Pageable pageable);

    Optional<ScheduledOrderRule> findByIdAndTenantId(Long id, Long tenantId);

    List<ScheduledOrderRule> findByTenantIdAndTemplateOrderId(Long tenantId, Long templateOrderId);

    List<ScheduledOrderRule> findByActiveTrue();
}
