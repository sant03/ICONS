package com.plastyfreddy.icons.production.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProdRunConsumptionRepository extends JpaRepository<ProdRunConsumption, Long> {

    List<ProdRunConsumption> findByTenantIdAndBusinessLineIdAndRunItemIdIn(
        Long tenantId, Long businessLineId, List<Long> runItemIds);
}
