package com.plastyfreddy.icons.sales.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, Long> {

    Page<CustomerOrder> findByTenantIdOrderByDateDescCreatedAtDesc(Long tenantId, Pageable pageable);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId " +
           "AND (:blId IS NULL OR o.businessLineId = :blId) " +
           "ORDER BY o.date DESC, o.createdAt DESC")
    Page<CustomerOrder> findByTenantIdAndBusinessLine(Long tenantId, Long blId, Pageable pageable);

    Optional<CustomerOrder> findByIdAndTenantId(Long id, Long tenantId);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId " +
           "AND (LOWER(o.code) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(o.customerName) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<CustomerOrder> searchByTenantId(Long tenantId, String search, Pageable pageable);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId " +
           "AND (:blId IS NULL OR o.businessLineId = :blId) " +
           "AND (LOWER(o.code) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(o.customerName) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<CustomerOrder> searchByTenantIdAndBusinessLine(Long tenantId, Long blId, String search, Pageable pageable);

    Page<CustomerOrder> findByTenantIdAndStatus(Long tenantId, String status, Pageable pageable);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId " +
           "AND (:blId IS NULL OR o.businessLineId = :blId) " +
           "AND o.status = :status ORDER BY o.date DESC, o.createdAt DESC")
    Page<CustomerOrder> findByTenantIdAndBusinessLineAndStatus(Long tenantId, Long blId, String status, Pageable pageable);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId " +
           "AND o.date BETWEEN :from AND :to ORDER BY o.date DESC, o.createdAt DESC")
    Page<CustomerOrder> findByTenantIdAndDateBetween(Long tenantId, LocalDate from, LocalDate to, Pageable pageable);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId " +
           "AND (:blId IS NULL OR o.businessLineId = :blId) " +
           "AND o.date BETWEEN :from AND :to ORDER BY o.date DESC, o.createdAt DESC")
    Page<CustomerOrder> findByTenantIdAndBusinessLineAndDateBetween(Long tenantId, Long blId, LocalDate from, LocalDate to, Pageable pageable);

    @Query("SELECT o FROM CustomerOrder o WHERE o.tenantId = :tenantId AND o.availableForDispatch = true")
    List<CustomerOrder> findAvailableForDispatch(Long tenantId);

    @Modifying
    @Query("UPDATE CustomerOrder o SET o.availableForDispatch = true " +
           "WHERE o.tenantId = :tenantId AND o.status = :status AND o.availableForDispatch = false")
    int bulkSetAvailableForDispatch(Long tenantId, String status);
}
