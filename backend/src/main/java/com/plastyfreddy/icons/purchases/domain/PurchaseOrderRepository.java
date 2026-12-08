package com.plastyfreddy.icons.purchases.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {

    @Query("SELECT po FROM PurchaseOrder po LEFT JOIN FETCH po.items WHERE po.id = :id AND po.tenantId = :tenantId")
    Optional<PurchaseOrder> findByIdAndTenantIdWithItems(Long id, Long tenantId);

    Optional<PurchaseOrder> findByIdAndTenantId(Long id, Long tenantId);

    Page<PurchaseOrder> findByTenantIdOrderByDateDescCreatedAtDesc(Long tenantId, Pageable pageable);

    @Query("SELECT po FROM PurchaseOrder po WHERE po.tenantId = :tenantId " +
           "AND (:blId IS NULL OR po.businessLineId = :blId) " +
           "ORDER BY po.date DESC, po.createdAt DESC")
    Page<PurchaseOrder> findByTenantIdAndBusinessLine(Long tenantId, Long blId, Pageable pageable);

    Page<PurchaseOrder> findByTenantIdAndStatus(Long tenantId, PurchaseOrderStatus status, Pageable pageable);

    @Query("SELECT po FROM PurchaseOrder po WHERE po.tenantId = :tenantId " +
           "AND (LOWER(po.code) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(po.supplierName) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<PurchaseOrder> searchByTenantId(Long tenantId, String search, Pageable pageable);

    boolean existsByTenantIdAndScheduledRuleIdAndStatusIn(
        Long tenantId, Long scheduledRuleId, Collection<PurchaseOrderStatus> statuses);

    @Query("SELECT DISTINCT i.productId FROM PurchaseOrder po JOIN po.items i " +
           "WHERE po.tenantId = :tenantId AND po.status IN :statuses")
    List<Long> findProductIdsInOpenOrders(@Param("tenantId") Long tenantId,
                                          @Param("statuses") Collection<PurchaseOrderStatus> statuses);
}
