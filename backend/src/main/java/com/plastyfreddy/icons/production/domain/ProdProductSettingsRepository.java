package com.plastyfreddy.icons.production.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProdProductSettingsRepository extends JpaRepository<ProdProductSettings, Long> {

    Optional<ProdProductSettings> findByTenantIdAndBusinessLineIdAndProductId(
        Long tenantId, Long businessLineId, Long productId);

    List<ProdProductSettings> findByTenantIdAndBusinessLineId(Long tenantId, Long businessLineId);
}
