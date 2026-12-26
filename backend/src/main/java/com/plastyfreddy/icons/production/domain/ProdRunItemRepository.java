package com.plastyfreddy.icons.production.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProdRunItemRepository extends JpaRepository<ProdRunItem, Long> {

    List<ProdRunItem> findByTenantIdAndBusinessLineIdAndRunId(
        Long tenantId, Long businessLineId, Long runId);
}
