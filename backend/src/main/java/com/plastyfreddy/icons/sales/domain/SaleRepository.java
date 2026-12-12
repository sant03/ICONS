package com.plastyfreddy.icons.sales.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.Optional;

public interface SaleRepository extends JpaRepository<Sale, Long> {

    @Query("SELECT s FROM Sale s LEFT JOIN FETCH s.items WHERE s.id = :id AND s.tenantId = :tenantId")
    Optional<Sale> findByIdAndTenantIdWithItems(Long id, Long tenantId);

    Page<Sale> findByTenantIdOrderByDateDescCreatedAtDesc(Long tenantId, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND (:blId IS NULL OR s.businessLineId = :blId) " +
           "ORDER BY s.date DESC, s.createdAt DESC")
    Page<Sale> findByTenantIdAndBusinessLine(Long tenantId, Long blId, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND (LOWER(s.code) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(s.customerName) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Sale> searchByTenantId(Long tenantId, String search, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND (:blId IS NULL OR s.businessLineId = :blId) " +
           "AND (LOWER(s.code) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(s.customerName) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Sale> searchByTenantIdAndBusinessLine(Long tenantId, Long blId, String search, Pageable pageable);

    Page<Sale> findByTenantIdAndCustomerId(Long tenantId, Long customerId, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND (:blId IS NULL OR s.businessLineId = :blId) " +
           "AND s.customerId = :customerId ORDER BY s.date DESC, s.createdAt DESC")
    Page<Sale> findByTenantIdAndBusinessLineAndCustomerId(Long tenantId, Long blId, Long customerId, Pageable pageable);

    Page<Sale> findByTenantIdAndPaymentStatus(Long tenantId, PaymentStatus paymentStatus, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND (:blId IS NULL OR s.businessLineId = :blId) " +
           "AND s.paymentStatus = :paymentStatus ORDER BY s.date DESC, s.createdAt DESC")
    Page<Sale> findByTenantIdAndBusinessLineAndPaymentStatus(Long tenantId, Long blId, PaymentStatus paymentStatus, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND s.date BETWEEN :from AND :to ORDER BY s.date DESC, s.createdAt DESC")
    Page<Sale> findByTenantIdAndDateBetween(Long tenantId, LocalDate from, LocalDate to, Pageable pageable);

    @Query("SELECT s FROM Sale s WHERE s.tenantId = :tenantId " +
           "AND (:blId IS NULL OR s.businessLineId = :blId) " +
           "AND s.date BETWEEN :from AND :to ORDER BY s.date DESC, s.createdAt DESC")
    Page<Sale> findByTenantIdAndBusinessLineAndDateBetween(Long tenantId, Long blId, LocalDate from, LocalDate to, Pageable pageable);
}
