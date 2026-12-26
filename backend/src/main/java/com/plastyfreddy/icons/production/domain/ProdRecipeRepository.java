package com.plastyfreddy.icons.production.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProdRecipeRepository extends JpaRepository<ProdRecipe, Long> {

    List<ProdRecipe> findByTenantIdAndBusinessLineIdAndProductId(
        Long tenantId, Long businessLineId, Long productId);

    List<ProdRecipe> findByTenantIdAndBusinessLineId(Long tenantId, Long businessLineId);

    boolean existsByTenantIdAndBusinessLineIdAndMaterialId(
        Long tenantId, Long businessLineId, Long materialId);

    void deleteByTenantIdAndBusinessLineIdAndProductId(
        Long tenantId, Long businessLineId, Long productId);
}
