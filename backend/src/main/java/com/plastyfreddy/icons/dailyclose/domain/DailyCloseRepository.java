package com.plastyfreddy.icons.dailyclose.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;

public interface DailyCloseRepository extends JpaRepository<DailyClose, Long> {

    Page<DailyClose> findByTenantIdOrderByCloseDateDescCreatedAtDesc(Long tenantId, Pageable pageable);

    @Query("SELECT d FROM DailyClose d WHERE d.tenantId = :tenantId " +
           "AND d.closeDate BETWEEN :from AND :to ORDER BY d.closeDate DESC")
    Page<DailyClose> findByTenantIdAndDateRange(Long tenantId, LocalDate from, LocalDate to, Pageable pageable);

    boolean existsByTenantIdAndCloseDate(Long tenantId, LocalDate closeDate);
}
