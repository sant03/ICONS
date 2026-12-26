package com.plastyfreddy.icons.production.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ProdRunRepository extends JpaRepository<ProdRun, Long> {

    Page<ProdRun> findByTenantIdAndBusinessLineIdOrderByRunDateDescIdDesc(
        Long tenantId, Long businessLineId, Pageable pageable);

    Optional<ProdRun> findByIdAndTenantIdAndBusinessLineId(
        Long id, Long tenantId, Long businessLineId);
}
