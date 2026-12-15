package com.plastyfreddy.icons.catalog.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

    Page<StockMovement> findByTenantIdAndProductIdOrderByCreatedAtDesc(
        Long tenantId, Long productId, Pageable pageable);

    @Query("SELECT COALESCE(SUM(m.quantity), 0) FROM StockMovement m WHERE m.tenantId = :tenantId AND m.productId = :productId AND m.type = :type")
    int sumQuantityByType(Long tenantId, Long productId, MovementType type);

    boolean existsByTenantIdAndReferenceTypeAndReferenceIdAndType(
        Long tenantId, String referenceType, Long referenceId, MovementType type);
}
