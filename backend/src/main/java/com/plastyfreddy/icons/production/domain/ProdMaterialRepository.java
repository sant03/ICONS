package com.plastyfreddy.icons.production.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProdMaterialRepository extends JpaRepository<ProdMaterial, Long> {

    List<ProdMaterial> findByTenantIdAndBusinessLineIdAndDeletedAtIsNullOrderByReferenceAsc(
        Long tenantId, Long businessLineId);

    Optional<ProdMaterial> findByIdAndTenantIdAndBusinessLineIdAndDeletedAtIsNull(
        Long id, Long tenantId, Long businessLineId);

    boolean existsByTenantIdAndBusinessLineIdAndReferenceAndDeletedAtIsNull(
        Long tenantId, Long businessLineId, String reference);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(code, 5) AS UNSIGNED)), 0) " +
                   "FROM prod_materials WHERE tenant_id = :tenantId AND business_line_id = :businessLineId " +
                   "AND code LIKE 'MAT-%'", nativeQuery = true)
    int findMaxCodeNumber(Long tenantId, Long businessLineId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM ProdMaterial m WHERE m.tenantId = :tenantId " +
           "AND m.businessLineId = :businessLineId AND m.id IN :ids ORDER BY m.id")
    List<ProdMaterial> findForUpdate(
        @Param("tenantId") Long tenantId,
        @Param("businessLineId") Long businessLineId,
        @Param("ids") List<Long> ids);
}
