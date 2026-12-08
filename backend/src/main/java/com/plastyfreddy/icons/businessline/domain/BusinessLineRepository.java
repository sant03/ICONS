package com.plastyfreddy.icons.businessline.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BusinessLineRepository extends JpaRepository<BusinessLine, Long> {

    List<BusinessLine> findByTenantIdAndDeletedAtIsNullOrderByNameAsc(Long tenantId);

    Optional<BusinessLine> findByIdAndTenantIdAndDeletedAtIsNull(Long id, Long tenantId);

    boolean existsByTenantIdAndNameAndDeletedAtIsNull(Long tenantId, String name);
}
