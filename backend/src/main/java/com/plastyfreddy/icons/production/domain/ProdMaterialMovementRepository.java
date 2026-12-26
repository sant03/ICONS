package com.plastyfreddy.icons.production.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProdMaterialMovementRepository extends JpaRepository<ProdMaterialMovement, Long> {

    Page<ProdMaterialMovement> findByTenantIdAndBusinessLineIdAndMaterialIdOrderByCreatedAtDescIdDesc(
        Long tenantId, Long businessLineId, Long materialId, Pageable pageable);
}
