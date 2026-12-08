package com.plastyfreddy.icons.catalog.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ProductPriceVariantRepository extends JpaRepository<ProductPriceVariant, Long> {

    List<ProductPriceVariant> findByTenantIdAndProductIdOrderByIdAsc(Long tenantId, Long productId);

    List<ProductPriceVariant> findByTenantIdAndProductIdInOrderByProductIdAscIdAsc(Long tenantId, List<Long> productIds);

    @Modifying
    @Query("DELETE FROM ProductPriceVariant v WHERE v.tenantId = :tenantId AND v.productId = :productId")
    void deleteByTenantIdAndProductId(@Param("tenantId") Long tenantId, @Param("productId") Long productId);
}
