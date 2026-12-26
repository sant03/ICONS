package com.plastyfreddy.icons.production.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ProdRecipeRepository extends JpaRepository<ProdRecipe, Long> {

    List<ProdRecipe> findByTenantIdAndBusinessLineIdAndProductId(
        Long tenantId, Long businessLineId, Long productId);

    List<ProdRecipe> findByTenantIdAndBusinessLineId(Long tenantId, Long businessLineId);

    boolean existsByTenantIdAndBusinessLineIdAndMaterialId(
        Long tenantId, Long businessLineId, Long materialId);

    /**
     * Bulk delete runs immediately as SQL DELETE, avoiding Hibernate flushing the
     * replacement INSERTs before the DELETEs (which violates uk_prod_recipe).
     */
    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM ProdRecipe r WHERE r.tenantId = :tenantId " +
           "AND r.businessLineId = :businessLineId AND r.productId = :productId")
    void deleteByTenantIdAndBusinessLineIdAndProductId(
        @Param("tenantId") Long tenantId,
        @Param("businessLineId") Long businessLineId,
        @Param("productId") Long productId);
}
