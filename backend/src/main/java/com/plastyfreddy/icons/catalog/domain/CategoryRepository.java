package com.plastyfreddy.icons.catalog.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findByTenantIdAndDeletedAtIsNullOrderByNameAsc(Long tenantId);

    @Query("SELECT DISTINCT c FROM Category c LEFT JOIN c.businessLines bl " +
           "WHERE c.tenantId = :tenantId AND c.deletedAt IS NULL " +
           "AND (:blId IS NULL OR bl.id = :blId OR bl.id IS NULL) ORDER BY c.name ASC")
    List<Category> findByTenantIdAndBusinessLine(Long tenantId, Long blId);

    Optional<Category> findByIdAndTenantIdAndDeletedAtIsNull(Long id, Long tenantId);

    boolean existsByTenantIdAndNameAndDeletedAtIsNull(Long tenantId, String name);
}
